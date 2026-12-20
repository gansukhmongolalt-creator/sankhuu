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

  // ---------- 1. Нэвтрэх ----------
  function loginScreen() {
    screen('<div class="card" style="max-width:460px;margin:0 auto"><h1>Нэвтрэх</h1><p class="muted">Санхүүгийн бүртгэл — өгөгдөл таны Firebase-д хадгалагдана.</p>' +
      '<div id="fbErr" style="display:none;background:var(--err-bg);border:1px solid #f0c3bf;color:var(--err);border-radius:9px;padding:10px 12px;margin-bottom:12px;font-size:13.5px"></div>' +
      '<button class="btn" id="fbG" style="width:100%;justify-content:center;padding:11px"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> Google-ээр нэвтрэх</button>' +
      '<div class="row" style="margin:16px 0;color:var(--muted);font-size:12px"><span class="grow" style="border-top:1px solid var(--line)"></span>эсвэл имэйлээр<span class="grow" style="border-top:1px solid var(--line)"></span></div>' +
      '<div class="grid"><label class="f">Имэйл<input class="inp" id="fbE" type="email" autocomplete="email"></label><label class="f">Нууц үг<input class="inp" id="fbP" type="password" autocomplete="current-password"></label></div>' +
      '<div class="row mt"><button class="btn pri" id="fbIn">Нэвтрэх</button><button class="btn" id="fbUp">Бүртгүүлэх</button><span class="grow"></span><a class="small" href="javascript:void 0" id="fbReset">Нууц үг мартсан?</a></div>' +
      '<div id="fbRd" style="display:none" class="mt"><button class="btn" id="fbGR" style="width:100%;justify-content:center">↪ Google-ээр нэвтрэх (хуудас шилжих горимоор)</button></div>' +
      '<details class="mt small"><summary class="muted" style="cursor:pointer">🔧 Оношлох мэдээлэл</summary><div class="muted" style="line-height:1.7;margin-top:6px">Энэ сайтын домэйн: <b>' + esc(location.hostname) + '</b><br>Firebase authDomain: <b>' + esc((getConfig() || {}).authDomain || '') + '</b><br>Firebase projectId: <b>' + esc((getConfig() || {}).projectId || '') + '</b><br>Firebase Console → Authentication → Settings → <b>Authorized domains</b> жагсаалтад «' + esc(location.hostname) + '» байх ёстой.<br><a href="javascript:void 0" id="fbRst">Firebase тохиргоог дахин оруулах</a></div></details>' +
      '<p class="hint mt">Анх удаа бол Google-ээр эсвэл «Бүртгүүлэх» дарж эхэлнэ. Хамтран ажиллагчийг байгууллагын эзэмшигч имэйлээр урина.</p></div>');
    var err = function (e) {
      var box = $('#fbErr'); box.style.display = 'block';
      box.innerHTML = '⚠ ' + esc(authErr(e)) + (e && e.code ? '<div style="opacity:.7;font-size:12px;margin-top:4px">Код: ' + esc(e.code) + '</div>' : '');
      try { console.error('Firebase auth:', e); } catch (x) { }
    };
    var prov = function () { var p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
    $('#fbG').onclick = function () {
      var b = this; b.disabled = true; b.lastChild.textContent = ' Google цонх нээж байна…';
      $('#fbErr').style.display = 'none';
      FB.auth.signInWithPopup(prov()).catch(function (e) {
        b.disabled = false; b.lastChild.textContent = ' Google-ээр нэвтрэх';
        if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
        err(e);
        if (!e || e.code !== 'auth/unauthorized-domain' && e.code !== 'auth/operation-not-allowed' && e.code !== 'auth/configuration-not-found' && e.code !== 'auth/invalid-api-key') $('#fbRd').style.display = 'block';
      });
    };
    $('#fbGR').onclick = function () { FB.auth.signInWithRedirect(prov()).catch(err); };
    $('#fbRst').onclick = function () { localStorage.removeItem('fb-config'); if (window.FIREBASE_CONFIG) alert('config.js файлд тохиргоо бичигдсэн байна — GitHub дээр config.js-ийг засна уу.'); location.reload(); };
    $('#fbIn').onclick = function () { FB.auth.signInWithEmailAndPassword($('#fbE').value.trim(), $('#fbP').value).catch(err); };
    $('#fbUp').onclick = function () {
      FB.auth.createUserWithEmailAndPassword($('#fbE').value.trim(), $('#fbP').value).then(function (c) { try { c.user.sendEmailVerification(); } catch (e) { } }).catch(err);
    };
    $('#fbP').onkeydown = function (e) { if (e.key === 'Enter') $('#fbIn').click(); };
    $('#fbReset').onclick = function () { var e = $('#fbE').value.trim(); if (!e) return err({ message: 'Эхлээд имэйлээ бичнэ үү' }); FB.auth.sendPasswordResetEmail(e).then(function () { var bx = $('#fbErr'); bx.style.display = 'block'; bx.textContent = '✅ Нууц үг сэргээх холбоос ' + e + ' хаягт илгээгдлээ'; }).catch(err); };
  }

  // ---------- 2. Байгууллага сонгох / үүсгэх / урилгаар нэгдэх ----------
  function chooseOrg(u) {
    var db = FB.db, email = String(u.email || '').toLowerCase();
    return Promise.all([
      db.collection('orgs').where('memberUids', 'array-contains', u.uid).get(),
      email ? db.collection('orgs').where('invites', 'array-contains', email).get().catch(function () { return { docs: [] }; }) : Promise.resolve({ docs: [] })
    ]).then(function (res) {
      var mine = res[0].docs.map(function (d) { return { id: d.id, data: d.data() }; });
      var ids = {}; mine.forEach(function (o) { ids[o.id] = 1; });
      var invited = res[1].docs.filter(function (d) { return !ids[d.id]; }).map(function (d) { return { id: d.id, data: d.data() }; });
      var last = localStorage.getItem('fb-org-' + u.uid);
      var pick = /[?&]org=pick/.test(location.search);
      if (!pick && !invited.length) {
        var l = mine.filter(function (o) { return o.id === last; })[0];
        if (l) return l;
        if (mine.length === 1) return mine[0];
      }
      return new Promise(function (resolve) { orgScreen(u, mine, invited, resolve); });
    });
  }
  function orgScreen(u, mine, invited, done) {
    var owners = (window.OWNER_EMAILS || []).map(function (e) { return String(e).toLowerCase(); });
    var canCreate = !owners.length || owners.indexOf(String(u.email || '').toLowerCase()) >= 0;
    var verified = u.emailVerified || (u.providerData || []).some(function (p) { return p.providerId === 'google.com'; });
    screen('<div class="card"><h1>Байгууллага</h1><p class="muted">Нэг данснаас олон байгууллагын бүртгэл хөтөлж болно.</p>' +
      (invited.length ? '<div class="sec-t mt">📩 Танд ирсэн урилга</div>' + invited.map(function (o) {
        return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)"><span class="grow"><b>' + esc(o.data.name) + '</b></span>' + (verified ? '<button class="btn pri" data-join="' + esc(o.id) + '">Нэгдэх</button>' : '<span class="small" style="color:var(--warn)">Имэйлээ баталгаажуулсны дараа нэгдэнэ</span> <button class="btn sm" id="fbVer">Баталгаажуулах имэйл илгээх</button>') + '</div>';
      }).join('') : '') +
      (mine.length ? '<div class="sec-t mt">Миний байгууллагууд</div>' + mine.map(function (o) { return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)"><span class="grow"><b>' + esc(o.data.name) + '</b> <span class="small muted">' + (o.data.owner === u.uid ? 'эзэмшигч' : 'гишүүн') + ' · ' + (o.data.memberUids || []).length + ' хүн</span></span><button class="btn" data-open="' + esc(o.id) + '">Нээх →</button></div>'; }).join('') : '') +
      (canCreate ? '<div class="sec-t mt">＋ Шинэ байгууллага</div><div class="row"><input class="inp grow" id="fbOrgN" placeholder="Байгууллагын нэр (жишээ: Цариурт ойл ХХК)"><button class="btn pri" id="fbOrgC">Үүсгэх</button></div>'
        : (!mine.length && !invited.length ? '<div style="background:var(--warn-bg);border:1px solid #f0d9a6;border-radius:10px;padding:14px;margin-top:10px"><b>🔒 Танд хандах эрх алга байна</b><p class="small" style="margin:6px 0 0">Та <b>' + esc(u.email || '') + '</b> хаягаар нэвтэрлээ. Байгууллагын эзэмшигч таныг энэ Gmail хаягаар урьсны дараа энд «Нэгдэх» товч гарна. Урьсны дараа энэ хуудсыг дахин ачаална уу.</p><div class="row mt"><button class="btn" onclick="location.reload()">↻ Дахин шалгах</button><button class="btn" id="fbOut2">Өөр данснаас нэвтрэх</button></div></div>' : '')) +
      '<div id="fbOrgErr" class="hint e mt"></div></div>');
    if ($('#fbOut2')) $('#fbOut2').onclick = function () { FB.auth.signOut().then(function () { location.reload(); }); };
    var err = function (e) { $('#fbOrgErr').textContent = fsErr(e); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (b) { b.onclick = function () { done(mine.filter(function (o) { return o.id === b.dataset.open; })[0]); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-join]'), function (b) {
      b.onclick = function () {
        var id = b.dataset.join, ref = FB.db.collection('orgs').doc(id), upd = { memberUids: firebase.firestore.FieldValue.arrayUnion(u.uid) };
        var em = String(u.email || '').toLowerCase();
        upd['members.' + u.uid] = { email: em, name: u.displayName || u.email || '', role: ((invited.filter(function (o) { return o.id === id; })[0] || {}).data.inviteRoles || {})[em] || 'editor' };
        ref.update(upd).then(function () { return ref.get(); }).then(function (d) { done({ id: d.id, data: d.data() }); }).catch(err);
      };
    });
    if ($('#fbVer')) $('#fbVer').onclick = function () { u.sendEmailVerification().then(function () { $('#fbOrgErr').textContent = '✅ Баталгаажуулах холбоос илгээгдлээ. Дарсны дараа энэ хуудсыг дахин ачаална уу.'; }).catch(err); };
    if ($('#fbOrgC')) $('#fbOrgC').onclick = function () {
      var name = $('#fbOrgN').value.trim(); if (!name) return err({ message: 'Нэр оруулна уу' });
      var data = { name: name, owner: u.uid, memberUids: [u.uid], members: {}, invites: [], inviteRoles: {}, created: firebase.firestore.FieldValue.serverTimestamp() };
      data.members[u.uid] = { email: String(u.email || '').toLowerCase(), name: u.displayName || u.email || '', role: 'owner' };
      FB.db.collection('orgs').add(data).then(function (ref) { return ref.get(); }).then(function (d) { done({ id: d.id, data: d.data() }); }).catch(err);
    };
  }

  // ---------- 3. Эхлүүлэх ----------
  function start(u, org) {
    localStorage.setItem('fb-org-' + u.uid, org.id);
    if (/[?&]org=pick/.test(location.search)) history.replaceState(null, '', location.pathname);
    FB.org = org; FB.orgData = org.data;
    window.ME_NAME = u.displayName || u.email || '';
    FB.db.collection('orgs').doc(org.id).onSnapshot(function (d) {
      if (!d.exists) return; FB.orgData = d.data();
      if ((FB.orgData.memberUids || []).indexOf(u.uid) < 0) { alertRemoved(); return; }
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
  function alertRemoved() { var v = $('#view'); if (v) v.innerHTML = '<div class="welcome"><div class="card"><h1>Хандах эрх хасагдсан</h1><p>Таныг энэ байгууллагаас хассан байна.</p><button class="btn pri" onclick="location.search=\'?org=pick\'">Өөр байгууллага сонгох</button></div></div>'; }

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
    if (!READ_ONLY[action] && FB.canWrite && !FB.canWrite()) return Promise.resolve(JSON.stringify({ ok: false, error: '👁 Танд зөвхөн харах эрх бий. Засах эрхийг байгууллагын эзэмшигч өгнө.' }));
    if (OWNER_ONLY[action] && !FB.isOwner()) return Promise.resolve(JSON.stringify({ ok: false, error: '👑 «' + OWNER_ONLY[action] + '» үйлдлийг зөвхөн байгууллагын эзэмшигч хийнэ.' }));
    if (action === 'saveInfo' && !FB.isOwner()) {
      var cur = ((STORE.getKV('info') || {}).lockDate) || '';
      if (((payload.info || {}).lockDate || '') !== cur) return Promise.resolve(JSON.stringify({ ok: false, error: '👑 Хаасан огноог (🔒) зөвхөн байгууллагын эзэмшигч өөрчилнө.' }));
    }
    if (action === 'audit') return STORE.auditQuery(300).then(function (rows) { return JSON.stringify({ ok: true, data: { rows: rows } }); }, function (e) { return JSON.stringify({ ok: false, error: fsErr(e) }); });
    try { res = A.handle(action, payload); }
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
  FB.canWrite = function () { return FB.role() !== 'viewer'; };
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
  FB.switchOrg = function () { location.search = '?org=pick'; };
  FB.signOut = function () { return FB.auth.signOut().then(function () { location.href = location.pathname; }); };
  FB.errText = fsErr;

  window.BackendReady = new Promise(function (resolve, reject) {
    var cfg = getConfig();
    if (!cfg) { setTimeout(setupScreen, 0); return; }
    if (!window.firebase || !firebase.initializeApp) { reject(new Error('Firebase сан ачаалагдсангүй (vendor/ хавтас бүрэн байршсан эсэхийг шалгана уу)')); return; }
    try { firebase.initializeApp(cfg); } catch (e) { reject(new Error('Firebase тохиргоо буруу: ' + e.message + ' — config.js-ийг шалгана уу')); return; }
    FB.auth = firebase.auth(); FB.db = firebase.firestore();
    try { FB.db.enablePersistence({ synchronizeTabs: true }).catch(function () { }); } catch (e) { }
    FB.auth.getRedirectResult().catch(function (e) { setTimeout(function () { var x = $('#fbErr'); if (x) { x.style.display = 'block'; x.textContent = '⚠ ' + authErr(e); } }, 400); });
    FB.auth.onAuthStateChanged(function (u) {
      if (FB.started) { if (!u || u.uid !== FB.user.uid) location.reload(); return; }
      if (!u) { setTimeout(loginScreen, 0); return; }
      FB.user = u;
      screen('<div class="card"><p class="muted">Ачаалж байна…</p></div>');
      chooseOrg(u).then(function (org) { FB.started = true; return start(u, org); }).then(resolve, function (e) {
        window.LOAD_ERROR = e && e.message ? (e.code ? fsErr(e) : e.message) : String(e); reject(new Error(window.LOAD_ERROR));
      });
    });
  });
  window.FB_resetConfig = function () { localStorage.removeItem('fb-config'); location.reload(); };
})();
