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
//  eBALANCE & eTAX — шивэхэд бэлэн үзүүлэлт
// ============================================================
VIEWS.ebal = function (el) {
  var r = S.res, c = r.cit, tb = r.tb.byCode, inf = S.data.info;
  var bsName = {}; r.bs.rows.forEach(function (x) { bsName[x.line] = x.name; });
  var isName = {}; r.is.rows.forEach(function (x) { isName[x.line] = x.name; });
  var kt = function (code) { var a = tb[code]; return a ? (+a.ckt || 0) - (+a.cdt || 0) : 0; };
  var sum = function (k) { return r.tax.reduce(function (s2, x) { return s2 + (+x[k] || 0); }, 0); };
  var eb = [['1.1.1', 'bs'], ['1.1.11', 'bs'], ['1.3', 'bs'], ['2.2', 'bs'], ['2.3.9', 'bs'], ['1', 'is'], ['3', 'is'], ['18', 'is'], ['22', 'is']].map(function (x) {
    var isBs = x[1] === 'bs';
    return { l: isBs ? x[0] + ' ' + (bsName[x[0]] || '') + (x[0] === '1.1.1' ? ' (эцэст)' : '') : 'ОДТ-' + x[0] + ' ' + (isName[x[0]] || ''), v: isBs ? r.bs.close[x[0]] : r.is.cur[x[0]], cls: x[0] === '22' ? 'b' : '' };
  });
  var et = [
    { l: 'Татварын өмнөх ашиг (ОДТ 18)', v: c.pbt },
    { l: '(+) Хасагдахгүй зардал' + (c.nonDedList && c.nonDedList.length ? ' (' + c.nonDedList.map(function (x) { return x.code; }).join(', ') + ')' : ''), v: (+c.nonDed || 0) + (+c.other || 0) },
    { l: '(−) Чөлөөлөгдөх / тусгай хувийн орлого, алдагдал шилжүүлэх', v: -((+c.exempt || 0) + (+c.special || 0) + (+c.loss || 0)) },
    { l: 'ААНОАТ ногдох орлого', v: c.taxable, cls: 'b' },
    { l: 'Тооцсон ААНОАТ (' + c.option + ')', v: c.due, cls: 'hl' },
    { l: 'Бүртгэсэн ААНОАТ (95010)', v: c.booked },
    { l: 'НӨАТ-ын эцсийн өглөг (31031)', v: kt('31031') },
    { l: 'ХХОАТ суутгасан (31032) / Эцсийн үлдэгдэл', v: fmt(sum('pit')) + ' ₮ / ' + fmt(kt('31032')), raw: true },
    { l: 'НДШ тооцсон (31040) / Эцсийн үлдэгдэл', v: fmt(sum('ssi')) + ' ₮ / ' + fmt(kt('31040')), raw: true }
  ];
  var line = function (x) { return '<div class="ebl ' + (x.cls || '') + '"><span>' + esc(x.l) + '</span><span' + (x.l.indexOf('ОДТ-22') === 0 ? ' style="color:var(--ok)"' : '') + '>' + (x.raw ? x.v : (+x.v ? fmt(x.v) : '0')) + ' ₮</span></div>'; };
  el.innerHTML = '<div class="card" style="padding:18px 20px;margin-bottom:18px"><div class="row"><div class="grow"><h3 style="margin:0;font-size:17px">eBalance & eTax бэлтгэл (Шивэхэд бэлэн)</h3><div class="small muted" style="margin-top:3px">Тайлангийн үзүүлэлтүүд нь ' + esc(inf.name || '') + '-ийн журналаас автоматаар бэлтгэгдсэн. Илгээхээсээ өмнө нягтална уу.' + (r.summary.errors ? ' <b style="color:var(--err)">⚠ ' + r.summary.errors + ' алдаа засаагүй байна.</b>' : '') + '</div></div>' +
    '<button class="btn green" id="ebX">' + ICO('download', 16) + ' Бүх тайлан Excel</button><button class="btn" onclick="window.print()">' + ICO('printer', 16) + ' Хэвлэх / PDF</button></div></div>' +
    '<div class="grid g2"><div class="card"><div class="hd"><h3>eBalance — Санхүүгийн тайлангийн үндсэн үзүүлэлт</h3></div><div class="bd">' + eb.map(line).join('') + '</div></div>' +
    '<div class="card"><div class="hd"><h3>eTax — Татварын тайлангийн тооцоо</h3></div><div class="bd">' + et.map(line).join('') + '</div></div></div>' +
    '<p class="hint mt">Дэлгэрэнгүй маягтуудыг «Санхүүгийн тайлан» болон «Татварын тайлан» хэсгээс харж, Excel-ээр татна. ААНОАТ-ын хувь хэмжээ, хөнгөлөлтийг хуулийн хүчин төгөлдөр заалтаар шалгана уу.</p>';
  $('#ebX').onclick = function () {
    var aoa = [['eBalance — Санхүүгийн тайлангийн үндсэн үзүүлэлт', '']].concat(eb.map(function (x) { return [x.l, +x.v || 0]; }), [['', ''], ['eTax — Татварын тайлангийн тооцоо', '']], et.map(function (x) { return [x.l, x.raw ? x.v : (+x.v || 0)]; }));
    if (window.XLSX) { var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'eBalance-eTax'); XLSX.writeFile(wb, 'eBalance_eTax_' + (inf.name || '') + '.xlsx'); } else downloadCSV('eBalance_eTax', aoa);
  };
};

// ============================================================
//  ХАРИЛЦАГЧ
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
