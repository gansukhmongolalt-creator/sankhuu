/**
 * Баримт-суурьт өгөгдлийн сан (Claude artifact db / Firestore) дээрх Store.
 * Api синхрон ажилладаг тул санах ойд кэш барьж, үйлдэл бүрийн дараа flush() хийж
 * ЗӨВХӨН энэ хэрэглэгчийн өөрчилсөн мөрийг бичнэ — бусдын нэгэн зэрэг хийсэн
 * өөрчлөлтийг дарж бичихгүй, устгахгүй.
 *
 *   rows/<хүснэгт>~<түлхүүр>  {t, k, o, r}         — данс, загвар, харилцагч… (мөр бүр тусдаа)
 *   kv/<түлхүүр>              {v}                  — ерөнхий мэдээлэл, татвар, өмнөх үе
 *   journal/<grp>             {seq, rows, minDate}  — журналын нэг баримт = нэг document
 *   audit/<auto>              (adapter.addAudit)    — зөвхөн нэмэгддэг үйлдлийн бүртгэл
 *   counters/<угтвар>_<он>    (adapter.reserve)     — баримтын дугаарын транзакцтай тоолуур
 *   tables/<хүснэгт>          {rows}               — ХУУЧИН бүтэц (уншина, анх бичихэд шилжүүлнэ)
 */
