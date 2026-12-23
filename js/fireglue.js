/* ============================================================
 *  Firebase хувилбар: GitHub Pages дээр байрлах, өгөгдөл Firestore-д
 *  Нэвтрэлт: Google эсвэл имэйл/нууц үг. Нэг данс — олон байгууллага,
 *  байгууллага бүрт гишүүд (урилгаар).
 * ============================================================ */
(function () {
  'use strict';
  window.APP_ENV = 'firebase';
  var A = null, STORE = null, FB = { orgData: null };
  window.FB = FB;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s) { return document.querySelector(s); }
  window.SaveFile = function (filename, text, type) {
    return new Promise(function (res, rej) {
      try {
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain;charset=utf-8' })); a.download = filename;
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); res();
      } catch (e) { rej(e); }
    });
  };
  function screen(html) {
    var v = $('#view'); if (v) v.innerHTML = '<div class="welcome">' + html + '</div>';
    var o = $('#orgName'); if (o) o.textContent = 'Санхүүгийн бүртгэл';
    var s = $('#orgSub'); if (s) s.textContent = '';
    var c = $('#chips'); if (c) c.innerHTML = FB.user ? '<span class="chip gray">👤 ' + esc(FB.user.email || '') + '</span><a class="chip link gray" id="fbOut">Гарах</a>' : '';
    var nav = $('#nav'); if (nav && !A) nav.innerHTML = '';
    var out = $('#fbOut'); if (out) out.onclick = function () { FB.auth.signOut().then(function () { location.reload(); }); };
  }
  function authErr(e) {
    var c = e && e.code || '';
    var m = {
      'auth/invalid-credential': 'Имэйл эсвэл нууц үг буруу', 'auth/wrong-password': 'Нууц үг буруу', 'auth/user-not-found': 'Ийм имэйлтэй хэрэглэгч алга — «Бүртгүүлэх» дарна уу',
      'auth/email-already-in-use': 'Энэ имэйлээр бүртгэл аль хэдийн бий — «Нэвтрэх» дарна уу', 'auth/weak-password': 'Нууц үг хамгийн багадаа 6 тэмдэгт', 'auth/invalid-email': 'Имэйл хаяг буруу',
      'auth/popup-closed-by-user': 'Нэвтрэх цонхыг хаасан', 'auth/popup-blocked': 'Хөтөч popup цонхыг хаасан — зөвшөөрнө үү', 'auth/too-many-requests': 'Хэт олон оролдлого — түр хүлээгээд дахин оролдоно уу',
      'auth/unauthorized-domain': 'Энэ домэйн Firebase-д бүртгэгдээгүй: Firebase Console → Authentication → Settings → Authorized domains хэсэгт «' + location.hostname + '»-г нэмнэ үү',
      'auth/operation-not-allowed': 'Энэ нэвтрэх арга Firebase-д идэвхжээгүй: Authentication → Sign-in method хэсэгт асаана уу',
      'auth/configuration-not-found': 'Firebase Authentication идэвхжээгүй: Console → Authentication → Get started дарна уу',
      'auth/invalid-api-key': 'Firebase apiKey буруу — config.js эсвэл буулгасан тохиргоогоо шалгана уу',
      'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Firebase apiKey буруу — config.js эсвэл буулгасан тохиргоогоо шалгана уу',
      'auth/network-request-failed': 'Сүлжээний алдаа — интернэт эсвэл хөтөчийн нэмэлт (adblock) Google-ийг хааж байж магадгүй',
      'auth/internal-error': 'Firebase дотоод алдаа — Authentication → Sign-in method дээр Google идэвхтэй, Support email сонгосон эсэхийг шалгана уу',
      'auth/web-storage-unsupported': 'Хөтөчийн cookie/хадгалалт хаалттай байна — Chrome-ийн тохиргоонд энэ сайтад зөвшөөрнө үү'
    }[c];
    return m || (e && e.message) || String(e);
  }
  function fsErr(e) {
    var c = e && e.code || '';
    if (c === 'permission-denied') return 'Эрх байхгүй (Firestore аюулгүйн дүрэм эсвэл та энэ байгууллагын гишүүн биш).';
    if (c === 'resource-exhausted') return 'Firebase-ийн үнэгүй өдрийн хязгаар дууссан. Маргааш сэргэнэ (эсвэл Blaze багц).';
    if (c === 'unavailable') return 'Firebase-тэй холбогдож чадсангүй — интернэтээ шалгана уу.';
    if (c === 'failed-precondition') return 'Firestore мэдээллийн сан үүсгээгүй байж магадгүй: Console → Firestore Database → Create database.';
    return (e && e.message) || String(e);
  }

  // ---------- 0. Firebase тохиргоо ----------
  var KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];
  function getConfig() {
    if (window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey) return window.FIREBASE_CONFIG;
    try { var s = localStorage.getItem('fb-config'); if (s) return JSON.parse(s); } catch (e) { }
    return null;
  }
  function parseConfig(txt) {
    var o = {}, re = /(\w+)\s*["']?\s*:\s*["']([^"']+)["']/g, m;
    while ((m = re.exec(txt))) if (KEYS.indexOf(m[1]) >= 0) o[m[1]] = m[2];
    if (!o.apiKey || !o.projectId || !o.appId) throw new Error('apiKey, projectId, appId олдсонгүй — Firebase Console-оос firebaseConfig-ийг бүтнээр нь хуулна уу');
    if (!o.authDomain) o.authDomain = o.projectId + '.firebaseapp.com';
    return o;
  }
  function configText(o) { return 'window.FIREBASE_CONFIG = ' + JSON.stringify(o, null, 2) + ';\n\n// Байгууллага үүсгэх эрхтэй Gmail (firestore.rules доторх ownerEmails()-тэй ижил)\nwindow.OWNER_EMAILS = ' + JSON.stringify(window.OWNER_EMAILS || []) + ';\n'; }
  function setupScreen() {
    screen('<div class="card"><h1>⚙ Firebase тохиргоо</h1><p class="muted">Энэ программ таны өөрийн Firebase төсөл дээр ажиллана (үнэгүй Spark багц). Нэг удаа тохируулна.</p>' +
      '<ol class="small" style="line-height:1.9;padding-left:18px"><li><a href="https://console.firebase.google.com" target="_blank" rel="noopener">console.firebase.google.com</a> → <b>Create a project</b></li><li>Project overview → <b>&lt;/&gt; Web</b> апп нэмэх → гарсан <b>firebaseConfig</b>-ийг хуулна</li><li>Доорх нүдэнд буулгаад «Хадгалах» дарна</li></ol>' +
      '<textarea class="inp" id="fbCfg" rows="9" placeholder="const firebaseConfig = {\n  apiKey: &quot;...&quot;,\n  authDomain: &quot;...&quot;,\n  projectId: &quot;...&quot;,\n  ...\n};"></textarea><div id="fbCfgErr" class="hint e"></div>' +
      '<div class="row mt"><button class="btn pri" id="fbCfgOk">Хадгалах</button></div>' +
      '<div id="fbCfgOut" class="mt"></div></div>');
    $('#fbCfgOk').onclick = function () {
      try {
        var o = parseConfig($('#fbCfg').value);
        localStorage.setItem('fb-config', JSON.stringify(o));
        $('#fbCfgOut').innerHTML = '<div class="chip ok">✅ Хадгаллаа (энэ хөтөчид)</div><p class="small mt">Бусад хүн, төхөөрөмжид дахин асуухгүй болгохын тулд GitHub дээрх <b>config.js</b> файлыг доорх текстээр солино уу:</p><textarea class="inp" rows="9" readonly>' + esc(configText(o)) + '</textarea><div class="row mt"><button class="btn" id="fbCp">📋 Хуулах</button><button class="btn pri" id="fbGo">Үргэлжлүүлэх →</button></div>';
        $('#fbCp').onclick = function () { navigator.clipboard && navigator.clipboard.writeText(configText(o)); this.textContent = '✅ Хуулагдлаа'; };
        $('#fbGo').onclick = function () { location.reload(); };
      } catch (e) { $('#fbCfgErr').textContent = e.message; }
    };
  }

  // ---------- 1-2. Нэвтрэх, байгууллага сонгох → saas.js (нүүр хуудас, самбар) ----------
  FB.authErrText = authErr;
  /** ?org=<id> — байгууллага нээх: гишүүн эсэх, эзэмшигчийн эрхийн хугацааг шалгана */
  function openOrg(u, id) {
    return FB.db.collection('orgs').doc(id).get().then(function (d) {
      if (!d.exists || (d.data().memberUids || []).indexOf(u.uid) < 0) {
        try { sessionStorage.setItem('sa-flash', 'Энэ байгууллагад хандах эрх алга эсвэл устгагдсан байна'); } catch (e) { }
        location.href = location.pathname; return new Promise(function () { });
      }
      var org = { id: d.id, data: d.data() };
      return FB.db.collection('subs').doc(org.data.owner).get().then(function (s) { FB.ownerSub = s.exists ? s.data() : null; }, function () { FB.ownerSub = null; })
        .then(function () { return org; });
    });
  }
  FB.subState = function () { return window.SAAS ? SAAS.subState(FB.ownerSub) : { ok: true }; };
  FB.subOk = function () { return FB.subState().ok; };

  // ---------- 3. Эхлүүлэх ----------
  function start(u, org) {
    localStorage.setItem('fb-org-' + u.uid, org.id);
    FB.org = org;
    // Дээд мөрийн «байгууллага солих» жагсаалт
    FB.db.collection('orgs').where('memberUids', 'array-contains', u.uid).get().then(function (q) {
      FB.myOrgs = q.docs.map(function (d) { var x = d.data(); return { id: d.id, name: x.name || '', regNo: x.regNo || '' }; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'mn'); });
      if (window.onStoreStatus) window.onStoreStatus();
    }, function () { }); FB.orgData = org.data;
    window.ME_NAME = u.displayName || u.email || '';
    FB.db.collection('orgs').doc(org.id).onSnapshot(function (d) {
      if (!d.exists) return; FB.orgData = d.data();
      if ((FB.orgData.memberUids || []).indexOf(u.uid) < 0) { alertRemoved(); return; }
      if (FB.orgData.owner) FB.db.collection('subs').doc(FB.orgData.owner).get().then(function (s) { FB.ownerSub = s.exists ? s.data() : null; if (window.onStoreStatus) window.onStoreStatus(); }, function () { });
      if (window.onStoreStatus) window.onStoreStatus();
    }, function () { });
    window.resolveNames = function (ids) {
      var m = (FB.orgData && FB.orgData.members) || {}, byMail = {}, o = {};
      Object.keys(m).forEach(function (k) { if (m[k].email) byMail[m[k].email] = m[k]; });
      ids.forEach(function (id) { var x = m[id] || byMail[id]; o[id] = { name: x ? ((x.name && x.name !== x.email ? x.name + ' · ' : '') + (x.email || '')) : id }; });
      return Promise.resolve(o);
    };
    var P = 'orgs/' + org.id + '/';
    // Firestore массив доторх массивыг хадгалдаггүй тул document бүрийг JSON текстээр (j талбар) хадгална
    var decode = function (raw) { if (raw && typeof raw.j === 'string') { try { return JSON.parse(raw.j); } catch (e) { return {}; } } return raw; };
    var wrapDoc = function (d) { return { id: d.id, metadata: d.metadata, data: function () { return decode(d.data()); } }; };
    var email = String(u.email || '').toLowerCase();
    var enc = function (v, top) { var o = { j: JSON.stringify(v) }; if (top) Object.keys(top).forEach(function (k) { o[k] = top[k]; }); return o; };
    var adapter = {
      doc: function (p) { var ref = FB.db.doc(P + p); return { set: function (v, top) { return ref.set(enc(v, top)); }, delete: function () { return ref.delete(); } }; },
      // Олон бичилтийг багцаар (400-аар) — хурдан бөгөөд багц бүр бүхэлдээ бичигдэнэ
      commit: function (list) {
        var chunks = []; for (var i = 0; i < list.length; i += 400) chunks.push(list.slice(i, i + 400));
        return chunks.reduce(function (pr, ch) {
          return pr.then(function () { var b = FB.db.batch(); ch.forEach(function (op) { var ref = FB.db.doc(P + op.path); if (op.del) b.delete(ref); else b.set(ref, enc(op.data, op.top)); }); return b.commit(); });
        }, Promise.resolve());
      },
      // Баримтын дугаарын тоолуур: транзакцаар count ширхэг дугаар нөөцөлж эхнийхийг буцаана
      reserve: function (key, count, minStart) {
        var ref = FB.db.doc(P + 'counters/' + key);
        return FB.db.runTransaction(function (tx) {
          return tx.get(ref).then(function (d) {
            var cur = d.exists ? (+d.data().n || 0) : 0, first = Math.max(cur + 1, minStart);
            tx.set(ref, { n: first + count - 1 });
            return first;
          });
        });
      },
      // Аудит: зөвхөн нэмэгдэнэ (дүрмээр засах, устгахыг хориглосон), хэн гэдгийг сервер шалгана
      addAudit: function (a, old) {
        var o = { j: JSON.stringify(a), by: email, at: firebase.firestore.FieldValue.serverTimestamp() };
        if (old) o.legacy = true;
        return FB.db.collection(P + 'audit').add(o);
      },
      queryAudit: function (n) {
        return FB.db.collection(P + 'audit').orderBy('at', 'desc').limit(n).get().then(function (q) {
          return q.docs.map(function (d) { return decode(d.data()); });
        });
      },
      collection: function (c) {
        var col = FB.db.collection(P + c);
        return { onSnapshot: function (n, e) { return col.onSnapshot({ includeMetadataChanges: true }, function (snap) {
          n({ metadata: snap.metadata, docChanges: function () { return snap.docChanges().map(function (ch) { return { type: ch.type, doc: wrapDoc(ch.doc) }; }); } });
        }, e); } };
      }
    };
    STORE = DbStore(adapter, email || u.uid);
    FB.store = STORE;
    return STORE.ready.then(function () {
      A = makeApi(STORE, SEED, Engine);
      window.STORAGE_MODE = 'firebase';
      if (FB.isOwner()) {
        // Хуучин бүтцийг шинэ рүү (мөр тус бүр, хаалтын огноо) нэг удаа шилжүүлнэ
        if (STORE.needsMigration()) STORE.migrate().then(function () { toastMsg('✓ Өгөгдлийн бүтцийг шинэчиллээ (олон хүн зэрэг ажиллахад аюулгүй)'); }, function (e) { toastMsg('⚠ Бүтэц шинэчлэхэд алдаа: ' + fsErr(e)); });
        syncLock();
      }
      var rt; STORE.onRemote(function () { clearTimeout(rt); rt = setTimeout(function () { if (window.onRemoteData) window.onRemoteData(); }, 400); });
    }, function (e) {
      throw new Error(e && e.code === 'timeout' ? 'Firestore-оос өгөгдөл ирсэнгүй (12 сек). Интернэт эсвэл Firestore мэдээллийн сан үүссэн эсэхийг шалгана уу.' : fsErr(e));
    });
  }
  function alertRemoved() { var v = $('#view'); if (v) v.innerHTML = '<div class="welcome"><div class="card"><h1>Хандах эрх хасагдсан</h1><p>Таныг энэ байгууллагаас хассан байна.</p><button class="btn pri" onclick="location.href=location.pathname">🏢 Байгууллагууд руу</button></div></div>'; }

  function toastMsg(m) { setTimeout(function () { var t = document.getElementById('toast'); if (t) { var d = document.createElement('div'); d.textContent = m; t.appendChild(d); setTimeout(function () { d.remove(); }, 7000); } }, 0); }
  /** Хаасан огноо: эзэмшигчийн тохируулсныг байгууллагын баримтад давхар хадгална (дүрэм үүгээр шалгана) */
  function syncLock() {
    if (!FB.isOwner() || !STORE) return Promise.resolve();
    var lk = ((STORE.getKV('info') || {}).lockDate) || '';
    if ((FB.orgData.lockDate || '') === lk) return Promise.resolve();
    return orgRef().update({ lockDate: lk }).catch(function () { });
  }
  var READ_ONLY = { load: 1, audit: 1, team: 1, exportAll: 1 };
  // Зөвхөн эзэмшигч хийх эрсдэлтэй үйлдлүүд
  var OWNER_ONLY = { yearClose: 'Он хаах', clearJournal: 'Журнал бүгдийг устгах', clearAll: 'Бүх өгөгдлийг арилгах', importAll: 'Нөөцөөс сэргээх',
    resetAccounts: 'Дансны төлөвлөгөөг анхдагч болгох', resetTemplates: 'Загварыг анхдагч болгох', resetCpTypes: 'Харилцагчийн төрлийг анхдагч болгох', clearOpening: 'Эхний үлдэгдлийг арилгах', setup: 'Анхны тохиргоо' };
  FB.ownerOnly = OWNER_ONLY;
  function patchDocs(res, ren) {
    if (!res || !ren || !Object.keys(ren).length) return;
    if (res.grp && ren[res.grp]) res.doc = ren[res.grp];
    ['rows', 'journal'].forEach(function (k) { (Array.isArray(res[k]) ? res[k] : []).forEach(function (r) { if (r && ren[r.grp]) r.doc = ren[r.grp]; }); });
    if (res.docTypes && STORE) res.docTypes = STORE.get('docTypes');
  }
  window.Backend = function (action, payloadJson) {
    var res, payload = JSON.parse(payloadJson || '{}');
    if (!READ_ONLY[action] && !FB.subOk()) { var ss = FB.subState(); return Promise.resolve(JSON.stringify({ ok: false, error: ss.suspended ? '⛔ Байгууллагын эзэмшигчийн эрх түр хаагдсан тул зөвхөн харах горимд байна.' : '⛔ Байгууллагын эзэмшигчийн эрхийн хугацаа дууссан тул зөвхөн харах горимд байна. Эзэмшигч «💳 Эрх сунгах» хэсгээс сунгана.' })); }
    if (!READ_ONLY[action] && FB.canWrite && !FB.canWrite()) return Promise.resolve(JSON.stringify({ ok: false, error: '👁 Танд зөвхөн харах эрх бий. Засах эрхийг байгууллагын эзэмшигч өгнө.' }));
    if (OWNER_ONLY[action] && !FB.isOwner()) return Promise.resolve(JSON.stringify({ ok: false, error: '👑 «' + OWNER_ONLY[action] + '» үйлдлийг зөвхөн байгууллагын эзэмшигч хийнэ.' }));
    if (action === 'saveInfo' && !FB.isOwner()) {
      var cur = ((STORE.getKV('info') || {}).lockDate) || '';
      if (((payload.info || {}).lockDate || '') !== cur) return Promise.resolve(JSON.stringify({ ok: false, error: '👑 Хаасан огноог (🔒) зөвхөн байгууллагын эзэмшигч өөрчилнө.' }));
    }
    if (action === 'audit') return STORE.auditQuery(300).then(function (rows) { return JSON.stringify({ ok: true, data: { rows: rows } }); }, function (e) { return JSON.stringify({ ok: false, error: fsErr(e) }); });
    try {
      res = A.handle(action, payload);
      // Шинэ байгууллага: үүсгэхдээ оруулсан нэр, регистрийг ерөнхий мэдээлэлд бөглөнө
      if (action === 'setup' && !payload.demo && FB.orgData) {
        var inf = STORE.getKV('info') || {}, od = FB.orgData, pt = {};
        if (!inf.name) pt.name = od.name || ''; if (!inf.reg && od.regNo) pt.reg = od.regNo; if (od.entityType && (!inf.form || inf.form === 'ХХК')) pt.form = od.entityType; if (!inf.activity && od.sector) pt.activity = od.sector;
        if (Object.keys(pt).length) { A.handle('saveInfo', { info: Object.assign({}, inf, pt) }); res = A.handle('load', {}); }
      }
    }
    catch (e) { STORE.revert(); return Promise.resolve(JSON.stringify({ ok: false, error: String(e && e.message || e) })); }
    var slow = new Promise(function (r) { setTimeout(function () { r('slow'); }, 12000); });
    return Promise.race([STORE.flush(), slow]).then(function (x) {
      if (x === 'slow') toastMsg('⏳ Сүлжээ удаан — өгөгдөл төхөөрөмжид хадгалагдсан, холбогдмогц Firebase руу илгээгдэнэ');
      else if (x) {
        patchDocs(res, x.renumbered);
        if (res && Object.keys(x.cpRenamed || {}).length) { if (res.cp && x.cpRenamed[res.cp.code]) res.cp.code = x.cpRenamed[res.cp.code]; if (res.list) res.list = STORE.get('counterparties'); }
        var rn = Object.keys(x.renumbered || {}).map(function (g) { return x.renumbered[g]; });
        if (rn.length === 1) toastMsg('ℹ Өөр хэрэглэгч ижил дугаар авсан тул баримтын дугаар ' + rn[0] + ' боллоо');
        else if (rn.length > 1) toastMsg('ℹ Өөр хэрэглэгчтэй давхцахгүйн тулд ' + rn.length + ' баримтын дугаарыг шинэчиллээ');
        if (x.warn) toastMsg('⚠ ' + x.warn);
        var cr = Object.keys(x.cpRenamed || {});
        if (cr.length) { toastMsg('ℹ Өөр хэрэглэгч ижил кодтой харилцагч нэмсэн тул шинэ харилцагчийн код ' + cr.map(function (k) { return k + ' → ' + x.cpRenamed[k]; }).join(', ') + ' боллоо'); if (window.onRemoteData) setTimeout(window.onRemoteData, 300); }
      }
      if (FB.isOwner()) syncLock();
      return JSON.stringify({ ok: true, data: res });
    }, function (e) { return JSON.stringify({ ok: false, error: 'Хадгалж чадсангүй: ' + fsErr(e) }); });
  };

  // ---------- Багийн удирдлага (Тохиргоо → Өгөгдөл) ----------
  var orgRef = function () { return FB.db.collection('orgs').doc(FB.org.id); };
  FB.isOwner = function () { return FB.orgData && FB.user && FB.orgData.owner === FB.user.uid; };
  FB.role = function () { if (!FB.orgData || !FB.user) return 'viewer'; if (FB.orgData.owner === FB.user.uid) return 'owner'; var m = (FB.orgData.members || {})[FB.user.uid] || {}; return m.role === 'viewer' ? 'viewer' : m.role === 'member' ? 'editor' : (m.role || 'viewer'); };
  FB.canWrite = function () { return FB.role() !== 'viewer' && FB.subOk(); };
  FB.ROLE_NAMES = { owner: '👑 Эзэмшигч', editor: '✏ Засах', viewer: '👁 Зөвхөн харах' };
  FB.invite = function (email, role) {
    email = String(email || '').trim().toLowerCase(); role = role === 'viewer' ? 'viewer' : 'editor';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Promise.reject(new Error('Имэйл хаяг буруу'));
    var already = (FB.orgData.memberUids || []).some(function (u) { return ((FB.orgData.members || {})[u] || {}).email === email; });
    if (already) return Promise.reject(new Error('Энэ хүн аль хэдийн гишүүн байна'));
    var ir = Object.assign({}, FB.orgData.inviteRoles || {}); ir[email] = role;
    return orgRef().update({ invites: firebase.firestore.FieldValue.arrayUnion(email), inviteRoles: ir }).then(function () { teamLog('Gmail-ээр эрх өгөв', email + ' · ' + FB.ROLE_NAMES[role]); });
  };
  function teamLog(a, d) { if (STORE && STORE.addAudit) STORE.addAudit(a, d); }
  function memMail(uid) { var m = (FB.orgData.members || {})[uid] || {}; return m.email || uid; }
  FB.uninvite = function (email) { var ir = Object.assign({}, FB.orgData.inviteRoles || {}); delete ir[email]; return orgRef().update({ invites: firebase.firestore.FieldValue.arrayRemove(email), inviteRoles: ir }).then(function () { teamLog('Урилга цуцлав', email); }); };
  FB.setRole = function (uid, role) { var m = Object.assign({}, (FB.orgData.members || {})[uid] || {}); m.role = role === 'viewer' ? 'viewer' : 'editor'; var u = {}; u['members.' + uid] = m; return orgRef().update(u).then(function () { teamLog('Эрх өөрчлөв', memMail(uid) + ' → ' + FB.ROLE_NAMES[m.role]); }); };
  FB.removeMember = function (uid) { var u = { memberUids: firebase.firestore.FieldValue.arrayRemove(uid) }; u['members.' + uid] = firebase.firestore.FieldValue.delete(); var em = ((FB.orgData.members || {})[uid] || {}).email; if (em) u.invites = firebase.firestore.FieldValue.arrayRemove(em); return orgRef().update(u).then(function () { teamLog('Гишүүн хасав', em || uid); }); };
  FB.rename = function (name) { return orgRef().update({ name: String(name).trim() }).then(function () { teamLog('Байгууллагын нэр солив', name); }); };
  FB.switchOrg = function () { location.href = location.pathname; };
  FB.signOut = function () { return FB.auth.signOut().then(function () { location.href = location.pathname; }); };
  FB.errText = fsErr;

  window.BackendReady = new Promise(function (resolve, reject) {
    var cfg = getConfig();
    if (!cfg) { setTimeout(setupScreen, 0); return; }
    if (!window.firebase || !firebase.initializeApp) { reject(new Error('Firebase сан ачаалагдсангүй (vendor/ хавтас бүрэн байршсан эсэхийг шалгана уу)')); return; }
    try { firebase.initializeApp(cfg); } catch (e) { reject(new Error('Firebase тохиргоо буруу: ' + e.message + ' — config.js-ийг шалгана уу')); return; }
    FB.auth = firebase.auth(); FB.db = firebase.firestore();
    try { FB.db.enablePersistence({ synchronizeTabs: true }).catch(function () { }); } catch (e) { }
    FB.auth.getRedirectResult().catch(function (e) { setTimeout(function () { if (window.SAAS) { SAAS.toast('⚠ Google нэвтрэлт: ' + authErr(e), 'e'); SAAS.authModal('login'); } }, 600); });
    FB.auth.onAuthStateChanged(function (u) {
      if (FB.started || FB.portal) { if (!u || u.uid !== (FB.user && FB.user.uid)) location.href = location.pathname; return; }
      if (!u) { SAAS.loadConfig().then(function () { SAAS.landing(); }); return; }
      FB.user = u;
      SAAS.page('<div style="display:grid;place-items:center;height:100%;color:var(--muted)">Ачаалж байна…</div>');
      var m = location.search.match(/[?&]org=([^&#]+)/);
      SAAS.boot(u).then(function () {
        if (!m || m[1] === 'pick') {
          if (m) history.replaceState(null, '', location.pathname + location.hash);
          FB.portal = true;
          var fl = ''; try { fl = sessionStorage.getItem('sa-flash') || ''; sessionStorage.removeItem('sa-flash'); } catch (e) { }
          if (fl) setTimeout(function () { SAAS.toast('⚠ ' + fl, 'e'); }, 300);
          return SAAS.startPortal();
        }
        return openOrg(u, decodeURIComponent(m[1])).then(function (org) { SAAS.hide(); FB.started = true; return start(u, org); }).then(resolve);
      }).catch(function (e) {
        window.LOAD_ERROR = e && e.message ? (e.code ? fsErr(e) : e.message) : String(e);
        if (FB.started) { reject(new Error(window.LOAD_ERROR)); return; }
        SAAS.page(SAAS.topBar('<button class="btn" onclick="firebase.auth().signOut().then(function(){location.href=location.pathname})">Гарах</button>') + '<div class="sa-wrap" style="padding:30px 20px"><div class="sa-banner err"><div class="grow"><b>Ачаалж чадсангүй</b>' + SAAS.esc(window.LOAD_ERROR) + '</div><button class="btn" onclick="location.reload()">↻ Дахин</button></div></div>');
      });
    });
  });
  window.FB_resetConfig = function () { localStorage.removeItem('fb-config'); location.reload(); };
})();
