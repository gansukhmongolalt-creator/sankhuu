// ============================================================
VIEWS.help = function (el) {
  var step = function (n, t, d) { return '<div class="row" style="align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line2)"><span class="chip info" style="min-width:30px;justify-content:center">' + n + '</span><div class="grow"><b>' + t + '</b><div class="small muted">' + d + '</div></div></div>'; };
  el.innerHTML = page('Гарын авлага', 'Ажлын дараалал', '') + '<div class="grid g2"><div class="card"><div class="hd"><h3>Ажлын урсгал</h3></div><div class="bd">' +
    step(1, 'Ерөнхий мэдээлэл', 'Байгууллагын нэр, регистр, захирал, нягтлан, тайлант үеийг бөглөнө.') +
    step(2, 'Тохиргоо', 'Дансны төлөвлөгөө (92 данс), гүйлгээний загвар (131) анхдагчаар бэлэн. Шаардлагатай бол нэмж засна.') +
    step(3, 'Харилцагч', 'Худалдан авагч, нийлүүлэгч, ажилтан, банк, татварын алба… Төрөл сонгоход тооцооны данс автомат.') +
    step(4, 'Эхний үлдэгдэл', 'Данс бүрийн эхний үлдэгдэл (Дт = Кт), харилцагчийн авлага/өглөг, өмнөх үеийн ОДТ/МГТ/ӨӨТ.') +
    step(5, 'Журнал бичилт', '«＋ Шинэ бичилт» (N товч) → загвар сонгох → дүн → хадгалах. НӨАТ салгах, цалингийн бичилтийн туслах бий. Баримтын дугаар автомат.') +
    step('5б', 'Банк, касс импорт', 'Банкны хуулга / кассын бүртгэлийг Excel-ээр оруулахад харьцсан данс санал болгогдож, давхардлыг алгасаад журналд нэг дор бичнэ. ★ дүрэм хадгалбал дараа нь автоматаар.') +
    step(6, 'Самбар', 'Хяналтын 17 шалгалт. ❌ гарвал «→» дарж засах газар руу очно.') +
    step(7, 'Тайлан', 'СБТ, ОДТ, МГТ, ӨӨТ, гүйлгээ баланс, ерөнхий дэвтэр, ААНОАТ, татварын сарын нэгтгэл — автомат. Хэвлэх / CSV / Sheet рүү.') +
    step(8, 'Он хаах', 'Жилийн эцэст: шалгалт ✅ → он хаах → дараа оны эхний үлдэгдэл автоматаар.') +
    '</div></div><div class="card"><div class="hd"><h3>Товчлол, зөвлөгөө</h3></div><div class="bd small" style="line-height:1.8">' +
    '<b>N</b> — шинэ бичилт (Журнал, Самбар дээр)<br><b>Ctrl+S</b> — бичилт хадгалах<br><b>Enter</b> — дараагийн нүд, сүүлийн нүдэнд шинэ мөр<br><b>=</b> — дүнгийн нүдэнд томьёо бодох (жишээ: 3500000*11.5%)<br><b>🧮</b> — баруун доод буланд тооны машин; «Оруулах» товч сүүлд сонгосон дүнгийн нүдэнд хийнэ<br><br>' +
    (ENV === 'local' ? '<b>Хадгалалт:</b> өгөгдөл энэ компьютерт хадгалагдана; Тохиргоо → Өгөгдөл хэсгээс хавтас сонговол файлд автоматаар бичиж, өдөр бүр нөөцлөнө<br><b>Excel:</b> тайлан бүрийн «📗 Excel» товч<br><br>' : '') + (window.WEB_MODE ? '<b>2 хүн зэрэг:</b> Share → Contributor/Editor эрхээр урина; бичилт шууд харагдана<br><b>Нөөц:</b> Тохиргоо → Өгөгдөл → Нөөц (JSON) татах<br><br>' : '') + '<b>Баримтын дугаар:</b> КО — кассын орлого, КЗ — кассын зарлага, БО — банкны орлого, БЗ — банкны зарлага, ЖБ — журналын (санамж) баримт<br>' +
    '<b>МГТ код:</b> мөнгөн данс оролцсон мөрөнд харьцсан дансны МГТ кодоор автоматаар; онцгой тохиолдолд мөрөнд сонгоно<br>' +
    '<b>Харилцагч автомат:</b> зөвхөн нэг харилцагчид хамаарах данс (НӨАТ, ХХОАТ — Татварын алба; НДШ — НД; зээл — Банк)<br>' +
    '<b>Хаасан огноо 🔒:</b> сар хаахад тухайн сарын сүүлийн өдрийг Ерөнхий мэдээлэлд бичнэ — өмнөх гүйлгээг засах боломжгүй болно<br>' +
    '<b>Орлого, зардлын данс</b> гараар хаахгүй — систем тайлант үеийн ашгийг хуримтлагдсан ашигт автоматаар оруулна</div></div></div>';
};

