// ============================================================
VIEWS.cps = function (el) {
  if (S.params.act) return actView(el, S.params.act);
  var q = (S.params.q || '').toLowerCase(), r = S.res.cps;
  var rows = r.rows.filter(function (c) { return !q || (c.code + ' ' + c.name + ' ' + c.type + ' ' + c.reg).toLowerCase().indexOf(q) >= 0; });
  var h = page('Харилцагчийн лавлах', 'Худалдан авагч, нийлүүлэгч, ажилтан, банк, татвар… Авлага/өглөгийн үлдэгдэл шууд харагдана. Мөр дээр дарж тооцоо нийлэх акт.', exportTools('Харилцагч', '#tCp') + '<button class="btn pri" id="cpNew">＋ Шинэ харилцагч</button>');
  h += '<div class="grid g4 mb"><div class="card kpi"><div class="l">Нийт авлага</div><div class="v">' + fmt(rows.filter(function (c) { return c.close > 0; }).reduce(function (s, c) { return s + c.close; }, 0)) + '</div></div><div class="card kpi"><div class="l">Нийт өглөг</div><div class="v">' + fmt(-rows.filter(function (c) { return c.close < 0; }).reduce(function (s, c) { return s + c.close; }, 0)) + '</div></div><div class="card kpi"><div class="l">Харилцагчийн тоо</div><div class="v">' + rows.length + '</div></div><div class="card kpi"><div class="l">Тооцоотой</div><div class="v">' + rows.filter(function (c) { return Math.abs(c.close) > 0.5; }).length + '</div></div></div>';
  h += '<div class="row mb"><input class="inp" id="cpQ" placeholder="🔍 Хайх" value="' + esc(S.params.q || '') + '" style="max-width:320px"></div>';
  h += '<div class="tbl-wrap"><table class="t" id="tCp"><thead><tr><th>Код</th><th>Нэр</th><th>Регистр</th><th>Төрөл</th><th>Тооцооны данс</th><th class="num">Эхний үлдэгдэл</th><th class="num">Дебет</th><th class="num">Кредит</th><th class="num">Эцсийн үлдэгдэл</th><th>Төлөв</th><th></th></tr></thead><tbody>' +
    rows.map(function (c) { return '<tr class="click" data-act="' + c.code + '"><td>' + c.code + '</td><td><b>' + esc(c.name) + '</b></td><td class="small">' + esc(c.reg) + '</td><td class="small">' + esc(c.type || '—') + '</td><td class="small muted">' + esc(c.accounts) + '</td>' + numCell(c.open) + numCell(c.dt) + numCell(c.kt) + numCell(c.close) + '<td><span class="chip ' + (c.status === 'Авлага' ? 'info' : c.status === 'Өглөг' ? 'warn' : 'gray') + '">' + c.status + (c.status !== 'Тооцоо барагдсан' ? ' ' + fmt(Math.abs(c.close)) : '') + '</span></td><td><button class="btn sm" data-edit="' + c.code + '">✎</button></td></tr>'; }).join('') +
    '</tbody><tfoot><tr><td colspan="5">Нийт (+авлага / −өглөг)</td>' + numCell(r.total.open) + numCell(r.total.dt) + numCell(r.total.kt) + numCell(r.total.close) + '<td colspan="2"></td></tr></tfoot></table></div>';
  el.innerHTML = h;
  var qt; $('#cpQ').oninput = function () { var v = this.value; clearTimeout(qt); qt = setTimeout(function () { go('cps' + (v ? '?q=' + encodeURIComponent(v) : '')); setTimeout(function () { var i = $('#cpQ'); i.focus(); i.setSelectionRange(v.length, v.length); }, 0); }, 350); };
  $('#cpNew').onclick = function () { editCp(); };
  $$('[data-act]').forEach(function (tr) { tr.onclick = function (e) { if (e.target.closest('[data-edit]')) return; go('cps?act=' + tr.dataset.act); }; });
  $$('[data-edit]').forEach(function (b) { b.onclick = function () { editCp(b.dataset.edit); }; });
};
function editCp(code) {
  var c = code ? JSON.parse(JSON.stringify(S.res.ix.cp[code])) : { code: '', name: '', reg: '', type: 'Худалдан авагч', recv: '', pay: '', note: '', status: 'Идэвхтэй' };
  var types = S.data.cpTypes.map(function (t) { return '<option' + (t.type === c.type ? ' selected' : '') + '>' + esc(t.type) + '</option>'; }).join('');
  var m = modal({ title: code ? 'Харилцагч засах — ' + code : 'Шинэ харилцагч', size: 'md', body:
    '<div class="grid g2"><label class="f">Нэр <span class="req">*</span><input class="inp" id="cN" value="' + esc(c.name) + '"></label><label class="f">Регистр<input class="inp" id="cR" value="' + esc(c.reg) + '"><span class="hint">Байгууллага: 7 оронтой тоо · Иргэн: УБ95020202</span></label>' +
    '<label class="f">Төрөл (сонгоход данс автомат)<select class="inp" id="cT">' + types + '</select></label><label class="f">Төлөв<select class="inp" id="cS"><option' + (c.status !== 'Идэвхгүй' ? ' selected' : '') + '>Идэвхтэй</option><option' + (c.status === 'Идэвхгүй' ? ' selected' : '') + '>Идэвхгүй</option></select></label>' +
    '<label class="f">Авлагын данс<input class="inp" id="cRv" list="dlAcc" value="' + esc(c.recv) + '" placeholder="Төрлөөс автомат"></label><label class="f">Өглөгийн данс<input class="inp" id="cPy" list="dlAcc" value="' + esc(c.pay) + '" placeholder="Төрлөөс автомат"></label>' +
    '<label class="f" style="grid-column:1/-1">Тайлбар (албан тушаал, утас г.м.)<input class="inp" id="cNo" value="' + esc(c.note) + '"></label></div>',
    foot: (code ? '<button class="btn danger" id="cDel">🗑 Устгах</button>' : '') + '<span class="grow"></span><button class="btn" data-x>Болих</button><button class="btn pri" id="cOk">💾 Хадгалах</button>' });
  var fillT = function () { var t = S.res.ix.cpType[$('#cT').value] || {}; $('#cRv').placeholder = t.recv ? t.recv + ' (төрлөөс)' : ''; $('#cPy').placeholder = t.pay ? t.pay + ' (төрлөөс)' : ''; };
  $('#cT').onchange = function () { $('#cRv').value = ''; $('#cPy').value = ''; fillT(); }; fillT();
  $('#cOk').onclick = function () {
    c.name = $('#cN').value.trim(); c.reg = $('#cR').value.trim(); c.type = $('#cT').value; c.status = $('#cS').value; c.recv = codeOf($('#cRv').value); c.pay = codeOf($('#cPy').value); c.note = $('#cNo').value.trim();
    api('saveCounterparty', { cp: c }).then(function (r) { S.data.counterparties = r.list; recompute(); m.close(); render(); toast('Хадгаллаа: ' + r.cp.code + ' ' + r.cp.name, 's'); });
  };
  if ($('#cDel')) $('#cDel').onclick = function () { confirmDlg('«' + c.name + '» харилцагчийг устгах уу?', { danger: true, ok: 'Устгах' }).then(function (y) { if (y) api('deleteCounterparty', { code: code }).then(function (r) { S.data.counterparties = r.list; recompute(); m.close(); render(); toast('Устгалаа', 's'); }); }); };
  setTimeout(function () { $('#cN').focus(); }, 50);
}
function actView(el, code) {
  var A = Engine.reconAct(S.data, code); if (!A) { el.innerHTML = 'Олдсонгүй'; return; }
  var i = S.data.info;
  el.innerHTML = page('Тооцоо нийлэх акт', esc(A.cp.name), '<button class="btn" data-go="cps">← Буцах</button><button class="btn" data-go="gl?acc=' + (A.cp.recv || (S.res.ix.cpType[A.cp.type] || {}).recv || '') + '&cp=' + code + '">📒 Ерөнхий дэвтэр</button>' + exportTools('Акт_' + code, '#tAct')) +
    '<div class="rep"><h2>ТООЦОО НИЙЛСЭН АКТ</h2><div class="rs">' + esc(i.name) + ' ба ' + esc(A.cp.name) + (A.cp.reg ? ' (РД ' + esc(A.cp.reg) + ')' : '') + '<br>' + (i.start || '') + ' — ' + (i.end || '') + ' хугацаанд</div>' +
    '<table class="t" id="tAct"><thead><tr><th>Огноо</th><th>Баримт</th><th>Гүйлгээний утга</th><th class="num">Дебет (авлага ↑)</th><th class="num">Кредит (өглөг ↑)</th><th class="num">Үлдэгдэл</th></tr></thead><tbody><tr class="tot"><td colspan="5">Эхний үлдэгдэл</td>' + numCell(A.open) + '</tr>' +
    A.rows.map(function (r) { return '<tr><td>' + r.date + '</td><td>' + esc(r.doc) + '</td><td>' + esc(r.desc) + '</td>' + numCell(r.dt) + numCell(r.kt) + numCell(r.bal) + '</tr>'; }).join('') +
    '</tbody><tfoot><tr><td colspan="3">Гүйлгээний дүн / Эцсийн үлдэгдэл</td>' + numCell(A.tdt) + numCell(A.tkt) + numCell(A.close) + '</tr></tfoot></table>' +
    '<p style="margin-top:18px">' + esc(i.end || '') + '-ны байдлаар ' + (A.close > 0.5 ? '<b>' + esc(A.cp.name) + '</b> нь <b>' + esc(i.name) + '</b>-д <b>' + fmt(A.close) + ' ₮</b> төлөх үлдэгдэлтэй.' : A.close < -0.5 ? '<b>' + esc(i.name) + '</b> нь <b>' + esc(A.cp.name) + '</b>-д <b>' + fmt(-A.close) + ' ₮</b> төлөх үлдэгдэлтэй.' : 'Талуудын тооцоо бүрэн барагдсан.') + '</p>' +
    '<div class="sign"><div><b>' + esc(i.name) + '</b><br><br>Захирал: ____________ / ' + esc(i.director || '') + ' /<br><br>Нягтлан бодогч: ____________ / ' + esc(i.accountant || '') + ' /</div><div><b>' + esc(A.cp.name) + '</b><br><br>Захирал: ____________ / ______ /<br><br>Нягтлан бодогч: ____________ / ______ /</div></div></div>';
}

