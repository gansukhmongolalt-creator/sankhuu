// ============================================================
VIEWS.journal = function (el) {
  var r = S.res, P = S.params;
  var f = P.f || '', q = (P.q || '').toLowerCase(), m = P.m || '', acc = P.acc || '';
  var rows = r.rows.filter(function (x) {
    if (f === 'error' && !x.errors.length) return false;
    if (f === 'warn' && !x.warns.length) return false;
    if (f === 'info' && !x.infos.length) return false;
    if (m && +String(x.date).substr(5, 2) !== +m) return false;
    if (acc && x.dt !== acc && x.kt !== acc) return false;
    if (q) { var hay = [x.date, x.doc, x.desc, x.dt, x.kt, accName(x.dt), accName(x.kt), x.amt, cpName(x.cpEff)].join(' ').toLowerCase(); if (hay.indexOf(q) < 0) return false; }
    return true;
  }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.doc < b.doc ? -1 : a.doc > b.doc ? 1 : a._i - b._i); });
  if (S.jSort) {
    var jk = S.jSort.k, jd = S.jSort.dir === 'desc' ? -1 : 1;
    var jv = function (x) {
      if (jk === 'cp') return cpName(x.cpEff); if (jk === 'dt' || jk === 'kt') return x[jk] + ' ' + accName(x[jk]);
      if (jk === 'status') return x.errors.length ? 0 : x.warns.length ? 1 : x.infos.length ? 2 : 3;
      return x[jk];
    };
    rows.sort(function (a, b) { var A = jv(a), B = jv(b); var c = typeof A === 'number' && typeof B === 'number' ? A - B : String(A == null ? '' : A).localeCompare(String(B == null ? '' : B), 'mn', { numeric: true }); return c * jd || a._i - b._i; });
  }
  var total = rows.reduce(function (s, x) { return s + (x.ok ? x.amt : 0); }, 0);
  var shown = rows.slice(0, S.jPage);
  var months = '<option value="">Бүх сар</option>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (i) { return '<option value="' + i + '"' + (+m === i ? ' selected' : '') + '>' + i + '-р сар</option>'; }).join('');
  var fl = [['', 'Бүгд'], ['error', '❌ Алдаатай (' + r.summary.errorRows + ')'], ['warn', '⚠ Анхааруулга (' + r.summary.warnRows + ')'], ['info', 'ℹ Үеэс гадуур']];
  var h = page('Журнал бичилт', 'Нэг мөр = нэг Дт, нэг Кт, нэг дүн. Нийлмэл бичилт (НӨАТ, цалин) — нэг баримтад олон мөр. Баримтын дугаар автоматаар (КО/КЗ/БО/БЗ/ЖБ).',
    '<button class="btn" id="jImp">📋 Excel-ээс буулгах</button>' + exportTools('Журнал', '#tJ') + '<button class="btn pri" id="jNew">＋ Шинэ бичилт <span class="small" style="opacity:.7">(N)</span></button>');
  h += '<div class="row mb"><input class="inp" id="jQ" placeholder="🔍 Хайх: утга, данс, дүн, баримт, харилцагч…" value="' + esc(P.q || '') + '" style="max-width:340px"><select class="inp" id="jM" style="width:130px">' + months + '</select>' +
    '<input class="inp" id="jAcc" list="dlAcc" placeholder="Данс шүүх" value="' + esc(acc ? accLabel(acc) : '') + '" style="width:230px">' +
    fl.map(function (x) { return '<span class="chip link ' + (f === x[0] ? 'info' : 'gray') + '" data-f="' + x[0] + '">' + x[1] + '</span>'; }).join('') +
    '<span class="grow"></span><span class="muted small">' + rows.length + ' мөр · Нийт ' + fmt(total) + '</span></div>';
  var prevDoc = null;
  h += '<div class="tbl-wrap" style="max-height:calc(100vh - 260px)"><table class="t" id="tJ"><thead><tr><th>№</th><th>Огноо</th><th>Баримт №</th><th>Гүйлгээний утга</th><th>Дебет данс</th><th>Кредит данс</th><th class="num">Дүн (₮)</th><th>Харилцагч</th><th>МГТ</th><th></th></tr></thead><tbody>' +
    shown.map(function (x, i) {
      var key = x.date + x.doc; var gs = key !== prevDoc; prevDoc = key;
      var msg = x.errors.concat(x.warns, x.infos).join(' · ');
      var ico = x.errors.length ? '❌' : x.warns.length ? '⚠️' : x.infos.length ? 'ℹ️' : (x.locked ? '🔒' : '');
      return '<tr class="click ' + (x.errors.length ? 'err ' : x.warns.length ? 'warn ' : '') + (gs ? 'grpstart' : '') + '" data-grp="' + esc(x.grp) + '" data-i="' + x._i + '" title="' + esc(msg) + '"><td class="muted small">' + (x._i + 1) + '</td><td style="white-space:nowrap">' + esc(x.date) + '</td><td><b>' + esc(x.doc) + '</b></td><td class="wrap">' + esc(x.desc) + (msg ? '<div class="small" style="color:' + (x.errors.length ? 'var(--err)' : 'var(--warn)') + '">' + esc(msg) + '</div>' : '') + '</td><td>' + esc(accLabel(x.dt)) + '</td><td>' + esc(accLabel(x.kt)) + '</td>' + numCell(x.amt) + '<td class="small">' + esc(cpName(x.cpEff)) + (x.cpAuto ? ' <span class="muted">(авто)</span>' : '') + '</td><td class="small">' + esc(x.cfCode || '') + '</td><td>' + ico + '</td></tr>';
    }).join('') + '</tbody><tfoot><tr><td colspan="6">Нийт (' + rows.length + ' мөр)</td>' + numCell(total) + '<td colspan="3"></td></tr></tfoot></table></div>' +
    (rows.length > shown.length ? '<div class="row mt"><button class="btn" id="jMore">Цааш харах (' + (rows.length - shown.length) + ' мөр)</button></div>' : '');
  el.innerHTML = h;
  var setP = function (k, v) { var p = JSON.parse(JSON.stringify(S.params)); if (v) p[k] = v; else delete p[k]; go('journal?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&')); };
  var qt; $('#jQ').oninput = function () { var v = this.value; clearTimeout(qt); qt = setTimeout(function () { setP('q', v); setTimeout(function () { var i = $('#jQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0); }, 350); };
  $('#jM').onchange = function () { setP('m', this.value); };
  $('#jAcc').onchange = function () { setP('acc', codeOf(this.value)); };
  $$('[data-f]').forEach(function (c) { c.onclick = function () { setP('f', c.dataset.f); }; });
  $$('#tJ tbody tr').forEach(function (tr) { tr.onclick = function () { openEntry(tr.dataset.grp, +tr.dataset.i); }; });
  $('#jNew').onclick = function () { openEntry(); };
  $('#jImp').onclick = openImport;
  if ($('#jMore')) $('#jMore').onclick = function () { S.jPage += 500; render(); };
  if (P.open) { var g = P.open; setTimeout(function () { openEntry(g); }, 50); }
};
document.addEventListener('keydown', function (e) {
  if (e.key === 'n' || e.key === 'N') { var t = e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || $('.ov')) return; if (S.route === 'journal' || S.route === 'dash') { e.preventDefault(); openEntry(); } }
});

/** Firebase-д зөвхөн эзэмшигч хийх үйлдэл мөн эсэх (бусад орчинд үргэлж зөвшөөрнө) */
function ownerOK() { return !(window.FB && window.FB.isOwner) || window.FB.isOwner(); }
var OWNER_NOTE = '👑 Зөвхөн байгууллагын эзэмшигч';

// ---------- Шинэ бичилт / засах ----------
function openEntry(grp, idx) {
  var d = S.data;
  var existing = grp ? d.journal.filter(function (j) { return j.grp === grp; }) : [];
  if (grp && !existing.length && idx != null) { var j0 = d.journal[idx]; if (j0) existing = [j0]; }
  var locked = existing.length && d.info.lockDate && existing.some(function (j) { return j.date <= d.info.lockDate; });
  var lastDate = S.lastEntryDate || (d.info.end && today() > d.info.end ? d.info.end : today());
  var st = { date: existing[0] ? existing[0].date : lastDate, doc: existing[0] ? existing[0].doc : '', cp: '',
    lines: existing.length ? existing.map(function (j) { return { desc: j.desc, dt: j.dt, kt: j.kt, amt: j.amt, cp: j.cp, cf: j.cf }; }) : [{ desc: '', dt: '', kt: '', amt: '', cp: '', cf: '' }] };
  var tplOpts = d.templates.map(function (t) { return '<option value="' + esc(t.desc) + '">' + esc(t.cat) + ' · ' + esc(t.dt) + ' → ' + esc(t.kt) + '</option>'; }).join('');
  var e0 = existing[0] || {}, isMail = function (x) { return String(x || '').indexOf('@') > 0; };
  var who = existing.length && e0.created ? '<div class="small muted mb">🕓 Бүртгэсэн: ' + esc(e0.created) + (isMail(e0.user) ? ' · ' + esc(e0.user) : '') + (e0.edited ? ' &nbsp;·&nbsp; ✎ Сүүлд зассан: ' + esc(e0.edited) + (isMail(e0.editedBy) ? ' · ' + esc(e0.editedBy) : '') : '') + '</div>' : '';
  var body = who + (locked ? '<div class="chip err mb">🔒 Энэ баримт хаагдсан үед (' + d.info.lockDate + ') хамаарах тул засах боломжгүй</div>' : '') +
    '<div class="grid g4 mb"><label class="f">Огноо <span class="req">*</span><input class="inp" type="date" id="eDate" value="' + esc(st.date) + '"></label>' +
    '<label class="f">Баримт № <input class="inp ' + (st.doc ? '' : 'auto') + '" id="eDoc" value="' + esc(st.doc) + '" placeholder="Хадгалахад автоматаар"><span class="hint" id="eDocHint"></span></label>' +
    '<label class="f">Харилцагч (бүх мөрөнд) <input class="inp" id="eCp" list="dlCp" placeholder="Сонгох / хайх"></label>' +
    '<label class="f">Гүйлгээний загвар 📚 <input class="inp" id="eTpl" list="dlTpl" placeholder="Загвар хайх: «цалин», «НӨАТ»…"><datalist id="dlTpl">' + tplOpts + '</datalist></label></div>' +
    '<div class="tbl-wrap" style="max-height:none"><table class="t edit nosort" id="eLines"><thead><tr><th style="width:28px">#</th><th style="min-width:200px">Гүйлгээний утга</th><th style="min-width:210px">Дебет данс</th><th style="min-width:210px">Кредит данс</th><th class="num" style="width:150px">Дүн (₮)</th><th style="min-width:150px">Харилцагч</th><th style="width:110px">МГТ код</th><th style="width:30px"></th></tr></thead><tbody></tbody>' +
    '<tfoot><tr><td></td><td colspan="3"><button class="btn sm" id="eAdd">＋ Мөр</button> <button class="btn sm" id="eVat" title="Сонгосон (сүүлийн) мөрийн НӨАТ орсон дүнг цэвэр дүн + НӨАТ мөр болгож салгана">✂ НӨАТ салгах (10%)</button> <button class="btn sm" id="ePay">👷 Цалингийн бичилт</button></td><td class="num" id="eTot"></td><td colspan="3" id="eMsg" class="small"></td></tr></tfoot></table></div>' +
    '<div class="hint mt">Зөвлөгөө: дүнгийн нүдэнд <b>3500000*11.5%</b> гэж бичээд <b>=</b> дарвал бодно · Enter — дараагийн нүд · Ctrl+S — хадгалах · Esc — хаах</div>';
  var foot = (existing.length && !locked ? '<button class="btn danger" id="eDel">🗑 Устгах</button>' : '') + '<span class="grow"></span><button class="btn" data-x>Болих</button>' +
    (locked ? '' : '<button class="btn" id="eSaveNew">Хадгалаад шинэ</button><button class="btn pri" id="eSave">💾 Хадгалах</button>');
  var M = modal({ title: existing.length ? 'Баримт засах — ' + esc(st.doc) : 'Шинэ журнал бичилт', body: body, foot: foot, backdrop: false });
  var tb = $('#eLines tbody', M.el);
  var focusRow = 0;

  function cfOptions(sel) { return '<option value="">авто</option>' + d.cfCodes.map(function (c) { return '<option value="' + c.code + '"' + (c.code === sel ? ' selected' : '') + ' title="' + esc(c.name) + '">' + c.code + ' ' + esc(c.name.slice(0, 26)) + '</option>'; }).join(''); }
  function draw() {
    tb.innerHTML = st.lines.map(function (l, i) {
      return '<tr data-r="' + i + '"><td class="muted small">' + (i + 1) + '</td><td><input class="inp" data-k="desc" value="' + esc(l.desc) + '"></td><td><input class="inp" data-k="dt" list="dlAcc" value="' + esc(l.dt ? accLabel(l.dt) : '') + '"></td><td><input class="inp" data-k="kt" list="dlAcc" value="' + esc(l.kt ? accLabel(l.kt) : '') + '"></td><td><input class="inp num" data-k="amt" value="' + (l.amt ? (+l.amt).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '') + '"></td><td><input class="inp" data-k="cp" list="dlCp" value="' + esc(l.cp ? l.cp + ' ' + cpName(l.cp) : '') + '"></td><td><select class="inp" data-k="cf">' + cfOptions(l.cf) + '</select></td><td><button class="btn ghost sm" data-del="' + i + '" title="Мөр устгах">✕</button></td></tr><tr class="sub" data-msg="' + i + '"><td></td><td colspan="7" class="small" style="padding:0 10px 6px"></td></tr>';
    }).join('');
    $$('input,select', tb).forEach(function (x) {
      var i = +x.closest('tr').dataset.r, k = x.dataset.k;
      x.addEventListener('focus', function () { focusRow = i; if (k === 'amt') { S.lastNumInput = x; var v = parseNum(x.value); x.value = v ? String(v) : ''; x.select(); } });
      x.addEventListener('change', function () { read(x, i, k); validate(); });
      x.addEventListener('input', function () { if (k === 'amt' || k === 'desc') { read(x, i, k); validate(); } });
      x.addEventListener('blur', function () { if (k === 'amt') { var v = parseNum(x.value); x.value = v ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''; } if (k === 'dt' || k === 'kt') { var c = codeOf(x.value); if (S.res.ix.acc[c]) x.value = accLabel(c); } });
      x.addEventListener('keydown', function (e) {
        if (k === 'amt' && e.key === '=') { e.preventDefault(); try { x.value = String(evalExpr(x.value)); read(x, i, k); validate(); } catch (er) { toast('Илэрхийлэл буруу', 'e'); } }
        if (e.key === 'Enter') {
          e.preventDefault(); read(x, i, k);
          var all = $$('input,select', tb); var n = all.indexOf(x);
          if (n === all.length - 1 || (k === 'cf' && i === st.lines.length - 1)) { addLine(); } else all[n + 1].focus();
        }
      });
    });
    $$('[data-del]', tb).forEach(function (b) { b.onclick = function () { st.lines.splice(+b.dataset.del, 1); if (!st.lines.length) st.lines.push({ desc: '', dt: '', kt: '', amt: '', cp: '', cf: '' }); draw(); validate(); }; });
    validate();
  }
  function read(x, i, k) {
    var l = st.lines[i]; if (!l) return;
    if (k === 'amt') l.amt = parseNum(x.value);
    else if (k === 'dt' || k === 'kt') l[k] = codeOf(x.value);
    else if (k === 'cp') l.cp = codeOf(x.value);
    else l[k] = x.value;
    if (k === 'desc') { var t = d.templates.filter(function (t) { return t.desc === x.value; })[0]; if (t && !l.dt && !l.kt) { l.dt = t.dt; l.kt = t.kt; if (t.cf) l.cf = t.cf; var tr = x.closest('tr'); $('[data-k=dt]', tr).value = accLabel(t.dt); $('[data-k=kt]', tr).value = accLabel(t.kt); } }
  }
  function addLine(copy) {
    var last = st.lines[st.lines.length - 1] || {};
    st.lines.push({ desc: copy ? last.desc : '', dt: '', kt: '', amt: '', cp: last.cp || '', cf: '' });
    draw(); var rows = $$('tr[data-r]', tb); var lr = rows[rows.length - 1]; if (lr) $('[data-k=desc]', lr).focus();
  }
  function validate() {
    var date = $('#eDate', M.el).value, tot = 0, bad = 0;
    var tmp = { accounts: d.accounts };
    var pref = 'ЖБ';
    st.lines.forEach(function (l, i) {
      var e = [], w = [];
      var A = S.res.ix.acc[l.dt], B = S.res.ix.acc[l.kt];
      if (!l.desc) e.push('утга хоосон');
      if (!A) e.push(l.dt ? 'Дт данс олдсонгүй' : 'Дт данс сонгоно');
      if (!B) e.push(l.kt ? 'Кт данс олдсонгүй' : 'Кт данс сонгоно');
      if (l.dt && l.dt === l.kt) e.push('Дт = Кт');
      if (!(+l.amt > 0)) e.push('дүн оруулна');
      var info = [];
      if (A && B) {
        var p = Engine.docPrefix(tmp, l.dt, l.kt); if (pref === 'ЖБ' && p !== 'ЖБ') pref = p;
        var ca = Engine.isCashLine(A), cb = Engine.isCashLine(B);
        if (ca !== cb) { var code = l.cf || (ca ? B.cfIn : A.cfOut); var nm = (d.cfCodes.filter(function (c) { return c.code === code; })[0] || {}).name; info.push('МГТ: ' + (code ? code + ' ' + (nm || '') : '⚠ код алга — сонгоно уу')); if (!code) e.push('МГТ код'); }
        var req = d.requiredCpAccounts || [];
        if ((req.indexOf(l.dt) >= 0 || req.indexOf(l.kt) >= 0) && !l.cp) w.push('харилцагч сонгоно уу');
      }
      var msgTd = $('tr[data-msg="' + i + '"] td:nth-child(2)', tb);
      if (msgTd) msgTd.innerHTML = (e.length ? '<span style="color:var(--err)">❌ ' + e.join(', ') + '</span> ' : '') + (w.length ? '<span style="color:var(--warn)">⚠ ' + w.join(', ') + '</span> ' : '') + (info.length ? '<span class="muted">' + esc(info.join(' · ')) + '</span>' : '');
      if (e.length) bad++;
      tot += +l.amt || 0;
    });
    $('#eTot', M.el).textContent = fmt(tot);
    var lockMsg = d.info.lockDate && date && date <= d.info.lockDate ? '🔒 Огноо хаасан үед байна' : (d.info.start && date && (date < d.info.start || date > d.info.end) ? 'ℹ Тайлант үеэс гадуур' : '');
    $('#eMsg', M.el).innerHTML = (bad ? '<span style="color:var(--err)">' + bad + ' мөр дутуу</span> ' : '<span style="color:var(--ok)">✔ Бэлэн</span> ') + (lockMsg ? '<span style="color:var(--err)">' + lockMsg + '</span>' : '');
    if (!st.doc) $('#eDocHint', M.el).textContent = 'Төрөл: ' + pref + ' — ' + ((d.docTypes.filter(function (x) { return x.prefix === pref; })[0] || {}).name || '');
    return bad === 0 && !(lockMsg && lockMsg.indexOf('🔒') === 0);
  }
  $('#eDate', M.el).onchange = validate;
  $('#eCp', M.el).onchange = function () { var c = codeOf(this.value); if (!c) return; st.lines.forEach(function (l) { var req = d.requiredCpAccounts || []; if (!l.cp && (req.indexOf(l.dt) >= 0 || req.indexOf(l.kt) >= 0 || !l.dt)) l.cp = c; }); draw(); };
  $('#eTpl', M.el).onchange = function () {
    var t = d.templates.filter(function (t) { return t.desc === $('#eTpl', M.el).value; })[0]; if (!t) return;
    var last = st.lines[st.lines.length - 1];
    var line = { desc: t.desc, dt: t.dt, kt: t.kt, amt: '', cp: codeOf($('#eCp', M.el).value) || '', cf: t.cf || '' };
    if (last && !last.desc && !last.dt && !last.kt && !last.amt) st.lines[st.lines.length - 1] = line; else st.lines.push(line);
    $('#eTpl', M.el).value = ''; draw();
    var rows = $$('tr[data-r]', tb); $('[data-k=amt]', rows[rows.length - 1]).focus();
    if (t.note) toast('💡 ' + t.note);
  };
  $('#eAdd', M.el).onclick = function () { addLine(); };
  $('#eVat', M.el).onclick = function () {
    var i = Math.min(focusRow, st.lines.length - 1), l = st.lines[i];
    if (!(+l.amt > 0) || !l.dt || !l.kt) return toast('Эхлээд НӨАТ орсон нийт дүн, Дт, Кт дансаа оруулна уу', 'e');
    var sp = Engine.splitVat(+l.amt, 0.1);
    var A = S.res.ix.acc[l.dt], B = S.res.ix.acc[l.kt];
    var vat;
    if (B && B.type === 'Орлого') vat = { desc: (l.desc || 'Борлуулалт') + ' — НӨАТ', dt: l.dt, kt: '31031', amt: sp.vat, cp: l.cp, cf: '' };
    else if (A && (A.type === 'Зардал' || A.type === 'Хөрөнгө')) vat = { desc: (l.desc || 'Худалдан авалт') + ' — НӨАТ', dt: '12040', kt: l.kt, amt: sp.vat, cp: l.cp, cf: '' };
    else return toast('Энэ мөрөнд НӨАТ салгах боломжгүй (орлого эсвэл худалдан авалтын мөр байх ёстой)', 'e');
    l.amt = sp.net; st.lines.splice(i + 1, 0, vat); draw();
    toast('НӨАТ салгалаа: цэвэр ' + fmt(sp.net) + ' + НӨАТ ' + fmt(sp.vat), 's');
  };
  $('#ePay', M.el).onclick = function () { payrollWizard(function (lines) { var last = st.lines[st.lines.length - 1]; if (last && !last.dt && !last.amt) st.lines.pop(); st.lines = st.lines.concat(lines); draw(); }); };
  function save(andNew) {
    $$('input,select', tb).forEach(function (x) { read(x, +x.closest('tr').dataset.r, x.dataset.k); });
    if (!validate()) return toast('Дутуу мөрийг гүйцээнэ үү', 'e');
    var date = $('#eDate', M.el).value;
    var payload = { grp: grp || '', doc: $('#eDoc', M.el).value.trim(), lines: st.lines.map(function (l) { return { date: date, desc: l.desc, dt: l.dt, kt: l.kt, amt: l.amt, cp: l.cp, cf: l.cf }; }) };
    api('saveEntry', payload).then(function (r) {
      S.lastEntryDate = date;
      var j = S.data.journal; var first = -1, rest = [];
      j.forEach(function (x) { if (x.grp === r.grp) { if (first < 0) first = rest.length; } else rest.push(x); });
      S.data.journal = first < 0 ? rest.concat(r.rows) : rest.slice(0, first).concat(r.rows).concat(rest.slice(first));
      recompute(); M.close(); render();
      toast('Хадгаллаа: ' + r.doc + ' (' + r.rows.length + ' мөр)', 's');
      if (andNew) openEntry();
    }).catch(function () {});
  }
  if ($('#eSave', M.el)) { $('#eSave', M.el).onclick = function () { save(false); }; $('#eSaveNew', M.el).onclick = function () { save(true); }; }
  if ($('#eDel', M.el)) $('#eDel', M.el).onclick = function () {
    confirmDlg('«' + st.doc + '» баримтын ' + existing.length + ' мөрийг устгах уу?', { danger: true, ok: 'Устгах' }).then(function (y) {
      if (!y) return;
      api('deleteEntry', { grp: grp }).then(function () { S.data.journal = S.data.journal.filter(function (j) { return j.grp !== grp; }); recompute(); M.close(); render(); toast('Устгалаа', 's'); });
    });
  };
  M.el.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!locked) save(false); } });
  draw();
  setTimeout(function () { var f = $('[data-k=desc]', tb); if (f && !existing.length) $('#eTpl', M.el).focus(); }, 60);
}