// ============================================================
//  БАНКНЫ ХУУЛГА / КАССЫН БҮРТГЭЛ ИМПОРТ
// ============================================================
var BK = { acc: '', raw: null, hdr: -1, map: null, rows: [], swap: false, fileName: '', sig: '' };
var BK_FIELDS = [
  ['date', 'Огноо', ['огноо', 'гүйлгээний огноо', 'date', 'transaction date', 'он сар өдөр', 'огноо цаг', 'гүйлгээ хийсэн огноо', 'posting date', 'value date']],
  ['desc', 'Гүйлгээний утга', ['гүйлгээний утга', 'утга', 'тайлбар', 'гүйлгээний тайлбар', 'description', 'details', 'narrative', 'transaction details', 'purpose']],
  ['in', 'Орлого (орсон)', ['орлого', 'орсон', 'орлогын дүн', 'кредит', 'credit', 'cr', 'дансанд орсон', 'орсон дүн', 'credit amount']],
  ['out', 'Зарлага (гарсан)', ['зарлага', 'гарсан', 'зарлагын дүн', 'дебет', 'debit', 'dr', 'гарсан дүн', 'debit amount']],
  ['amount', 'Дүн (± нэг багана)', ['дүн', 'гүйлгээний дүн', 'amount', 'transaction amount', 'мөнгөн дүн']],
  ['bal', 'Үлдэгдэл', ['үлдэгдэл', 'эцсийн үлдэгдэл', 'balance', 'closing balance', 'дансны үлдэгдэл']],
  ['cp', 'Харилцагч', ['харилцагч', 'хүлээн авагч', 'илгээгч', 'харьцсан этгээд', 'counterparty', 'beneficiary', 'харилцагчийн нэр', 'хүлээн авагчийн нэр', 'илгээгчийн нэр', 'харьцсан дансны нэр']],
  ['corr', 'Бүртгэлийн данс (код)', ['бүртгэлийн данс', 'харьцсан данс код', 'нягтлан данс', 'данс код', 'account code', 'корр данс']],
  ['cf', 'МГТ код', ['мгт', 'мгт код', 'cash flow']]
];
var BK_BUILTIN = [
  // [түлхүүр үгс, чиглэл (1 орох, -1 гарах, 0 аль ч), данс]
  [['цалин', 'урьдчилгаа цалин', 'salary'], -1, '31020'],
  [['ндш', 'нийгмийн даатгал', 'даатгалын шимтгэл'], -1, '31040'],
  [['ххоат', 'хүн амын орлогын'], -1, '31032'],
  [['нөат', 'нэмэгдсэн өртгийн'], -1, '31031'],
  [['ааноат', 'аж ахуйн нэгжийн орлогын'], -1, '31033'],
  [['татвар'], -1, '31030'],
  [['шимтгэл', 'хураамж', 'үйлчилгээний төлбөр банк', 'fee', 'commission'], -1, '79910'],
  [['зээлийн хүү', 'хүүний төлбөр'], -1, '81010'],
  [['хадгаламжийн хүү', 'хүүний орлого', 'interest'], 1, '64010'],
  [['зээл олгосон', 'зээл авсан', 'зээлийн орлого'], 1, '32010'],
  [['зээл төлөв', 'зээлийн төлбөр', 'зээл төлсөн', 'зээлийн эргэн төлөлт'], -1, '32010'],
  [['түрээс'], -1, '71020'],
  [['түрээсийн орлого'], 1, '63010'],
  [['цахилгаан', 'эрчим хүч'], -1, '74030'],
  [['ус ', 'дулаан', 'усны төлбөр'], -1, '74040'],
  [['интернет', 'утас', 'холбоо', 'мобиком', 'юнител', 'скайтел', 'жимобайл', 'univision', 'юнивишн'], -1, '74020'],
  [['шатахуун', 'бензин', 'дизель', 'түлш', 'petrovis', 'магнай', 'шунхлай', 'сод монгол'], -1, '71040'],
  [['тээвэр', 'хүргэлт', 'карго'], -1, '71050'],
  [['бичиг хэрэг', 'цаас', 'хэвлэл'], -1, '74010'],
  [['засвар'], -1, '76010'],
  [['даатгал'], -1, '75010'],
  [['хандив'], -1, '82010'],
  [['торгууль', 'алданги'], -1, '83010'],
  [['томилолт'], -1, '73010'],
  [['ногдол ашиг'], -1, '32030'],
  [['хувь нийлүүлсэн', 'дүрмийн сан', 'хөрөнгө оруулалт хийв'], 1, '51020']
];
function bkNorm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s ]+/g, ' ').replace(/[.,:;()№#*"']/g, '').trim(); }
function bkNum(v) {
  if (typeof v === 'number') return v;
  var s = String(v == null ? '' : v).replace(/[\s ₮]|MNT|төг/gi, '');
  if (!s) return 0;
  var neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s);
  s = s.replace(/[()\-]/g, '');
  if (/,\d{1,2}$/.test(s) && s.indexOf('.') < 0) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  var n = parseFloat(s); return isNaN(n) ? 0 : (neg ? -n : n);
}
function bkDate(v) {
  if (v == null || v === '') return '';
  var pad = function (n) { return ('0' + n).slice(-2); };
  if (typeof v === 'number' && v > 20000 && v < 80000 && window.XLSX) { var d = XLSX.SSF.parse_date_code(v); if (d) return d.y + '-' + pad(d.m) + '-' + pad(d.d); }
  if (v instanceof Date) return v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
  var s = String(v).trim(), m;
  if ((m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/))) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
  if ((m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})/))) { var a = +m[1], b = +m[2]; if (a > 12) return m[3] + '-' + pad(b) + '-' + pad(a); if (b > 12) return m[3] + '-' + pad(a) + '-' + pad(b); return m[3] + '-' + pad(b) + '-' + pad(a); }
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return m[1] + '-' + m[2] + '-' + m[3];
  return '';
}
function bkDetect(raw) {
  var best = { score: 0, row: -1, map: null };
  for (var r = 0; r < Math.min(raw.length, 40); r++) {
    var map = {}, score = 0, row = raw[r] || [], best2 = {}, used = {};
    BK_FIELDS.forEach(function (f) {
      row.forEach(function (cell, c) {
        var t = bkNorm(cell); if (!t || t.length > 50) return;
        var hit = f[2].some(function (k) { return t === k; }) ? 2 : f[2].some(function (k) { return k.length > 3 && t.indexOf(k) >= 0; }) ? 1 : 0;
        if (hit && (!best2[f[0]] || hit > best2[f[0]].hit)) best2[f[0]] = { hit: hit, c: c };
      });
    });
    // нэг баганыг хоёр талбарт өгөхгүй (давуу талбар түрүүлнэ)
    BK_FIELDS.forEach(function (f) { var b = best2[f[0]]; if (b && !used[b.c]) { map[f[0]] = b.c; used[b.c] = 1; score += b.hit; } });
    if (map.date !== undefined && (map.in !== undefined || map.out !== undefined || map.amount !== undefined) && score > best.score) best = { score: score, row: r, map: map };
  }
  if (best.map && best.map.in !== undefined && best.map.out === undefined && best.map.amount === undefined) { /* зөвхөн нэг багана — дүн гэж үзнэ */ best.map.amount = best.map.in; delete best.map.in; }
  return best;
}
function bkSuggest(r) {
  var d = S.data, text = bkNorm(r.desc + ' ' + (r.cpText || '')), res = { acc: '', cp: '', cf: '', src: '' };
  // харилцагч таних
  var cps = d.counterparties.filter(function (c) { return c.status !== 'Идэвхгүй'; });
  var cpHit = null, cpLen = 0;
  cps.forEach(function (c) {
    var nm = bkNorm(c.name);
    if (nm.length >= 3 && text.indexOf(nm) >= 0 && nm.length > cpLen) { cpHit = c; cpLen = nm.length; }
    if (c.reg && String(c.reg).length >= 7 && text.indexOf(bkNorm(c.reg)) >= 0) { cpHit = c; cpLen = 99; }
  });
  if (r.cpCode && S.res.ix.cp[r.cpCode]) cpHit = S.res.ix.cp[r.cpCode];
  if (cpHit) res.cp = cpHit.code;
  // 1. файлд данс бичсэн
  if (r.corr && S.res.ix.acc[r.corr]) { res.acc = r.corr; res.src = 'файл'; return res; }
  // 2. хэрэглэгчийн дүрэм (хамгийн урт түлхүүр)
  var rule = null;
  (d.bankRules || []).forEach(function (u) {
    var k = bkNorm(u.kw); if (!k || text.indexOf(k) < 0) return;
    if (u.dir === 'Орлого' && r.dir !== 1) return; if (u.dir === 'Зарлага' && r.dir !== -1) return;
    if (!rule || k.length > bkNorm(rule.kw).length) rule = u;
  });
  if (rule) { res.acc = rule.acc; if (rule.cp) res.cp = rule.cp; if (rule.cf) res.cf = rule.cf; res.src = 'дүрэм: ' + rule.kw; return res; }
  // 3. мөнгөн шилжүүлэг
  var cashLine = S.res.ix.acc[BK.acc];
  if (BK.acc !== '11010' && /(бэлэн мөнгө|кассаас|касс руу|кассад|бэлнээр тушаа|atm|бэлэн авсан|бэлэн мөнгө авсан)/.test(text)) { res.acc = '11010'; res.src = 'шилжүүлэг'; return res; }
  if (BK.acc === '11010' && /(банкинд тушаа|банк руу|харилцах руу|банкнаас|дансанд тушаа)/.test(text)) { res.acc = '11020'; res.src = 'шилжүүлэг'; return res; }
  // 4. суурь түлхүүр үгс
  var bi = null, biLen = 0;
  BK_BUILTIN.forEach(function (b) { if (b[1] && b[1] !== r.dir) return; b[0].forEach(function (k) { if (text.indexOf(k) >= 0 && k.length > biLen) { bi = b; biLen = k.length; } }); });
  if (bi && S.res.ix.acc[bi[2]]) { res.acc = bi[2]; res.src = 'түлхүүр үг'; return res; }
  // 5. харилцагчийн авлага / өглөг
  if (cpHit) { var t = S.res.ix.cpType[cpHit.type] || {}; res.acc = r.dir === 1 ? (cpHit.recv || t.recv || '12010') : (cpHit.pay || t.pay || '31010'); res.src = 'харилцагч'; return res; }
  // 6. ерөнхий орлого
  if (r.dir === 1 && /(борлуул|орлого|үйлчилгээ|бараа)/.test(text)) { res.acc = '61010'; res.src = 'түлхүүр үг (шалгана уу)'; return res; }
  return res;
}
function bkParseRaw(raw) {
  BK.raw = raw;
  var saved = (S.data.bankPresets || {});
  var det = bkDetect(raw);
  BK.hdr = det.row; BK.map = det.map || {};
  BK.sig = det.row >= 0 ? (raw[det.row] || []).map(bkNorm).join('|').slice(0, 300) : '';
  if (BK.sig && saved[BK.sig]) { BK.map = saved[BK.sig].map || BK.map; BK.swap = !!saved[BK.sig].swap; }
  bkBuildRows();
}
function bkBuildRows() {
  var raw = BK.raw || [], m = BK.map || {}, out = [];
  if (BK.hdr < 0 || m.date === undefined) { BK.rows = []; return; }
  var cash = BK.acc;
  // давхардал шалгахад: тухайн мөнгөн дансны одоогийн мөрүүд
  var exist = {};
  S.res.rows.forEach(function (j) { if (j.dt === cash || j.kt === cash) { var k = j.date + '|' + Math.round(j.amt * 100) + '|' + (j.dt === cash ? 1 : -1); exist[k] = (exist[k] || 0) + 1; } });
  for (var r = BK.hdr + 1; r < raw.length; r++) {
    var row = raw[r] || [];
    var date = bkDate(row[m.date]);
    var amtIn = m.in !== undefined ? Math.abs(bkNum(row[m.in])) : 0, amtOut = m.out !== undefined ? Math.abs(bkNum(row[m.out])) : 0;
    if (m.amount !== undefined && !amtIn && !amtOut) { var a = bkNum(row[m.amount]); if (a > 0) amtIn = a; else amtOut = -a; }
    if (BK.swap) { var tmp = amtIn; amtIn = amtOut; amtOut = tmp; }
    if (!date && !amtIn && !amtOut) continue;
    var desc = m.desc !== undefined ? String(row[m.desc] == null ? '' : row[m.desc]).trim() : '';
    if (!date && /(нийт|дүн|total|эхний үлдэгдэл|эцсийн үлдэгдэл)/i.test(row.join(' '))) continue;
    var cpText = m.cp !== undefined ? String(row[m.cp] || '').trim() : '';
    var x = { i: out.length, date: date, desc: desc, in: amtIn, out: amtOut, amt: amtIn || amtOut, dir: amtIn ? 1 : -1, cpText: cpText,
      corr: m.corr !== undefined ? codeOf(row[m.corr]) : '', cfIn: m.cf !== undefined ? String(row[m.cf] || '').trim() : '', bal: m.bal !== undefined && row[m.bal] !== '' ? bkNum(row[m.bal]) : null, vat: false };
    var cpByCode = codeOf(cpText); if (S.res.ix.cp[cpByCode]) x.cpCode = cpByCode;
    var sg = bkSuggest(x);
    x.acc = sg.acc; x.cp = sg.cp; x.cf = x.cfIn || sg.cf; x.src = sg.src;
    var dk = date + '|' + Math.round(x.amt * 100) + '|' + x.dir;
    x.dup = !!exist[dk]; if (exist[dk]) exist[dk]--;
    x.on = !x.dup;
    out.push(x);
  }
  BK.rows = out;
}
function bkResuggest() {
  BK.rows.forEach(function (x) { if (x.manual) return; var sg = bkSuggest(x); x.acc = sg.acc; if (!x.cpManual) x.cp = sg.cp; x.cf = x.cfIn || sg.cf; x.src = sg.src; });
}
function bkRowErr(x) {
  var e = [];
  if (!x.date) e.push('огноо'); if (!(x.amt > 0)) e.push('дүн');
  if (x.in && x.out) e.push('орлого, зарлага хоёулаа');
  if (!x.acc || !S.res.ix.acc[x.acc]) e.push('данс сонгоно'); else if (x.acc === BK.acc) e.push('ижил данс');
  var i = S.data.info;
  if (i.lockDate && x.date && x.date <= i.lockDate) e.push('хаагдсан үе');
  return e;
}
function bkTemplateRows() {
  return [['Огноо', 'Гүйлгээний утга', 'Орлого', 'Зарлага', 'Харилцагч', 'Бүртгэлийн данс', 'МГТ код', 'Үлдэгдэл'],
    ['2026-01-05', 'Бараа борлуулсны орлого', 1100000, '', 'Дулмаа', '', '', 2300000],
    ['2026-01-06', 'Цахилгааны төлбөр', '', 180000, 'УБЦТС', '74030', '', 2120000],
    ['2026-01-10', 'Цалин олгов', '', 2817750, '', '31020', '', -697750]];
}
function bkDownloadTemplate() {
  var rows = bkTemplateRows();
  if (window.XLSX && ENV !== 'claude') {
    var wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 12 }, { wch: 40 }, { wch: 14 }, { wch: 14 }, { wch: 24 }, { wch: 16 }, { wch: 10 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Хуулга');
    var help = XLSX.utils.aoa_to_sheet([['Нийтлэг загвар — заавар'], ['Огноо: 2026-01-05 эсвэл 2026.01.05 эсвэл Excel огноо'], ['Орлого / Зарлага: аль нэгийг нь бөглөнө (эсвэл «Дүн» нэг баганад + / − тэмдэгтэй)'], ['Харилцагч: нэр эсвэл код (заавал биш)'], ['Бүртгэлийн данс: харьцсан дансны код (заавал биш — хоосон бол программ санал болгоно)'], ['МГТ код: онцгой тохиолдолд (заавал биш)'], ['Үлдэгдэл: банкны хуулгын үлдэгдэл (тулгалтад, заавал биш)']]);
    help['!cols'] = [{ wch: 90 }];
    XLSX.utils.book_append_sheet(wb, help, 'Заавар');
    XLSX.writeFile(wb, 'Банк_касс_импорт_загвар.xlsx');
  } else downloadCSV('Банк_касс_импорт_загвар', rows);
}
function bkReadFile(f) {
  BK.fileName = f.name;
  var rd = new FileReader();
  var isCsv = /\.(csv|txt|tsv)$/i.test(f.name);
  rd.onload = function () {
    try {
      var raw;
      if (isCsv) {
        var txt = rd.result; var sep = (txt.split('\n')[0].match(/\t/g) || []).length > 0 ? '\t' : ((txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',');
        raw = bkCsv(txt, sep);
      } else {
        if (!window.XLSX) return toast('Excel унших сан ачаалагдаагүй — интернэт холболтоо шалгах эсвэл CSV-ээр оруулна уу', 'e');
        var wb = XLSX.read(new Uint8Array(rd.result), { type: 'array', cellDates: false });
        var best = null;
        wb.SheetNames.forEach(function (n) { var rr = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }); var d = bkDetect(rr); if (!best || d.score > best.d.score) best = { rr: rr, d: d }; });
        raw = best ? best.rr : [];
      }
      bkParseRaw(raw); render();
      if (BK.hdr < 0) toast('Гарчгийн мөр танигдсангүй — доорх «Багана тохируулах» хэсгээс сонгоно уу', 'e');
      else toast(BK.rows.length + ' мөр танигдлаа', 's');
    } catch (e) { toast('Файл уншиж чадсангүй: ' + e.message, 'e'); }
  };
  if (isCsv) rd.readAsText(f, 'utf-8'); else rd.readAsArrayBuffer(f);
}
function bkCsv(txt, sep) {
  var rows = [], row = [], cur = '', q = false;
  txt = txt.replace(/^﻿/, '');
  for (var i = 0; i < txt.length; i++) {
    var ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

VIEWS.bank = function (el) {
  var cashAccs = S.data.accounts.filter(function (a) { return Engine.isCashLine(a); });
  if (!BK.acc) BK.acc = (cashAccs.filter(function (a) { return a.code === '11020'; })[0] || cashAccs[0] || {}).code || '';
  var h = page('Банкны хуулга, кассын бүртгэл импорт', 'Банкнаас татсан хуулга эсвэл кассын бүртгэлийг Excel / CSV-ээр оруулахад харьцсан дансыг санал болгож, журналд нэг дор бичнэ.', '<button class="btn" id="bkTpl">⬇ Нийтлэг загвар татах</button>');
  h += '<div class="grid g3 mb"><div class="card"><div class="bd"><div class="sec-t">① Мөнгөн данс</div><select class="inp" id="bkAcc">' + cashAccs.map(function (a) { return '<option value="' + a.code + '"' + (a.code === BK.acc ? ' selected' : '') + '>' + a.code + ' ' + esc(a.name) + '</option>'; }).join('') + '</select><div class="hint mt">Харилцах данс — банкны хуулга · 11010 — кассын бүртгэл</div></div></div>' +
    '<div class="card"><div class="bd"><div class="sec-t">② Файл оруулах</div><label class="btn pri" style="width:100%;justify-content:center">📂 Excel / CSV файл сонгох<input type="file" id="bkFile" accept=".xlsx,.xls,.csv,.txt" style="display:none"></label><div class="hint mt">' + (BK.fileName ? '📄 ' + esc(BK.fileName) : 'Хаан, Голомт, ХХБ, Төрийн, Хас банкны Excel хуулга эсвэл нийтлэг загвар') + '</div></div></div>' +
    '<div class="card"><div class="bd"><div class="sec-t">эсвэл хуулж буулгах</div><textarea class="inp" id="bkPaste" rows="3" placeholder="Excel-ээс гарчигтай нь хуулаад энд буулгана (Ctrl+V)"></textarea></div></div></div>';
  if (BK.raw) {
    var hdrRow = BK.hdr >= 0 ? (BK.raw[BK.hdr] || []) : (BK.raw[0] || []);
    var colOpts = function (sel) { return '<option value="">—</option>' + hdrRow.map(function (c, i) { return '<option value="' + i + '"' + (String(sel) === String(i) ? ' selected' : '') + '>' + String.fromCharCode(65 + (i % 26)) + ': ' + esc(String(c).slice(0, 28)) + '</option>'; }).join(''); };
    h += '<details class="card mb"' + (BK.hdr < 0 || !BK.rows.length ? ' open' : '') + '><summary class="hd" style="cursor:pointer"><h3>⚙ Багана тохируулах</h3><span class="small muted">' + (BK.hdr >= 0 ? 'Гарчиг: ' + (BK.hdr + 1) + '-р мөр · автоматаар танигдсан' : 'Гарчиг танигдсангүй') + '</span></summary><div class="bd grid g4">' +
      '<label class="f">Гарчгийн мөр<input class="inp" type="number" min="1" id="bkHdr" value="' + (BK.hdr + 1 || 1) + '"></label>' +
      BK_FIELDS.map(function (f) { return '<label class="f">' + f[1] + '<select class="inp" data-map="' + f[0] + '">' + colOpts(BK.map ? BK.map[f[0]] : '') + '</select></label>'; }).join('') +
      '<label class="f">Чиглэл<button class="btn" id="bkSwap" type="button">⇄ Орлого / зарлагыг солих' + (BK.swap ? ' (солисон)' : '') + '</button><span class="hint">Банк «Дебет/Кредит»-ийг эсрэгээр бичсэн бол</span></label></div></details>';
  }
  if (BK.rows.length) {
    var rows = BK.rows, sel = rows.filter(function (x) { return x.on; });
    var ok = sel.filter(function (x) { return !bkRowErr(x).length; });
    var tin = rows.reduce(function (s, x) { return s + x.in; }, 0), tout = rows.reduce(function (s, x) { return s + x.out; }, 0);
    var dups = rows.filter(function (x) { return x.dup; }).length, noacc = rows.filter(function (x) { return x.on && !x.acc; }).length;
    var balRows = rows.filter(function (x) { return x.bal !== null && x.date; });
    var stmtEnd = null, stmtDate = '';
    if (balRows.length) { var f0 = balRows[0], fl = balRows[balRows.length - 1]; var endRow = f0.date > fl.date ? f0 : fl; stmtEnd = endRow.bal; stmtDate = endRow.date; }
    h += '<div class="grid g4 mb"><div class="card kpi"><div class="l">Мөр</div><div class="v">' + rows.length + '</div><div class="p">Сонгосон: ' + sel.length + (dups ? ' · давхардсан ' + dups : '') + '</div></div>' +
      '<div class="card kpi"><div class="l">Нийт орлого</div><div class="v">' + fmt(tin) + '</div></div><div class="card kpi"><div class="l">Нийт зарлага</div><div class="v">' + fmt(tout) + '</div></div>' +
      '<div class="card kpi"><div class="l">Данс сонгоогүй</div><div class="v ' + (noacc ? 'neg' : '') + '">' + noacc + '</div><div class="p">' + (noacc ? 'Улаан мөрт данс оноох' : '✅ Бүгд оноогдсон') + '</div></div></div>';
    h += '<div class="row mb"><label class="small row" style="gap:6px"><input type="checkbox" id="bkAll"' + (sel.length === rows.length ? ' checked' : '') + '> Бүгдийг сонгох</label>' +
      '<span class="grow"></span><span class="small muted">Сонгосон мөрт:</span><input class="inp" id="bkBulkAcc" list="dlAcc" placeholder="данс…" style="width:220px"><input class="inp" id="bkBulkCp" list="dlCp" placeholder="харилцагч…" style="width:180px"><button class="btn" id="bkBulk">Оноох</button>' +
      '<button class="btn pri" id="bkGo"' + (ok.length ? '' : ' disabled') + '>✅ ' + ok.length + ' мөрийг журналд оруулах</button></div>';
    h += '<div class="tbl-wrap"><table class="t edit" id="tBk"><thead><tr><th style="width:30px"></th><th>Огноо</th><th>Гүйлгээний утга</th><th class="num">Орлого</th><th class="num">Зарлага</th><th style="min-width:230px">Харьцсан данс</th><th style="min-width:170px">Харилцагч</th><th>НӨАТ</th><th>Тайлбар</th><th></th></tr></thead><tbody>' +
      rows.map(function (x) {
        var e = x.on ? bkRowErr(x) : [];
        var st = !x.on ? (x.dup ? '<span class="chip warn">⚠ Журналд аль хэдийн бий</span>' : '<span class="chip gray">Алгассан</span>') : e.length ? '<span class="chip err">❌ ' + esc(e.join(', ')) + '</span>' : '<span class="chip ' + (/шалгана/.test(x.src || '') ? 'warn' : 'ok') + '">' + (/шалгана/.test(x.src || '') ? '⚠ ' : '✔ ') + esc(x.src || 'гараар') + '</span>';
        return '<tr data-r="' + x.i + '" class="' + (x.on && e.length ? 'err' : !x.on ? 'warn' : '') + '"><td><input type="checkbox" data-on' + (x.on ? ' checked' : '') + '></td><td>' + esc(x.date || '?') + '</td><td class="wrap">' + esc(x.desc) + (x.cpText ? '<div class="small muted">' + esc(x.cpText) + '</div>' : '') + '</td>' + numCell(x.in) + numCell(x.out) +
          '<td><input class="inp' + (x.on && !x.acc ? ' bad' : '') + '" data-acc list="dlAcc" value="' + esc(x.acc ? accLabel(x.acc) : '') + '"></td><td><input class="inp" data-cp list="dlCp" value="' + esc(x.cp ? x.cp + ' ' + cpName(x.cp) : '') + '"></td>' +
          '<td style="text-align:center"><input type="checkbox" data-vat' + (x.vat ? ' checked' : '') + ' title="10% НӨАТ салгах"></td><td>' + st + '</td><td><button class="btn ghost sm" data-rule title="Энэ утгаар дүрэм хадгалах — дараагийн импортод автоматаар">★</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    var L = Engine.ledger(S.data, BK.acc);
    var bookBal = L.open; L.rows.forEach(function (r) { if (!stmtDate || r.date <= stmtDate) bookBal = r.bal; });
    h += '<div class="card mt"><div class="bd row"><b>Тулгалт</b><span class="small">Журнал дахь ' + accLabel(BK.acc) + ' үлдэгдэл' + (stmtDate ? ' (' + stmtDate + ')' : '') + ': <b>' + fmt(bookBal) + '</b></span>' +
      (stmtEnd !== null ? '<span class="small">Хуулгын эцсийн үлдэгдэл: <b>' + fmt(stmtEnd) + '</b></span><span class="small">Импортлосны дараа: <b>' + fmt(bookBal + ok.reduce(function (s, x) { return s + (x.dir === 1 ? x.amt : -x.amt); }, 0)) + '</b></span>' : '<span class="small muted">Хуулгад «Үлдэгдэл» багана байвал автоматаар тулгана</span>') + '</div></div>';
  } else if (BK.raw) {
    h += '<div class="card"><div class="bd">Мөр танигдсангүй. Дээрх «Багана тохируулах» хэсэгт огноо, дүнгийн баганыг сонгоно уу.</div></div>';
  } else {
    h += '<div class="card"><div class="bd"><h3 style="margin-top:0">Хэрхэн ажиллах вэ</h3><ol class="small" style="line-height:1.9;padding-left:18px"><li>Мөнгөн дансаа сонгоно (банкны харилцах данс эсвэл 11010 касс).</li><li>Банкны интернэт банкнаас хуулгаа <b>Excel</b>-ээр татаад энд оруулна — эсвэл <b>«Нийтлэг загвар»</b>-ыг татаж бөглөнө.</li><li>Программ багануудыг таниад, мөр бүрт <b>харьцсан дансыг санал болгоно</b>: таны дүрэм → түлхүүр үг (цалин, НДШ, татвар, шимтгэл…) → харилцагчийн нэр.</li><li>Журналд аль хэдийн байгаа гүйлгээг <b>давхардсан</b> гэж тэмдэглэж алгасна.</li><li>Шалгаад «Журналд оруулах» дарна — мөр бүр БО/БЗ/КО/КЗ дугаартай баримт болно.</li><li>★ товчоор дүрэм хадгалбал дараагийн удаа автоматаар таньна.</li></ol></div></div>';
  }
  el.innerHTML = h;
  $('#bkTpl').onclick = bkDownloadTemplate;
  $('#bkAcc').onchange = function () { BK.acc = this.value; if (BK.raw) bkBuildRows(); render(); };
  $('#bkFile').onchange = function () { if (this.files[0]) bkReadFile(this.files[0]); };
  $('#bkPaste').onpaste = function () { var ta = this; setTimeout(function () { BK.fileName = 'Буулгасан өгөгдөл'; bkParseRaw(ta.value.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split('\t'); })); render(); if (!BK.rows.length) toast('Гарчиг, огноо, дүнгийн багана танигдсангүй', 'e'); }, 30); };
  if ($('#bkHdr')) {
    $('#bkHdr').onchange = function () { BK.hdr = Math.max(0, (+this.value || 1) - 1); BK.sig = (BK.raw[BK.hdr] || []).map(bkNorm).join('|').slice(0, 300); bkBuildRows(); render(); };
    $$('[data-map]').forEach(function (s) { s.onchange = function () { BK.map = BK.map || {}; if (s.value === '') delete BK.map[s.dataset.map]; else BK.map[s.dataset.map] = +s.value; if (BK.hdr < 0) BK.hdr = 0; bkBuildRows(); render(); }; });
    $('#bkSwap').onclick = function () { BK.swap = !BK.swap; bkBuildRows(); render(); };
  }
  if (!BK.rows.length) return;
  var rowOf = function (elx) { return BK.rows[+elx.closest('tr').dataset.r]; };
  var refresh = function () { var st = $('#tBk').closest('.tbl-wrap').scrollTop; render(); var w = $('#tBk'); if (w) w.closest('.tbl-wrap').scrollTop = st; };
  $$('#tBk [data-on]').forEach(function (c) { c.onchange = function () { rowOf(c).on = c.checked; refresh(); }; });
  $$('#tBk [data-vat]').forEach(function (c) { c.onchange = function () { rowOf(c).vat = c.checked; }; });
  $$('#tBk [data-acc]').forEach(function (c) { c.onchange = function () { var x = rowOf(c); x.acc = codeOf(c.value); x.src = 'гараар'; x.manual = true; if (x.acc && !x.on && !x.dup) x.on = true; refresh(); }; });
  $$('#tBk [data-cp]').forEach(function (c) { c.onchange = function () { var x = rowOf(c); x.cp = codeOf(c.value); x.cpManual = true; if (x.cp && !x.acc) { var cc = S.res.ix.cp[x.cp]; if (cc) { var t = S.res.ix.cpType[cc.type] || {}; x.acc = x.dir === 1 ? (cc.recv || t.recv) : (cc.pay || t.pay); x.src = 'харилцагч'; } } refresh(); }; });
  $$('#tBk [data-rule]').forEach(function (b) { b.onclick = function () { bkRuleDialog(rowOf(b)); }; });
  $('#bkAll').onchange = function () { var on = this.checked; BK.rows.forEach(function (x) { x.on = on; }); refresh(); };
  $('#bkBulk').onclick = function () {
    var a = codeOf($('#bkBulkAcc').value), cp = codeOf($('#bkBulkCp').value);
    if (a && !S.res.ix.acc[a]) return toast('Данс олдсонгүй', 'e');
    var n = 0; BK.rows.forEach(function (x) { if (!x.on) return; if (a) { x.acc = a; x.src = 'гараар'; x.manual = true; } if (cp) { x.cp = cp; x.cpManual = true; } n++; });
    toast(n + ' мөрт оноолоо', 's'); refresh();
  };
  $('#bkGo').onclick = function () {
    var cash = BK.acc, list = BK.rows.filter(function (x) { return x.on && !bkRowErr(x).length; });
    var groups = list.map(function (x) {
      var desc = x.desc || (x.dir === 1 ? 'Мөнгөн орлого' : 'Мөнгөн зарлага');
      var A = S.res.ix.acc[x.acc];
      var lines;
      if (x.vat && A && (A.type === 'Орлого' || A.type === 'Зардал' || A.type === 'Хөрөнгө')) {
        var sp = Engine.splitVat(x.amt, 0.1);
        lines = x.dir === 1 ? [{ dt: cash, kt: x.acc, amt: sp.net, desc: desc }, { dt: cash, kt: '31031', amt: sp.vat, desc: desc + ' — НӨАТ' }]
          : [{ dt: x.acc, kt: cash, amt: sp.net, desc: desc }, { dt: '12040', kt: cash, amt: sp.vat, desc: desc + ' — НӨАТ' }];
      } else lines = [x.dir === 1 ? { dt: cash, kt: x.acc, amt: x.amt, desc: desc } : { dt: x.acc, kt: cash, amt: x.amt, desc: desc }];
      lines.forEach(function (l) { l.date = x.date; l.cp = x.cp || ''; l.cf = x.cf || ''; });
      return { lines: lines };
    });
    confirmDlg(groups.length + ' баримт (' + fmt(list.reduce(function (s, x) { return s + x.amt; }, 0)) + ' ₮) журналд бичих үү?\nМөнгөн данс: ' + accLabel(cash)).then(function (y) {
      if (!y) return;
      api('importBank', { groups: groups, source: (BK.fileName || '') + ' → ' + cash, presetSig: BK.sig, preset: { map: BK.map, swap: BK.swap } }).then(function (r) {
        S.data.journal = S.data.journal.concat(r.rows); S.data.docTypes = r.docTypes; S.data.bankPresets = r.bankPresets;
        recompute(); BK.raw = null; BK.rows = []; BK.fileName = '';
        toast('✅ ' + r.count + ' баримт журналд орлоо', 's');
        go('gl?acc=' + cash);
      });
    });
  };
};
function bkRuleDialog(x) {
  var kw = bkNorm(x.desc).split(' ').slice(0, 3).join(' ');
  var m = modal({ title: '★ Импортын дүрэм нэмэх', size: 'sm', body:
    '<p class="small muted" style="margin-top:0">Гүйлгээний утга / харилцагчид энэ үг орсон бол дараагийн импортод автоматаар оноогдоно.</p><div class="grid"><label class="f">Түлхүүр үг<input class="inp" id="rKw" value="' + esc(kw) + '"></label>' +
    '<label class="f">Чиглэл<select class="inp" id="rDir"><option>Бүгд</option><option' + (x.dir === 1 ? ' selected' : '') + '>Орлого</option><option' + (x.dir === -1 ? ' selected' : '') + '>Зарлага</option></select></label>' +
    '<label class="f">Харьцсан данс<input class="inp" id="rAcc" list="dlAcc" value="' + esc(x.acc ? accLabel(x.acc) : '') + '"></label><label class="f">Харилцагч (заавал биш)<input class="inp" id="rCp" list="dlCp" value="' + esc(x.cp ? x.cp + ' ' + cpName(x.cp) : '') + '"></label></div>',
    foot: '<span class="grow"></span><button class="btn" data-x>Болих</button><button class="btn pri" id="rOk">Хадгалах</button>' });
  $('#rOk').onclick = function () {
    var r = { kw: $('#rKw').value.trim(), dir: $('#rDir').value, acc: codeOf($('#rAcc').value), cp: codeOf($('#rCp').value), cf: '' };
    if (!r.kw || !S.res.ix.acc[r.acc]) return toast('Түлхүүр үг, данс заавал', 'e');
    var list = (S.data.bankRules || []).filter(function (u) { return bkNorm(u.kw) !== bkNorm(r.kw) || u.dir !== r.dir; }).concat([r]);
    api('saveBankRules', { list: list }).then(function (res) { S.data.bankRules = res.list; m.close(); if (BK.rows.length) bkResuggest(); render(); toast('Дүрэм хадгаллаа: «' + r.kw + '» → ' + r.acc, 's'); });
  };
}
function setBankRules(B) {
  gridEditor(B, { list: S.data.bankRules || [], note: 'Банк/касс импортын үед гүйлгээний утгад түлхүүр үг орвол энэ данс, харилцагч автоматаар оноогдоно (урт түлхүүр давуу).',
    cols: [{ k: 'kw', label: 'Түлхүүр үг', w: 220 }, { k: 'dir', label: 'Чиглэл', w: 110, opts: ['Бүгд', 'Орлого', 'Зарлага'], def: 'Бүгд' }, { k: 'acc', label: 'Харьцсан данс', w: 120, list: 'dlAcc', code: 1 }, { k: 'cp', label: 'Харилцагч', w: 120, list: 'dlCp', code: 1 }, { k: 'cf', label: 'МГТ код', w: 80 }],
    save: function (l) { api('saveBankRules', { list: l }).then(function (r) { S.data.bankRules = r.list; toast('Дүрэм хадгалагдлаа (' + r.list.length + ')', 's'); render(); }); } });
}

// ============================================================
//  ТООНЫ МАШИН
// ============================================================
function initCalc() {
  var ex = '', open = false;
  var C = $('#calc');
  var keys = ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '='];
  $('.keys', C).innerHTML = keys.map(function (k) { return '<button class="' + ('÷×−+%'.indexOf(k) >= 0 ? 'op' : k === '=' ? 'eq' : '') + '" data-k="' + k + '">' + k + '</button>'; }).join('');
  var show = function (res) { $('.ex', C).textContent = ex; var v; try { v = res != null ? res : (ex ? evalExpr(ex.replace(/−/g, '-')) : 0); } catch (e) { v = null; } $('.res', C).textContent = v == null ? '…' : (+v).toLocaleString('en-US', { maximumFractionDigits: 6 }); C.dataset.v = v == null ? '' : v; };
  var press = function (k) {
    if (k === 'C') ex = ''; else if (k === '⌫') ex = ex.slice(0, -1);
    else if (k === '=') { try { ex = String(evalExpr(ex.replace(/−/g, '-'))); } catch (e) { } }
    else if (k === '±') { ex = ex.charAt(0) === '-' ? ex.slice(1) : '-' + ex; }
    else ex += k;
    show();
  };
  $('.keys', C).onclick = function (e) { var b = e.target.closest('button'); if (b) press(b.dataset.k); };
  $('#calcBtn').onclick = function () { open = !open; C.classList.toggle('hidden', !open); };
  $('#calcCopy').onclick = function () { var v = C.dataset.v; if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { toast('Хууллаа: ' + v); }); };
  $('#calcIns').onclick = function () { var v = C.dataset.v; if (S.lastNumInput && document.body.contains(S.lastNumInput)) { S.lastNumInput.value = (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }); S.lastNumInput.dispatchEvent(new Event('input', { bubbles: true })); S.lastNumInput.dispatchEvent(new Event('change', { bubbles: true })); toast('Оруулав: ' + v); } else toast('Эхлээд дүнгийн нүдэнд дарна уу', 'e'); };
  document.addEventListener('keydown', function (e) {
    if (!open || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    var map = { '*': '×', '/': '÷', '-': '−', 'Enter': '=', 'Backspace': '⌫', 'Escape': 'C' };
    var k = map[e.key] || e.key;
    if (keys.indexOf(k) >= 0) { e.preventDefault(); press(k); }
  });
  show();
}