function DbStore(db, userLabel, opts) {
  var PER_ROW = !(opts && opts.perRow === false);   // false: хуучин tables/<нэр> {rows} бүтэц (Claude artifact db)
  var KEYF = { accounts: 'code', cfCodes: 'code', cpTypes: 'type', docTypes: 'prefix', templates: 'id', counterparties: 'code', opening: 'code', cpOpening: 'cp' };
  var cache = { t: {}, kv: {} };
  var persisted = {};   // path -> сервер дээрх JSON (түүхий)
  var seen = {};        // path -> энэ кэшийн суурь болсон JSON (хэвийн болгосон)
  var dirtyT = {}, dirtyK = {}, claims = {}, cpClaims = [], auditQ = [];
  var chain = Promise.resolve(), busy = 0, remoteCb = null, pendingRemote = false, forceRaw = false;

  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function encId(s) { return encodeURIComponent(String(s)).replace(/\./g, '%2E').replace(/~/g, '%7E'); }
  function minDate(rows) { var m = ''; (rows || []).forEach(function (r) { var d = String(r.date || ''); if (d && (!m || d < m)) m = d; }); return m; }
  function jdoc(seq, rows) { return { seq: seq, rows: rows, minDate: minDate(rows) }; }
  function norm(path, d) { return path.indexOf('journal/') === 0 ? stable(jdoc(d.seq || 0, d.rows || [])) : stable(d); }

  /** Хүснэгтийн мөрүүдийг баримтын зам → JSON болгох */
  function rowDocs(t, rows) {
    var f = KEYF[t], used = {}, out = {};
    rows.forEach(function (r, i) {
      var k = f ? String(r[f] == null ? '' : r[f]) : String(i);
      if (k === '' || used[k]) { var n = 2; while (used[k + '#' + n]) n++; k = k + '#' + n; }
      used[k] = 1;
      out['rows/' + t + '~' + encId(k)] = stable({ t: t, k: k, o: i, r: r });
    });
    return out;
  }

  function rebuild() {
    cache = { t: {}, kv: {} }; seen = {};
    var jdocs = [], rowsBy = {}, legacy = {};
    Object.keys(persisted).forEach(function (path) {
      var d = JSON.parse(persisted[path]), p = path.split('/');
      seen[path] = norm(path, d);
      if (p[0] === 'rows') (rowsBy[d.t] = rowsBy[d.t] || []).push(d);
      else if (p[0] === 'tables') legacy[p[1]] = d.rows || [];
      else if (p[0] === 'kv') cache.kv[p[1]] = d.v;
      else if (p[0] === 'journal') jdocs.push({ g: p[1], d: d });
    });
    Object.keys(legacy).forEach(function (t) { if ((t !== 'audit' || !PER_ROW) && !rowsBy[t]) cache.t[t] = legacy[t]; });
    Object.keys(rowsBy).forEach(function (t) {
      cache.t[t] = rowsBy[t].sort(function (a, b) { return (a.o - b.o) || (a.k < b.k ? -1 : 1); }).map(function (x) { return x.r; });
    });
    jdocs.sort(function (a, b) { return ((a.d.seq || 0) - (b.d.seq || 0)) || (a.g < b.g ? -1 : 1); });
    cache.t.journal = [];
    jdocs.forEach(function (x) { cache.t.journal = cache.t.journal.concat(x.d.rows || []); });
  }

  /** Кэш ба «seen» хоёрын ялгаанаас бичих/устгах үйлдлийн жагсаалт гаргана */
  function ops() {
    var out = [], base = forceRaw ? persisted : seen;
    function put(path, json, top) { if (base[path] !== json) out.push({ path: path, json: json, top: top }); }
    Object.keys(dirtyT).forEach(function (t) {
      if (t === 'audit') { if (!PER_ROW) put('tables/audit', stable({ rows: (cache.t.audit || []).slice(-400) })); return; }
      if (!PER_ROW && t !== 'journal') { put('tables/' + t, stable({ rows: cache.t[t] || [] })); return; }
      if (t === 'journal') {
        var groups = {}, order = [], seqs = {}, max = 0;
        Object.keys(seen).forEach(function (p) { if (p.indexOf('journal/') === 0) { var s = JSON.parse(seen[p]).seq || 0; seqs[p.slice(8)] = s; if (s > max) max = s; } });
        Object.keys(persisted).forEach(function (p) { if (p.indexOf('journal/') === 0) { var s = JSON.parse(persisted[p]).seq || 0; if (s > max) max = s; } });
        (cache.t.journal || []).forEach(function (r) { var g = r.grp || ('g' + r.id); if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(r); });
        order.forEach(function (g) {
          var d = jdoc(seqs[g] || (max += 1), groups[g]);
          put('journal/' + g, stable(d), { minDate: d.minDate });
        });
        // Зөвхөн энэ хэрэглэгчийн ХАРСАН ч одоо байхгүй болсон баримтыг устгана
        Object.keys(seqs).forEach(function (g) { if (!groups[g]) out.push({ path: 'journal/' + g, del: true }); });
      } else {
        var docs = rowDocs(t, cache.t[t] || []);
        Object.keys(docs).forEach(function (p) { put(p, docs[p]); });
        var pre = 'rows/' + t + '~';
        Object.keys(seen).forEach(function (p) { if (p.indexOf(pre) === 0 && !docs[p]) out.push({ path: p, del: true }); });
        if (seen['tables/' + t] !== undefined) out.push({ path: 'tables/' + t, del: true });
      }
    });
    Object.keys(dirtyK).forEach(function (k) {
      var v = cache.kv[k] === undefined ? null : cache.kv[k];
      put('kv/' + k, stable({ v: v }), k === 'info' ? { lockDate: (v && v.lockDate) || '' } : undefined);
    });
    return out;
  }

  function applyDone(op) {
    if (op.del) { delete persisted[op.path]; delete seen[op.path]; }
    else { persisted[op.path] = op.json; seen[op.path] = norm(op.path, JSON.parse(op.json)); }
  }

  function run(list) {
    if (db.commit) return db.commit(list.map(function (op) { return { path: op.path, del: !!op.del, data: op.del ? null : JSON.parse(op.json), top: op.top }; }))
      .then(function () { list.forEach(applyDone); });
    var i = 0, failed = null;
    function worker() {
      if (i >= list.length || failed) return Promise.resolve();
      var op = list[i++], ref = db.doc(op.path);
      var p = op.del ? ref.delete() : ref.set(JSON.parse(op.json), op.top);
      return p.then(function () { applyDone(op); }, function (e) { failed = e; }).then(worker);
    }
    var ws = []; for (var k = 0; k < 6; k++) ws.push(worker());
    return Promise.all(ws).then(function () { if (failed) throw failed; });
  }

  /** Автоматаар олгосон дугаарыг сервер дээрх тоолуураар баталгаажуулна (давхардахгүй) */
  function reserveAll(cl) {
    var by = {}, renum = {};
    Object.keys(cl).forEach(function (g) { var c = cl[g]; (by[c.key] = by[c.key] || []).push(c); });
    var keys = Object.keys(by);
    if (!keys.length || !db.reserve) return Promise.resolve(renum);
    return Promise.all(keys.map(function (key) {
      var list = by[key].sort(function (a, b) { return a.n - b.n; });
      return db.reserve(key, list.length, list[0].n).then(function (first) {
        list.forEach(function (c, i) {
          var n = first + i; if (n === c.n) return;
          var doc = c.pref + '-' + ('000000000' + n).slice(-c.digits);
          (cache.t.journal || []).forEach(function (r) { if (r.grp === c.grp) r.doc = doc; });
          renum[c.grp] = doc; dirtyT.journal = 1;
        });
        var last = first + list.length - 1;
        (cache.t.docTypes || []).forEach(function (d) { if (d.prefix === list[0].pref && (+d.last || 0) < last) { d.last = last; dirtyT.docTypes = 1; } });
      });
    })).then(function () { return renum; });
  }

  /** Шинэ харилцагчийн кодыг сервер дээрх тоолуураар баталгаажуулна (хоёр хүн зэрэг нэмбэл давхцахгүй) */
  function reserveCp(list, note) {
    if (!list.length || !db.reserve || !PER_ROW) return Promise.resolve();
    list.sort(function (a, b) { return a - b; });
    return db.reserve('cp', list.length, list[0]).then(function (first) {
      list.forEach(function (n, i) {
        var nn = first + i; if (nn === n) return;
        var old = String(n), neu = String(nn);
        (cache.t.counterparties || []).forEach(function (r) { if (String(r.code) === old) r.code = neu; });
        (cache.t.journal || []).forEach(function (j) { if (j.cp === old && seen['journal/' + j.grp] === undefined) { j.cp = neu; dirtyT.journal = 1; } });
        dirtyT.counterparties = 1; note.cpRenamed[old] = neu;
      });
    });
  }

  function timeout(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej({ code: 'timeout' }); }, ms); })]); }

  function doFlush() {
    var cl = claims; claims = {};
    var cpl = cpClaims; cpClaims = [];
    var aq = auditQ; auditQ = [];
    var note = { renumbered: {}, cpRenamed: {}, warn: '' };
    return timeout(reserveAll(cl).then(function (r) { note.renumbered = r; return reserveCp(cpl, note); }), 7000).then(null, function () {
      note.warn = 'Сүлжээ удаан тул баримтын дугаарыг серверээр баталгаажуулж чадсангүй — дугаар давхардсан эсэхийг шалгана уу';
    }).then(function () {
      var list = ops(); dirtyT = {}; dirtyK = {}; forceRaw = false;
      return (list.length ? run(list) : Promise.resolve()).then(function () { note.count = list.length; });
    }).then(function () {
      if (aq.length && db.addAudit && PER_ROW) aq.forEach(function (a) { db.addAudit(a).catch(function () { }); });
      return note;
    });
  }

  var S = {
    get: function (t) { return clone(cache.t[t] || []); },
    set: function (t, rows) { cache.t[t] = clone(rows); dirtyT[t] = 1; },
    append: function (t, rows) {
      if (t === 'audit' && PER_ROW) { rows.forEach(function (a) { auditQ.push(clone(a)); }); return; }
      cache.t[t] = (cache.t[t] || []).concat(clone(rows)); dirtyT[t] = 1;
    },
    getKV: function (k) { var v = cache.kv[k]; return v === undefined || v === null ? null : clone(v); },
    setKV: function (k, v) { cache.kv[k] = clone(v); dirtyK[k] = 1; },
    user: function () { return userLabel || 'хэрэглэгч'; },
    lock: function (fn) { return fn(); },
    /** api: автоматаар олгосон баримтын дугаарыг тэмдэглэнэ */
    claim: function (grp, doc) {
      var m = String(doc || '').match(/^(.+)-(\d+)$/); if (!m) return;
      var info = cache.kv.info || {}, yr = String(info.start || '').slice(0, 4) || '0';
      claims[grp] = { grp: grp, pref: m[1], n: +m[2], digits: m[2].length, key: encId(m[1]) + '_' + yr };
    },
    /** api: шинээр олгосон харилцагчийн код (тоо) */
    claimCp: function (code) { if (/^\d+$/.test(String(code))) cpClaims.push(+code); },
    flush: function () {
      busy++;
      var p = chain.then(doFlush);
      chain = p.then(function () { }, function () { });
      return p.then(function (note) {
        busy--; if (!busy && pendingRemote) { pendingRemote = false; rebuild(); if (remoteCb) setTimeout(remoteCb, 0); }
        return note;
      }, function (e) { busy--; rebuild(); throw e; });
    },
    revert: function () { dirtyT = {}; dirtyK = {}; claims = {}; cpClaims = []; auditQ = []; rebuild(); },
    onRemote: function (cb) { remoteCb = cb; },
    count: function () { return Object.keys(persisted).length; },
    /** Хуучин бүтцийг шинэ рүү шилжүүлэх шаардлагатай эсэх */
    needsMigration: function () {
      return PER_ROW &&  Object.keys(persisted).some(function (p) {
        if (p.indexOf('tables/') === 0) return true;
        if (p.indexOf('journal/') === 0) return JSON.parse(persisted[p]).minDate === undefined;
        return false;
      });
    },
    /** Эзэмшигч: хуучин tables/* → rows/*, журналд minDate нэмэх, хуучин аудитыг шилжүүлэх */
    migrate: function () {
      var oldAudit = [];
      Object.keys(persisted).forEach(function (p) {
        if (p === 'tables/audit') { oldAudit = (JSON.parse(persisted[p]).rows || []); dirtyT.__a = 1; }
        else if (p.indexOf('tables/') === 0) dirtyT[p.slice(7)] = 1;
        else if (p.indexOf('journal/') === 0) dirtyT.journal = 1;
      });
      forceRaw = true;
      delete dirtyT.__a;
      var extra = persisted['tables/audit'] !== undefined;
      return S.flush().then(function (note) {
        if (!extra) return note;
        return Promise.all(oldAudit.map(function (a) { return db.addAudit ? db.addAudit(a, true) : null; }))
          .then(function () { return run([{ path: 'tables/audit', del: true }]); }).then(function () { return note; });
      });
    },
    /** Аудитын сүүлийн бичлэгүүд (шинээс нь) */
    auditQuery: function (limit) {
      var legacy = persisted['tables/audit'] ? (JSON.parse(persisted['tables/audit']).rows || []).slice().reverse() : [];
      if (!db.queryAudit) return Promise.resolve(legacy.slice(0, limit || 300));
      return db.queryAudit(limit || 300).then(function (rows) { return rows.concat(legacy).slice(0, limit || 300); });
    },
    addAudit: function (action, detail) {
      var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
      var a = { time: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()), user: S.user(), action: action, detail: String(detail || '').slice(0, 500) };
      return db.addAudit ? db.addAudit(a).catch(function () { }) : Promise.resolve();
    }
  };

  /** Эхний ачаалалт + бусад хэрэглэгчийн өөрчлөлтийг шууд хүлээн авах */
  S.ready = new Promise(function (resolve, reject) {
    var cols = ['rows', 'tables', 'kv', 'journal'], done = {}, settled = false;
    var timer = setTimeout(function () { if (!settled) { settled = true; reject({ code: 'timeout' }); } }, 15000);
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
        if (settled && changed) {
          if (!busy && !Object.keys(dirtyT).length && !Object.keys(dirtyK).length) { rebuild(); if (remoteCb) remoteCb(); }
          else pendingRemote = true;
        }
      }, function (e) { if (!settled) { settled = true; clearTimeout(timer); reject(e); } });
    });
  });
  return S;
}
if (typeof module !== 'undefined') module.exports = DbStore;