function payrollWizard(cb) {
  var m = modal({ title: '👷 Цалингийн нийлмэл бичилт', size: 'sm', body:
    '<div class="grid g2"><label class="f">Нийт цалин (₮)<input class="inp num" id="pG" value="3,500,000"></label><label class="f">Олгох данс<select class="inp" id="pB"><option value="11020">11020 Харилцах данс</option><option value="11010">11010 Касс</option><option value="">Олголтгүй (зөвхөн бодолт)</option></select></label>' +
    '<label class="f">НДШ даатгуулагч %<input class="inp num" id="pE" value="11.5"></label><label class="f">НДШ ажил олгогч %<input class="inp num" id="pR" value="12.5"></label>' +
    '<label class="f">ХХОАТ %<input class="inp num" id="pT" value="10"></label><label class="f">ХХОАТ хөнгөлөлт (₮)<input class="inp num" id="pC" value="0"></label></div><div id="pPrev" class="mt small"></div>',
    foot: '<span class="grow"></span><button class="btn" data-x>Болих</button><button class="btn pri" id="pOk">Мөрүүд нэмэх</button>' });
  var calc = function () {
    var g = parseNum($('#pG').value), e = Math.round(g * parseNum($('#pE').value) / 100), r = Math.round(g * parseNum($('#pR').value) / 100);
    var t = Math.max(0, Math.round((g - e) * parseNum($('#pT').value) / 100) - parseNum($('#pC').value)), net = g - e - t;
    var lines = [
      { desc: 'Цалин бодсон', dt: '72010', kt: '31020', amt: g }, { desc: 'НДШ суутгасан (даатгуулагч)', dt: '31020', kt: '31040', amt: e },
      { desc: 'ХХОАТ суутгасан', dt: '31020', kt: '31032', amt: t }, { desc: 'Ажил олгогчийн НДШ', dt: '72020', kt: '31040', amt: r }];
    if ($('#pB').value) lines.push({ desc: 'Цалин олгосон', dt: '31020', kt: $('#pB').value, amt: net });
    lines = lines.filter(function (l) { return l.amt > 0; }).map(function (l) { l.cp = ''; l.cf = ''; return l; });
    $('#pPrev').innerHTML = '<table class="t">' + lines.map(function (l) { return '<tr><td>' + l.desc + '</td><td class="small muted">' + l.dt + ' → ' + l.kt + '</td>' + numCell(l.amt) + '</tr>'; }).join('') + '<tr class="tot"><td colspan="2">Гарт олгох</td>' + numCell(net) + '</tr></table><div class="hint mt">ХХОАТ-ын хөнгөлөлтийг цалингийн хэмжээнд тохируулан оруулна уу.</div>';
    return lines;
  };
  numInputs(m.el, calc, false); $('#pB').onchange = calc; calc();
  $('#pOk').onclick = function () { var l = calc(); m.close(); cb(l); };
}

