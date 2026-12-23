/* ============================================================
 *  SaaS: Төлбөр (дансаар шилжүүлэх → админ батална) ба Админ самбар
 *    Хяналтын админ: төлбөр батлах/татгалзах, хэрэглэгчийн эрх сунгах/хаах
 *    Супер админ: + тойм, багц ба үнэ, тохиргоо (данс, туршилт, админ), мэдэгдэл, аудит
 * ============================================================ */
(function () {
  'use strict';
  var SA = window.SAAS, esc = SA.esc, mnt = SA.mnt, tsMs = SA.tsMs, dstr = SA.dstr, dtstr = SA.dtstr;
  var DAY = 86400000;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function db() { return window.FB.db; }
  function FV() { return firebase.firestore.FieldValue; }
  function myEmail() { return String((window.FB.user && window.FB.user.email) || '').toLowerCase(); }
  var STATUS = { PENDING: '<span class="sa-badge warn">⏳ Хүлээгдэж буй</span>', APPROVED: '<span class="sa-badge ok">✓ Баталгаажсан</span>', REJECTED: '<span class="sa-badge err">✕ Татгалзсан</span>' };
  var CYCLE = { MONTHLY: 'Сар', ANNUAL: 'Жил' };

  /** Зургийг жижигрүүлж (≤1200px, JPEG) dataURL болгоно — Firestore-ийн 1MB хязгаарт багтана */
  function shrink(file) {
    return new Promise(function (res, rej) {
      if (!file) return res('');
      if (!/^image\//.test(file.type)) return rej(new Error('Зөвхөн зураг (JPG, PNG) хавсаргана'));
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var q = 0.72, out = c.toDataURL('image/jpeg', q);
          while (out.length > 600000 && q > 0.3) { q -= 0.12; out = c.toDataURL('image/jpeg', q); }
          res(out);
        };
        img.onerror = function () { rej(new Error('Зургийг уншиж чадсангүй')); };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  // =========================================================
  // ТӨЛБӨР
  // =========================================================
  SA.billing = function () {
    var u = window.FB.user, cycle = 'MONTHLY';
    SA.page(SA.topBar(SA.headerRight('billing')) + '<div class="sa-wrap" style="padding:26px 20px"><div class="muted">Ачаалж байна…</div></div>'); SA.wireHeader();
    var tk = SA.tok;
    return Promise.all([SA.reloadSub(), db().collection('payments').where('uid', '==', u.uid).get()]).then(function (r) {
      if (tk !== SA.tok) return;
      var pays = r[1].docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }).sort(function (a, b) { return tsMs(b.createdAt) - tsMs(a.createdAt); });
      var pending = pays.filter(function (p) { return p.status === 'PENDING'; });
      var sel = (SA.sub && SA.plan(SA.sub.plan) && SA.sub.plan) || ((SA.config.plans || []).filter(function (p) { return p.popular; })[0] || SA.config.plans[0] || {}).code;
      var render = function () {
        var st = SA.subState(SA.sub), bank = SA.config.bank || {}, plan = SA.plan(sel) || SA.config.plans[0], pr = SA.priceFor(plan, cycle, SA.sub);
        var disc = +SA.config.annualDiscountMonths || 0;
        SA.page(SA.topBar(SA.headerRight('billing')) + '<div class="sa-wrap" style="padding:26px 20px 60px;max-width:1060px">' +
          '<a href="javascript:void 0" data-nav="" class="small" style="color:var(--ink2)">← Самбар руу буцах</a><h2 style="font-size:24px;margin:8px 0 20px">Тариф сонгох & Төлбөр төлөх</h2>' + SA.subBanner(st, pending.length) +
          '<div class="sa-g3" style="grid-template-columns:repeat(auto-fit,minmax(360px,1fr));align-items:start">' +
          '<div class="sa-card"><b style="font-size:16px">1. Багц ба хугацаа сонгох</b><div style="margin:14px 0"><div class="sa-toggle"><button data-cy="MONTHLY" class="' + (cycle === 'MONTHLY' ? 'on' : '') + '">Сарын төлбөр</button><button data-cy="ANNUAL" class="' + (cycle === 'ANNUAL' ? 'on' : '') + '">Жилийн төлбөр (' + disc + ' сар үнэгүй)</button></div></div>' +
          (SA.config.plans || []).filter(function (p) { return p.active !== false; }).map(function (p) {
            var pp = SA.priceFor(p, cycle, SA.sub), on = p.code === sel, cur = SA.sub && SA.sub.plan === p.code;
            return '<label class="sa-radio' + (on ? ' on' : '') + '"><input type="radio" name="pl" value="' + esc(p.code) + '"' + (on ? ' checked' : '') + '><span class="grow"><b>' + esc(p.name) + '</b>' + (cur ? ' <span class="sa-badge acc">Таны багц</span>' : '') + '<br><span class="small muted">' + p.maxOrgs + ' байгууллага' + (cur && SA.sub.lockedPrice && +SA.sub.lockedPrice !== +p.monthly ? ' · 🔒 хадгалсан үнэ' : '') + '</span></span><b style="font-size:16px">' + mnt(pp.amount) + '</b></label>';
          }).join('') +
          '<div class="sa-dark"><div class="small" style="opacity:.7;margin-bottom:6px">Шилжүүлэх дансны мэдээлэл:</div>Банк: <b>' + esc(bank.bank_name || '—') + '</b><br>Данс: <b style="color:#34d399" class="mono">' + esc(bank.account_number || '— (админ оруулна)') + '</b>' + (bank.account_number ? ' <a href="javascript:void 0" id="cpAcc" style="color:#a5b4fc">📋</a>' : '') + '<br>Хүлээн авагч: <b>' + esc(bank.account_holder || '—') + '</b><br>Гүйлгээний утга: <b class="mono">' + esc(myEmail()) + '</b> <a href="javascript:void 0" id="cpRef" style="color:#a5b4fc">📋</a><br>Төлөх дүн: <b style="color:#fbbf24">' + mnt(pr.amount) + '</b>' + (cycle === 'ANNUAL' ? ' <span class="small" style="opacity:.7">(' + pr.months + ' сар)</span>' : '') + '</div></div>' +
          '<div class="sa-card"><b style="font-size:16px">2. Төлбөрийн баримт илгээх</b><div id="pErr" style="margin-top:12px"></div>' +
          '<label class="f">Шилжүүлгийн гүйлгээний утга / Дугаар *<input class="inp" id="pTx" placeholder="Жишээ: ' + esc(myEmail()) + ' ' + esc((SA.profile && SA.profile.phone) || '') + '"></label>' +
          '<label class="f">Шилжүүлсэн огноо *<input class="inp" id="pDt" type="date" value="' + dstr(Date.now()) + '"></label>' +
          '<label class="f">Нэмэлт тайлбар<input class="inp" id="pNote"></label>' +
          '<label class="f">Баримтын зураг хавсаргах (заавал биш)<span class="sa-file">⬆ <span id="pImgN">Зураг сонгох…</span><input id="pImg" type="file" accept="image/*"></span></label>' +
          '<button class="btn pri" id="pOk" style="width:100%;justify-content:center;padding:12px;font-size:15px"' + (pending.length ? ' disabled' : '') + '>' + (pending.length ? '⏳ Өмнөх төлбөр шалгагдаж байна' : 'Баталгаажуулахаар илгээх (' + mnt(pr.amount) + ')') + '</button>' +
          '<p class="small muted" style="margin-top:10px">Админ банкны хуулгаас шалгаж баталгаажуулмагц эрх ' + (st.unlimited ? '' : 'одоогийн дуусах хугацаан дээр ') + 'автоматаар нэмэгдэнэ.</p></div></div>' +
          '<div class="sa-card" style="margin-top:20px"><b style="font-size:16px">Миний төлбөрийн түүх</b>' +
          (pays.length ? '<table class="sa-t" style="margin-top:10px"><thead><tr><th>Огноо</th><th>Багц</th><th class="n">Дүн</th><th>Утга</th><th>Төлөв</th></tr></thead><tbody>' + pays.map(function (p) {
            return '<tr><td>' + (p.transferDate || dstr(tsMs(p.createdAt))) + '</td><td>' + esc(p.planName || p.plan) + ' (' + (CYCLE[p.cycle] || '') + ')</td><td class="n"><b>' + mnt(p.amount) + '</b></td><td>' + esc(p.txRef) + '</td><td>' + (STATUS[p.status] || esc(p.status)) + (p.status === 'REJECTED' && p.reason ? '<div class="small" style="color:var(--err)">' + esc(p.reason) + '</div>' : '') + (p.status === 'APPROVED' && p.newExpiry ? '<div class="small muted">→ ' + dstr(tsMs(p.newExpiry)) + ' хүртэл</div>' : '') + '</td></tr>';
          }).join('') + '</tbody></table>' : '<p class="small muted">Төлбөр хараахан хийгээгүй байна.</p>') + '</div></div>');
        SA.wireHeader();
        $$('[data-cy]').forEach(function (b) { b.onclick = function () { cycle = b.dataset.cy; render(); }; });
        $$('input[name=pl]').forEach(function (r) { r.onchange = function () { sel = r.value; render(); }; });
        var ca = $('#cpAcc'); if (ca) ca.onclick = function () { SA.copy(bank.account_number, 'Дансны дугаар хуулагдлаа'); };
        $('#cpRef').onclick = function () { SA.copy(myEmail(), 'Гүйлгээний утга хуулагдлаа'); };
        $('#pImg').onchange = function () { $('#pImgN').textContent = this.files[0] ? this.files[0].name : 'Зураг сонгох…'; };
        var box = $('#pErr');
        $('#pOk').onclick = function () {
          var b = this, tx = $('#pTx').value.trim(), dt = $('#pDt').value;
          if (tx.length < 2) { box.innerHTML = '<div class="sa-msg e">Гүйлгээний утга эсвэл дугаараа оруулна уу</div>'; return; }
          if (!dt) { box.innerHTML = '<div class="sa-msg e">Огноо оруулна уу</div>'; return; }
          b.disabled = true; b.textContent = 'Илгээж байна…';
          shrink($('#pImg').files[0]).then(function (img) {
            var id = u.uid + '_' + Date.now();
            var pay = { uid: u.uid, email: myEmail(), name: (SA.profile && SA.profile.name) || u.displayName || '', phone: (SA.profile && SA.profile.phone) || '',
              plan: plan.code, planName: plan.name, maxOrgs: +plan.maxOrgs, cycle: cycle, months: pr.months, monthly: pr.monthly, amount: pr.amount,
              txRef: tx, transferDate: dt, note: $('#pNote').value.trim(), receipt: img || '', status: 'PENDING', createdAt: FV().serverTimestamp() };
            return db().collection('payments').doc(id).set(pay).then(function () { pay.id = id; pays.unshift(pay); pending.push(pay); });
          }).then(function () { SA.toast('✅ Төлбөр илгээгдлээ — админ баталгаажуулмагц эрх сунгагдана', 's'); render(); },
            function (e) { b.disabled = false; b.textContent = 'Баталгаажуулахаар илгээх'; box.innerHTML = '<div class="sa-msg e">' + esc(SA.err(e)) + '</div>'; });
        };
      };
      render();
    }, function (e) { SA.toast(SA.err(e), 'e'); });
  };

  // =========================================================
  // АДМИН
  // =========================================================
  var TABS = [
    ['overview', 'Тойм', 'super', 'reports'], ['payments', 'Төлбөр', 'admin', 'card'], ['users', 'Хэрэглэгчид', 'admin', 'cps'],
    ['plans', 'Багц, үнэ', 'super', 'layers'], ['notices', 'Мэдэгдэл', 'super', 'bell'], ['settings', 'Тохиргоо', 'super', 'settings'], ['log', 'Аудит', 'super', 'journal']
  ];
  SA.admin = function (tab) {
    var sup = SA.isSuper();
    var tabs = TABS.filter(function (t) { return t[2] === 'admin' || sup; });
    if (!tabs.some(function (t) { return t[0] === tab; })) tab = tabs[0][0];
    SA.page(SA.topBar(SA.headerRight('admin')) + '<div class="sa-wrap" style="padding:20px 20px 60px"><div class="sa-h" style="margin-top:4px"><h2 style="display:flex;gap:8px;align-items:center">' + SA.I('shield', 22) + (sup ? 'Супер админ' : 'Хяналтын админ') + '</h2><span class="sa-badge">' + esc(myEmail()) + '</span></div>' +
      '<div class="sa-tabs">' + tabs.map(function (t) { return '<a data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '" style="display:inline-flex;gap:7px;align-items:center">' + SA.I(t[3], 16) + t[1] + '</a>'; }).join('') + '</div><div id="adm"><div class="muted">Ачаалж байна…</div></div></div>');
    SA.wireHeader();
    $$('[data-tab]').forEach(function (a) { a.onclick = function () { location.hash = '#admin/' + a.dataset.tab; }; });
    var box = $('#adm');
    var fail = function (e) { box.innerHTML = '<div class="sa-banner err"><div class="grow"><b>Ачаалж чадсангүй</b>' + esc(SA.err(e)) + '</div></div>'; };
    ({ overview: overview, payments: payments, users: users, plans: plans, notices: notices, settings: settings, log: auditLog })[tab](box).catch(fail);
  };

  function loadAll() {
    return Promise.all([db().collection('subs').get(), db().collection('profiles').get(), db().collection('payments').get()]).then(function (r) {
      var subs = {}, users = [];
      r[0].docs.forEach(function (d) { subs[d.id] = d.data(); });
      r[1].docs.forEach(function (d) { var p = d.data(); p.uid = d.id; p.sub = subs[d.id] || null; users.push(p); });
      Object.keys(subs).forEach(function (id) { if (!users.some(function (x) { return x.uid === id; })) users.push({ uid: id, email: '(профайлгүй)', sub: subs[id], orgIds: [] }); });
      var pays = r[2].docs.map(function (d) { var x = d.data(); x.id = d.id; return x; });
      return { users: users, pays: pays, subs: subs };
    });
  }

  // ---------- Тойм ----------
  function overview(box) {
    return loadAll().then(function (D) {
      var now = Date.now(), ym = function (ms) { var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); };
      var approved = D.pays.filter(function (p) { return p.status === 'APPROVED'; });
      var rev = approved.reduce(function (s, p) { return s + (+p.amount || 0); }, 0);
      var thisM = approved.filter(function (p) { return ym(tsMs(p.reviewedAt || p.createdAt)) === ym(now); }).reduce(function (s, p) { return s + (+p.amount || 0); }, 0);
      var st = D.users.map(function (u) { return SA.subState(u.sub); });
      var active = st.filter(function (s) { return s.ok; }).length, trial = D.users.filter(function (u) { return u.sub && u.sub.plan === 'trial' && SA.subState(u.sub).ok; }).length;
      var paid = {}; approved.forEach(function (p) { paid[p.uid] = 1; });
      var orgs = D.users.reduce(function (s, u) { return s + ((u.orgIds || []).length); }, 0);
      var months = []; for (var i = 11; i >= 0; i--) { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(ym(d.getTime())); }
      var byM = {}; approved.forEach(function (p) { var k = ym(tsMs(p.reviewedAt || p.createdAt)); byM[k] = (byM[k] || 0) + (+p.amount || 0); });
      var max = Math.max.apply(null, months.map(function (k) { return byM[k] || 0; }).concat([1]));
      var byPlan = {}; D.users.forEach(function (u) { var k = SA.planName(u.sub); byPlan[k] = (byPlan[k] || 0) + 1; });
      var exp7 = D.users.filter(function (u) { var s = SA.subState(u.sub); return s.ok && !s.unlimited && s.days <= 7; });
      var kpi = function (l, v, c) { return '<div class="sa-card sa-kpi"><div class="l">' + l + '</div><div class="v"' + (c ? ' style="color:' + c + '"' : '') + '>' + v + '</div></div>'; };
      box.innerHTML = '<div class="sa-g4">' + kpi('Нийт хэрэглэгч', D.users.length) + kpi('Идэвхтэй эрхтэй', active, 'var(--ok)') + kpi('Туршилтад', trial, 'var(--info)') + kpi('Төлбөр төлсөн', Object.keys(paid).length, 'var(--accent)') + '</div>' +
        '<div class="sa-g4" style="margin-top:16px">' + kpi('Нийт орлого', mnt(rev)) + kpi('Энэ сарын орлого', mnt(thisM), 'var(--ok)') + kpi('Хүлээгдэж буй төлбөр', D.pays.filter(function (p) { return p.status === 'PENDING'; }).length, 'var(--warn)') + kpi('Нийт байгууллага', orgs) + '</div>' +
        '<div class="sa-g3" style="margin-top:16px;grid-template-columns:2fr 1fr"><div class="sa-card"><b>Сарын орлого (12 сар)</b><div class="sa-bars" style="margin-bottom:24px">' + months.map(function (k) { var v = byM[k] || 0; return '<div style="height:' + Math.max(2, v / max * 100) + '%" title="' + k + ': ' + mnt(v) + '"><span>' + k.slice(5) + '</span></div>'; }).join('') + '</div></div>' +
        '<div class="sa-card"><b>Багцаар</b>' + Object.keys(byPlan).map(function (k) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line2)"><span class="grow">' + esc(k) + '</span><b>' + byPlan[k] + '</b></div>'; }).join('') + '</div></div>' +
        (exp7.length ? '<div class="sa-h"><h2>⏰ 7 хоногт дуусах эрх</h2></div><div class="sa-tw"><table class="sa-t"><thead><tr><th>Хэрэглэгч</th><th>Багц</th><th>Дуусах</th></tr></thead><tbody>' + exp7.map(function (u) { return '<tr><td>' + esc(u.email) + '<div class="small muted">' + esc(u.name || '') + ' ' + esc(u.phone || '') + '</div></td><td>' + esc(SA.planName(u.sub)) + '</td><td>' + dstr(tsMs(u.sub.expiresAt)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '');
    });
  }

  // ---------- Төлбөр батлах ----------
  function payments(box) {
    return loadAll().then(function (D) {
      var filter = 'PENDING';
      var draw = function () {
        var list = D.pays.filter(function (p) { return filter === 'ALL' || p.status === filter; }).sort(function (a, b) { return (a.status === 'PENDING' ? 0 : 1) - (b.status === 'PENDING' ? 0 : 1) || tsMs(b.createdAt) - tsMs(a.createdAt); });
        box.innerHTML = '<div class="row" style="gap:6px;margin-bottom:12px">' + [['PENDING', 'Хүлээгдэж буй'], ['APPROVED', 'Баталгаажсан'], ['REJECTED', 'Татгалзсан'], ['ALL', 'Бүгд']].map(function (f) {
          var n = f[0] === 'ALL' ? D.pays.length : D.pays.filter(function (p) { return p.status === f[0]; }).length;
          return '<button class="btn sm ' + (filter === f[0] ? 'pri' : '') + '" data-f="' + f[0] + '">' + f[1] + ' (' + n + ')</button>';
        }).join('') + '</div>' +
          (list.length ? '<div class="sa-tw"><table class="sa-t"><thead><tr><th>Илгээсэн</th><th>Хэрэглэгч</th><th>Багц</th><th class="n">Дүн</th><th>Гүйлгээ</th><th>Баримт</th><th>Төлөв</th><th></th></tr></thead><tbody>' + list.map(function (p) {
            return '<tr><td>' + dtstr(tsMs(p.createdAt)) + '</td><td><b>' + esc(p.email) + '</b><div class="small muted">' + esc(p.name || '') + ' ' + esc(p.phone || '') + '</div></td><td>' + esc(p.planName || p.plan) + ' · ' + (CYCLE[p.cycle] || '') + '</td><td class="n"><b>' + mnt(p.amount) + '</b>' + (function () { var ex = expected(p, D.subs[p.uid]); return p.status === 'PENDING' && ex && (+p.amount || 0) < ex.amount ? '<div class="small" style="color:var(--err)">⚠ үнэ ' + mnt(ex.amount) + '</div>' : ''; })() + '</td>' +
              '<td>' + esc(p.txRef) + '<div class="small muted">' + esc(p.transferDate || '') + (p.note ? ' · ' + esc(p.note) : '') + '</div></td><td>' + (p.receipt ? '<a href="javascript:void 0" data-img="' + esc(p.id) + '">🖼 Харах</a>' : '<span class="muted">—</span>') + '</td>' +
              '<td>' + (STATUS[p.status] || '') + (p.reviewedBy ? '<div class="small muted">' + esc(p.reviewedBy) + '</div>' : '') + (p.reason ? '<div class="small" style="color:var(--err)">' + esc(p.reason) + '</div>' : '') + '</td>' +
              '<td>' + (p.status === 'PENDING' ? '<div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm pri" data-ok="' + esc(p.id) + '">✓ Батлах</button><button class="btn sm" data-no="' + esc(p.id) + '">✕</button></div>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="sa-empty">Төлбөр алга.</div>');
        $$('[data-f]', box).forEach(function (b) { b.onclick = function () { filter = b.dataset.f; draw(); }; });
        $$('[data-img]', box).forEach(function (a) { a.onclick = function () { var p = D.pays.filter(function (x) { return x.id === a.dataset.img; })[0]; SA.modal('Баримт — ' + esc(p.email), '<img src="' + esc(p.receipt) + '" style="width:100%;border-radius:10px">', { width: 720 }); }; });
        $$('[data-ok]', box).forEach(function (b) { b.onclick = function () { approve(D.pays.filter(function (x) { return x.id === b.dataset.ok; })[0], D, draw); }; });
        $$('[data-no]', box).forEach(function (b) { b.onclick = function () { reject(D.pays.filter(function (x) { return x.id === b.dataset.no; })[0], draw); }; });
      };
      draw();
    });
  }
  /** Хэрэглэгчийн илгээсэн тоонд итгэхгүй: багц, хугацаа, хязгаар, үнийг тохиргооноос дахин бодно */
  function expected(p, sub) {
    var plan = SA.plan(p.plan); if (!plan) return null;
    var cyc = p.cycle === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY', pr = SA.priceFor(plan, cyc, sub);
    return { plan: plan, months: cyc === 'ANNUAL' ? 12 : 1, amount: pr.amount, monthly: pr.monthly, maxOrgs: +plan.maxOrgs };
  }
  SA.expectedPayment = expected;
  function approve(p, D, done) {
    var sub = (D.subs[p.uid]) || {}, base = Math.max(Date.now(), tsMs(sub.expiresAt) || 0), ex = expected(p, sub);
    if (!ex) return SA.toast('«' + p.plan + '» багц тохиргоонд алга — эхлээд «Багц, үнэ» хэсгийг шалгана уу', 'e');
    var newExp = SA.addMonths(base, ex.months), short = (+p.amount || 0) < ex.amount;
    SA.confirm('Төлбөр батлах', p.email + '\n' + ex.plan.name + ' · ' + (CYCLE[p.cycle] || '') + ' · илгээсэн дүн ' + mnt(p.amount) + (short ? '\n⚠ БАГЦЫН ҮНЭ ' + mnt(ex.amount) + ' — илгээсэн дүн ' + mnt(ex.amount - p.amount) + '-өөр ДУТУУ!' : '') + '\nГүйлгээ: ' + p.txRef + '\n\nБанкны хуулгаас ' + mnt(ex.amount) + ' орсныг шалгасан уу?\nЭрх ' + dstr(newExp) + ' хүртэл сунгагдана, байгууллагын хязгаар: ' + (+sub.maxOrgsOverride || ex.maxOrgs) + '.', { ok: short ? 'Дутуу ч батлах' : '✓ Батлах', danger: short }).then(function (y) {
      if (!y) return;
      var b = db().batch(), now = SA.TS(Date.now());
      var su = { plan: ex.plan.code, maxOrgs: +sub.maxOrgsOverride || ex.maxOrgs, expiresAt: SA.TS(newExp), status: 'ACTIVE', unlimited: !!sub.unlimited, lockedPrice: ex.monthly, updatedBy: myEmail(), updatedAt: now };
      b.set(db().collection('subs').doc(p.uid), su, { merge: true });
      b.update(db().collection('payments').doc(p.id), { status: 'APPROVED', reviewedBy: myEmail(), reviewedAt: FV().serverTimestamp(), newExpiry: SA.TS(newExp) });
      b.commit().then(function () {
        SA.notify(p.uid, 'Төлбөр баталгаажлаа', ex.plan.name + ' багц ' + dstr(newExp) + ' хүртэл идэвхжлээ. Баярлалаа!').catch(function () { });
        SA.log('APPROVE_PAYMENT', { payment: p.id, email: p.email, amount: p.amount, plan: p.plan, until: dstr(newExp) });
        p.status = 'APPROVED'; p.reviewedBy = myEmail(); D.subs[p.uid] = Object.assign({}, sub, su);
        SA.toast('✓ Баталгаажлаа — ' + p.email + ' ' + dstr(newExp) + ' хүртэл', 's'); done();
      }, function (e) { SA.toast(SA.err(e), 'e'); });
    });
  }
  function reject(p, done) {
    var m = SA.modal('Төлбөр татгалзах', '<p class="small">' + esc(p.email) + ' · ' + mnt(p.amount) + ' · ' + esc(p.txRef) + '</p><label class="f">Шалтгаан *<input class="inp" id="rj" placeholder="Жишээ: Данс руу мөнгө ороогүй"></label><div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" id="rjNo">Болих</button><button class="btn danger solid" id="rjOk">Татгалзах</button></div>');
    m.el.querySelector('#rjNo').onclick = m.close;
    m.el.querySelector('#rjOk').onclick = function () {
      var r = m.el.querySelector('#rj').value.trim(); if (!r) return;
      db().collection('payments').doc(p.id).update({ status: 'REJECTED', reason: r, reviewedBy: myEmail(), reviewedAt: FV().serverTimestamp() }).then(function () {
        SA.notify(p.uid, '✕ Төлбөр татгалзагдлаа', r + ' — асуух зүйл байвал админтай холбогдоно уу.').catch(function () { });
        SA.log('REJECT_PAYMENT', { payment: p.id, email: p.email, reason: r });
        p.status = 'REJECTED'; p.reason = r; m.close(); done();
      }, function (e) { SA.toast(SA.err(e), 'e'); });
    };
  }

  // ---------- Хэрэглэгчид ----------
  function users(box) {
    var sup = SA.isSuper();
    return loadAll().then(function (D) {
      var q = '';
      var draw = function () {
        var list = D.users.filter(function (u) { return !q || ((u.email || '') + ' ' + (u.name || '') + ' ' + (u.phone || '')).toLowerCase().indexOf(q) >= 0; })
          .sort(function (a, b) { return tsMs(b.createdAt) - tsMs(a.createdAt); });
        box.innerHTML = '<div class="row" style="margin-bottom:12px"><div class="sa-search"><input class="inp" id="uq" placeholder="Имэйл, нэр, утсаар хайх…" value="' + esc(q) + '"></div><span class="grow"></span><span class="small muted">' + list.length + ' хэрэглэгч</span></div>' +
          '<div class="sa-tw"><table class="sa-t"><thead><tr><th>Хэрэглэгч</th><th>Бүртгүүлсэн</th><th>Багц</th><th>Байгууллага</th><th>Дуусах</th><th>Төлөв</th><th></th></tr></thead><tbody>' + list.map(function (u) {
            var s = SA.subState(u.sub), ctl = (SA.admins.control || []).indexOf(u.email) >= 0;
            var stb = !u.sub ? '<span class="sa-badge">—</span>' : s.suspended ? '<span class="sa-badge err">Хаагдсан</span>' : s.unlimited ? '<span class="sa-badge acc">Хязгааргүй</span>' : s.expired ? '<span class="sa-badge err">Дууссан</span>' : s.days <= 7 ? '<span class="sa-badge warn">' + s.days + ' хоног</span>' : '<span class="sa-badge ok">Идэвхтэй</span>';
            return '<tr><td><b>' + esc(u.email) + '</b>' + (ctl ? ' <span class="sa-badge info">🛡 админ</span>' : '') + '<div class="small muted">' + esc(u.name || '') + ' ' + esc(u.phone || '') + '</div></td><td>' + dstr(tsMs(u.createdAt)) + '</td><td>' + esc(SA.planName(u.sub)) + (u.sub && u.sub.lockedPrice ? '<div class="small muted">🔒 ' + mnt(u.sub.lockedPrice) + '/сар</div>' : '') + '</td>' +
              '<td class="n">' + (u.orgIds || []).length + ' / ' + (u.sub ? (u.sub.unlimited ? '∞' : u.sub.maxOrgs) : '—') + '</td><td>' + (u.sub && !u.sub.unlimited ? dstr(tsMs(u.sub.expiresAt)) : '—') + '</td><td>' + stb + '</td>' +
              '<td>' + (u.sub ? '<button class="btn sm" data-u="' + esc(u.uid) + '">Удирдах</button>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>';
        var qi = $('#uq', box); qi.oninput = function () { q = this.value.trim().toLowerCase(); var pos = this.selectionStart; draw(); var n = $('#uq', box); n.focus(); n.setSelectionRange(pos, pos); };
        $$('[data-u]', box).forEach(function (b) { b.onclick = function () { manage(D.users.filter(function (x) { return x.uid === b.dataset.u; })[0], D, draw, sup); }; });
      };
      draw();
    });
  }
  function manage(u, D, done, sup) {
    var s = u.sub, st = SA.subState(s), ctl = (SA.admins.control || []).indexOf(u.email) >= 0;
    var hist = D.pays.filter(function (p) { return p.uid === u.uid; }).sort(function (a, b) { return tsMs(b.createdAt) - tsMs(a.createdAt); });
    var m = SA.modal('👤 ' + esc(u.email), '<div class="small muted" style="margin-top:-8px;margin-bottom:12px">' + esc(u.name || '') + ' · ' + esc(u.phone || '') + ' · ' + (u.orgIds || []).length + ' байгууллага</div>' +
      '<div class="sa-card" style="padding:12px;margin-bottom:12px;background:#f8fafc;font-size:13.5px">Багц: <b>' + esc(SA.planName(s)) + '</b> · Хязгаар: <b>' + (s.unlimited ? '∞' : s.maxOrgs) + '</b> · Дуусах: <b>' + (s.unlimited ? 'хугацаагүй' : dstr(st.exp)) + '</b> · ' + (st.suspended ? '<span style="color:var(--err)">Хаагдсан</span>' : st.ok ? '<span style="color:var(--ok)">Идэвхтэй</span>' : '<span style="color:var(--err)">Дууссан</span>') + '</div>' +
      '<b class="small">⏩ Эрх сунгах</b><div class="row" style="gap:6px;margin:6px 0 14px;flex-wrap:wrap">' + [7, 30, 90, 365].map(function (d) { return '<button class="btn sm" data-ext="' + d + '">+' + d + ' хоног</button>'; }).join('') + '</div>' +
      (sup ? '<div class="g2"><label class="f">Багц<select class="inp" id="mPlan"><option value="trial">Туршилт</option>' + SA.config.plans.map(function (p) { return '<option value="' + esc(p.code) + '"' + (s.plan === p.code ? ' selected' : '') + '>' + esc(p.name) + ' (' + p.maxOrgs + ')</option>'; }).join('') + '</select></label>' +
        '<label class="f">Байгууллагын хязгаар (тусгай)<input class="inp" id="mMax" type="number" min="1" value="' + (s.maxOrgsOverride || '') + '" placeholder="багцынхаар"></label></div>' +
        '<div class="g2"><label class="f">Дуусах огноо<input class="inp" id="mExp" type="date" value="' + dstr(tsMs(s.expiresAt)) + '"></label><label class="f">Хязгааргүй<select class="inp" id="mUnl"><option value="0">Үгүй</option><option value="1"' + (s.unlimited ? ' selected' : '') + '>Тийм</option></select></label></div>' +
        '<button class="btn pri" id="mSave">Хадгалах</button>' : '') +
      '<div class="row" style="gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line2);flex-wrap:wrap"><button class="btn ' + (st.suspended ? 'pri' : 'danger') + '" id="mSus">' + (st.suspended ? '▶ Эрхийг сэргээх' : '⛔ Түр хаах') + '</button>' +
      (sup ? '<button class="btn" id="mCtl">' + (ctl ? '🛡 Админ эрх хасах' : '🛡 Хяналтын админ болгох') + '</button>' : '') + '</div>' +
      (hist.length ? '<div style="margin-top:14px"><b class="small">Төлбөрийн түүх</b>' + hist.map(function (p) { return '<div class="row small" style="padding:5px 0;border-bottom:1px solid var(--line2)"><span class="grow">' + dstr(tsMs(p.createdAt)) + ' · ' + esc(p.planName || p.plan) + ' · ' + (CYCLE[p.cycle] || '') + '</span><b>' + mnt(p.amount) + '</b>&nbsp;' + (STATUS[p.status] || '') + '</div>'; }).join('') + '</div>' : ''), { width: 540 });
    var ref = db().collection('subs').doc(u.uid);
    var save = function (patch, act, det) {
      patch.updatedBy = myEmail(); patch.updatedAt = SA.TS(Date.now());
      return ref.set(patch, { merge: true }).then(function () { Object.assign(u.sub, patch); SA.log(act, Object.assign({ user: u.email }, det || {})); m.close(); SA.toast('✓ Хадгаллаа', 's'); done(); }, function (e) { SA.toast(SA.err(e), 'e'); });
    };
    $$('[data-ext]', m.el).forEach(function (b) { b.onclick = function () { var d = +b.dataset.ext, base = Math.max(Date.now(), tsMs(s.expiresAt) || 0), ne = base + d * DAY; save({ expiresAt: SA.TS(ne), status: 'ACTIVE' }, 'EXTEND', { days: d, until: dstr(ne) }); }; });
    m.el.querySelector('#mSus').onclick = function () { save({ status: st.suspended ? 'ACTIVE' : 'SUSPENDED' }, st.suspended ? 'ACTIVATE' : 'SUSPEND'); };
    if (sup) {
      m.el.querySelector('#mSave').onclick = function () {
        var pc = m.el.querySelector('#mPlan').value, pl = SA.plan(pc), ov = +m.el.querySelector('#mMax').value || 0, ex = m.el.querySelector('#mExp').value;
        var patch = { plan: pc, maxOrgsOverride: ov || null, maxOrgs: ov || (pl ? +pl.maxOrgs : 5), unlimited: m.el.querySelector('#mUnl').value === '1' };
        if (ex) patch.expiresAt = SA.TS(new Date(ex + 'T23:59:59').getTime());
        if (patch.unlimited) patch.maxOrgs = 9999;
        save(patch, 'EDIT_SUB', { plan: pc, maxOrgs: patch.maxOrgs, until: ex, unlimited: patch.unlimited });
      };
      m.el.querySelector('#mCtl').onclick = function () {
        var list = (SA.admins.control || []).slice(), i = list.indexOf(u.email);
        if (i >= 0) list.splice(i, 1); else list.push(u.email);
        db().collection('config').doc('admins').set({ control: list }, { merge: true }).then(function () { SA.admins.control = list; SA.log(i >= 0 ? 'REMOVE_ADMIN' : 'ADD_ADMIN', { user: u.email }); m.close(); done(); }, function (e) { SA.toast(SA.err(e), 'e'); });
      };
    }
  }

  // ---------- Багц, үнэ ----------
  function plans(box) {
    var P = JSON.parse(JSON.stringify(SA.config.plans || []));
    var draw = function () {
      box.innerHTML = '<p class="small muted">Үнэ өөрчлөхөд одоо идэвхтэй хэрэглэгчид өмнөх үнээрээ (🔒 хадгалсан үнэ) сунгана — шинэ үнэ зөвхөн шинэ болон өөр багц руу шилжих хэрэглэгчид хамаарна.</p>' +
        '<div class="sa-tw"><table class="sa-t"><thead><tr><th>Код</th><th>Нэр</th><th class="n">Байгууллага</th><th class="n">Сарын үнэ ₮</th><th>Тайлбар</th><th>Түгээмэл</th><th>Идэвхтэй</th><th></th></tr></thead><tbody>' + P.map(function (p, i) {
          return '<tr data-i="' + i + '"><td><input class="inp" data-k="code" value="' + esc(p.code) + '" style="width:90px"' + (p._old ? ' disabled' : '') + '></td><td><input class="inp" data-k="name" value="' + esc(p.name) + '" style="width:130px"></td><td class="n"><input class="inp" data-k="maxOrgs" type="number" min="1" value="' + p.maxOrgs + '" style="width:80px"></td>' +
            '<td class="n"><input class="inp" data-k="monthly" type="number" min="0" step="100" value="' + p.monthly + '" style="width:110px"></td><td><input class="inp" data-k="desc" value="' + esc(p.desc || '') + '" style="width:240px"></td>' +
            '<td><input type="checkbox" data-k="popular"' + (p.popular ? ' checked' : '') + '></td><td><input type="checkbox" data-k="active"' + (p.active !== false ? ' checked' : '') + '></td><td><a href="javascript:void 0" data-rm="' + i + '" title="Хасах">🗑</a></td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="g2" style="max-width:520px;margin-top:14px"><label class="f">Жилийн хөнгөлөлт (сар)<input class="inp" id="plD" type="number" min="0" max="6" value="' + (+SA.config.annualDiscountMonths || 0) + '"></label><label class="f">Туршилтын багц<select class="inp" id="plT">' + P.map(function (p) { return '<option value="' + esc(p.code) + '"' + (SA.config.trialPlan === p.code ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label></div>' +
        '<div class="row" style="gap:8px"><button class="btn" id="plAdd">＋ Багц нэмэх</button><span class="grow"></span><button class="btn pri" id="plSave">Хадгалах</button></div>' +
        '<p class="hint">Туршилт: ' + (+SA.config.trialDays || 7) + ' хоног, хамгийн ихдээ 5 байгууллага (аюулгүйн дүрмээр хязгаарласан).</p>';
      $$('[data-k]', box).forEach(function (inp) { inp.onchange = function () { var i = +inp.closest('tr').dataset.i, k = inp.dataset.k; P[i][k] = inp.type === 'checkbox' ? inp.checked : (inp.type === 'number' ? +inp.value : inp.value.trim()); }; });
      $$('[data-rm]', box).forEach(function (a) { a.onclick = function () { P.splice(+a.dataset.rm, 1); draw(); }; });
      $('#plAdd', box).onclick = function () { P.push({ code: 'new' + (P.length + 1), name: 'Шинэ', maxOrgs: 10, monthly: 0, active: true, desc: '' }); draw(); };
      $('#plSave', box).onclick = function () {
        var codes = {}; for (var i = 0; i < P.length; i++) { if (!/^[a-z0-9_-]{2,20}$/.test(P[i].code)) return SA.toast('Код зөвхөн латин жижиг үсэг/тоо: ' + P[i].code, 'e'); if (codes[P[i].code]) return SA.toast('Код давхардсан: ' + P[i].code, 'e'); codes[P[i].code] = 1; }
        var old = SA.config.plans || [], changes = [];
        P.forEach(function (p) { var o = old.filter(function (x) { return x.code === p.code; })[0]; if (!o) changes.push({ code: p.code, add: true, price: p.monthly, maxOrgs: p.maxOrgs }); else if (+o.monthly !== +p.monthly || +o.maxOrgs !== +p.maxOrgs) changes.push({ code: p.code, oldPrice: o.monthly, newPrice: p.monthly, oldMax: o.maxOrgs, newMax: p.maxOrgs }); });
        var cfg = { plans: P.map(function (p) { var c = Object.assign({}, p); delete c._old; return c; }), annualDiscountMonths: +$('#plD', box).value || 0, trialPlan: $('#plT', box).value };
        db().collection('config').doc('public').set(cfg, { merge: true }).then(function () {
          Object.assign(SA.config, cfg); if (changes.length) SA.log('PLAN_CHANGE', { changes: changes }); SA.toast('✓ Багц хадгалагдлаа', 's');
        }, function (e) { SA.toast(SA.err(e), 'e'); });
      };
    };
    P.forEach(function (p) { p._old = true; });
    draw();
    return Promise.resolve();
  }

  // ---------- Мэдэгдэл ----------
  function notices(box) {
    return Promise.all([db().collection('notices').get(), db().collection('profiles').get()]).then(function (r) {
      var list = r[0].docs.map(function (d) { var x = d.data(); x.id = d.id; return x; }).sort(function (a, b) { return tsMs(b.at) - tsMs(a.at); });
      var users = r[1].docs.map(function (d) { return { uid: d.id, email: d.data().email }; });
      var mail = {}; users.forEach(function (u) { mail[u.uid] = u.email; });
      box.innerHTML = '<div class="sa-card" style="max-width:640px"><b>Шинэ мэдэгдэл</b><div style="margin-top:10px"><label class="f">Хэнд<select class="inp" id="nTo"><option value="all">Бүх хэрэглэгчид</option>' + users.map(function (u) { return '<option value="' + esc(u.uid) + '">' + esc(u.email) + '</option>'; }).join('') + '</select></label>' +
        '<label class="f">Гарчиг<input class="inp" id="nT" placeholder="Жишээ: Шинэ боломж нэмэгдлээ"></label><label class="f">Агуулга<textarea class="inp" id="nM" rows="3"></textarea></label><button class="btn pri" id="nSend">Илгээх</button></div></div>' +
        '<div class="sa-h"><h2>Илгээсэн</h2></div>' + (list.length ? '<div class="sa-tw"><table class="sa-t"><thead><tr><th>Огноо</th><th>Хэнд</th><th>Гарчиг / агуулга</th><th>Илгээсэн</th><th></th></tr></thead><tbody>' + list.map(function (n) {
          return '<tr><td>' + dtstr(tsMs(n.at)) + '</td><td>' + (n.to === 'all' ? '<span class="sa-badge acc">Бүгд</span>' : esc(mail[n.to] || n.to)) + '</td><td><b>' + esc(n.title) + '</b><div class="small">' + esc(n.message) + '</div></td><td class="small">' + esc(n.by || '') + '</td><td><a href="javascript:void 0" data-nd="' + esc(n.id) + '">🗑</a></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="sa-empty">Мэдэгдэл алга.</div>');
      $('#nSend', box).onclick = function () {
        var t = $('#nT', box).value.trim(), msg = $('#nM', box).value.trim(); if (!t || !msg) return SA.toast('Гарчиг, агуулга оруулна уу', 'e');
        SA.notify($('#nTo', box).value, t, msg).then(function () { SA.log('NOTICE', { to: $('#nTo', box).value, title: t }); SA.toast('📢 Илгээгдлээ', 's'); notices(box); }, function (e) { SA.toast(SA.err(e), 'e'); });
      };
      $$('[data-nd]', box).forEach(function (a) { a.onclick = function () { db().collection('notices').doc(a.dataset.nd).delete().then(function () { notices(box); }); }; });
    });
  }

  // ---------- Тохиргоо ----------
  function settings(box) {
    var c = SA.config, b = c.bank || {};
    box.innerHTML = '<div class="sa-g3" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))"><div class="sa-card"><b>Төлбөр хүлээн авах данс</b><div style="margin-top:10px">' +
      '<label class="f">Банк<input class="inp" id="sB" value="' + esc(b.bank_name || '') + '"></label><label class="f">Дансны дугаар<input class="inp" id="sA" value="' + esc(b.account_number || '') + '" placeholder="Жишээ: 5000123456"></label>' +
      '<label class="f">Данс эзэмшигч<input class="inp" id="sH" value="' + esc(b.account_holder || '') + '"></label><label class="f">Заавар<input class="inp" id="sN" value="' + esc(b.note || '') + '"></label></div></div>' +
      '<div class="sa-card"><b>Брэнд ба туршилт</b><div style="margin-top:10px"><label class="f">Программын нэр<input class="inp" id="sBr" value="' + esc(c.brand || '') + '"></label><label class="f">Дэд гарчиг<input class="inp" id="sTg" value="' + esc(c.tagline || '') + '"></label>' +
      '<label class="f">Туршилтын хоног (1–7)<input class="inp" id="sTd" type="number" min="1" max="7" value="' + (+c.trialDays || 7) + '"></label></div></div>' +
      '<div class="sa-card"><b>Хяналтын админууд</b><p class="small muted">Төлбөр батлах, эрх сунгах/хаах эрхтэй. Супер админ: gansukhmongolalt@gmail.com</p>' + ((SA.admins.control || []).length ? SA.admins.control.map(function (e) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line2)"><span class="grow">' + esc(e) + '</span><a href="javascript:void 0" data-rmadm="' + esc(e) + '">Хасах</a></div>'; }).join('') : '<p class="small muted">Алга</p>') +
      '<div class="row" style="margin-top:10px;gap:6px"><input class="inp grow" id="sAd" placeholder="admin@gmail.com"><button class="btn" id="sAdB">Нэмэх</button></div></div></div>' +
      '<div class="row" style="margin-top:14px"><button class="btn pri" id="sSave">Хадгалах</button></div>';
    $('#sSave', box).onclick = function () {
      var cfg = { brand: $('#sBr', box).value.trim() || 'Санхүүгийн бүртгэл', tagline: $('#sTg', box).value.trim(), trialDays: Math.min(7, Math.max(1, +$('#sTd', box).value || 7)),
        bank: { bank_name: $('#sB', box).value.trim(), account_number: $('#sA', box).value.trim(), account_holder: $('#sH', box).value.trim(), note: $('#sN', box).value.trim() } };
      db().collection('config').doc('public').set(cfg, { merge: true }).then(function () { Object.assign(SA.config, cfg); SA.log('SETTINGS', { bank: cfg.bank.bank_name + ' ' + cfg.bank.account_number, brand: cfg.brand }); SA.toast('✓ Хадгаллаа', 's'); }, function (e) { SA.toast(SA.err(e), 'e'); });
    };
    var setAdm = function (list, act, em) { db().collection('config').doc('admins').set({ control: list }, { merge: true }).then(function () { SA.admins.control = list; SA.log(act, { user: em }); settings(box); }, function (e) { SA.toast(SA.err(e), 'e'); }); };
    $('#sAdB', box).onclick = function () { var e = $('#sAd', box).value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return SA.toast('Имэйл буруу', 'e'); var l = (SA.admins.control || []).slice(); if (l.indexOf(e) < 0) l.push(e); setAdm(l, 'ADD_ADMIN', e); };
    $$('[data-rmadm]', box).forEach(function (a) { a.onclick = function () { setAdm((SA.admins.control || []).filter(function (x) { return x !== a.dataset.rmadm; }), 'REMOVE_ADMIN', a.dataset.rmadm); }; });
    return Promise.resolve();
  }

  // ---------- Аудит ----------
  var ACT = { APPROVE_PAYMENT: '✓ Төлбөр батлав', REJECT_PAYMENT: '✕ Төлбөр татгалзав', EXTEND: '⏩ Эрх сунгав', SUSPEND: '⛔ Хаав', ACTIVATE: '▶ Сэргээв', EDIT_SUB: '✎ Эрх засав', PLAN_CHANGE: '📦 Багц/үнэ өөрчлөв', SETTINGS: '⚙ Тохиргоо', ADD_ADMIN: '🛡 Админ нэмэв', REMOVE_ADMIN: '🛡 Админ хасав', NOTICE: '📢 Мэдэгдэл' };
  function auditLog(box) {
    return db().collection('adminLog').orderBy('at', 'desc').limit(300).get().then(function (q) {
      var rows = q.docs.map(function (d) { var x = d.data(), j = {}; try { j = JSON.parse(x.j); } catch (e) { } return { at: tsMs(x.at), by: x.by, action: j.action, detail: j.detail }; });
      box.innerHTML = rows.length ? '<div class="sa-tw"><table class="sa-t"><thead><tr><th>Огноо</th><th>Админ</th><th>Үйлдэл</th><th>Дэлгэрэнгүй</th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><td>' + dtstr(r.at) + '</td><td>' + esc(r.by) + '</td><td>' + esc(ACT[r.action] || r.action) + '</td><td class="small">' + esc(JSON.stringify(r.detail || {}).replace(/[{}"]/g, ' ').replace(/\s+/g, ' ').trim()) + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="hint">Энэ бүртгэлийг засах, устгах боломжгүй (аюулгүйн дүрмээр хамгаалсан).</p>' : '<div class="sa-empty">Бүртгэл алга.</div>';
    });
  }
})();