// ============================================================
//  ЭХЛЭЛ
// ============================================================
function datalists() {
  var d = S.data;
  $('#dlAcc').innerHTML = d.accounts.map(function (a) { return '<option value="' + a.code + ' ' + esc(a.name) + '">'; }).join('');
  $('#dlCp').innerHTML = d.counterparties.filter(function (c) { return c.status !== 'Идэвхгүй'; }).map(function (c) { return '<option value="' + c.code + ' ' + esc(c.name) + '">' + esc(c.type || '') + '</option>'; }).join('');
}

function boot() {
  $('#menuBtn').onclick = function () { $('#side').classList.toggle('open'); };
  initCalc();
  window.onStoreStatus = function () { if (S.data && S.res) renderShell(); };
  window.onRemoteData = function () {
    api('load').then(function (d) { S.data = d; recompute(); if (!$('.ov')) render(); toast('🔄 Өөр хэрэглэгчийн өөрчлөлт шинэчлэгдлээ'); }).catch(function () {});
  };
  (window.BackendReady || Promise.resolve()).then(function () { return api('load'); }).then(function (d) {
    S.data = d;
    if (!d.initialized) { renderWelcome(); return; }
    recompute(); route();
  }).catch(function (e) { $('#orgName').textContent = 'Холбогдож чадсангүй'; $('#view').innerHTML = '<div class="welcome"><div class="card"><h1>⚠ Өгөгдөл ачаалж чадсангүй</h1><p>' + esc(window.LOAD_ERROR || e.message) + '</p><p class="muted small">Таны өгөгдөл устаагүй — хадгалах сантай холбогдох үед дахин харагдана.</p></div></div>'; });
}
window.__APP__ = S; window.__go = go;
boot();