function openImport() {
  var m = modal({ title: '📋 Excel / Sheets-ээс журнал буулгах', size: 'md', body:
    '<p class="small muted" style="margin-top:0">Excel-ээс дараах дарааллаар баганаа хуулж (Ctrl+C) доор буулгана (Ctrl+V). Гарчгийн мөр байж болно.<br><b>Огноо · Баримт № · Гүйлгээний утга · Дебет данс · Кредит данс · Дүн · Харилцагчийн код · МГТ код</b><br>Баримт № хоосон бол автоматаар дугаарлана. Ижил огноо + баримт № → нэг баримт.</p><textarea class="inp" id="impT" rows="10" placeholder="2026-01-05\tКО-0001\tБараа борлуулсан\t11010\t61010\t8000000"></textarea><div id="impP" class="mt small"></div>',
    foot: '<span class="grow"></span><button class="btn" data-x>Болих</button><button class="btn pri" id="impOk" disabled>Импорт хийх</button>' });
  var rows = [];
  $('#impT').oninput = function () {
    rows = []; var errs = 0;
    this.value.split(/\r?\n/).forEach(function (ln) {
      var c = ln.split('\t'); if (c.length < 6) return;
      var dt = String(c[0]).trim().replace(/\//g, '-').replace(/\./g, '-');
      if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(dt)) return;
      var p = dt.split('-'); dt = p[0] + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[2]).slice(-2);
      var r = { date: dt, doc: c[1].trim(), desc: c[2].trim(), dt: codeOf(c[3]), kt: codeOf(c[4]), amt: parseNum(c[5]), cp: codeOf(c[6] || ''), cf: (c[7] || '').trim() };
      r.bad = !S.res.ix.acc[r.dt] || !S.res.ix.acc[r.kt] || !(r.amt > 0) || !r.desc; if (r.bad) errs++;
      rows.push(r);
    });
    $('#impP').innerHTML = rows.length ? '<b>' + rows.length + '</b> мөр танигдлаа' + (errs ? ', <span style="color:var(--err)">' + errs + ' алдаатай (данс/дүн/утга)</span>' : ' ✅') + '<div class="tbl-wrap mt" style="max-height:220px"><table class="t">' + rows.slice(0, 50).map(function (r) { return '<tr class="' + (r.bad ? 'err' : '') + '"><td>' + r.date + '</td><td>' + esc(r.doc) + '</td><td>' + esc(r.desc) + '</td><td>' + r.dt + '</td><td>' + r.kt + '</td>' + numCell(r.amt) + '</tr>'; }).join('') + '</table></div>' : 'Мөр танигдсангүй';
    $('#impOk').disabled = !rows.length || errs > 0;
  };
  $('#impOk').onclick = function () { api('importJournal', { rows: rows }).then(function (r) { S.data.journal = r.journal; recompute(); m.close(); render(); toast(r.count + ' мөр импортлолоо', 's'); }); };
}

