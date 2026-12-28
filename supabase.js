    (function () {
      const URL_ = 'https://cxuezhnexpxclnicryvb.supabase.co';   // ← Project URL
      const KEY = 'sb_publishable_7On4lmlPp-vUVYGNDXJhlw_UPTXFz02';     // ← 공개용 키
      const original = Storage.prototype.setItem;
      const base = {}, sentPhones = new Set();
      let ready = false;

      // 예전 공유 링크는 무시
      if (location.hash.includes('roster=')) history.replaceState(null, '', location.pathname);

      function request(method, path, body, prefer) {
        const x = new XMLHttpRequest();
        x.open(method, URL_ + '/rest/v1/' + path, false);
        x.setRequestHeader('apikey', KEY);
        x.setRequestHeader('Content-Type', 'application/json');
        if (prefer) x.setRequestHeader('Prefer', prefer);
        x.send(body ? JSON.stringify(body) : null);
        if (x.status >= 300) throw new Error(x.responseText);
        return x.responseText ? JSON.parse(x.responseText) : null;
      }

      // 전화번호는 공개 명단에서 빼고, 읽을 수 없는 별도 표에만 저장
      function strip(value) {
        return JSON.stringify(value, function (k, v) {
          if (k !== 'phone') return v;
          if (v && !sentPhones.has(this.id)) {
            request('POST', 'phones', { id: this.id, name: this.name, phone: v });
            sentPhones.add(this.id);
          }
          return undefined;
        });
      }

      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

      // 이 기기에서 바꾼 부분만 서버 값에 반영
      function merge(before, mine, server) {
        if (same(before, mine)) return server === undefined ? mine : server;
        if (Array.isArray(mine)) {
          const old = new Map((before || []).map(i => [i.id, i]));
          const result = new Map((server || []).map(i => [i.id, i]));
          mine.forEach(i => { if (!same(old.get(i.id), i)) result.set(i.id, i); });
          const kept = new Set(mine.map(i => i.id));
          old.forEach((_, id) => { if (!kept.has(id)) result.delete(id); });
          return [...result.values()];
        }
        if (isObj(mine)) {
          const b = before || {}, result = { ...(server || {}) };
          Object.keys(mine).forEach(k => { result[k] = merge(b[k], mine[k], result[k]); });
          Object.keys(b).forEach(k => { if (!(k in mine)) delete result[k]; });
          return result;
        }
        return mine;
      }

      const parse = (k, s) => s == null ? undefined : (k.includes('current_session') ? s : JSON.parse(s));
      const text = (k, v) => k.includes('current_session') ? v : JSON.stringify(v);

      try {
        request('GET', 'kv?select=*').forEach(row => {
          original.call(localStorage, row.key, row.value);
          base[row.key] = row.value;
        });
        ready = true;
      } catch (e) { console.error('불러오기 실패', e); }

      Storage.prototype.setItem = function (k, v) {
        if (this !== localStorage || !ready || !k.startsWith('scc_')) return original.call(this, k, v);
        try {
          v = String(v);
          if (!k.includes('current_session')) v = strip(JSON.parse(v));
          if (base[k] === v) return original.call(this, k, v);
          const rows = request('GET', 'kv?select=value&key=eq.' + k);
          const merged = text(k, merge(parse(k, base[k]), parse(k, v), parse(k, rows[0] && rows[0].value)));
          request('POST', 'kv', { key: k, value: merged }, 'resolution=merge-duplicates');
          original.call(this, k, merged);
          base[k] = v;
        } catch (e) {
          console.error(e);
          alert('서버 저장에 실패했어요. 새로고침 후 다시 시도해 주세요.');
        }
      };
    })();