// ============================================================
//  ТОХИРГОО
// ============================================================
VIEWS.settings = function (el) {
  var tab = S.params.tab || 'acc';
  var h = page('Тохиргоо', 'Анхдагч тохиргоотой — шаардлагатай үед засаад хадгална. «Анхдагч болгох» товч бүрт байна.', '');
  h += tabs([['acc', 'Дансны төлөвлөгөө'], ['tpl', 'Гүйлгээний загвар'], ['cpt', 'Харилцагчийн төрөл'], ['doc', 'Баримтын дугаарлалт'], ['rules', 'Импортын дүрэм'], ['data', 'Өгөгдөл, нөөц'], ['log', 'Өөрчлөлтийн түүх']], tab, 'settings');
  el.innerHTML = h + '<div id="setBody"></div>';
  var B = $('#setBody');
  if (tab === 'acc') setAccounts(B); else if (tab === 'tpl') setTemplates(B); else if (tab === 'cpt') setCpTypes(B); else if (tab === 'doc') setDocTypes(B); else if (tab === 'rules') setBankRules(B); else if (tab === 'data') setData(B); else setLog(B);
};
function gridEditor(B, opts) {
  var list = JSON.parse(JSON.stringify(opts.list));
  var q = '';
  function draw() {
    var rows = list.map(function (o, i) { return { o: o, i: i }; }).filter(function (x) { return !q || JSON.stringify(x.o).toLowerCase().indexOf(q) >= 0; });
    B.innerHTML = '<div class="row mb"><input class="inp" id="gQ" placeholder="🔍 Шүүх" value="' + esc(q) + '" style="max-width:280px">' + (opts.note ? '<span class="small muted">' + opts.note + '</span>' : '') + '<span class="grow"></span>' + (opts.reset && ownerOK() ? '<button class="btn" id="gReset">↺ Анхдагч болгох</button>' : '') + '<button class="btn" id="gAdd">＋ Мөр нэмэх</button><button class="btn pri" id="gSave">💾 Хадгалах</button></div>' +
      '<div class="tbl-wrap" style="max-height:calc(100vh - 290px)"><table class="t edit" id="gT"><thead><tr>' + opts.cols.map(function (c) { return '<th style="' + (c.w ? 'min-width:' + c.w + 'px' : '') + '">' + c.label + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      rows.map(function (x) {
        return '<tr data-i="' + x.i + '">' + opts.cols.map(function (c) {
          var v = x.o[c.k] == null ? '' : x.o[c.k];
          if (c.opts) { var os = typeof c.opts === 'function' ? c.opts() : c.opts; return '<td><select class="inp" data-k="' + c.k + '">' + os.map(function (o) { var val = Array.isArray(o) ? o[0] : o, lab = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select></td>'; }
          return '<td><input class="inp' + (c.num ? ' num' : '') + '" data-k="' + c.k + '" value="' + esc(v) + '"' + (c.list ? ' list="' + c.list + '"' : '') + '></td>';
        }).join('') + '<td><button class="btn ghost sm" data-rm="' + x.i + '">✕</button></td></tr>';
      }).join('') + '</tbody></table></div><div class="small muted mt">' + list.length + ' мөр</div>';
    enhanceTables(B);
    $('#gQ').oninput = function () { collect(); q = this.value.toLowerCase(); var pos = this.selectionStart; draw(); var i = $('#gQ'); i.focus(); i.setSelectionRange(pos, pos); };
    $('#gAdd').onclick = function () { collect(); var o = {}; opts.cols.forEach(function (c) { o[c.k] = c.def || ''; }); list.push(o); q = ''; draw(); var rs = $$('#gT tbody tr'); var l = rs[rs.length - 1]; if (l) { l.scrollIntoView(); $('input,select', l).focus(); } };
    $$('[data-rm]').forEach(function (b) { b.onclick = function () { collect(); list.splice(+b.dataset.rm, 1); draw(); }; });
    $('#gSave').onclick = function () { collect(); opts.save(list.map(function (o) { var x = {}; for (var k in o) x[k] = typeof o[k] === 'string' ? o[k].trim() : o[k]; opts.cols.forEach(function (c) { if (c.code) x[c.k] = codeOf(x[c.k]); if (c.num) x[c.k] = +parseNum(x[c.k]); }); return x; })); };
    if ($('#gReset')) $('#gReset').onclick = function () { confirmDlg('Анхдагч тохиргоогоор солих уу? Таны өөрчлөлт устана.', { danger: true, ok: 'Анхдагч болгох' }).then(function (y) { if (y) opts.reset(); }); };
  }
  function collect() { $$('#gT tbody tr').forEach(function (tr) { var o = list[+tr.dataset.i]; $$('[data-k]', tr).forEach(function (x) { o[x.dataset.k] = x.value; }); }); }
  draw();
}
function setAccounts(B) {
  var bsL = [['', '—']].concat(S.data.lines.bs.map(function (l) { return [l[0], l[0] + ' ' + l[1].slice(0, 30)]; }));
  var isL = [['', '—']].concat(S.data.lines.is.map(function (l) { return [l[0], l[0] + ' ' + l[1].slice(0, 30)]; }));
  var cfIn = [['', '—']].concat(S.data.cfCodes.filter(function (c) { return c.code.split('.')[1] === '1' || c.code === '3.4'; }).map(function (c) { return [c.code, c.code + ' ' + c.name.slice(0, 28)]; }));
  var cfOut = [['', '—']].concat(S.data.cfCodes.filter(function (c) { return c.code.split('.')[1] === '2' || c.code === '3.4'; }).map(function (c) { return [c.code, c.code + ' ' + c.name.slice(0, 28)]; }));
  var eqL = [['', '—']].concat(S.res.eq.cols.map(function (c, i) { return [String(i + 1), (i + 1) + ' ' + c]; }));
  gridEditor(B, { list: S.data.accounts, note: 'МГТ кодыг утгаар нь сонгоно. Журналд ашиглагдсан дансыг устгах боломжгүй.',
    cols: [{ k: 'code', label: 'Код', w: 80 }, { k: 'name', label: 'Дансны нэр', w: 240 }, { k: 'type', label: 'Төрөл', w: 130, opts: ['Хөрөнгө', 'Өр төлбөр', 'Эздийн өмч', 'Орлого', 'Зардал'] }, { k: 'side', label: 'Тал', w: 70, opts: ['Дт', 'Кт'] },
      { k: 'bs', label: 'СБТ мөр', opts: bsL, w: 160 }, { k: 'is', label: 'ОДТ мөр', opts: isL, w: 160 }, { k: 'cfIn', label: 'МГТ (мөнгө орох)', opts: cfIn, w: 170 }, { k: 'cfOut', label: 'МГТ (мөнгө гарах)', opts: cfOut, w: 170 }, { k: 'eq', label: 'ӨӨТ багана', w: 130, opts: eqL }, { k: 'tax', label: 'Татвар', w: 140, opts: ['', 'НӨАТ-тай орлого', 'Хасагдахгүй'] }],
    save: function (l) { api('saveAccounts', { list: l }).then(function (r) { S.data.accounts = r; recompute(); toast('Дансны төлөвлөгөө хадгалагдлаа (' + r.length + ')', 's'); render(); }); },
    reset: function () { api('resetAccounts').then(function (r) { S.data.accounts = r; recompute(); render(); toast('Анхдагч болголоо', 's'); }); } });
}
function setTemplates(B) {
  var cats = {}; S.data.templates.forEach(function (t) { cats[t.cat] = 1; });
  gridEditor(B, { list: S.data.templates, note: 'Журналд «Гүйлгээний загвар»-аас сонгоход Дт, Кт данс автоматаар бөглөгдөнө.',
    cols: [{ k: 'cat', label: 'Ангилал', w: 170, opts: Object.keys(cats).sort() }, { k: 'desc', label: 'Гүйлгээний утга', w: 260 }, { k: 'dt', label: 'Дт', w: 90, list: 'dlAcc', code: 1 }, { k: 'kt', label: 'Кт', w: 90, list: 'dlAcc', code: 1 }, { k: 'cf', label: 'МГТ (онцгой)', w: 80 }, { k: 'note', label: 'Тайлбар', w: 220 }, { k: 'example', label: 'Жишээ', w: 220 }],
    save: function (l) { api('saveTemplates', { list: l }).then(function (r) { S.data.templates = r; recompute(); toast('Загвар хадгалагдлаа (' + r.length + ')', 's'); render(); }); },
    reset: function () { api('resetTemplates').then(function (r) { S.data.templates = r; recompute(); render(); toast('Анхдагч болголоо', 's'); }); } });
}
function setCpTypes(B) {
  gridEditor(B, { list: S.data.cpTypes, note: 'Харилцагчийн төрөл сонгоход энд заасан данс автоматаар холбогдоно.',
    cols: [{ k: 'type', label: 'Төрөл', w: 200 }, { k: 'recv', label: 'Авлагын данс', list: 'dlAcc', code: 1 }, { k: 'pay', label: 'Өглөгийн данс', list: 'dlAcc', code: 1 }, { k: 'other', label: 'Бусад тооцооны данс (таслалаар)', w: 200 }, { k: 'note', label: 'Тайлбар', w: 260 }],
    save: function (l) { api('saveCpTypes', { list: l }).then(function (r) { S.data.cpTypes = r; recompute(); toast('Хадгаллаа', 's'); render(); }); },
    reset: function () { api('resetCpTypes').then(function (r) { S.data.cpTypes = r; recompute(); render(); toast('Анхдагч болголоо', 's'); }); } });
  B.insertAdjacentHTML('beforeend', '<div class="card mt"><div class="bd row"><label class="f grow">Харилцагч заавал шаардах данс (таслалаар)<input class="inp" id="rqA" value="' + esc((S.data.requiredCpAccounts || []).join(', ')) + '"><span class="hint">Эдгээр данс орсон журналын мөрөнд харилцагч сонгоогүй бол ⚠ гарна</span></label><button class="btn pri" id="rqS">Хадгалах</button></div></div>');
  $('#rqS').onclick = function () { var l = $('#rqA').value.split(/[,;\s]+/).filter(Boolean); api('saveRequiredCp', { list: l }).then(function (r) { S.data.requiredCpAccounts = r.list; recompute(); toast('Хадгаллаа', 's'); }); };
}
function setDocTypes(B) {
  gridEditor(B, { list: S.data.docTypes, note: 'Угтварыг журналын мөнгөн данс ба чиглэлээр автоматаар сонгоно: касс орлого КО, зарлага КЗ; банк БО/БЗ; бусад ЖБ.',
    cols: [{ k: 'prefix', label: 'Угтвар', w: 80 }, { k: 'name', label: 'Баримтын төрөл', w: 260 }, { k: 'digits', label: 'Оронгийн тоо', num: 1 }, { k: 'last', label: 'Сүүлийн дугаар', num: 1 }],
    save: function (l) { api('saveDocTypes', { list: l }).then(function (r) { S.data.docTypes = r; toast('Хадгаллаа', 's'); render(); }); } });
}
function setData(B) {
  if (ENV === 'local') return setDataLocal(B);
  if (ENV === 'firebase') return setDataFire(B);
  if (window.WEB_MODE) return setDataWeb(B);
  var d = S.data;
  B.innerHTML = '<div class="grid g2"><div class="card"><div class="hd"><h3>Өгөгдөл</h3></div><div class="bd">' +
    '<p class="small">Журнал: <b>' + d.journal.length + '</b> мөр · Данс: <b>' + d.accounts.length + '</b> · Загвар: <b>' + d.templates.length + '</b> · Харилцагч: <b>' + d.counterparties.length + '</b></p>' +
    '<div class="row"><button class="btn" id="dBk">🗂 Нөөц хуулбар үүсгэх</button><button class="btn" id="dDemo">🎓 Демо өгөгдөл ачаалах</button></div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0">' +
    '<div class="row"><button class="btn danger" id="dClrJ">🗑 Журнал бүгдийг устгах</button><button class="btn danger solid" id="dClrA">⚠ Бүх өгөгдлийг арилгах</button></div><p class="hint">Устгахаас өмнө Google Drive-д нөөц хуулбар автоматаар үүснэ.</p></div></div>' +
    '<div class="card"><div class="hd"><h3>👥 Хамтран ажиллагч</h3></div><div class="bd small" id="teamBox">Ачаалж байна…</div></div></div>';
  api('team').then(function (t) {
    var box = $('#teamBox'); if (!box) return;
    box.innerHTML = '<p>Өгөгдөл таны Google Drive дахь «Санхүүгийн бүртгэл — өгөгдөл» файлд хадгалагдана. Та тэр файлыг нээх шаардлагагүй — зөвхөн устгаж болохгүй.</p>' +
      (t.appUrl ? '<p>Аппын холбоос: <a href="' + esc(t.appUrl) + '" target="_blank">' + esc(t.appUrl) + '</a></p>' : '') +
      '<p><b>Хамтран ажиллагч нэмэх:</b> имэйлийг нь оруулахад өгөгдлийн файлд засах эрх автоматаар өгнө. Дараа нь аппын холбоосыг илгээнэ.</p>' +
      '<div class="row"><input class="inp" id="tmE" placeholder="нэр@gmail.com" style="max-width:260px"><button class="btn pri" id="tmAdd">＋ Нэмэх</button></div>' +
      '<div class="mt">' + (t.editors || []).map(function (e) { return '<div class="row" style="padding:4px 0"><span class="grow">👤 ' + esc(e) + '</span><button class="btn sm danger" data-rm-ed="' + esc(e) + '">Хасах</button></div>'; }).join('') + '</div>' +
      (t.dataUrl ? '<p class="mt"><a href="' + esc(t.dataUrl) + '" target="_blank">Өгөгдлийн файлыг харах ↗</a></p>' : '');
    $('#tmAdd').onclick = function () { var e = $('#tmE').value.trim(); api('addEditor', { email: e }).then(function () { toast('Нэмлээ: ' + e, 's'); setData(B); }); };
    $$('[data-rm-ed]', box).forEach(function (b) { b.onclick = function () { confirmDlg(b.dataset.rmEd + ' хэрэглэгчийн эрхийг хасах уу?', { danger: true, ok: 'Хасах' }).then(function (y) { if (y) api('removeEditor', { email: b.dataset.rmEd }).then(function () { setData(B); }); }); }; });
  }).catch(function () {});
  $('#dBk').onclick = function () { api('backup').then(function (r) { toast('Нөөц үүслээ', 's'); if (r.url) window.open(r.url, '_blank'); }); };
  $('#dDemo').onclick = function () { confirmDlg('Одоогийн бүх өгөгдлийг демо өгөгдлөөр солих уу?', { danger: true, ok: 'Солих', typed: 'ДЕМО' }).then(function (y) { if (y) api('setup', { demo: true }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Демо ачааллаа', 's'); }); }); };
  $('#dClrJ').onclick = function () { confirmDlg('Журналын бүх ' + d.journal.length + ' мөрийг устгах уу?\n(Архив хуудас үүснэ)', { danger: true, ok: 'Устгах', typed: 'УСТГА' }).then(function (y) { if (y) api('clearJournal').then(function () { S.data.journal = []; recompute(); render(); toast('Журнал цэвэрлэгдлээ', 's'); }); }); };
  $('#dClrA').onclick = function () { confirmDlg('БҮХ өгөгдөл (журнал, эхний үлдэгдэл, харилцагч, мэдээлэл) устаж, анхдагч тохиргоо руу буцна.\nНөөц хуулбар автоматаар үүснэ.', { danger: true, ok: 'Бүгдийг арилгах', typed: 'АРИЛГА' }).then(function (y) { if (y) api('clearAll').then(function (r) { S.data = r; recompute(); go('info'); toast('Арилгалаа', 's'); }); }); };
}
function backupDownload() {
  return api('exportAll').then(function (dump) {
    var nm = 'Sankhuu_backup_' + today() + '.json';
    if (!window.SaveFile) { toast('Энэ харагдацад файл татах боломжгүй', 'e'); throw new Error('no download'); }
    return window.SaveFile(nm, JSON.stringify(dump), 'application/json').then(function () { toast('Нөөц татлаа: ' + nm, 's'); return true; });
  });
}
function setDataWeb(B) {
  var d = S.data;
  var mode = window.STORAGE_MODE === 'db' ? '<span class="chip ok">☁ Байнгын хадгалах сан</span>' : '<span class="chip warn">💾 Зөвхөн энэ хөтөчид — ' + esc(window.STORAGE_NOTE || '') + '</span>';
  B.innerHTML = '<div class="grid g2"><div class="card"><div class="hd"><h3>Өгөгдөл</h3></div><div class="bd">' + mode +
    '<p class="small">Журнал: <b>' + d.journal.length + '</b> мөр · Данс: <b>' + d.accounts.length + '</b> · Загвар: <b>' + d.templates.length + '</b> · Харилцагч: <b>' + d.counterparties.length + '</b></p>' +
    '<div class="row"><button class="btn pri" id="wBk">⬇ Нөөц (JSON) татах</button><label class="btn">⬆ Нөөцөөс сэргээх<input type="file" id="wRs" accept=".json,application/json" style="display:none"></label><button class="btn" id="dDemo">🎓 Демо өгөгдөл ачаалах</button></div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0">' +
    '<div class="row"><button class="btn danger" id="dClrJ">🗑 Журнал бүгдийг устгах</button><button class="btn danger solid" id="dClrA">⚠ Бүх өгөгдлийг арилгах</button></div><p class="hint">Устгахаас өмнө нөөц (JSON) татахыг зөвлөж байна — «Нөөцөөс сэргээх» товчоор буцааж оруулна.</p></div></div>' +
    '<div class="card"><div class="hd"><h3>Хамтран ажиллах</h3></div><div class="bd small" style="line-height:1.7"><p>Өгөгдөл энэ хуудасны байнгын хадгалах санд хадгалагдана — хуудсыг хаагаад дахин нээхэд, өөр компьютер, утаснаас ороход хэвээр байна.</p><p><b>2 хүн зэрэг ажиллах:</b> хуудасны <b>Share</b> товчоор хамтран ажиллагчаа <b>Contributor</b> эсвэл <b>Editor</b> эрхтэй урина. Нэг хүний бичсэн бичилт нөгөөд нь шууд харагдана. Viewer эрхтэй хүн зөвхөн харна.</p><p>Тайлан бүрийн «⬇ CSV (Excel)» товчоор татаад Excel-д нээнэ.</p></div></div></div>';
  $('#wBk').onclick = function () { backupDownload().catch(function () {}); };
  $('#wRs').onchange = function () {
    var f = this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var dump; try { dump = JSON.parse(rd.result); } catch (e) { return toast('JSON файл уншигдсангүй', 'e'); }
      confirmDlg('«' + f.name + '» нөөцөөр одоогийн өгөгдлийг СОЛИХ уу?\n(' + ((dump.tables && dump.tables.journal) || []).length + ' журналын мөр)', { danger: true, ok: 'Сэргээх', typed: 'СЭРГЭЭ' }).then(function (y) {
        if (y) api('importAll', { dump: dump }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Нөөцөөс сэргээлээ', 's'); });
      });
    };
    rd.readAsText(f);
  };
  $('#dDemo').onclick = function () { confirmDlg('Одоогийн бүх өгөгдлийг демо өгөгдлөөр солих уу?', { danger: true, ok: 'Солих', typed: 'ДЕМО' }).then(function (y) { if (y) api('setup', { demo: true }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Демо ачааллаа', 's'); }); }); };
  $('#dClrJ').onclick = function () { confirmDlg('Журналын бүх ' + d.journal.length + ' мөрийг устгах уу?', { danger: true, ok: 'Устгах', typed: 'УСТГА' }).then(function (y) { if (y) api('clearJournal').then(function () { S.data.journal = []; recompute(); render(); toast('Журнал цэвэрлэгдлээ', 's'); }); }); };
  $('#dClrA').onclick = function () { confirmDlg('БҮХ өгөгдөл (журнал, эхний үлдэгдэл, харилцагч, мэдээлэл) устаж, анхдагч тохиргоо руу буцна.', { danger: true, ok: 'Бүгдийг арилгах', typed: 'АРИЛГА' }).then(function (y) { if (y) api('clearAll').then(function (r) { S.data = r; recompute(); go('info'); toast('Арилгалаа', 's'); }); }); };
}
function excelExport(name, sels, names) {
  if (!window.XLSX) return toast('Excel сан ачаалагдаагүй', 'e');
  var wb = XLSX.utils.book_new();
  sels.forEach(function (sel, i) {
    var tbl = $(sel); if (!tbl) return;
    var rows = tableRows(tbl);
    // Эхний багана (мөр, код, огноо) текстээр үлдэнэ
    $$('tr', tbl).forEach(function (tr, ri) { var c = $('th,td', tr); if (c && rows[ri] && rows[ri].length) rows[ri][0] = c.innerText.trim(); });
    var ws = XLSX.utils.aoa_to_sheet(rows);
    var w = []; rows.forEach(function (r) { r.forEach(function (c, j) { var l = String(c == null ? '' : c).length; w[j] = Math.min(60, Math.max(w[j] || 8, l + 2)); }); });
    ws['!cols'] = w.map(function (x) { return { wch: x }; });
    var range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    for (var R = range.s.r; R <= range.e.r; R++) for (var C = range.s.c; C <= range.e.c; C++) { var c = ws[XLSX.utils.encode_cell({ r: R, c: C })]; if (c && c.t === 'n') c.z = '#,##0.00;(#,##0.00);"-"'; }
    XLSX.utils.book_append_sheet(wb, ws, String((names && names[i]) || name).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31));
  });
  XLSX.writeFile(wb, name + '.xlsx');
  toast('Excel татлаа: ' + name + '.xlsx', 's');
}
function fmtTime(iso) { if (!iso) return '—'; var d = new Date(iso); return d.toLocaleDateString('mn-MN') + ' ' + d.toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit' }); }
function setDataLocal(B) {
  var d = S.data, L = window.LSTORE, inf = L.info();
  var folder = !inf.fsApi ? '<div class="chip warn">Энэ хөтөч хавтсанд шууд хадгалахыг дэмжихгүй — <b>Chrome</b> эсвэл <b>Edge</b> ашиглана уу. Одоогоор хөтөч дотор хадгалагдаж байна.</div>'
    : inf.dirState === 'granted' ? '<div class="chip ok">📁 ' + esc(inf.dir) + ' — холбогдсон</div><p class="small">Сүүлд файлд бичсэн: <b>' + fmtTime(inf.lastDisk) + '</b> · Өдрийн нөөц: <b>' + esc(inf.lastBackupDay || '—') + '</b>' + (inf.diskErr ? '<br><span style="color:var(--err)">⚠ ' + esc(inf.diskErr) + '</span>' : '') + '</p><div class="row"><button class="btn" id="lPick">📁 Өөр хавтас сонгох</button><button class="btn danger" id="lForget">Салгах</button></div>'
    : inf.dirState === 'prompt' ? '<div class="chip warn">📁 ' + esc(inf.dir) + ' — дахин зөвшөөрөл хэрэгтэй</div><div class="row mt"><button class="btn pri" id="lRe">🔗 Хавтастай дахин холбох</button><button class="btn danger" id="lForget">Салгах</button></div>'
    : '<p class="small">Компьютерийнхээ хавтсыг (жишээ нь <b>Documents\\Санхүү</b>) сонговол өгөгдөл тэнд <b>Санхүү_өгөгдөл.json</b> файлд үйлдэл бүрт автоматаар хадгалагдаж, <b>Нөөц</b> хавтсанд өдөр бүр нөөц үүснэ.</p><button class="btn pri" id="lPick">📁 Хадгалах хавтас сонгох</button>';
  B.innerHTML = '<div class="grid g2"><div class="card"><div class="hd"><h3>💾 Хадгалалт</h3></div><div class="bd">' +
    '<div class="chip ok">✅ Энэ компьютерийн хөтөчид хадгалагдаж байна</div><p class="small">Сүүлд хадгалсан: <b>' + fmtTime(inf.savedAt) + '</b> · Интернэтгүй ч ажиллана.</p>' +
    '<h4 style="margin:16px 0 6px">Компьютерийн хавтас (автомат хадгалалт)</h4>' + folder +
    '<p class="hint mt">💡 Google Drive (Drive for desktop) эсвэл OneDrive-ийн хавтас сонговол өгөгдөл тань үүлэнд автоматаар хуулагдаж, компьютер эвдэрсэн ч алдагдахгүй.</p></div></div>' +
    '<div class="card"><div class="hd"><h3>Нөөц, өгөгдөл</h3></div><div class="bd">' +
    '<p class="small">Журнал: <b>' + d.journal.length + '</b> мөр · Данс: <b>' + d.accounts.length + '</b> · Загвар: <b>' + d.templates.length + '</b> · Харилцагч: <b>' + d.counterparties.length + '</b></p>' +
    '<div class="row"><button class="btn pri" id="wBk">⬇ Нөөц (JSON) татах</button><label class="btn">⬆ Нөөцөөс сэргээх<input type="file" id="wRs" accept=".json,application/json" style="display:none"></label><button class="btn" id="dDemo">🎓 Демо өгөгдөл</button></div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0">' +
    '<div class="row"><button class="btn danger" id="dClrJ">🗑 Журнал бүгдийг устгах</button><button class="btn danger solid" id="dClrA">⚠ Бүх өгөгдлийг арилгах</button></div><p class="hint">Устгахаас өмнө нөөц (JSON) автоматаар татагдана.</p></div></div></div>';
  var after = function (r) {
    if (r && r.conflict) {
      return confirmDlg('Сонгосон хавтсанд илүү шинэ өгөгдөл байна (' + fmtTime(r.conflict.savedAt) + ').\n\nТийм — хавтсан дахь өгөгдлийг ачаална.\nҮгүй — одоогийн өгөгдлөөр хавтсан дахь файлыг дарж бичнэ.', { ok: 'Хавтаснаас ачаалах' }).then(function (y) {
        if (y) return L.useDisk(r.conflict).then(function () { return api('load'); }).then(function (dd) { S.data = dd; recompute(); render(); toast('Хавтаснаас ачааллаа', 's'); });
        return L.forceWrite().then(function () { setDataLocal(B); renderShell(); toast('Хавтсанд хадгаллаа', 's'); });
      });
    }
    setDataLocal(B); renderShell(); toast('Хавтас холбогдлоо — цаашид автоматаар хадгална', 's');
  };
  if ($('#lPick')) $('#lPick').onclick = function () { L.pickFolder().then(after).catch(function (e) { if (e && e.name !== 'AbortError') toast('Хавтас сонгож чадсангүй: ' + (e.message || e), 'e'); }); };
  if ($('#lRe')) $('#lRe').onclick = function () { L.reconnect().then(function (r) { if (r === 'loaded') { api('load').then(function (dd) { S.data = dd; recompute(); render(); }); } setDataLocal(B); renderShell(); if (r) toast('Холбогдлоо', 's'); }); };
  if ($('#lForget')) $('#lForget').onclick = function () { confirmDlg('Хавтасны холбоосыг салгах уу? (Хавтсан дахь файл устахгүй)').then(function (y) { if (y) L.forgetFolder().then(function () { setDataLocal(B); renderShell(); }); }); };
  $('#wBk').onclick = function () { backupDownload().catch(function () {}); };
  $('#wRs').onchange = function () {
    var f = this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var dump; try { dump = JSON.parse(rd.result); } catch (e) { return toast('JSON файл уншигдсангүй', 'e'); }
      if (dump && dump.t && dump.kv && !dump.tables) dump = { app: 'sankhuu', tables: dump.t, kv: dump.kv, exported: dump.savedAt };
      confirmDlg('«' + f.name + '» нөөцөөр одоогийн өгөгдлийг СОЛИХ уу?\n(' + ((dump.tables && dump.tables.journal) || []).length + ' журналын мөр)', { danger: true, ok: 'Сэргээх', typed: 'СЭРГЭЭ' }).then(function (y) {
        if (y) api('importAll', { dump: dump }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Нөөцөөс сэргээлээ', 's'); });
      });
    };
    rd.readAsText(f);
  };
  $('#dDemo').onclick = function () { confirmDlg('Одоогийн бүх өгөгдлийг демо өгөгдлөөр солих уу? (Өмнө нь нөөц татагдана)', { danger: true, ok: 'Солих', typed: 'ДЕМО' }).then(function (y) { if (y) backupDownload().catch(function () {}).then(function () { return api('setup', { demo: true }); }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Демо ачааллаа', 's'); }); }); };
  $('#dClrJ').onclick = function () { confirmDlg('Журналын бүх ' + d.journal.length + ' мөрийг устгах уу?', { danger: true, ok: 'Устгах', typed: 'УСТГА' }).then(function (y) { if (y) backupDownload().catch(function () {}).then(function () { return api('clearJournal'); }).then(function () { S.data.journal = []; recompute(); render(); toast('Журнал цэвэрлэгдлээ', 's'); }); }); };
  $('#dClrA').onclick = function () { confirmDlg('БҮХ өгөгдөл устаж, анхдагч тохиргоо руу буцна.', { danger: true, ok: 'Бүгдийг арилгах', typed: 'АРИЛГА' }).then(function (y) { if (y) backupDownload().catch(function () {}).then(function () { return api('clearAll'); }).then(function (r) { S.data = r; recompute(); go('info'); toast('Арилгалаа', 's'); }); }); };
}
function setDataFire(B) {
  var d = S.data, F = window.FB, od = F.orgData || {}, me = F.user || {}, owner = F.isOwner();
  var mem = od.members || {};
  // нэгдсэн хүмүүсийн урилгыг цэвэрлэх
  var joined = {}; (od.memberUids || []).forEach(function (u) { var e = (mem[u] || {}).email; if (e) joined[e] = 1; });
  if (owner) (od.invites || []).filter(function (e) { return joined[e]; }).forEach(function (e) { F.uninvite(e).catch(function () {}); });
  od = Object.assign({}, od, { invites: (od.invites || []).filter(function (e) { return !joined[e]; }) });
  B.innerHTML = '<div class="grid g2"><div class="card"><div class="hd"><h3>🏢 Байгууллага, гишүүд</h3><span class="chip ' + (owner ? 'info' : 'gray') + '" style="margin-left:auto">' + (owner ? 'Та эзэмшигч' : 'Та гишүүн') + '</span></div><div class="bd">' +
    (owner ? '<div class="row"><input class="inp grow" id="fOrgN" value="' + esc(od.name || '') + '"><button class="btn" id="fOrgS">Нэр хадгалах</button></div>' : '<p><b>' + esc(od.name || '') + '</b></p>') +
    '<div class="sec-t mt">Гишүүд</div>' + (od.memberUids || []).map(function (uid) {
      var m = mem[uid] || {};
      var rl = uid === od.owner ? 'owner' : (m.role === 'viewer' ? 'viewer' : 'editor');
      var roleUi = owner && uid !== od.owner ? '<select class="inp" data-role="' + esc(uid) + '" style="width:170px"><option value="editor"' + (rl === 'editor' ? ' selected' : '') + '>✏ Засах</option><option value="viewer"' + (rl === 'viewer' ? ' selected' : '') + '>👁 Зөвхөн харах</option></select>' : '<span class="chip gray">' + F.ROLE_NAMES[rl] + '</span>';
      return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line2)"><span class="grow">👤 ' + esc(m.name || m.email || uid) + '<div class="small muted">' + esc(m.email || '') + (uid === me.uid ? ' · та' : '') + '</div></span>' + roleUi + (owner && uid !== od.owner ? '<button class="btn sm danger" data-rm="' + esc(uid) + '">Хасах</button>' : '') + '</div>';
    }).join('') +
    (owner ? '<div class="sec-t mt">📧 Gmail-ээр хандах эрх өгөх</div><div class="row"><input class="inp grow" id="fInv" type="email" placeholder="нэр@gmail.com"><select class="inp" id="fInvR" style="width:170px"><option value="editor">✏ Засах</option><option value="viewer">👁 Зөвхөн харах</option></select><button class="btn pri" id="fInvB">＋ Эрх өгөх</button></div>' +
      '<p class="hint">✏ Засах — журнал бичих, тайлан, тохиргоо · 👁 Зөвхөн харах — тайлан, журнал харах, Excel татах (захирал, аудитор)</p>' +
      ((od.invites || []).length ? '<div class="mt">' + od.invites.map(function (e) { var r = (od.inviteRoles || {})[e] || 'editor'; return '<div class="row" style="padding:4px 0"><span class="grow small">📩 ' + esc(e) + ' <span class="chip gray">' + F.ROLE_NAMES[r] + '</span> <span class="muted">— нэвтэрч нэгдэхийг хүлээж байна</span></span><button class="btn sm" data-msg="' + esc(e) + '" title="Тэр хүнд илгээх мессежийг хуулна">📋 Мессеж хуулах</button><button class="btn sm" data-un="' + esc(e) + '">Цуцлах</button></div>'; }).join('') + '</div>' : '') +
      '<p class="hint mt">Урьсан хүн энэ сайт руу орж тэр имэйлээрээ нэвтэрмэгц «Нэгдэх» товч гарч ирнэ. Сайтын холбоос: <b>' + esc(location.origin + location.pathname) + '</b></p>' : '') +
    '<div class="row mt"><button class="btn" id="fSw">🔁 Байгууллага солих / шинээр үүсгэх</button><button class="btn danger" id="fOut">Гарах</button></div><p class="hint">Нэвтэрсэн: ' + esc(me.email || '') + '</p></div></div>' +
    '<div class="card"><div class="hd"><h3>Нөөц, өгөгдөл</h3></div><div class="bd"><div class="chip ok">☁ Firebase Firestore-д хадгалагдаж байна</div>' +
    '<p class="small">Журнал: <b>' + d.journal.length + '</b> мөр · Данс: <b>' + d.accounts.length + '</b> · Загвар: <b>' + d.templates.length + '</b> · Харилцагч: <b>' + d.counterparties.length + '</b></p>' +
    (owner ? '<div class="row"><button class="btn pri" id="wBk">⬇ Нөөц (JSON) татах</button><label class="btn">⬆ Нөөцөөс сэргээх<input type="file" id="wRs" accept=".json,application/json" style="display:none"></label><button class="btn" id="dDemo">🎓 Демо өгөгдөл</button></div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0">' +
    '<div class="row"><button class="btn danger" id="dClrJ">🗑 Журнал бүгдийг устгах</button><button class="btn danger solid" id="dClrA">⚠ Бүх өгөгдлийг арилгах</button></div><p class="hint">Устгахаас өмнө нөөц (JSON) автоматаар татагдана. Компьютер дээрх хувилбарын нөөцийг ч энд сэргээж болно.</p>'
      : '<div class="row"><button class="btn pri" id="wBk">⬇ Нөөц (JSON) татах</button></div><p class="hint">Нөөцөөс сэргээх, демо ачаалах, журнал/бүх өгөгдөл устгах, он хаах, хаасан огноо өөрчлөх — ' + OWNER_NOTE + '.</p>') +
    '</div></div></div>';
  var err = function (e) { toast(F.errText(e), 'e'); };
  if ($('#fOrgS')) $('#fOrgS').onclick = function () { F.rename($('#fOrgN').value).then(function () { toast('Хадгаллаа', 's'); }).catch(err); };
  $$('[data-role]', B).forEach(function (sl) { sl.onchange = function () { F.setRole(sl.dataset.role, sl.value).then(function () { toast('Эрх өөрчлөгдлөө', 's'); }).catch(err); }; });
  if ($('#fInvB')) $('#fInvB').onclick = function () { var e = $('#fInv').value; var rl = $('#fInvR').value; F.invite(e, rl).then(function () { setTimeout(function () { setDataFire(B); }, 400); copyInvite(String(e).trim().toLowerCase(), rl); }).catch(err); };
  $$('[data-un]', B).forEach(function (b) { b.onclick = function () { F.uninvite(b.dataset.un).then(function () { setTimeout(function () { setDataFire(B); }, 400); }).catch(err); }; });
  $$('[data-rm]', B).forEach(function (b) { b.onclick = function () { confirmDlg('Энэ гишүүнийг байгууллагаас хасах уу? Тэр цаашид өгөгдөлд хандахгүй.', { danger: true, ok: 'Хасах' }).then(function (y) { if (y) F.removeMember(b.dataset.rm).then(function () { toast('Хаслаа', 's'); setTimeout(function () { setDataFire(B); }, 400); }).catch(err); }); }; });
  $('#fSw').onclick = function () { F.switchOrg(); };
  $('#fOut').onclick = function () { F.signOut(); };
  $('#wBk').onclick = function () { backupDownload().catch(function () {}); };
  $$('[data-msg]', B).forEach(function (b) { b.onclick = function () { copyInvite(b.dataset.msg, (od.inviteRoles || {})[b.dataset.msg]); }; });
  if (!owner) return;
  $('#wRs').onchange = function () {
    var f = this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var dump; try { dump = JSON.parse(rd.result); } catch (e) { return toast('JSON файл уншигдсангүй', 'e'); }
      if (dump && dump.t && dump.kv && !dump.tables) dump = { app: 'sankhuu', tables: dump.t, kv: dump.kv, exported: dump.savedAt };
      confirmDlg('«' + f.name + '» нөөцөөр одоогийн өгөгдлийг СОЛИХ уу?\n(' + ((dump.tables && dump.tables.journal) || []).length + ' журналын мөр)', { danger: true, ok: 'Сэргээх', typed: 'СЭРГЭЭ' }).then(function (y) {
        if (y) api('importAll', { dump: dump }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Нөөцөөс сэргээлээ', 's'); });
      });
    };
    rd.readAsText(f);
  };
  $('#dDemo').onclick = function () { confirmDlg('Одоогийн бүх өгөгдлийг демо өгөгдлөөр солих уу? (Өмнө нь нөөц татагдана)', { danger: true, ok: 'Солих', typed: 'ДЕМО' }).then(function (y) { if (y) backupDownload().catch(function () {}).then(function () { return api('setup', { demo: true }); }).then(function (r) { S.data = r; recompute(); go('dash'); toast('Демо ачааллаа', 's'); }); }); };
  $('#dClrJ').onclick = function () { confirmDlg('Журналын бүх ' + d.journal.length + ' мөрийг устгах уу?', { danger: true, ok: 'Устгах', typed: 'УСТГА' }).then(function (y) { if (y) backupDownload().catch(function () {}).then(function () { return api('clearJournal'); }).then(function () { S.data.journal = []; recompute(); render(); toast('Журнал цэвэрлэгдлээ', 's'); }); }); };
  $('#dClrA').onclick = function () { confirmDlg('БҮХ өгөгдөл устаж, анхдагч тохиргоо руу буцна.', { danger: true, ok: 'Бүгдийг арилгах', typed: 'АРИЛГА' }).then(function (y) { if (y) backupDownload().catch(function () {}).then(function () { return api('clearAll'); }).then(function (r) { S.data = r; recompute(); go('info'); toast('Арилгалаа', 's'); }); }); };
}
/** Урьсан хүнд илгээх бэлэн мессеж (холбоос + аль Gmail-ээр нэвтрэх) */
function copyInvite(email, role) {
  var F = window.FB, org = (F.orgData || {}).name || '', url = location.origin + location.pathname;
  var msg = 'Сайн байна уу! Таныг «' + org + '» байгууллагын санхүүгийн бүртгэлд ' + (role === 'viewer' ? '«Зөвхөн харах»' : '«Засах»') + ' эрхтэйгээр урьлаа.\n\n' +
    '1) Энэ холбоосыг нээнэ: ' + url + '\n2) «Google-ээр нэвтрэх» → ' + email + ' хаягаа сонгоно\n3) «' + org + '» гэсэн мөрийн «Нэгдэх» товчийг дарна.\n\nӨөр Gmail-ээр нэвтэрвэл хандах эрх харагдахгүйг анхаарна уу.';
  var m = modal({ title: '📧 Урилгын мессеж — ' + esc(email), body: '<p class="small muted">Доорх мессежийг хуулж тэр хүнд (Gmail, Messenger…) илгээнэ үү:</p><textarea class="inp" id="invMsg" style="width:100%;height:200px" readonly>' + esc(msg) + '</textarea>',
    foot: '<span class="grow"></span><button class="btn pri" id="invCp">📋 Хуулах</button><button class="btn" data-x>Хаах</button>' });
  var ta = m.el.querySelector('#invMsg'); ta.focus(); ta.select();
  m.el.querySelector('#invCp').onclick = function () {
    ta.select();
    var ok = function () { toast('📋 Хуулагдлаа — одоо тэр хүнд илгээнэ үү', 's'); m.close(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).then(ok, function () { try { document.execCommand('copy'); ok(); } catch (e) { } });
    else { try { document.execCommand('copy'); ok(); } catch (e) { } }
  };
}
function setLog(B) {
  B.innerHTML = '<div class="muted">Ачаалж байна…</div>';
  api('audit').then(function (r) {
    var ids = []; r.rows.forEach(function (a) { if (a.user && ids.indexOf(a.user) < 0) ids.push(a.user); });
    return (window.resolveNames ? window.resolveNames(ids) : Promise.resolve({})).then(function (names) { r.rows.forEach(function (a) { var p = names && names[a.user]; a.user = (p && p.name) || (window.WEB_MODE ? (a.user === 'demo' ? 'демо' : 'Хэрэглэгч') : a.user); }); return r; });
  }).then(function (r) { B.innerHTML = '<div class="tbl-wrap"><table class="t" id="tLog"><thead><tr><th>Огноо, цаг</th><th>Хэрэглэгч</th><th>Үйлдэл</th><th>Дэлгэрэнгүй</th></tr></thead><tbody>' + r.rows.map(function (a) { return '<tr><td class="small">' + esc(a.time) + '</td><td class="small">' + esc(a.user) + '</td><td>' + esc(a.action) + '</td><td class="small muted wrap">' + esc(a.detail) + '</td></tr>'; }).join('') + '</tbody></table></div>'; enhanceTables(B); });
}

// ============================================================
//  ОН ХААХ
// ============================================================
VIEWS.close = function (el) {
  var y = Engine.yearClose(S.data), r = S.res, i = S.data.info;
  var bad = r.checks.filter(function (c) { return !c.ok && c.kind !== 'info' && c.kind !== 'warn'; });
  el.innerHTML = page('Он хаах', 'Шалгалт ✅ → он хаах → дараа оны эхний үлдэгдэл, өмнөх үеийн тайлангийн дүн автоматаар үүснэ', '') +
    '<div class="grid g2"><div class="card"><div class="hd"><h3>1. Хяналтын шалгалт</h3></div><div class="bd">' + (bad.length ? '<div class="chip err mb">❌ ' + bad.length + ' алдаа — эхлээд засна</div>' + bad.map(function (c) { return '<div class="row" style="padding:4px 0">❌ <span class="grow">' + esc(c.name) + '</span><a data-go="' + c.go + '">Засах →</a></div>'; }).join('') : '<div class="chip ok">✅ Бүх шалгалт тэнцэж байна</div>') +
    '<h3 style="font-size:14px;margin:18px 0 8px">2. Юу болох вэ</h3><ol class="small" style="padding-left:18px;line-height:1.8">' + ((window.WEB_MODE || RICH) ? '<li>Нөөц (JSON) файлаа татаж хадгална — хуучин оны журнал түүнд үлдэнэ</li><li>Идэвхтэй журнал цэвэрлэгдэнэ</li>' : '<li>Өгөгдлийн файлын <b>нөөц хуулбар</b> Google Drive-д үүснэ</li><li>' + (i.end || '').slice(0, 4) + ' оны журнал «Журнал_' + (i.end || '').slice(0, 4) + '» архив хуудас руу хуулагдаж, идэвхтэй журнал цэвэрлэгдэнэ</li>') + '<li>Эцсийн үлдэгдэл → ' + (y.info.start || '').slice(0, 4) + ' оны <b>эхний үлдэгдэл</b> (орлого, зардал хуримтлагдсан ашигт хаагдана)</li><li>ОДТ, МГТ, ӨӨТ → дараа оны «Өмнөх үе»</li><li>Тайлант үе: <b>' + y.info.start + ' — ' + y.info.end + '</b>, хаасан огноо: ' + y.info.lockDate + '</li><li>Баримтын дугаар 0001-ээс эхэлнэ</li></ol>' +
    ((window.WEB_MODE || RICH) ? '<div class="row mt"><button class="btn pri" id="ycBk">① Нөөц (JSON) татах</button><span class="small muted" id="ycBkSt">Он хаахаас өмнө заавал</span></div>' : '') +
    (!ownerOK() ? '<div class="chip warn mt">' + OWNER_NOTE + ' он хаана</div>' : '') +
    '<button class="btn danger solid mt" id="ycGo"' + (bad.length || window.WEB_MODE || RICH || !ownerOK() ? ' disabled' : '') + '>' + ((window.WEB_MODE || RICH) ? '② ' : '') + '🔒 ' + (i.end || '').slice(0, 4) + ' оныг хаах</button></div></div>' +
    '<div class="card"><div class="hd"><h3>Дараа оны эхний үлдэгдэл (урьдчилсан)</h3></div><div class="tbl-wrap" style="border:0;max-height:560px"><table class="t" id="tYc"><thead><tr><th>Данс</th><th class="num">Дебет</th><th class="num">Кредит</th></tr></thead><tbody>' +
    y.opening.map(function (o) { return '<tr><td>' + accLabel(o.code) + '</td>' + numCell(o.dt) + numCell(o.kt) + '</tr>'; }).join('') + '</tbody><tfoot><tr><td>Нийт</td>' + numCell(y.opening.reduce(function (s, o) { return s + o.dt; }, 0)) + numCell(y.opening.reduce(function (s, o) { return s + o.kt; }, 0)) + '</tr></tfoot></table></div></div></div>';
  if ($('#ycBk')) $('#ycBk').onclick = function () { backupDownload().then(function () { $('#ycBkSt').textContent = '✅ Нөөц татсан'; if (!bad.length && ownerOK()) $('#ycGo').disabled = false; }).catch(function () { $('#ycBkSt').textContent = 'Нөөц татагдсангүй — дахин оролдоно уу'; }); };
  $('#ycGo').onclick = function () {
    confirmDlg((i.end || '').slice(0, 4) + ' оныг хаах уу? Энэ үйлдлийг буцаахгүй (нөөц хуулбараас сэргээнэ).', { danger: true, ok: 'Он хаах', typed: 'ХААХ' }).then(function (ok) {
      if (!ok) return;
      api('yearClose', {}).then(function (r) { S.data = r.data; recompute(); go('dash'); toast('Он хаагдлаа. Шинэ тайлант үе: ' + r.data.info.start + ' — ' + r.data.info.end, 's'); });
    });
  };
};

// ============================================================
//  ГАРЫН АВЛАГА