// ============================================================
//  ЕРӨНХИЙ ДЭВТЭР
// ============================================================
VIEWS.gl = function (el) {
  var code = S.params.acc || '', cp = S.params.cp || '';
  var h = page('Ерөнхий дэвтэр', 'Данс эсвэл харилцагчаар — огнооны дарааллаар өссөн үлдэгдэл. Мөр дээр дарж баримт руу очно.', code ? exportTools('ЕД_' + code, '#tGl') : '');
  h += '<div class="row mb"><input class="inp" id="glAcc" list="dlAcc" placeholder="Данс сонгох…" value="' + esc(code ? accLabel(code) : '') + '" style="max-width:360px"><input class="inp" id="glCp" list="dlCp" placeholder="Харилцагчаар шүүх (заавал биш)" value="' + esc(cp ? cp + ' ' + cpName(cp) : '') + '" style="max-width:300px">' + (cp ? '<button class="btn sm" id="glCpX">✕ Харилцагч</button>' : '') + '</div>';
  if (!code) {
    h += '<div class="tbl-wrap"><table class="t" id="tGlIdx"><thead><tr><th>Данс</th><th class="num">Эхний үлдэгдэл</th><th class="num">Дебет</th><th class="num">Кредит</th><th class="num">Эцсийн үлдэгдэл</th></tr></thead><tbody>' +
      S.res.tb.rows.filter(function (t) { return t.used; }).map(function (t) { return '<tr class="click" data-go="gl?acc=' + t.code + '"><td>' + t.code + ' ' + esc(t.name) + '</td>' + numCell(t.open) + numCell(t.tdt) + numCell(t.tkt) + numCell(t.close) + '</tr>'; }).join('') + '</tbody></table></div>';
    el.innerHTML = h;
  } else {
    var L = Engine.ledger(S.data, code, cp);
    h += '<div class="grid g4 mb"><div class="card kpi"><div class="l">Эхний үлдэгдэл</div><div class="v">' + fmt(L.open) + '</div></div><div class="card kpi"><div class="l">Дебет гүйлгээ</div><div class="v">' + fmt(L.tdt) + '</div></div><div class="card kpi"><div class="l">Кредит гүйлгээ</div><div class="v">' + fmt(L.tkt) + '</div></div><div class="card kpi"><div class="l">Эцсийн үлдэгдэл</div><div class="v">' + fmt(L.close) + '</div></div></div>';
    h += '<div class="tbl-wrap"><table class="t" id="tGl"><thead><tr><th>Огноо</th><th>Баримт</th><th>Гүйлгээний утга</th><th>Харьцсан данс</th><th>Харилцагч</th><th class="num">Дебет</th><th class="num">Кредит</th><th class="num">Үлдэгдэл</th></tr></thead><tbody>' +
      '<tr class="tot"><td colspan="7">Эхний үлдэгдэл</td>' + numCell(L.open) + '</tr>' +
      L.rows.map(function (r) { return '<tr class="click" data-i="' + r._i + '"><td style="white-space:nowrap">' + r.date + '</td><td>' + esc(r.doc) + '</td><td class="wrap">' + esc(r.desc) + '</td><td class="small">' + r.corr + ' ' + esc(r.corrName) + '</td><td class="small">' + esc(r.cpName) + '</td>' + numCell(r.dt) + numCell(r.kt) + numCell(r.bal) + '</tr>'; }).join('') +
      '</tbody><tfoot><tr><td colspan="5">Нийт / Эцсийн үлдэгдэл</td>' + numCell(L.tdt) + numCell(L.tkt) + numCell(L.close) + '</tr></tfoot></table></div>';
    el.innerHTML = h;
    $$('#tGl tr[data-i]').forEach(function (tr) { tr.onclick = function () { var j = S.data.journal[+tr.dataset.i]; if (j) openEntry(j.grp, +tr.dataset.i); }; });
  }
  $('#glAcc').onchange = function () { var c = codeOf(this.value); go('gl?acc=' + c + (cp ? '&cp=' + cp : '')); };
  $('#glCp').onchange = function () { var c = codeOf(this.value); go('gl?acc=' + code + (c ? '&cp=' + c : '')); };
  if ($('#glCpX')) $('#glCpX').onclick = function () { go('gl?acc=' + code); };
};

