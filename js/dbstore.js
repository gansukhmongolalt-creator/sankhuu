/**
 * Claude artifact-ийн db (байнгын, хуваалцсан хадгалах сан) дээрх Store.
 * Api синхрон ажилладаг тул санах ойд кэш барьж, үйлдэл бүрийн дараа flush() хийж
 * өөрчлөгдсөн баримтыг л бичнэ.
 *   tables/<нэр>   {rows:[...]}        — данс, загвар, харилцагч, эхний үлдэгдэл…
 *   kv/<түлхүүр>   {v: ...}            — ерөнхий мэдээлэл, татвар, өмнөх үе
 *   journal/<grp>  {seq, rows:[...]}   — журналын нэг баримт = нэг document
 */
function DbStore(db, uid) {
  var cache = { t: {}, kv: {} };
  var persisted = {};           // path -> JSON (сервер дээрх сүүлийн төлөв)
  var dirtyT = {}, dirtyK = {};
  var flushing = null, remoteCb = null, pendingRemote = false;
  var AUDIT_MAX = 400;
  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }

  function rebuild() {
    cache = { t: {}, kv: {} };
    var jdocs = [];
    Object.keys(persisted).forEach(function (path) {
      var d = JSON.parse(persisted[path]), p = path.split('/');
      if (p[0] === 'tables') cache.t[p[1]] = d.rows || [];
      else if (p[0] === 'kv') cache.kv[p[1]] = d.v;
      else if (p[0] === 'journal') jdocs.push(d);
    });
    jdocs.sort(function (a, b) { return (a.seq || 0) - (b.seq || 0); });
    cache.t.journal = [];
    jdocs.forEach(function (d) { cache.t.journal = cache.t.journal.concat(d.rows || []); });
  }
  function seqMap() {
    var m = {}, max = 0;
    Object.keys(persisted).forEach(function (path) {
      if (path.indexOf('journal/') !== 0) return;
      var s = JSON.parse(persisted[path]).seq || 0; m[path.slice(8)] = s; if (s > max) max = s;
    });
    return { m: m, max: max };
  }

  function ops() {
    var out = [];
    Object.keys(dirtyT).forEach(function (t) {
      if (t === 'journal') {
        var sm = seqMap(), groups = {}, order = [];
        (cache.t.journal || []).forEach(function (r) { var g = r.grp || ('g' + r.id); if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(r); });
        order.forEach(function (g) {
          var seq = sm.m[g] || (sm.max += 1);
          var json = stable({ seq: seq, rows: groups[g] });
          if (persisted['journal/' + g] !== json) out.push({ path: 'journal/' + g, json: json });
        });
        Object.keys(sm.m).forEach(function (g) { if (!groups[g]) out.push({ path: 'journal/' + g, del: true }); });
      } else {
        var rows = cache.t[t] || [];
        if (t === 'audit') rows = rows.slice(-AUDIT_MAX);
        var json = stable({ rows: rows });
        if (persisted['tables/' + t] !== json) out.push({ path: 'tables/' + t, json: json });
      }
    });
    Object.keys(dirtyK).forEach(function (k) {
      var json = stable({ v: cache.kv[k] === undefined ? null : cache.kv[k] });
      if (persisted['kv/' + k] !== json) out.push({ path: 'kv/' + k, json: json });
    });
    return out;
  }

  function run(list) {
    var i = 0, failed = null;
    function worker() {
      if (i >= list.length || failed) return Promise.resolve();
      var op = list[i++];
      var ref = db.doc(op.path);
      var p = op.del ? ref.delete() : ref.set(JSON.parse(op.json));
      return p.then(function () { if (op.del) delete persisted[op.path]; else persisted[op.path] = op.json; }, function (e) { failed = e; })
        .then(worker);
    }
    var ws = []; for (var k = 0; k < 6; k++) ws.push(worker());
    return Promise.all(ws).then(function () { if (failed) throw failed; });
  }

  var S = {
    get: function (t) { return clone(cache.t[t] || []); },
    set: function (t, rows) { cache.t[t] = clone(rows); dirtyT[t] = 1; },
    append: function (t, rows) { cache.t[t] = (cache.t[t] || []).concat(clone(rows)); dirtyT[t] = 1; },
    getKV: function (k) { var v = cache.kv[k]; return v === undefined || v === null ? null : clone(v); },
    setKV: function (k, v) { cache.kv[k] = clone(v); dirtyK[k] = 1; },
    user: function () { return uid || 'хэрэглэгч'; },
    lock: function (fn) { return fn(); },
    flush: function () {
      var list = ops(); dirtyT = {}; dirtyK = {};
      if (!list.length) return Promise.resolve(0);
      flushing = run(list).then(function () { flushing = null; if (pendingRemote) { pendingRemote = false; rebuild(); if (remoteCb) setTimeout(remoteCb, 0); } return list.length; }, function (e) { flushing = null; rebuild(); throw e; });
      return flushing;
    },
    revert: function () { dirtyT = {}; dirtyK = {}; rebuild(); },
    onRemote: function (cb) { remoteCb = cb; },
    count: function () { return Object.keys(persisted).length; }
  };

  /** Эхний ачаалалт + бусад хэрэглэгчийн өөрчлөлтийг шууд хүлээн авах */
  S.ready = new Promise(function (resolve, reject) {
    var cols = ['tables', 'kv', 'journal'], done = {}, settled = false;
    var timer = setTimeout(function () { if (!settled) { settled = true; reject({ code: 'timeout' }); } }, 12000);
    cols.forEach(function (c) {
      db.collection(c).onSnapshot(function (snap) {
        var changed = false;
        snap.docChanges().forEach(function (ch) {
          var path = c + '/' + ch.doc.id;
          if (ch.type === 'removed') { if (persisted[path] !== undefined) { delete persisted[path]; changed = true; } return; }
          if (ch.doc.metadata && ch.doc.metadata.hasPendingWrites) return;
          var json = stable(ch.doc.data());
          if (persisted[path] !== json) { persisted[path] = json; changed = true; }
        });
        if (!snap.metadata.fromCache && !done[c]) {
          done[c] = 1;
          if (!settled && cols.every(function (x) { return done[x]; })) { settled = true; clearTimeout(timer); rebuild(); resolve(S); return; }
        }
        if (settled && changed) { if (!flushing && !Object.keys(dirtyT).length && !Object.keys(dirtyK).length) { rebuild(); if (remoteCb) remoteCb(); } else pendingRemote = true; }
      }, function (e) { if (!settled) { settled = true; clearTimeout(timer); reject(e); } });
    });
  });
  return S;
}
if (typeof module !== 'undefined') module.exports = DbStore;
