/* ============================================================
 *  SaaS давхарга (Firebase): нүүр хуудас, бүртгэл, 7 хоногийн туршилт,
 *  нягтлангийн олон байгууллагын самбар, багц ба эрхийн хугацаа.
 *  Эрх, хязгаарыг Firestore аюулгүйн дүрэм хамгаална (firestore.rules).
 *
 *  config/public   {brand, plans[], annualDiscountMonths, trialDays, trialPlan, bank{}}  — хүн бүр уншина
 *  config/admins   {control:[имэйл]}                                                 — супер админ засна
 *  subs/{uid}      {plan, maxOrgs, expiresAt, status, unlimited, lockedPrice}         — зөвхөн админ засна
 *  profiles/{uid}  {email, name, phone, orgIds[], createdAt}                          — өөрөө (orgIds хязгаартай)
 *  payments/{id}   {uid, email, plan, cycle, amount, txRef, …, status}                — PENDING → админ батална
 *  notices/{id}    {to:'all'|uid, title, message, at, by}
 *  adminLog/{id}   {j, by, at}
 * ============================================================ */
(function () {
  'use strict';
  var SA = window.SAAS = {};
  var SUPER = ['gansukhmongolalt@gmail.com'];
  var DAY = 86400000;
  var DEFAULT_CONFIG = {
    brand: 'Санхүүгийн бүртгэл',
    tagline: 'Гэрээт нягтлан бодогчийн платформ',
    annualDiscountMonths: 2, trialDays: 7, trialPlan: 'starter',
    plans: [
      { code: 'starter', name: 'Эхлэл', maxOrgs: 5, monthly: 29900, active: true, desc: '5 хүртэлх байгууллага удирдах гарааны багц' },
      { code: 'pro', name: 'Мэргэжлийн', maxOrgs: 15, monthly: 59900, active: true, popular: true, desc: '15 хүртэлх байгууллага — гэрээт нягтлангийн багц' },
      { code: 'business', name: 'Бизнес', maxOrgs: 30, monthly: 99900, active: true, desc: '30 хүртэлх байгууллага — санхүүгийн компанид' },
      { code: 'premium', name: 'Премиум', maxOrgs: 50, monthly: 149900, active: true, desc: '50 хүртэлх байгууллага — аудит, том баг' }
    ],
    bank: { bank_name: 'Хаан банк', account_number: '', account_holder: '', note: 'Гүйлгээний утга дээр бүртгэлтэй имэйлээ бичнэ үү' }
  };
  SA.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  SA.admins = { control: [] };

  // ---------- туслах ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function mnt(n) { return (Math.round(+n || 0)).toLocaleString('en-US') + '₮'; }
  function tsMs(v) { if (!v) return 0; if (typeof v === 'number') return v; if (v.toMillis) return v.toMillis(); if (v.seconds != null) return v.seconds * 1000; var t = +new Date(v); return isNaN(t) ? 0 : t; }
  function dstr(ms) { if (!ms) return '—'; var d = new Date(ms), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function dtstr(ms) { if (!ms) return '—'; var d = new Date(ms), p = function (n) { return (n < 10 ? '0' : '') + n; }; return dstr(ms) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function addMonths(ms, n) { var d = new Date(ms); var day = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() < day) d.setDate(0); return d.getTime(); }
  function TS(ms) { return firebase.firestore.Timestamp.fromMillis(ms); }
  function FV() { return firebase.firestore.FieldValue; }
  function db() { return window.FB.db; }
  function myEmail() { var u = window.FB.user; return String((u && u.email) || '').toLowerCase(); }
  function legacy() { return (window.OWNER_EMAILS || []).map(function (e) { return String(e).toLowerCase(); }); }
  function I(n, sz) { return window.ICO ? window.ICO(n, sz) : ''; }
  SA.I = I;
  SA.esc = esc; SA.mnt = mnt; SA.tsMs = tsMs; SA.dstr = dstr; SA.dtstr = dtstr; SA.addMonths = addMonths; SA.TS = TS;
  SA.isSuper = function () { return SUPER.indexOf(myEmail()) >= 0; };
  SA.isAdmin = function () { return SA.isSuper() || (SA.admins.control || []).indexOf(myEmail()) >= 0; };
  SA.plan = function (code) { return (SA.config.plans || []).filter(function (p) { return p.code === code; })[0] || null; };
  SA.planName = function (s) { if (!s) return '—'; if (s.unlimited) return 'Хязгааргүй'; if (s.plan === 'trial') return 'Туршилт'; var p = SA.plan(s.plan); return p ? p.name : s.plan; };
  /** Эрхийн төлөв: {ok, days, expired, suspended, trial, unlimited} */
  SA.subState = function (s) {
    if (!s) return { ok: true, legacy: true, days: Infinity };
    if (s.unlimited) return { ok: s.status !== 'SUSPENDED', unlimited: true, suspended: s.status === 'SUSPENDED', days: Infinity };
    var exp = tsMs(s.expiresAt), days = Math.ceil((exp - Date.now()) / DAY);
    var suspended = s.status === 'SUSPENDED', expired = exp <= Date.now();
    return { ok: !suspended && !expired, days: days, expired: expired, suspended: suspended, trial: s.plan === 'trial', exp: exp };
  };
  SA.priceFor = function (plan, cycle, sub) {
    var monthly = sub && sub.plan === plan.code && sub.lockedPrice ? Math.min(+sub.lockedPrice, +plan.monthly) : +plan.monthly;
    var disc = +SA.config.annualDiscountMonths || 0;
    return { monthly: monthly, amount: cycle === 'ANNUAL' ? monthly * (12 - disc) : monthly, months: cycle === 'ANNUAL' ? 12 : 1 };
  };
  SA.log = function (action, detail) {
    return db().collection('adminLog').add({ j: JSON.stringify({ action: action, detail: detail || {} }), by: myEmail(), at: FV().serverTimestamp() }).catch(function () { });
  };
  SA.notify = function (to, title, message) {
    return db().collection('notices').add({ to: to, title: title, message: message, by: myEmail(), at: FV().serverTimestamp() });
  };

  // ---------- CSS ----------
  var CSS = '' +
    '#saas{position:fixed;inset:0;z-index:60;overflow:auto;background:linear-gradient(180deg,#f6f8fb 0,#fff 420px);color:var(--ink);font-family:var(--font)}' +
    '#saas .sa-top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.88);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}' +
    '#saas .sa-wrap{max-width:1180px;margin:0 auto;padding:0 20px}' +
    '#saas .sa-bar{display:flex;align-items:center;gap:10px;height:62px}' +
    '#saas .sa-logo{display:flex;align-items:center;gap:10px;cursor:pointer}#saas .sa-logo i{width:36px;height:36px;border-radius:11px;background:var(--accent);color:#fff;display:grid;place-items:center;font-style:normal;font-weight:700}' +
    '#saas .sa-logo b{display:block;font-size:15px}#saas .sa-logo span{font-size:11.5px;color:var(--muted)}' +
    '#saas .grow{flex:1}#saas .btn{white-space:nowrap}' +
    '#saas .sa-hero{text-align:center;padding:64px 0 34px}#saas .sa-hero h1{font-size:44px;line-height:1.15;margin:14px 0 14px;letter-spacing:-.02em}#saas .sa-hero h1 em{font-style:normal;color:var(--accent)}' +
    '#saas .sa-hero p{font-size:17px;color:var(--ink2);max-width:720px;margin:0 auto}#saas .sa-pill{display:inline-block;border:1px solid #bfe3e1;background:var(--accent-bg);color:var(--accent);border-radius:99px;padding:5px 14px;font-size:12.5px;font-weight:600}' +
    '#saas .sa-cta{display:flex;gap:10px;justify-content:center;margin-top:26px;flex-wrap:wrap}#saas .sa-cta .btn{padding:12px 22px;font-size:15px;border-radius:12px}' +
    '#saas .sa-g4{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}#saas .sa-g3{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}' +
    '#saas .sa-card{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px;box-shadow:var(--sh)}' +
    '#saas .sa-feat i{font-style:normal;font-size:22px;display:inline-grid;place-items:center;width:42px;height:42px;border-radius:12px;background:var(--accent-bg);margin-bottom:10px}#saas .sa-feat b{display:block;margin-bottom:4px}#saas .sa-feat p{margin:0;color:var(--ink2);font-size:13.5px;line-height:1.55}' +
    '#saas .sa-sec{padding:44px 0}#saas .sa-sec h2{text-align:center;font-size:28px;margin:0 0 6px}#saas .sa-sub{text-align:center;color:var(--muted);margin:0 0 20px}' +
    '#saas .sa-toggle{display:inline-flex;background:#eef1f5;border-radius:12px;padding:4px;gap:2px}#saas .sa-toggle button{border:0;background:none;padding:8px 16px;border-radius:9px;font:inherit;font-size:13.5px;cursor:pointer;color:var(--ink2)}#saas .sa-toggle button.on{background:#fff;box-shadow:var(--sh);color:var(--ink);font-weight:600}' +
    '#saas .sa-plan{position:relative;display:flex;flex-direction:column}#saas .sa-plan.pop{border:2px solid var(--accent)}#saas .sa-plan .tag{position:absolute;top:-11px;right:16px;background:var(--accent);color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px}' +
    '#saas .sa-plan h3{margin:0;font-size:18px}#saas .sa-price{font-size:28px;font-weight:800;margin:12px 0 2px}#saas .sa-price small{font-size:13px;font-weight:400;color:var(--muted)}' +
    '#saas .sa-plan ul{list-style:none;padding:0;margin:14px 0 16px;font-size:13.5px;line-height:2}#saas .sa-plan li:before{content:"✓ ";color:var(--ok);font-weight:700}#saas .sa-plan .btn{margin-top:auto;justify-content:center}' +
    '#saas .sa-bank{margin-top:20px;text-align:center;background:#f6f8fb;border:1px solid var(--line);border-radius:14px;padding:16px;font-size:14px}#saas .mono{font-family:ui-monospace,Consolas,monospace;font-weight:700}' +
    '#saas .sa-foot{border-top:1px solid var(--line);padding:22px 0;color:var(--muted);font-size:12.5px;text-align:center}' +
    '#saas .sa-kpi .l{font-size:12px;color:var(--muted)}#saas .sa-kpi .v{font-size:24px;font-weight:800;margin-top:4px}#saas .sa-kpi .v small{font-size:13px;color:var(--muted);font-weight:400}' +
    '#saas .sa-banner{display:flex;align-items:center;gap:12px;border-radius:14px;padding:14px 16px;margin-bottom:16px;border:1px solid}#saas .sa-banner b{display:block}#saas .sa-banner .grow{font-size:13px}' +
    '#saas .sa-banner.err{background:var(--err-bg);border-color:#f3c2bd;color:#7c241c}#saas .sa-banner.warn{background:var(--warn-bg);border-color:#f0d9a6;color:#6b4800}#saas .sa-banner.info{background:var(--info-bg);border-color:#c4dbf3;color:#173f6b}#saas .sa-banner.ok{background:var(--ok-bg);border-color:#bfe5cc;color:#11592b}' +
    '#saas .sa-org{cursor:pointer;transition:.15s}#saas .sa-org:hover{border-color:var(--accent);box-shadow:0 6px 18px rgba(14,124,123,.12)}#saas .sa-org .hd{display:flex;gap:12px;align-items:flex-start}' +
    '#saas .sa-org .oic{width:42px;height:42px;border-radius:12px;background:var(--accent-bg);display:grid;place-items:center;font-size:20px;flex:none}#saas .sa-org h3{margin:0;font-size:15.5px}#saas .sa-org .m{font-size:12px;color:var(--muted);margin-top:3px}' +
    '#saas .sa-org .ft{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line2);margin-top:14px;padding-top:10px;font-size:12px;color:var(--muted)}#saas .sa-org .ft b{color:var(--accent)}' +
    '#saas .sa-badge{display:inline-block;font-size:11px;font-weight:600;border-radius:99px;padding:2px 9px;background:#eef1f5;color:var(--ink2);white-space:nowrap}#saas .sa-badge.ok{background:var(--ok-bg);color:var(--ok)}#saas .sa-badge.warn{background:var(--warn-bg);color:var(--warn)}#saas .sa-badge.err{background:var(--err-bg);color:var(--err)}#saas .sa-badge.info{background:var(--info-bg);color:var(--info)}#saas .sa-badge.acc{background:var(--accent-bg);color:var(--accent)}' +
    '#saas .sa-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:4px 0 18px;overflow:auto}#saas .sa-tabs a{padding:10px 14px;border-bottom:2px solid transparent;color:var(--ink2);cursor:pointer;white-space:nowrap;font-size:14px}#saas .sa-tabs a.on{border-color:var(--accent);color:var(--ink);font-weight:600}' +
    '#saas table.sa-t{width:100%;border-collapse:collapse;font-size:13px}#saas .sa-t th{text-align:left;font-weight:600;color:var(--muted);font-size:12px;background:#f8fafc;position:sticky;top:0}#saas .sa-t th,#saas .sa-t td{padding:9px 10px;border-bottom:1px solid var(--line2);vertical-align:middle}#saas .sa-t td.n{text-align:right;font-variant-numeric:tabular-nums}#saas .sa-t tr:hover td{background:#fafcfe}' +
    '#saas .sa-tw{overflow:auto;max-height:68vh;border:1px solid var(--line);border-radius:12px;background:#fff}' +
    '#saas .sa-modal{position:fixed;inset:0;background:rgba(15,23,42,.5);display:grid;place-items:center;z-index:80;padding:16px}#saas .sa-modal>div{background:#fff;border-radius:18px;padding:22px;width:100%;max-width:460px;max-height:92vh;overflow:auto;box-shadow:0 24px 60px rgba(0,0,0,.25)}' +
    '#saas .sa-modal h3{margin:0 0 14px;font-size:18px;display:flex;align-items:center}#saas .sa-modal h3 .x{margin-left:auto;cursor:pointer;color:var(--muted);font-weight:400}' +
    '#saas label.f{display:block;font-size:12.5px;font-weight:600;color:var(--ink2);margin-bottom:10px}#saas label.f .inp{display:block;width:100%;margin-top:4px;font-weight:400}#saas .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '#saas .sa-msg{border-radius:10px;padding:9px 12px;font-size:13px;margin-bottom:10px}#saas .sa-msg.e{background:var(--err-bg);color:var(--err)}#saas .sa-msg.s{background:var(--ok-bg);color:var(--ok)}' +
    '#saas .sa-note{border-left:3px solid var(--info);background:var(--info-bg);border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:13px;display:flex;gap:10px}#saas .sa-note b{display:block}' +
    '#saas .sa-bars{display:flex;align-items:flex-end;gap:8px;height:150px;padding:8px 4px 0}#saas .sa-bars div{flex:1;background:var(--accent);border-radius:6px 6px 0 0;min-height:2px;position:relative}#saas .sa-bars span{position:absolute;bottom:-20px;left:0;right:0;text-align:center;font-size:11px;color:var(--muted)}' +
    '#saas .sa-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:22px 0 14px}#saas .sa-h h2{margin:0;font-size:20px}' +
    '#saas .sa-search{position:relative;flex:1;min-width:220px;max-width:420px}#saas .sa-search .inp{width:100%;padding-left:32px}#saas .sa-search:before{content:"🔍";position:absolute;left:10px;top:7px;font-size:13px;opacity:.6}' +
    '#saas .sa-empty{text-align:center;padding:40px 20px;color:var(--muted);border:2px dashed var(--line);border-radius:16px}' +
    '#saas .sa-radio{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px;cursor:pointer}#saas .sa-radio.on{border-color:var(--accent);background:#f5f7ff;box-shadow:0 0 0 1px var(--accent)}#saas .sa-radio input{accent-color:var(--accent)}' +
    '#saas .sa-dark{background:#0f172a;color:#fff;border-radius:14px;padding:16px 18px;margin-top:16px;line-height:1.9;font-size:14px}' +
    '#saas .sa-file{display:flex;align-items:center;gap:8px;border:1px dashed #cbd5e1;border-radius:10px;padding:10px 14px;margin-top:4px;font-weight:400;color:var(--ink2);position:relative;cursor:pointer}#saas .sa-file input{position:absolute;inset:0;opacity:0;cursor:pointer}' +
    '#saas .btn.pri{background:var(--accent);border-color:var(--accent)}#saas .sa-plan .btn:not(.pri){background:#0f172a;color:#fff;border-color:#0f172a}' +
    '#saas .sa-feat i{color:var(--accent)}#saas .sa-h2c{text-align:center;font-size:26px;margin:8px 0 22px;letter-spacing:-.01em}' +
    '#saas .btn .ic{flex:none}#saas .sa-bar .btn{display:inline-flex;align-items:center;gap:6px}#saas .sa-banner .bi{display:inline-flex;flex:none}#saas .sa-org .oic{color:var(--accent)}#saas .sa-org .ft b{display:inline-flex;gap:4px;align-items:center}#saas .sa-org .ft span{display:inline-flex;align-items:center;gap:4px}' +
    '#saas .sa-kpi .v{display:flex;align-items:center;gap:6px;flex-wrap:wrap}' +
    '#saas :focus-visible{outline:3px solid #a5b4fc;outline-offset:2px;border-radius:10px}' +
    '@media(max-width:560px){#saas .sa-wrap{padding-left:14px;padding-right:14px}#saas .sa-bar{gap:6px;height:56px}#saas .sa-logo span{display:none}#saas .sa-logo b{font-size:14px;line-height:1.2}#saas .sa-logo i{width:32px;height:32px}' +
    '#saas .sa-bar .btn{padding:7px 10px;font-size:13px}#saas .sa-bar .lbl{display:none}#saas .sa-top [data-auth=login]{padding:7px 8px}' +
    '#saas .sa-kpis{grid-template-columns:1fr 1fr;gap:10px}#saas .sa-kpi{padding:14px}#saas .sa-kpi .v{font-size:19px}#saas .sa-kpi .v small{font-size:12px}' +
    '#saas .sa-banner{flex-wrap:wrap}#saas .sa-banner .btn{width:100%;justify-content:center}#saas .sa-h2c{font-size:21px}#saas .sa-sec h2{font-size:23px}}' +
    '@media(max-width:700px){#saas .sa-hero h1{font-size:30px}#saas .sa-hide-m{display:none}#saas .g2{grid-template-columns:1fr}}';

  function root() {
    var r = $('#saas');
    if (!r) {
      if (!$('#saasCss')) { var st = document.createElement('style'); st.id = 'saasCss'; st.textContent = CSS; document.head.appendChild(st); }
      r = document.createElement('div'); r.id = 'saas'; document.body.appendChild(r);
    }
    return r;
  }
  SA.hide = function () { var r = $('#saas'); if (r) r.remove(); };
  SA.page = function (html) { var r = root(); r.innerHTML = html; r.scrollTop = 0; return r; };
  SA.modal = function (title, body, opts) {
    var m = document.createElement('div'); m.className = 'sa-modal';
    m.innerHTML = '<div style="max-width:' + ((opts && opts.width) || 460) + 'px"><h3>' + title + '<span class="x" title="Хаах">✕</span></h3>' + body + '</div>';
    root().appendChild(m);
    var close = function () { m.remove(); };
    m.querySelector('.x').onclick = close;
    m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
    return { el: m, close: close };
  };
  SA.toast = function (msg, kind) {
    var t = document.getElementById('toast'); if (!t) return;
    var d = document.createElement('div'); if (kind) d.className = kind; d.textContent = msg; t.appendChild(d);
    setTimeout(function () { d.remove(); }, 5000);
  };
  SA.err = function (e) {
    var c = e && e.code || '';
    if (c === 'permission-denied') return 'Эрх хүрэлцэхгүй байна (эрхийн хугацаа, хязгаар эсвэл админ эрх шалгана уу).';
    return (window.FB && window.FB.errText) ? window.FB.errText(e) : (e && e.message) || String(e);
  };
  SA.confirm = function (title, text, opts) {
    opts = opts || {};
    return new Promise(function (res) {
      var m = SA.modal(title, '<p style="white-space:pre-line;font-size:14px;line-height:1.55">' + esc(text) + '</p>' + (opts.typed ? '<label class="f">Баталгаажуулахын тулд «' + esc(opts.typed) + '» гэж бичнэ үү<input class="inp" id="saTy"></label>' : '') +
        '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:6px"><button class="btn" id="saNo">Болих</button><button class="btn ' + (opts.danger ? 'danger solid' : 'pri') + '" id="saYes">' + esc(opts.ok || 'Тийм') + '</button></div>');
      var yes = m.el.querySelector('#saYes');
      if (opts.typed) { yes.disabled = true; m.el.querySelector('#saTy').oninput = function () { yes.disabled = this.value.trim() !== opts.typed; }; }
      yes.onclick = function () { m.close(); res(true); };
      m.el.querySelector('#saNo').onclick = function () { m.close(); res(false); };
    });
  };
  SA.copy = function (text, label) {
    var ok = function () { SA.toast('📋 ' + (label || 'Хуулагдлаа'), 's'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () { });
  };

  function topBar(right) {
    var c = SA.config;
    return '<div class="sa-top"><div class="sa-wrap sa-bar"><div class="sa-logo" data-home><i>₮</i><div><b>' + esc(c.brand) + '</b><span>' + esc(c.tagline) + '</span></div></div><span class="grow"></span>' + right + '</div></div>';
  }
  SA.topBar = topBar;

  // ---------- тохиргоо ачаалах ----------
  SA.loadConfig = function () {
    return db().collection('config').doc('public').get().then(function (d) {
      if (d.exists) { var x = d.data(); SA.config = Object.assign(JSON.parse(JSON.stringify(DEFAULT_CONFIG)), x, { bank: Object.assign({}, DEFAULT_CONFIG.bank, x.bank || {}) }); }
    }).catch(function () { }).then(function () {
      if (!window.FB.user) return;
      return db().collection('config').doc('admins').get().then(function (d) { SA.admins = d.exists ? d.data() : { control: [] }; }).catch(function () { });
    });
  };

  // =========================================================
  // 1. НҮҮР ХУУДАС (нэвтрээгүй)
  // =========================================================
  var FEATURES = [
    ['journal', 'Журнал ба 361-р тушаалын тайлан', 'СБТ, ОДТ, МГТ, ӨӨТ, гүйлгээ баланс, ерөнхий дэвтэр — журнал бичмэгц шууд гарна.'],
    ['bank', 'Банк, касс импорт', 'Хуулгыг Excel-ээс оруулахад данс, харилцагчийг ухаалгаар санал болгож, давхардлыг илрүүлнэ.'],
    ['tax', 'Татварын тооцоо', 'ААНОАТ (TT-02), НӨАТ, ХХОАТ, НДШ-ийн сарын нэгтгэл, тайлангийн хугацааны сануулга.'],
    ['cps', 'Олон байгууллага, баг', 'Нэг данснаас олон харилцагч байгууллага; Gmail-ээр «Засах» / «Зөвхөн харах» эрх өгнө.'],
    ['close', 'Хаалт ба аудит', 'Хаасан үеийн баримт өөрчлөгдөхгүй; хэн, хэзээ, юу хийснийг засах боломжгүй бүртгэнэ.'],
    ['cloud', 'Суулгах шаардлагагүй', 'Хөтөч дээр ажиллана, өгөгдөл үүлэнд найдвартай; Excel рүү бүх тайланг гаргана.'],
    ['check', '17 хяналтын шалгуур', 'Тэнцэл, харилцагчийн үлдэгдэл, мөнгөн гүйлгээний код зэргийг автоматаар шалгана.'],
    ['zap', 'Хурдан ажил', 'Гүйлгээний загвар, тооны машин, Excel шиг эрэмбэлэх, хөлдөөсөн толгой.']
  ];
  function plansHtml(cycle, sub, mode) {
    var disc = +SA.config.annualDiscountMonths || 0;
    return (SA.config.plans || []).filter(function (p) { return p.active !== false; }).map(function (p) {
      var pr = SA.priceFor(p, cycle, sub), cur = sub && sub.plan === p.code && !sub.unlimited;
      return '<div class="sa-card sa-plan' + (p.popular ? ' pop' : '') + '">' + (p.popular ? '<span class="tag">Түгээмэл</span>' : '') +
        '<div class="row"><h3>' + esc(p.name) + '</h3><span class="grow"></span>' + (cur ? '<span class="sa-badge acc">Таны багц</span>' : '<span class="sa-badge">' + p.maxOrgs + ' байгууллага</span>') + '</div>' +
        '<div class="sa-price">' + mnt(cycle === 'ANNUAL' ? pr.amount : pr.monthly) + ' <small>/ ' + (cycle === 'ANNUAL' ? 'жил' : 'сар') + '</small></div>' +
        '<div class="small muted">' + (cycle === 'ANNUAL' ? 'Сард ' + mnt(pr.amount / 12) + ' · ' + disc + ' сар хэмнэнэ' : esc(p.desc || '')) + (cur && sub.lockedPrice && +sub.lockedPrice !== +p.monthly ? '<br><span style="color:var(--ok)">🔒 Таны хадгалсан үнэ</span>' : '') + '</div>' +
        '<ul><li>' + p.maxOrgs + ' хүртэлх байгууллага</li><li>Хязгааргүй журнал ба тайлан</li><li>Банк, касс импорт</li><li>Багийн гишүүн урих</li><li>Excel экспорт</li></ul>' +
        '<button class="btn ' + (p.popular ? 'pri' : '') + '" data-plan="' + esc(p.code) + '">' + (mode === 'buy' ? (cur ? 'Сунгах' : 'Сонгох') : 'Үнэгүй туршиж эхлэх') + '</button></div>';
    }).join('');
  }
  SA.plansHtml = plansHtml;

  SA.landing = function () {
    var cycle = 'MONTHLY', c = SA.config;
    var render = function () {
      SA.page(topBar('<button class="btn ghost" data-auth="login">Нэвтрэх</button><button class="btn pri" data-auth="register">Үнэгүй турших</button>') +
        '<div class="sa-wrap">' +
        '<div class="sa-hero"><span class="sa-pill">НББОУС · Сангийн сайдын 361-р тушаалын маягт</span>' +
        '<h1>Олон байгууллагын санхүүг<br><em>нэг дороос</em> хөтөл</h1>' +
        '<p>Журнал бичилтээс санхүүгийн болон татварын тайлан хүртэл — гэрээт нягтлан бодогч, санхүүгийн компанид зориулсан үүлэн программ. Суулгах шаардлагагүй.</p>' +
        '<div class="sa-cta"><button class="btn pri" data-auth="register">' + (+c.trialDays || 7) + ' хоног үнэгүй туршиж үзэх →</button><button class="btn" data-go-sec="price">Үнийн санал харах</button></div>' +
        '<p class="small muted" style="margin-top:12px">Карт шаардахгүй · Google данс эсвэл имэйлээр 30 секундэд бүртгүүлнэ</p></div>' +
        '<h2 class="sa-h2c">Нягтлан бодогчид хэрэгтэй бүх зүйл нэг дор</h2><div class="sa-g4">' + FEATURES.map(function (f) { return '<div class="sa-card sa-feat"><i>' + I(f[0], 21) + '</i><b>' + esc(f[1]) + '</b><p>' + esc(f[2]) + '</p></div>'; }).join('') + '</div>' +
        '<div class="sa-sec" id="price"><h2>Үнийн санал</h2><p class="sa-sub">Жилээр төлбөл ' + (+c.annualDiscountMonths || 0) + ' сарын хөнгөлөлттэй · Эхний ' + (+c.trialDays || 7) + ' хоног үнэгүй</p>' +
        '<div style="text-align:center;margin-bottom:22px"><div class="sa-toggle"><button data-cy="MONTHLY" class="' + (cycle === 'MONTHLY' ? 'on' : '') + '">Сараар</button><button data-cy="ANNUAL" class="' + (cycle === 'ANNUAL' ? 'on' : '') + '">Жилээр −' + (+c.annualDiscountMonths || 0) + ' сар</button></div></div>' +
        '<div class="sa-g4">' + plansHtml(cycle, null, 'trial') + '</div>' +
        (c.bank && c.bank.account_number ? '<div class="sa-bank"><b>Төлбөр төлөх данс:</b> ' + esc(c.bank.bank_name) + ' · <span class="mono">' + esc(c.bank.account_number) + '</span>' + (c.bank.account_holder ? ' · ' + esc(c.bank.account_holder) : '') + '<div class="small muted mt">' + esc(c.bank.note || '') + '</div></div>' : '') +
        '</div></div><div class="sa-foot">© ' + new Date().getFullYear() + ' ' + esc(c.brand) + ' · Өгөгдөл Google Firebase-д шифрлэгдэн хадгалагдана</div>');
      $$('[data-auth]').forEach(function (b) { b.onclick = function () { SA.authModal(b.dataset.auth); }; });
      $$('[data-plan]').forEach(function (b) { b.onclick = function () { SA.authModal('register'); }; });
      $$('[data-cy]').forEach(function (b) { b.onclick = function () { cycle = b.dataset.cy; var y = $('#saas').scrollTop; render(); $('#saas').scrollTop = y; }; });
      $$('[data-go-sec]').forEach(function (b) { b.onclick = function () { var e = document.getElementById(b.dataset.goSec); if (e) e.scrollIntoView({ behavior: 'smooth' }); }; });
    };
    render();
    if (/[?&]login/.test(location.search)) SA.authModal('login');
  };

  // ---------- нэвтрэх / бүртгүүлэх цонх ----------
  var GOOGLE_SVG = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  SA.authModal = function (mode) {
    var FB = window.FB;
    var m = SA.modal(mode === 'register' ? 'Бүртгүүлэх' : 'Нэвтрэх',
      '<div id="saAErr"></div>' +
      '<button class="btn" id="fbG" style="width:100%;justify-content:center;padding:11px;gap:8px">' + GOOGLE_SVG + ' Google-ээр ' + (mode === 'register' ? 'бүртгүүлэх' : 'нэвтрэх') + '</button>' +
      '<div id="fbRd" style="display:none;margin-top:8px"><button class="btn" id="fbGR" style="width:100%;justify-content:center">↪ Google (хуудас шилжих горимоор)</button></div>' +
      '<div class="row" style="margin:16px 0;color:var(--muted);font-size:12px;gap:8px"><span class="grow" style="border-top:1px solid var(--line)"></span>эсвэл имэйлээр<span class="grow" style="border-top:1px solid var(--line)"></span></div>' +
      (mode === 'register' ? '<div class="g2"><label class="f">Овог нэр<input class="inp" id="fbN" autocomplete="name"></label><label class="f">Утас<input class="inp" id="fbPh" inputmode="tel" autocomplete="tel"></label></div>' : '') +
      '<label class="f">Имэйл<input class="inp" id="fbE" type="email" autocomplete="email" placeholder="name@gmail.com"></label>' +
      '<label class="f">Нууц үг<input class="inp" id="fbP" type="password" autocomplete="' + (mode === 'register' ? 'new-password' : 'current-password') + '" placeholder="' + (mode === 'register' ? '6+ тэмдэгт' : '') + '"></label>' +
      '<button class="btn pri" id="' + (mode === 'register' ? 'fbUp' : 'fbIn') + '" style="width:100%;justify-content:center;padding:10px">' + (mode === 'register' ? 'Бүртгүүлж, ' + (+SA.config.trialDays || 7) + ' хоног туршиж эхлэх' : 'Нэвтрэх') + '</button>' +
      '<div class="row small muted" style="margin-top:12px">' + (mode === 'register' ? 'Бүртгэлтэй юу? <a href="javascript:void 0" data-sw="login">&nbsp;Нэвтрэх</a>' : 'Шинэ хэрэглэгч үү? <a href="javascript:void 0" data-sw="register">&nbsp;Бүртгүүлэх</a><span class="grow"></span><a href="javascript:void 0" id="fbReset">Нууц үг мартсан?</a>') + '</div>');
    var box = m.el.querySelector('#saAErr');
    var err = function (e) { box.innerHTML = '<div class="sa-msg e">⚠ ' + esc(FB.authErrText ? FB.authErrText(e) : (e.message || e)) + '</div>'; };
    var ok = function (t) { box.innerHTML = '<div class="sa-msg s">' + esc(t) + '</div>'; };
    var prov = function () { var p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
    var keepReg = function () { if (mode !== 'register') return; try { sessionStorage.setItem('sa-reg', JSON.stringify({ name: (m.el.querySelector('#fbN') || {}).value || '', phone: (m.el.querySelector('#fbPh') || {}).value || '' })); } catch (e) { } };
    m.el.querySelector('#fbG').onclick = function () {
      var b = this; b.disabled = true; keepReg();
      FB.auth.signInWithPopup(prov()).catch(function (e) {
        b.disabled = false;
        if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
        err(e); m.el.querySelector('#fbRd').style.display = 'block';
      });
    };
    m.el.querySelector('#fbGR').onclick = function () { keepReg(); FB.auth.signInWithRedirect(prov()).catch(err); };
    var E = function () { return m.el.querySelector('#fbE').value.trim(); }, P = function () { return m.el.querySelector('#fbP').value; };
    if (mode === 'register') m.el.querySelector('#fbUp').onclick = function () {
      var n = m.el.querySelector('#fbN').value.trim();
      if (!n) return err({ message: 'Овог нэрээ бичнэ үү' });
      keepReg();
      FB.auth.createUserWithEmailAndPassword(E(), P()).then(function (c) {
        try { c.user.updateProfile({ displayName: n }); c.user.sendEmailVerification(); } catch (e) { }
      }).catch(err);
    };
    else {
      m.el.querySelector('#fbIn').onclick = function () { FB.auth.signInWithEmailAndPassword(E(), P()).catch(err); };
      m.el.querySelector('#fbP').onkeydown = function (e) { if (e.key === 'Enter') m.el.querySelector('#fbIn').click(); };
      m.el.querySelector('#fbReset').onclick = function () { if (!E()) return err({ message: 'Эхлээд имэйлээ бичнэ үү' }); FB.auth.sendPasswordResetEmail(E()).then(function () { ok('✅ Нууц үг сэргээх холбоос ' + E() + ' хаягт илгээгдлээ'); }).catch(err); };
    }
    $$('[data-sw]', m.el).forEach(function (a) { a.onclick = function () { m.close(); SA.authModal(a.dataset.sw); }; });
    setTimeout(function () { var f = m.el.querySelector(mode === 'register' ? '#fbN' : '#fbE'); if (f) f.focus(); }, 50);
  };

  // =========================================================
  // 2. Профайл + эрх (анх нэвтрэхэд туршилт үүсгэнэ)
  // =========================================================
  SA.boot = function (u) {
    var uid = u.uid, email = String(u.email || '').toLowerCase();
    var pRef = db().collection('profiles').doc(uid), sRef = db().collection('subs').doc(uid);
    return SA.loadConfig().then(function () { return Promise.all([pRef.get(), sRef.get()]); }).then(function (r) {
      var reg = {}; try { reg = JSON.parse(sessionStorage.getItem('sa-reg') || '{}'); } catch (e) { }
      var jobs = [];
      if (!r[0].exists) {
        SA.profile = { email: email, name: reg.name || u.displayName || '', phone: reg.phone || '', orgIds: [], createdAt: FV().serverTimestamp() };
        jobs.push(pRef.set(SA.profile));
      } else SA.profile = r[0].data();
      if (!r[1].exists) {
        if (legacy().indexOf(email) >= 0) SA.sub = { plan: 'unlimited', unlimited: true, maxOrgs: 9999, status: 'ACTIVE', expiresAt: TS(Date.now() + 3650 * DAY), createdAt: FV().serverTimestamp() };
        else {
          var tp = SA.plan(SA.config.trialPlan) || SA.config.plans[0] || { maxOrgs: 5 };
          SA.sub = { plan: 'trial', unlimited: false, maxOrgs: Math.min(+tp.maxOrgs || 5, 5), status: 'ACTIVE', expiresAt: TS(Date.now() + (Math.min(+SA.config.trialDays || 7, 7)) * DAY), createdAt: FV().serverTimestamp() };
        }
        jobs.push(sRef.set(SA.sub));
      } else SA.sub = r[1].data();
      try { sessionStorage.removeItem('sa-reg'); } catch (e) { }
      return Promise.all(jobs).then(function () { return SA; });
    });
  };
  SA.reloadSub = function () { return db().collection('subs').doc(window.FB.user.uid).get().then(function (d) { if (d.exists) SA.sub = d.data(); return SA.sub; }); };

  // =========================================================
  // 3. НЯГТЛАНГИЙН САМБАР — олон байгууллага
  // =========================================================
  function headerRight(active) {
    var u = window.FB.user;
    return '<span class="small muted sa-hide-m" style="text-align:right;line-height:1.3">' + esc((SA.profile && SA.profile.name) || u.displayName || '') + '<br>' + esc(u.email || '') + '</span>' +
      (active !== 'dash' ? '<button class="btn" data-nav="" title="Байгууллагууд">' + I('info', 16) + '<span class="lbl">Байгууллагууд</span></button>' : '') +
      (active !== 'billing' && !(SA.sub && SA.sub.unlimited) ? '<button class="btn" data-nav="billing" style="border-color:#c7d2fe;background:var(--accent-bg);color:var(--accent)" title="Эрх сунгах">' + I('card', 16) + '<span class="lbl">Эрх сунгах</span></button>' : '') +
      (SA.isAdmin() && active !== 'admin' ? '<button class="btn" data-nav="admin" title="Админ">' + I('shield', 16) + '<span class="lbl">Админ</span></button>' : '') +
      '<button class="btn ghost" id="saOut" title="Гарах">' + I('logout', 16) + '<span class="lbl">Гарах</span></button>';
  }
  SA.headerRight = headerRight;
  SA.wireHeader = function () {
    $$('[data-nav]').forEach(function (b) { b.onclick = function () { location.hash = b.dataset.nav ? '#' + b.dataset.nav : ''; if (!b.dataset.nav) SA.route(); }; });
    $$('[data-home]').forEach(function (b) { b.onclick = function () { location.hash = ''; SA.route(); }; });
    var o = $('#saOut'); if (o) o.onclick = function () { window.FB.auth.signOut().then(function () { location.href = location.pathname; }); };
  };
  function subBanner(st, pending) {
    if (st.suspended) return '<div class="sa-banner err"><span class="bi">' + I('alert', 22) + '</span><div class="grow"><b>Таны эрх түр хаагдсан байна</b>Админтай холбогдоно уу. Өгөгдөл тань бүрэн хадгалагдаж байгаа, зөвхөн харах горимд ажиллана.</div></div>';
    if (st.expired) return '<div class="sa-banner err"><span class="bi">' + I('alert', 22) + '</span><div class="grow"><b>' + (SA.sub.plan === 'trial' ? 'Туршилтын хугацаа дууссан' : 'Эрхийн хугацаа дууссан') + '</b>Шинэ бичилт хийхийн тулд эрхээ сунгана уу. Өгөгдөл тань бүрэн хадгалагдаж байгаа (зөвхөн харах).</div><button class="btn danger solid" data-nav="billing">Эрх сунгах</button></div>' +
      (pending ? '<div class="sa-banner warn"><span class="bi">' + I('clock', 20) + '</span><div class="grow">Таны илгээсэн төлбөр админы баталгаажуулалтыг хүлээж байна.</div></div>' : '');
    if (pending) return '<div class="sa-banner warn"><span class="bi">' + I('clock', 20) + '</span><div class="grow"><b>Төлбөр шалгагдаж байна</b>Админ баталгаажуулмагц эрх автоматаар сунгагдана.</div></div>';
    if (st.trial) return '<div class="sa-banner info"><span class="bi">' + I('flask', 20) + '</span><div class="grow"><b>Туршилтын хугацаа: ' + Math.max(st.days, 0) + ' хоног үлдсэн</b>Бүх боломжийг үнэгүй ашиглаж байна. Туршилт дуусахаас өмнө багцаа сонгоорой.</div><button class="btn pri" data-nav="billing">Багц сонгох</button></div>';
    if (!st.unlimited && st.days <= 7) return '<div class="sa-banner warn"><span class="bi">' + I('clock', 20) + '</span><div class="grow"><b>Эрх ' + st.days + ' хоногийн дараа дуусна</b>Тасралтгүй ажиллахын тулд урьдчилан сунгаарай.</div><button class="btn" data-nav="billing">Сунгах</button></div>';
    return '';
  }
  SA.subBanner = subBanner;

  function loadOrgs(u) {
    var email = String(u.email || '').toLowerCase();
    return Promise.all([
      db().collection('orgs').where('memberUids', 'array-contains', u.uid).get(),
      email ? db().collection('orgs').where('invites', 'array-contains', email).get().catch(function () { return { docs: [] }; }) : Promise.resolve({ docs: [] }),
      db().collection('notices').where('to', '==', 'all').get().catch(function () { return { docs: [] }; }),
      db().collection('notices').where('to', '==', u.uid).get().catch(function () { return { docs: [] }; }),
      db().collection('payments').where('uid', '==', u.uid).get().catch(function () { return { docs: [] }; }),
      SA.reloadSub().catch(function () { })
    ]).then(function (r) {
      var mine = r[0].docs.map(function (d) { return { id: d.id, data: d.data() }; }), ids = {};
      mine.forEach(function (o) { ids[o.id] = 1; });
      var invited = r[1].docs.filter(function (d) { return !ids[d.id]; }).map(function (d) { return { id: d.id, data: d.data() }; });
      var seen = {}; try { seen = JSON.parse(localStorage.getItem('sa-seen-' + u.uid) || '{}'); } catch (e) { }
      var notes = r[2].docs.concat(r[3].docs).map(function (d) { var x = d.data(); x.id = d.id; return x; })
        .filter(function (n) { return !seen[n.id]; }).sort(function (a, b) { return tsMs(b.at) - tsMs(a.at); }).slice(0, 5);
      var pending = r[4].docs.some(function (d) { return d.data().status === 'PENDING'; });
      return { mine: mine, invited: invited, notes: notes, pending: pending };
    });
  }

  SA.dashboard = function () {
    var u = window.FB.user;
    SA.page(topBar(headerRight('dash')) + '<div class="sa-wrap" style="padding:26px 20px"><div class="muted">Ачаалж байна…</div></div>');
    SA.wireHeader();
    var tk = SA.tok;
    return loadOrgs(u).then(function (D) {
      if (tk !== SA.tok) return;
      var st = SA.subState(SA.sub), owned = D.mine.filter(function (o) { return o.data.owner === u.uid; });
      // Хуучин (SaaS-аас өмнөх) өөрийн байгууллагыг профайлын жагсаалтад нэмнэ — хязгаар, тоо зөв гарна
      var pids = (SA.profile && SA.profile.orgIds) || [], miss = owned.filter(function (o) { return pids.indexOf(o.id) < 0; }).map(function (o) { return o.id; });
      if (miss.length) db().collection('profiles').doc(u.uid).update({ orgIds: FV().arrayUnion.apply(null, miss) }).then(function () { SA.profile.orgIds = pids.concat(miss); }, function () { });
      // Зөвхөн бусдын байгууллагад ажилладаг хүнд өөрийн туршилт/хугацааны анхааруулга хэрэггүй
      var memberOnly = !owned.length && D.mine.length > 0;
      var limit = SA.sub && SA.sub.unlimited ? '∞' : (SA.sub ? SA.sub.maxOrgs : 0);
      var q = '';
      var card = function (o) {
        var d = o.data, own = d.owner === u.uid, role = own ? 'owner' : (((d.members || {})[u.uid] || {}).role === 'viewer' ? 'viewer' : 'editor');
        var badge = { owner: '<span class="sa-badge acc">Эзэмшигч</span>', editor: '<span class="sa-badge info">Засах эрх</span>', viewer: '<span class="sa-badge">Зөвхөн харах</span>' }[role];
        return '<div class="sa-card sa-org" data-open="' + esc(o.id) + '" data-q="' + esc(((d.name || '') + ' ' + (d.regNo || '')).toLowerCase()) + '"><div class="hd"><div class="oic">' + I('info', 20) + '</div><div class="grow"><h3>' + esc(d.name) + '</h3><div class="m">РД: ' + esc(d.regNo || '—') + ' · ' + esc(d.entityType || 'ХХК') + (d.sector ? ' · ' + esc(d.sector) : '') + '</div></div>' + badge + '</div>' +
          '<div class="ft"><span>' + I('cps', 14) + ' ' + (d.memberUids || []).length + ' гишүүн' + (own ? '' : ' · ' + esc(((d.members || {})[d.owner] || {}).email || '')) + '</span><span>' + (own ? '<a href="javascript:void 0" data-del="' + esc(o.id) + '" title="Устгах" style="color:var(--muted);margin-right:12px">' + I('trash', 15) + '</a>' : '') + '<b>Нээх ' + I('arrowR', 14) + '</b></span></div></div>';
      };
      var html = topBar(headerRight('dash')) + '<div class="sa-wrap" style="padding:26px 20px 60px">' + (memberOnly && !D.pending ? '' : subBanner(st, D.pending)) +
        D.notes.map(function (n) { return '<div class="sa-note"><span>' + I('bell', 18) + '</span><div class="grow"><b>' + esc(n.title) + '</b>' + esc(n.message) + '<div class="small muted">' + dtstr(tsMs(n.at)) + '</div></div><a href="javascript:void 0" data-seen="' + esc(n.id) + '" title="Нуух">✕</a></div>'; }).join('') +
        '<div class="sa-g4 sa-kpis">' +
        '<div class="sa-card sa-kpi"><div class="l">Миний байгууллага</div><div class="v">' + owned.length + ' <small>/ ' + limit + '</small></div></div>' +
        '<div class="sa-card sa-kpi"><div class="l">Хандах эрхтэй нийт</div><div class="v" style="color:var(--ok)">' + D.mine.length + '</div></div>' +
        '<div class="sa-card sa-kpi"><div class="l">Одоогийн багц</div><div class="v" style="color:var(--accent)">' + esc(SA.planName(SA.sub)) + '</div></div>' +
        '<div class="sa-card sa-kpi"><div class="l">Эрх дуусах</div><div class="v" style="font-size:19px;' + (st.ok ? '' : 'color:var(--err)') + '">' + I('calendar', 18) + ' ' + (st.unlimited || st.legacy ? 'Хугацаагүй' : dstr(st.exp)) + (st.unlimited || st.legacy ? '' : ' <small>(' + (st.days >= 0 ? st.days + ' хоног' : 'дууссан') + ')</small>') + '</div></div></div>' +
        (D.invited.length ? '<div class="sa-h"><h2>Танд ирсэн урилга</h2></div><div class="sa-g3">' + D.invited.map(function (o) {
          var em = String(u.email || '').toLowerCase(), r = ((o.data.inviteRoles || {})[em]) === 'viewer' ? '«Зөвхөн харах»' : '«Засах»';
          return '<div class="sa-card"><div class="row"><div class="grow"><b>' + esc(o.data.name) + '</b><div class="small muted">' + r + ' эрхээр урьсан</div></div><button class="btn pri" data-join="' + esc(o.id) + '">Нэгдэх</button></div></div>';
        }).join('') + '</div>' : '') +
        '<div class="sa-h"><h2>Байгууллагууд</h2><div class="sa-search"><input class="inp" id="saQ" placeholder="Нэр, регистрээр хайх…"></div><span class="grow"></span><button class="btn pri" id="saNew">＋ Шинэ байгууллага</button></div>' +
        (D.mine.length ? '<div class="sa-g3" id="saOrgs">' + D.mine.map(card).join('') + '</div>' : '<div class="sa-empty"><div style="color:var(--accent)">' + I('info', 36) + '</div><p>Одоогоор байгууллага алга байна.<br>«＋ Шинэ байгууллага» дарж эхний харилцагчаа нэмнэ үү.</p></div>') +
        '</div>';
      SA.page(html); SA.wireHeader();
      $('#saQ').oninput = function () { q = this.value.trim().toLowerCase(); $$('[data-q]').forEach(function (c) { c.style.display = !q || c.dataset.q.indexOf(q) >= 0 ? '' : 'none'; }); };
      $$('[data-open]').forEach(function (c) { c.onclick = function (e) { if (e.target.closest('[data-del]')) return; SA.openOrg(c.dataset.open); }; });
      $$('[data-seen]').forEach(function (a) { a.onclick = function () { var s = {}; try { s = JSON.parse(localStorage.getItem('sa-seen-' + u.uid) || '{}'); } catch (e) { } s[a.dataset.seen] = 1; localStorage.setItem('sa-seen-' + u.uid, JSON.stringify(s)); a.closest('.sa-note').remove(); }; });
      $$('[data-join]').forEach(function (b) { b.onclick = function () { SA.joinOrg(b.dataset.join, D.invited).then(function (id) { SA.openOrg(id); }, function (e) { SA.toast(SA.err(e), 'e'); }); }; });
      $$('[data-del]').forEach(function (a) { a.onclick = function () { var o = D.mine.filter(function (x) { return x.id === a.dataset.del; })[0]; SA.deleteOrg(o); }; });
      $('#saNew').onclick = function () {
        if (!st.ok) return SA.toast(st.suspended ? 'Эрх түр хаагдсан тул байгууллага нэмэх боломжгүй' : 'Эрхийн хугацаа дууссан — эхлээд сунгана уу', 'e');
        if (!(SA.sub && SA.sub.unlimited) && SA.sub && owned.length >= SA.sub.maxOrgs) {
          return SA.confirm('Хязгаарт хүрсэн', 'Таны «' + SA.planName(SA.sub) + '» багц ' + SA.sub.maxOrgs + ' байгууллага хүртэл зөвшөөрнө. Илүү олон байгууллага нэмэхийн тулд том багц сонгоно уу.', { ok: 'Багц сонгох' }).then(function (y) { if (y) location.hash = '#billing'; });
        }
        SA.newOrgModal();
      };
    }, function (e) {
      SA.page(topBar(headerRight('dash')) + '<div class="sa-wrap" style="padding:26px 20px"><div class="sa-banner err"><div class="grow"><b>Ачаалж чадсангүй</b>' + esc(SA.err(e)) + '</div><button class="btn" onclick="location.reload()">↻ Дахин</button></div></div>');
      SA.wireHeader();
    });
  };

  SA.openOrg = function (id) { location.href = location.pathname + '?org=' + encodeURIComponent(id); };

  SA.joinOrg = function (id, invited) {
    var u = window.FB.user, em = String(u.email || '').toLowerCase();
    var verified = u.emailVerified || (u.providerData || []).some(function (p) { return p.providerId === 'google.com'; });
    if (!verified) return u.sendEmailVerification().then(function () { throw new Error('Урилгаар нэгдэхийн тулд имэйлээ баталгаажуулна уу — ' + em + ' хаягт холбоос илгээлээ. Дарсны дараа хуудсаа дахин ачаална уу.'); });
    var o = (invited || []).filter(function (x) { return x.id === id; })[0] || { data: {} };
    var ref = db().collection('orgs').doc(id), upd = { memberUids: FV().arrayUnion(u.uid) };
    upd['members.' + u.uid] = { email: em, name: u.displayName || u.email || '', role: (o.data.inviteRoles || {})[em] || 'editor' };
    return ref.update(upd).then(function () { return id; });
  };

  SA.newOrgModal = function () {
    var u = window.FB.user;
    var m = SA.modal('Шинэ байгууллага', '<div id="saNErr"></div>' +
      '<label class="f">Байгууллагын нэр *<input class="inp" id="nName" placeholder="Жишээ: Алтан Орд ХХК"></label>' +
      '<div class="g2"><label class="f">Регистрийн дугаар<input class="inp" id="nReg" placeholder="7 оронтой" inputmode="numeric"></label><label class="f">Хэлбэр<select class="inp" id="nType"><option>ХХК</option><option>ХК</option><option>ТББ</option><option>ЗГБ</option><option>ХЗХ</option><option>Хувь хүн</option></select></label></div>' +
      '<label class="f">Үйл ажиллагааны чиглэл<input class="inp" id="nSec" placeholder="Жишээ: Худалдаа, үйлчилгээ"></label>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:6px"><button class="btn" id="nNo">Болих</button><button class="btn pri" id="nOk">Үүсгэх</button></div>');
    m.el.querySelector('#nNo').onclick = m.close;
    setTimeout(function () { m.el.querySelector('#nName').focus(); }, 30);
    m.el.querySelector('#nOk').onclick = function () {
      var b = this, name = m.el.querySelector('#nName').value.trim(), reg = m.el.querySelector('#nReg').value.trim();
      var box = m.el.querySelector('#saNErr');
      if (!name) { box.innerHTML = '<div class="sa-msg e">Нэр оруулна уу</div>'; return; }
      if (reg && !/^[0-9]{7}$/.test(reg)) { box.innerHTML = '<div class="sa-msg e">Регистр 7 оронтой тоо байна</div>'; return; }
      b.disabled = true;
      var ref = db().collection('orgs').doc(), em = String(u.email || '').toLowerCase();
      var data = { name: name, regNo: reg, entityType: m.el.querySelector('#nType').value, sector: m.el.querySelector('#nSec').value.trim(), owner: u.uid, ownerEmail: em,
        memberUids: [u.uid], members: {}, invites: [], inviteRoles: {}, created: FV().serverTimestamp() };
      data.members[u.uid] = { email: em, name: u.displayName || (SA.profile && SA.profile.name) || em, role: 'owner' };
      var batch = db().batch();
      batch.set(ref, data);
      batch.update(db().collection('profiles').doc(u.uid), { orgIds: FV().arrayUnion(ref.id) });
      batch.commit().then(function () { SA.openOrg(ref.id); }, function (e) { b.disabled = false; box.innerHTML = '<div class="sa-msg e">' + esc(SA.err(e)) + '</div>'; });
    };
  };

  SA.deleteOrg = function (o) {
    if (!o) return;
    if (!SA.subState(SA.sub).ok) return SA.toast('Эрхийн хугацаа дууссан/хаагдсан үед байгууллага устгах боломжгүй — эхлээд эрхээ сунгана уу (өгөгдөл хадгалагдсан хэвээр).', 'e');
    SA.confirm('Байгууллага устгах', '«' + o.data.name + '» байгууллага болон түүний БҮХ өгөгдөл (журнал, тайлан, тохиргоо) бүрмөсөн устна. Буцаах боломжгүй.\n\nУстгахаас өмнө байгууллагыг нээж «Тохиргоо → Өгөгдөл, нөөц» хэсгээс нөөц (JSON) татахыг зөвлөж байна.',
      { danger: true, ok: 'Бүрмөсөн устгах', typed: o.data.name }).then(function (y) {
        if (!y) return;
        SA.toast('Устгаж байна…');
        var P = 'orgs/' + o.id + '/', u = window.FB.user;
        Promise.all(['rows', 'kv', 'journal', 'tables'].map(function (c) { return db().collection(P + c).get(); })).then(function (snaps) {
          var refs = []; snaps.forEach(function (s) { s.docs.forEach(function (d) { refs.push(d.ref); }); });
          var chunks = []; for (var i = 0; i < refs.length; i += 400) chunks.push(refs.slice(i, i + 400));
          return chunks.reduce(function (p, ch) { return p.then(function () { var b = db().batch(); ch.forEach(function (r) { b.delete(r); }); return b.commit(); }); }, Promise.resolve());
        }).then(function () {
          var b = db().batch();
          b.delete(db().collection('orgs').doc(o.id));
          b.update(db().collection('profiles').doc(u.uid), { orgIds: FV().arrayRemove(o.id) });
          return b.commit();
        }).then(function () { SA.toast('🗑 «' + o.data.name + '» устгагдлаа', 's'); SA.dashboard(); }, function (e) { SA.toast(SA.err(e), 'e'); });
      });
  };

  // ---------- маршрут (#billing, #admin) ----------
  SA.tok = 0;
  SA.route = function () {
    SA.tok++;
    var h = location.hash.replace(/^#/, '');
    if (h.indexOf('billing') === 0) return SA.billing ? SA.billing() : SA.dashboard();
    if (h.indexOf('admin') === 0 && SA.isAdmin()) return SA.admin ? SA.admin(h.split('/')[1]) : SA.dashboard();
    return SA.dashboard();
  };
  SA.startPortal = function () {
    window.addEventListener('hashchange', function () { if (!/[?&]org=/.test(location.search)) SA.route(); });
    return SA.route();
  };
})();