// ============================================================
//  ГҮЙЛГЭЭ БАЛАНС
// ============================================================
VIEWS.tb = function (el) {
  var all = S.params.all === '1', t = S.res.tb;
  var rows = t.rows.filter(function (x) { return all || x.used; });
  var groups = ['Хөрөнгө', 'Өр төлбөр', 'Эздийн өмч', 'Орлого', 'Зардал'];
  var h = page('Гүйлгээ баланс', 'Эхний үлдэгдэл + тайлант үеийн гүйлгээ = эцсийн үлдэгдэл. Дансан дээр дарж ерөнхий дэвтэр рүү.', '<label class="small row" style="gap:6px"><input type="checkbox" id="tbAll"' + (all ? ' checked' : '') + '> Бүх данс</label>' + exportTools('Гүйлгээ_баланс', '#tTb'));
  h += '<div class="tbl-wrap"><table class="t" id="tTb"><thead><tr><th rowspan="2">Код</th><th rowspan="2">Дансны нэр</th><th class="num" colspan="2" style="text-align:center">Эхний үлдэгдэл</th><th class="num" colspan="2" style="text-align:center">Гүйлгээ</th><th class="num" colspan="2" style="text-align:center">Эцсийн үлдэгдэл</th></tr><tr><th class="num">Дебет</th><th class="num">Кредит</th><th class="num">Дебет</th><th class="num">Кредит</th><th class="num">Дебет</th><th class="num">Кредит</th></tr></thead><tbody>';
  groups.forEach(function (g) {
    var gr = rows.filter(function (x) { return x.type === g; }); if (!gr.length) return;
    h += '<tr class="hdr"><td colspan="8">' + g + '</td></tr>';
    gr.forEach(function (x) { h += '<tr class="click" data-go="gl?acc=' + x.code + '"><td>' + x.code + '</td><td>' + esc(x.name) + '</td>' + numCell(x.odt) + numCell(x.okt) + numCell(x.tdt) + numCell(x.tkt) + numCell(x.cdt) + numCell(x.ckt) + '</tr>'; });
    var s = function (k) { return gr.reduce(function (a, x) { return a + x[k]; }, 0); };
    h += '<tr class="tot"><td></td><td>' + g + ' — дүн</td>' + numCell(s('odt')) + numCell(s('okt')) + numCell(s('tdt')) + numCell(s('tkt')) + numCell(s('cdt')) + numCell(s('ckt')) + '</tr>';
  });
  h += '</tbody><tfoot><tr><td></td><td>НИЙТ</td>' + numCell(t.total.odt) + numCell(t.total.okt) + numCell(t.total.tdt) + numCell(t.total.tkt) + numCell(t.total.cdt) + numCell(t.total.ckt) + '</tr></tfoot></table></div>';
  var ok = Math.abs(t.total.cdt - t.total.ckt) < 0.5 && Math.abs(t.total.odt - t.total.okt) < 0.5;
  h += '<div class="mt"><span class="chip ' + (ok ? 'ok' : 'err') + '">' + (ok ? '✅ Баланс тэнцэж байна' : '❌ Баланс зөрүүтэй') + '</span> <span class="small muted">Орлого, зардлын данс хаагдаагүй (тайлант үеийн ашиг СБТ-ийн хуримтлагдсан ашигт автоматаар орно)</span></div>';
  el.innerHTML = h;
  $('#tbAll').onchange = function () { go('tb' + (this.checked ? '?all=1' : '')); };
};

// ============================================================
//  САНХҮҮГИЙН ТАЙЛАН
// ============================================================
function repHead(title, sub) {
  var i = S.data.info;
  return '<div class="rh"><div>Сангийн сайдын 2017 оны<br>361 дүгээр тушаалын хавсралт</div><div style="text-align:right">Регистрийн дугаар: <b>' + esc(i.reg) + '</b><br>' + esc(i.name) + '</div></div><h2>' + title + '</h2><div class="rs">' + sub + '</div>';
}
function repSign() { var i = S.data.info; return '<div class="sign"><div>Захирал: ______________ / ' + esc(i.director || '') + ' /</div><div>Ерөнхий нягтлан бодогч: ______________ / ' + esc(i.accountant || '') + ' /</div></div>'; }
VIEWS.reports = function (el) {
  var tab = S.params.tab || 'bs', det = S.params.det === '1', r = S.res, i = S.data.info;
  var end = i.end || '', start = i.start || '';
  var tools = tab === 'all' ? (RICH ? '<button class="btn sm" data-print>🖨 Бүгдийг хэвлэх</button><button class="btn sm pri" data-xlsx="Санхүүгийн_тайлан_' + yr() + '" data-sel="#rTbs,#rTis,#rTcf,#rTeq" data-names="СБТ,ОДТ,МГТ,ӨӨТ">📗 Бүгдийг Excel (4 хуудас)</button>' : exportTools('Санхүүгийн_тайлан', '#rTbs')) : exportTools('Санхүүгийн_тайлан_' + tab, '#rT');
  var h = page('Санхүүгийн тайлан', 'Журналаас автоматаар · 361-р тушаалын маягтаар', '<label class="small row" style="gap:6px"><input type="checkbox" id="rDet"' + (det ? ' checked' : '') + '> Дансны задаргаа</label>' + tools);
  h += tabs([['cover', 'Нүүр'], ['bs', 'СБТ'], ['is', 'ОДТ'], ['cf', 'МГТ'], ['eq', 'ӨӨТ'], ['all', 'Бүгд (хэвлэх)']], tab, 'reports');
  var bsT = function () {
    return '<div class="rep">' + repHead('САНХҮҮГИЙН БАЙДЛЫН ТАЙЛАН', dateMn(end) + ' · (төгрөгөөр)') + '<table class="t" id="' + (tab === 'all' ? 'rTbs' : 'rT') + '"><thead><tr><th>Мөр</th><th>Үзүүлэлт</th><th class="num">Эхний үлдэгдэл</th><th class="num">Эцсийн үлдэгдэл</th></tr></thead><tbody>' +
      r.bs.rows.map(function (x) {
        var s = '<tr class="' + (x.header ? 'hdr' : x.total ? (x.line === '1.3' || x.line === '2.4' ? 'gtot' : 'tot') : '') + '"><td>' + x.line + '</td><td>' + esc(x.name) + '</td>' + (x.header ? '<td></td><td></td>' : numCell(x.open) + numCell(x.close)) + '</tr>';
        if (det) s += x.detail.map(function (dd) { return '<tr class="sub"><td></td><td>' + dd.code + ' ' + esc(dd.name) + '</td>' + numCell(dd.open) + numCell(dd.close) + '</tr>'; }).join('');
        return s;
      }).join('') + '</tbody></table>' + repSign() + '</div>';
  };
  var isT = function () {
    return '<div class="rep">' + repHead('ОРЛОГЫН ДЭЛГЭРЭНГҮЙ ТАЙЛАН', dateMn(end) + 'өөр дууссан тайлант үе · (төгрөгөөр)') + '<table class="t" id="' + (tab === 'all' ? 'rTis' : 'rT') + '"><thead><tr><th>Мөр</th><th>Үзүүлэлт</th><th class="num">Өмнөх үе</th><th class="num">Тайлант үе</th></tr></thead><tbody>' +
      r.is.rows.map(function (x) {
        var s = '<tr class="' + (x.bold ? (x.line === '22' ? 'gtot' : 'tot') : '') + '"><td>' + x.line + '</td><td' + (x.sub ? ' style="padding-left:24px"' : '') + '>' + esc(x.name) + '</td>' + (x.line === '25' ? '<td></td><td></td>' : numCell(x.prior) + numCell(x.current)) + '</tr>';
        if (det) s += x.detail.map(function (dd) { return '<tr class="sub"><td></td><td>' + dd.code + ' ' + esc(dd.name) + '</td><td></td>' + numCell(dd.amount) + '</tr>'; }).join('');
        return s;
      }).join('') + '</tbody></table>' + repSign() + '</div>';
  };
  var cfT = function () {
    return '<div class="rep">' + repHead('МӨНГӨН ГҮЙЛГЭЭНИЙ ТАЙЛАН', dateMn(end) + 'өөр дууссан тайлант үе · шууд арга · (төгрөгөөр)') + '<table class="t" id="' + (tab === 'all' ? 'rTcf' : 'rT') + '"><thead><tr><th>Мөр</th><th>Үзүүлэлт</th><th class="num">Өмнөх үе</th><th class="num">Тайлант үе</th></tr></thead><tbody>' +
      r.cf.rows.map(function (x) { var sub = x.line.split('.').length === 3; return '<tr class="' + (x.header ? 'hdr' : x.bold ? (x.line === '6' ? 'gtot' : 'tot') : '') + '"><td>' + x.line + '</td><td' + (sub ? ' style="padding-left:24px"' : '') + '>' + esc(x.name) + '</td>' + (x.header ? '<td></td><td></td>' : numCell(x.prior) + numCell(x.current)) + '</tr>'; }).join('') +
      '</tbody></table><div class="small muted mt">Шалгалт: БЦМГ (1.3+2.3+3.3+3.4) = ' + fmt(r.cf.cur['4']) + ' · Эцсийн мөнгө − эхний мөнгө = ' + fmt(r.cf.cur['6'] - r.cf.cur['5']) + ' · СБТ 1.1.1 = ' + fmt(r.bs.close['1.1.1']) + '</div>' + repSign() + '</div>';
  };
  var eqT = function () {
    return '<div class="rep" style="max-width:1200px">' + repHead('ӨМЧИЙН ӨӨРЧЛӨЛТИЙН ТАЙЛАН', dateMn(end) + 'өөр дууссан тайлант үе · (төгрөгөөр)') + '<div class="tbl-wrap" style="border:0"><table class="t" id="' + (tab === 'all' ? 'rTeq' : 'rT') + '"><thead><tr><th>№</th><th>Үзүүлэлт</th>' + r.eq.cols.map(function (c) { return '<th class="num" style="white-space:normal;min-width:90px">' + c + '</th>'; }).join('') + '<th class="num">Нийт дүн</th></tr></thead><tbody>' +
      r.eq.rows.map(function (x) { return '<tr class="' + (x.bold ? (x.line === '16' ? 'gtot' : 'tot') : '') + '"><td>' + x.line + '</td><td>' + esc(x.name) + '</td>' + [1, 2, 3, 4, 5, 6, 7].map(function (c) { return numCell(x['c' + c]); }).join('') + numCell(x.total) + '</tr>'; }).join('') +
      '</tbody></table></div><div class="small muted mt">Шалгалт: ӨӨТ эцсийн дүн (' + fmt(r.eq.end) + ') = СБТ 2.3.9 (' + fmt(r.bs.close['2.3.9']) + ') ' + (Math.abs(r.eq.end - r.bs.close['2.3.9']) < 0.5 ? '✅' : '❌') + '</div>' + repSign() + '</div>';
  };
  var cover = function () {
    return '<div class="rep cover"><div class="rh"><div>Сангийн сайдын 2017 оны 361 дүгээр тушаал</div><div>Регистрийн дугаар: <b>' + esc(i.reg) + '</b></div></div>' +
      '<h1>“' + esc(i.name) + '”-ийн<br>САНХҮҮГИЙН ТАЙЛАН</h1><div class="st2">' + (end ? end.slice(0, 4) + ' оны жилийн эцсийн тайлан' : '') + '<br>Тайлант үе: ' + start + ' — ' + end + '</div>' +
      '<table class="t" style="max-width:560px;margin:28px auto;text-align:left"><tbody>' + [['Хаяг', i.address], ['Утас', i.phone], ['И-мэйл', i.email], ['Өмчийн хэлбэр', i.form], ['Үйл ажиллагааны чиглэл', i.activity], ['Харьяа татварын хэлтэс', i.taxOffice], ['Тайлан гаргасан огноо', i.reportDate || end], ['Санхүүгийн тайлагналын стандарт', i.standard]].map(function (x) { return '<tr><td class="muted">' + x[0] + '</td><td><b>' + esc(x[1] || '') + '</b></td></tr>'; }).join('') + '</tbody></table>' +
      '<div style="text-align:left;max-width:760px;margin:20px auto;font-size:13px;line-height:1.6"><b>“' + esc(i.name) + '”-ийн Бодит байдлын тухай мэдэгдэл</b><p>Захирал ' + esc(i.director || '…') + ', ерөнхий нягтлан бодогч ' + esc(i.accountant || '…') + ' бид манай аж ахуйн нэгжийн ' + esc(end) + ' өдрөөр тасалбар болгон гаргасан санхүүгийн тайланд тайлант хугацааны үйл ажиллагааны үр дүн, санхүүгийн байдлыг “Нягтлан бодох бүртгэлийн тухай” хуулийн дагуу үнэн зөв, бүрэн тусгасан болохыг баталж байна.</p></div>' + repSign() +
      '<p class="small muted" style="margin-top:30px">Тайлангийн бүрэлдэхүүн: Санхүүгийн байдлын тайлан, Орлогын дэлгэрэнгүй тайлан, Өмчийн өөрчлөлтийн тайлан, Мөнгөн гүйлгээний тайлан</p></div>';
  };
  if (tab === 'cover') h += cover(); else if (tab === 'bs') h += bsT(); else if (tab === 'is') h += isT(); else if (tab === 'cf') h += cfT(); else if (tab === 'eq') h += eqT();
  else h += cover() + '<div class="pb mt"></div>' + bsT() + '<div class="pb mt"></div>' + isT() + '<div class="pb mt"></div>' + cfT() + '<div class="pb mt"></div>' + eqT();
  el.innerHTML = h;
  $('#rDet').onchange = function () { go('reports?tab=' + tab + (this.checked ? '&det=1' : '')); };
};

// ============================================================
//  ТАТВАР
// ============================================================
VIEWS.tax = function (el) {
  var tab = S.params.tab || 'cit', r = S.res, c = r.cit;
  var h = page('Татварын тайлан', 'ААНОАТ (ТТ-02), НӨАТ, ХХОАТ, НДШ-ийн сарын нэгтгэл, тайлангийн хугацааны сануулга', tab === 'm' ? exportTools('Татварын_сарын_нэгтгэл', '#tTax') : '');
  h += tabs([['cit', 'ААНОАТ (ТТ-02)'], ['m', 'НӨАТ · ХХОАТ · НДШ (сараар)'], ['dl', 'Тайлангийн хугацаа']], tab, 'tax');
  if (tab === 'cit') {
    var row = function (l, v, cls, src) { return '<tr class="' + (cls || '') + '"><td>' + l + '</td>' + numCell(v) + '<td class="small muted">' + (src || '') + '</td></tr>'; };
    var inp = function (k, l, hint) { return '<tr><td>' + l + '</td><td><input class="inp num" data-tax="' + k + '" value="' + fmtN(c[k === 'otherNonDed' ? 'other' : k === 'lossCarry' ? 'loss' : k]) + '"></td><td class="small muted">Гараар · ' + hint + '</td></tr>'; };
    h += '<div class="grid g2"><div class="card"><div class="hd"><h3>ААНОАТ-ын тооцоо (2 алхам)</h3></div><div class="bd"><table class="t edit"><tbody>' +
      row('① Татвар төлөхийн өмнөх ашиг (ОДТ мөр 18)', c.pbt, '', 'Тайлан') +
      row('(+) Хасагдахгүй зардал (' + (c.nonDedList.map(function (x) { return x.code; }).join(', ') || 'хандив, торгууль') + ')', c.nonDed, '', 'Журнал — «Хасагдахгүй» тэмдэгтэй данс') +
      inp('otherNonDed', '(+) Бусад хасагдахгүй зардал', 'норм хэтэрсэн, баримтгүй') + inp('exempt', '(−) Татвараас чөлөөлөгдөх орлого', 'хуулийн 22-р зүйл') + inp('special', '(−) Тусгай хувиар татвар ногдсон орлого', 'ногдол ашиг, хүү, эрхийн шимтгэл') + inp('lossCarry', '(−) Өмнөх оны татварын алдагдал', 'хуулийн хязгаарт') +
      row('② ТАТВАР НОГДОХ ОРЛОГО', c.taxable, 'tot', 'Автомат') +
      '<tr><td>Татварын хувь</td><td><select class="inp" id="citOpt">' + ['1%', '10%', 'Шатлал'].map(function (o) { return '<option' + (o === c.option ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></td><td class="small">' + (c.option === c.suggested ? '<span style="color:var(--ok)">✅ Зааврын хувьтай таарч байна</span>' : 'ℹ Санал болгох: <b>' + c.suggested + '</b> (борлуулалт ' + fmt(c.revenue) + ')') + '</td></tr>' +
      row('ТӨЛӨХ ААНОАТ', c.due, 'gtot', 'Шатлал: 6 тэрбум хүртэл 10%, 6–10 тэрбум 15%, 10 тэрбумаас дээш 25%') +
      row('Бодит татварын хувь', '', '', pct(c.effRate)) +
      '</tbody></table><div class="row mt"><span class="grow"></span><button class="btn pri" id="citSave">💾 Хадгалах</button></div><p class="hint">Хувь хэмжээ, хөнгөлөлтийн нөхцөлийг ААНОАТ-ын тухай хуулийн хүчин төгөлдөр заалтаар шалгаж сонгоно уу.</p></div></div>' +
      '<div class="card"><div class="hd"><h3>Журнал, төлбөр</h3></div><div class="bd"><table class="t"><tbody>' +
      row('Журналд бүртгэсэн ААНОАТ зардал (95010 · ОДТ 19)', c.booked) + row('Зөрүү: нэмж бүртгэх (+) / буцаах (−)', c.diff, Math.round(c.diff) ? 'err' : '') + row('Төлсөн ААНОАТ (31033 Дт)', c.paid) + row('Төлөх үлдэгдэл (31033 Кт)', c.payable) +
      '</tbody></table><div class="mt">' + (c.entry ? '<div class="chip warn mb">⚠ Журналд ' + fmt(Math.abs(c.diff)) + ' ₮ ' + (c.diff > 0 ? 'дутуу' : 'илүү') + ' бүртгэгдсэн</div><p class="small">Санал болгох бичилт: <b>Дт ' + accLabel(c.entry.dt) + ' / Кт ' + accLabel(c.entry.kt) + ' — ' + fmt(c.entry.amt) + '</b></p><button class="btn pri" id="citPost">✍ Журналд нэг товчоор бичих</button>' : '<span class="chip ok">✅ Журнал тооцоотой таарч байна</span>') + '</div></div></div></div>';
  } else if (tab === 'm') {
    var m = r.tax, q = function (k, a, b) { return m.slice(a, b).reduce(function (s, x) { return s + x[k]; }, 0); };
    var cols = [['vatRev', 'НӨАТ-тай борлуулалт'], ['vatSales', 'Борлуулалтын НӨАТ'], ['vatPurch', 'Худалдан авалтын НӨАТ'], ['vatPay', 'Төлөх НӨАТ'], ['vatPaid', 'Төлсөн НӨАТ'], ['pit', 'ХХОАТ суутгал'], ['pitPaid', 'Төлсөн ХХОАТ'], ['ssi', 'НДШ (нийт)'], ['ssiPaid', 'Төлсөн НДШ']];
    h += '<div class="tbl-wrap"><table class="t" id="tTax"><thead><tr><th>Сар</th>' + cols.map(function (c2) { return '<th class="num">' + c2[1] + '</th>'; }).join('') + '</tr></thead><tbody>';
    for (var qi = 0; qi < 4; qi++) {
      for (var mi = qi * 3; mi < qi * 3 + 3; mi++) h += '<tr><td>' + monthName(mi + 1) + '</td>' + cols.map(function (c2) { return numCell(m[mi][c2[0]]); }).join('') + '</tr>';
      h += '<tr class="tot"><td>' + (qi + 1) + '-р улирал</td>' + cols.map(function (c2) { return numCell(q(c2[0], qi * 3, qi * 3 + 3)); }).join('') + '</tr>';
    }
    h += '</tbody><tfoot><tr><td>Жил</td>' + cols.map(function (c2) { return numCell(q(c2[0], 0, 12)); }).join('') + '</tr></tfoot></table></div><p class="hint mt">Тооцоо: НӨАТ — 31031 Кт (хаалтын бичилтээс бусад) / 12040 Дт; ХХОАТ — 31032 Кт; НДШ — 31040 Кт (даатгуулагч + ажил олгогч). «Sheet рүү» дарж бүхэл тоогоор e-tax-д хуулна.</p>';
  } else {
    var dl = S.data.info.deadlines || {};
    h += '<div class="grid g2"><div class="card"><div class="hd"><h3>Ойрын хугацаа</h3></div><div class="bd">' + r.deadlines.map(function (x) { return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)"><span class="chip gray">' + x.kind + '</span><span class="grow">' + esc(x.name) + '<div class="small muted">' + esc(x.period) + '</div></span><b>' + x.date + '</b><span class="chip ' + (x.days < 0 ? 'err' : x.days <= 3 ? 'warn' : x.days <= 10 ? 'info' : 'gray') + '">' + (x.days < 0 ? Math.abs(x.days) + ' хоног хэтэрсэн' : x.days === 0 ? 'Өнөөдөр' : x.days + ' хоног үлдсэн') + '</span></div>'; }).join('') + '</div></div>' +
      '<div class="card"><div class="hd"><h3>Хугацааны тохиргоо</h3></div><div class="bd grid g2">' +
      [['vat', 'НӨАТ — сарын хэдний дотор', dl.vat || 10], ['pit', 'ХХОАТ — сарын хэдний дотор', dl.pit || 10], ['ssi', 'НДШ — сарын хэдний дотор', dl.ssi || 10], ['citQ', 'ААНОАТ улирал — дараа сарын хэдний дотор', dl.citQ || 20]].map(function (x) { return '<label class="f">' + x[1] + '<input class="inp" type="number" min="1" max="31" data-dl="' + x[0] + '" value="' + x[2] + '"></label>'; }).join('') +
      '<label class="f">Жилийн тайлан (сар-өдөр)<input class="inp" data-dl="annual" value="' + esc(dl.annual || '02-10') + '"></label><label class="f">Хагас жилийн тайлан (сар-өдөр)<input class="inp" data-dl="half" value="' + esc(dl.half || '07-20') + '"></label>' +
      '<div style="grid-column:1/-1" class="hint">Хугацааг хууль тогтоомжийн өөрчлөлтөөр шалгаж тохируулна уу.</div><div style="grid-column:1/-1"><button class="btn pri" id="dlSave">💾 Хадгалах</button></div></div></div></div>';
  }
  el.innerHTML = h;
  if (tab === 'cit') {
    numInputs(el, null, true);
    var saveTax = function (extra) {
      var t = JSON.parse(JSON.stringify(S.data.tax || {})); t.option = $('#citOpt').value;
      $$('[data-tax]').forEach(function (x) { t[x.dataset.tax] = parseNum(x.value); });
      return api('saveTax', { tax: t }).then(function (r) { S.data.tax = r.tax; recompute(); render(); if (!extra) toast('Хадгаллаа', 's'); });
    };
    $('#citSave').onclick = function () { saveTax(); };
    $('#citOpt').onchange = function () { saveTax(); };
    if ($('#citPost')) $('#citPost').onclick = function () {
      var e = c.entry, date = S.data.info.end;
      confirmDlg('Дт ' + accLabel(e.dt) + '\nКт ' + accLabel(e.kt) + '\nДүн: ' + fmt(e.amt) + '\nОгноо: ' + date + '\n\nЖурналд бичих үү?').then(function (y) {
        if (!y) return;
        api('saveEntry', { lines: [{ date: date, desc: 'ААНОАТ-ын зардал (тооцоогоор)', dt: e.dt, kt: e.kt, amt: e.amt, cp: '', cf: '' }] }).then(function (r) { S.data.journal = S.data.journal.concat(r.rows); recompute(); render(); toast('Бичлээ: ' + r.doc, 's'); });
      });
    };
  }
  if (tab === 'dl') $('#dlSave').onclick = function () {
    var info = JSON.parse(JSON.stringify(S.data.info)); info.deadlines = info.deadlines || {};
    $$('[data-dl]').forEach(function (x) { info.deadlines[x.dataset.dl] = x.type === 'number' ? +x.value : x.value; });
    api('saveInfo', { info: info }).then(function (r) { S.data.info = r.info; recompute(); render(); toast('Хадгаллаа', 's'); });
  };
};

// ============================================================
//  ХАРИЛЦАГЧ
