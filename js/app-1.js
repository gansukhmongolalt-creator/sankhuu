
var ENV = window.APP_ENV || (window.WEB_MODE ? 'claude' : 'gas');
var RICH = ENV === 'local' || ENV === 'firebase';
var S = { data: null, res: null, route: 'dash', params: {}, saving: 0, lastNumInput: null, jPage: 200 };
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

// ---------------- Туслах ----------------
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n, dec) {
  if (n === '' || n === null || n === undefined) return '';
  n = +n || 0; var neg = n < 0; n = Math.abs(n);
  var s = n.toLocaleString('en-US', { minimumFractionDigits: dec || 0, maximumFractionDigits: dec == null ? 2 : dec });
  if (s === '0' || s === '0.00') return '-';
  return neg ? '(' + s + ')' : s;
}
function fmtN(n) { n = +n || 0; return n ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''; }
function numCell(n, cls) { return '<td class="num ' + (+n < 0 ? 'neg ' : '') + (cls || '') + '">' + fmt(n) + '</td>'; }
function parseNum(s) { if (typeof s === 'number') return s; s = String(s || '').replace(/[\s,₮]/g, '').replace(/^\((.*)\)$/, '-$1'); var v = parseFloat(s); return isNaN(v) ? 0 : v; }
function pct(n) { return (n * 100).toFixed(1) + '%'; }
function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function accName(c) { var a = S.res && S.res.ix.acc[String(c)]; return a ? a.name : ''; }
function accLabel(c) { return c ? c + ' ' + accName(c) : ''; }
function cpName(c) { var x = S.res && S.res.ix.cp[String(c)]; return x ? x.name : ''; }
function codeOf(s) { var m = String(s || '').trim().match(/^(\d+)/); return m ? m[1] : String(s || '').trim(); }
function monthName(m) { return m + '-р сар'; }
function yr() { return (S.data.info.end || '').slice(0, 4); }
function dateMn(d) { if (!d) return ''; var p = d.split('-'); return p[0] + ' оны ' + (+p[1]) + ' сарын ' + (+p[2]) + '-ний өдөр'; }

function toast(msg, kind) {
  var d = document.createElement('div'); d.className = kind || ''; d.textContent = msg;
  $('#toast').appendChild(d); setTimeout(function () { d.remove(); }, kind === 'e' ? 6500 : 3200);
}
function busy(on) { S.saving += on ? 1 : -1; $('#busy').className = S.saving > 0 ? 'on' : ''; if (S.saving <= 0) { $('#busy').style.width = '100%'; setTimeout(function () { $('#busy').style.width = ''; }, 250); } }

// ---------------- Сервертэй холбогдох ----------------
function api(action, payload) {
  busy(true);
  return new Promise(function (resolve, reject) {
    var done = function (txt) {
      busy(false);
      var r; try { r = typeof txt === 'string' ? JSON.parse(txt) : txt; } catch (e) { r = { ok: false, error: 'Серверийн хариу уншигдсангүй' }; }
      if (r.ok) resolve(r.data); else { toast(r.error, 'e'); reject(new Error(r.error)); }
    };
    if (window.google && google.script && google.script.run) {
      google.script.run.withSuccessHandler(done).withFailureHandler(function (e) { busy(false); toast(String(e && e.message || e), 'e'); reject(e); }).api(action, JSON.stringify(payload || {}));
    } else if (window.Backend) {
      window.Backend(action, JSON.stringify(payload || {})).then(done, function (e) { busy(false); toast(String(e && e.message || e), 'e'); reject(e); });
    } else if (window.PreviewBackend) {
      setTimeout(function () { done(window.PreviewBackend(action, JSON.stringify(payload || {}))); }, 60);
    } else { busy(false); reject(new Error('Сервер олдсонгүй')); }
  });
}

function recompute() {
  S.res = Engine.compute(S.data, {});
  datalists();
  renderShell();
}

// ---------------- Modal ----------------
function modal(opts) {
  var ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = '<div class="modal ' + (opts.size || '') + '"><div class="mh"><h2>' + opts.title + '</h2><button class="x" data-x>×</button></div><div class="mb">' + (opts.body || '') + '</div>' + (opts.foot !== false ? '<div class="mf">' + (opts.foot || '<span class="grow"></span><button class="btn" data-x>Хаах</button>') + '</div>' : '') + '</div>';
  document.body.appendChild(ov);
  var close = function () { ov.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); };
  var onKey = function (e) { if (e.key === 'Escape' && document.body.lastElementChild === ov) close(); };
  document.addEventListener('keydown', onKey);
  $$('[data-x]', ov).forEach(function (b) { b.onclick = close; });
  ov.addEventListener('mousedown', function (e) { if (e.target === ov && opts.backdrop !== false) close(); });
  return { el: ov, close: close };
}
function confirmDlg(msg, opts) {
  opts = opts || {};
  return new Promise(function (res) {
    var typed = opts.typed;
    var m = modal({ title: opts.title || 'Баталгаажуулах', size: 'sm',
      body: '<p style="margin:0 0 10px;white-space:pre-line">' + msg + '</p>' + (typed ? '<label class="f">Үргэлжлүүлэхийн тулд <b style="color:var(--err)">' + typed + '</b> гэж бичнэ үү<input class="inp" id="cfTyped" autocomplete="off"></label>' : ''),
      foot: '<span class="grow"></span><button class="btn" data-x>Болих</button><button class="btn ' + (opts.danger ? 'danger solid' : 'pri') + '" id="cfOk">' + (opts.ok || 'Тийм') + '</button>',
      onClose: function () { res(false); } });
    var ok = $('#cfOk', m.el);
    if (typed) { ok.disabled = true; $('#cfTyped', m.el).oninput = function () { ok.disabled = this.value.trim() !== typed; }; setTimeout(function () { $('#cfTyped', m.el).focus(); }, 50); }
    ok.onclick = function () { m.el.remove(); res(true); };
  });
}

// ---------------- CSV / хэвлэх / sheet ----------------
function downloadCSV(name, rows) {
  var csv = '﻿' + rows.map(function (r) { return r.map(function (c) { c = c == null ? '' : String(c); return /[",\n;]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n');
  if (window.WEB_MODE) {
    if (!window.SaveFile) return toast('Энэ харагдацад файл татах боломжгүй', 'e');
    window.SaveFile(name + '.csv', csv, 'text/csv;charset=utf-8').then(function () { toast('Татлаа: ' + name + '.csv', 's'); }, function () { toast('Татах цуцлагдлаа', 'e'); });
    return;
  }
  try {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 100);
  } catch (e) { toast('Татаж чадсангүй — «Sheet рүү» товчийг ашиглана уу', 'e'); }
}
function exportSheet(name, rows) {
  api('exportTable', { name: name, rows: rows }).then(function (r) { toast('Sheet үүслээ: Тайлан_' + name, 's'); if (r.url) window.open(r.url, '_blank'); }).catch(function () {});
}
function tableRows(tbl) {
  return $$('tr', tbl).map(function (tr) { return $$('th,td', tr).map(function (td) { var t = td.innerText.trim(); var n = t.replace(/[,\s]/g, '').replace(/^\((.*)\)$/, '-$1'); return /^-?\d+(\.\d+)?$/.test(n) ? +n : (t === '-' ? 0 : t); }); });
}
function exportTools(name, sel) {
  if (window.WEB_MODE) return '<button class="btn sm" data-csv="' + esc(name) + '" data-sel="' + esc(sel) + '">⬇ CSV (Excel)</button>';
  if (RICH) return '<button class="btn sm" data-print>🖨 Хэвлэх</button><button class="btn sm" data-xlsx="' + esc(name) + '" data-sel="' + esc(sel) + '">📗 Excel</button><button class="btn sm" data-csv="' + esc(name) + '" data-sel="' + esc(sel) + '">⬇ CSV</button>';
  return '<button class="btn sm" data-print>🖨 Хэвлэх</button><button class="btn sm" data-csv="' + esc(name) + '" data-sel="' + esc(sel) + '">⬇ CSV</button><button class="btn sm" data-sheet="' + esc(name) + '" data-sel="' + esc(sel) + '">📄 Sheet рүү</button>';
}
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-print],[data-csv],[data-sheet],[data-go],[data-xlsx]');
  if (!b) return;
  if (b.hasAttribute('data-print')) { window.print(); return; }
  if (b.hasAttribute('data-go')) { e.preventDefault(); go(b.getAttribute('data-go')); return; }
  if (b.hasAttribute('data-xlsx')) {
    var sels = b.getAttribute('data-sel').split(','), names = (b.getAttribute('data-names') || '').split(',').filter(Boolean);
    sels = sels.filter(function (x) { return $(x); });
    if (!sels.length) return toast('Хүснэгт олдсонгүй', 'e');
    excelExport(b.getAttribute('data-xlsx'), sels, names.length ? names : null); return;
  }
  var tbl = $(b.getAttribute('data-sel')); if (!tbl) return;
  var rows = tableRows(tbl);
  if (b.hasAttribute('data-csv')) downloadCSV(b.getAttribute('data-csv'), rows); else exportSheet(b.getAttribute('data-sheet'), rows);
});

// ---------------- Router ----------------
var NAV = [
  ['dash', '📊', 'Самбар'], ['info', '🏢', 'Ерөнхий мэдээлэл'], ['opening', '🧾', 'Эхний үлдэгдэл'], ['journal', '✍️', 'Журнал бичилт'], ['bank', '🏦', 'Банк, касс импорт'],
  ['gl', '📒', 'Ерөнхий дэвтэр'], ['tb', '⚖️', 'Гүйлгээ баланс'], ['reports', '📑', 'Санхүүгийн тайлан'], ['tax', '🏛', 'Татварын тайлан'],
  ['cps', '👥', 'Харилцагч'], '-', ['settings', '⚙️', 'Тохиргоо'], ['close', '🔒', 'Он хаах'], ['help', '❓', 'Гарын авлага']
];
function go(hash) { S.hash = hash; route(); }
function route() {
  var h = S.hash || 'dash';
  var q = h.split('?'); S.route = q[0]; S.params = {};
  (q[1] || '').split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); S.params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
  $('#side').classList.remove('open');
  render();
}

function renderShell() {
  var r = S.res, d = S.data;
  var errCount = r.summary.errorRows;
  $('#nav').innerHTML = NAV.map(function (n) {
    if (n === '-') return '<div class="sep"></div>';
    var cnt = n[0] === 'journal' && errCount ? '<span class="cnt">' + errCount + '</span>' : n[0] === 'dash' && r.summary.errors ? '<span class="cnt">' + r.summary.errors + '</span>' : '';
    return '<a data-go="' + n[0] + '" href="javascript:void 0" class="' + (S.route === n[0] ? 'on' : '') + '"><span class="ico">' + n[1] + '</span>' + n[2] + cnt + '</a>';
  }).join('');
  $('#orgName').textContent = d.info.name || 'Байгууллагын нэр оруулаагүй';
  $('#orgSub').textContent = (d.info.start && d.info.end ? 'Тайлант үе: ' + d.info.start + ' — ' + d.info.end : 'Тайлант үе тохируулаагүй') + (d.info.lockDate ? '  ·  🔒 ' + d.info.lockDate + ' хүртэл хаасан' : '');
  var chips = '';
  var dl = r.deadlines.filter(function (x) { return x.days <= 10; })[0];
  if (dl) chips += '<span class="chip ' + (dl.days < 0 ? 'err' : dl.days <= 3 ? 'warn' : 'info') + ' link" data-go="tax?tab=dl" title="' + esc(dl.name + ' — ' + dl.period) + '">⏰ ' + esc(dl.name.split(' (')[0]) + ': ' + (dl.days < 0 ? Math.abs(dl.days) + ' хоног хэтэрсэн' : dl.days === 0 ? 'өнөөдөр' : dl.days + ' хоног') + '</span>';
  chips += r.summary.errors ? '<span class="chip err link" data-go="dash">❌ ' + r.summary.errors + ' алдаа</span>' : '<span class="chip ok link" data-go="dash">✅ Тайлан тэнцэж байна</span>';
  if (ENV === 'firebase' && window.FB && window.FB.orgData) {
    chips += '<span class="chip ok link" data-go="settings?tab=data" title="Firebase Firestore · ' + ((window.FB.orgData.memberUids || []).length) + ' гишүүн">☁ ' + esc(window.FB.orgData.name || '') + '</span>';
    if (window.FB.role() === 'viewer') chips += '<span class="chip warn" title="Засах эрхийг эзэмшигч өгнө">👁 Зөвхөн харах</span>';
    var ss = window.FB.subState ? window.FB.subState() : { ok: true };
    if (!ss.ok) chips += '<a class="chip err link" href="./#billing" title="Өгөгдөл хадгалагдсан, зөвхөн харах горим">⛔ ' + (ss.suspended ? 'Эрх хаагдсан' : 'Эрхийн хугацаа дууссан') + ' — зөвхөн харах</a>';
    else if (ss.trial) chips += '<a class="chip info link" href="./#billing">🧪 Туршилт: ' + Math.max(ss.days, 0) + ' хоног</a>';
    else if (!ss.unlimited && !ss.legacy && ss.days <= 7) chips += '<a class="chip warn link" href="./#billing">⏰ Эрх ' + ss.days + ' хоногт дуусна</a>';
    chips = '<a class="chip gray link" href="./" title="Бүх байгууллага (самбар)">🏢 Байгууллагууд</a>' + chips;
  } else if (ENV === 'local' && window.LSTORE) {
    var li = window.LSTORE.info();
    if (li.dirState === 'granted') chips += '<span class="chip ok link" data-go="settings?tab=data" title="Сүүлд хадгалсан: ' + esc(li.lastDisk) + '">📁 ' + esc(li.dir) + ' — хадгалагдсан</span>';
    else if (li.dirState === 'prompt') chips += '<span class="chip warn link" id="chipRe" title="Хавтастай дахин холбох">📁 Хавтастай холбох</span>';
    else chips += '<span class="chip ' + (li.fsApi ? 'warn' : 'info') + ' link" data-go="settings?tab=data">💾 Компьютерт хадгалагдсан' + (li.fsApi ? ' · хавтас сонгох' : '') + '</span>';
  } else if (window.STORAGE_MODE === 'local') chips += '<span class="chip warn" title="' + esc(window.STORAGE_NOTE || '') + '">💾 Зөвхөн энэ хөтөчид</span>';
  else if (window.STORAGE_MODE === 'db') chips += '<span class="chip ok" title="Өгөгдөл байнга хадгалагдаж, хуваалцсан хүмүүст шууд харагдана">☁ Хадгалагдсан</span>';
  chips += '<span class="chip gray" title="Нэвтэрсэн хэрэглэгч">👤 ' + esc(window.ME_NAME || (window.WEB_MODE ? 'Хэрэглэгч' : d.user) || '') + '</span>';
  $('#chips').innerHTML = chips;
  if ($('#chipRe')) $('#chipRe').onclick = function () { window.LSTORE.reconnect().then(function (r) { if (r === 'loaded') api('load').then(function (dd) { S.data = dd; recompute(); render(); }); else renderShell(); if (r) toast('Хавтастай холбогдлоо', 's'); }); };
}

// ============================================================
//  ХҮСНЭГТ: эрэмбэлэх (гарчиг дээр дарах) + багана хөлдөөх
// ============================================================
var FZ = { tBk: 2, tJ: 3, tTb: 2, tGl: 2, tGlIdx: 1, tCp: 2, gT: 2, tTax: 1, tOpen: 2, tCpo: 2, tMon: 1, tAct: 1, tChk: 2, tLog: 1, tYc: 1 };
var NOSORT = { tOpen: 1, eLines: 1, tBk: 1 };
var JCOLS = ['_i', 'date', 'doc', 'desc', 'dt', 'kt', 'amt', 'cp', 'cfCode', 'status'];
S.sorts = {};
function headGrid(tbl) {
  // гарчгийн нүд бүрийн баганын дугаар (rowspan/colspan тооцсон)
  var occ = [], map = [];
  $$('thead tr', tbl).forEach(function (tr, r) {
    occ[r] = occ[r] || [];
    var c = 0;
    $$('th,td', tr).forEach(function (cell) {
      while (occ[r][c]) c++;
      var cs = cell.colSpan || 1, rs = cell.rowSpan || 1;
      for (var i = 0; i < rs; i++) { occ[r + i] = occ[r + i] || []; for (var j = 0; j < cs; j++) occ[r + i][c + j] = 1; }
      map.push({ cell: cell, col: c, span: cs, row: r });
      c += cs;
    });
  });
  return map;
}
function rowCells(tr) { var out = [], c = 0; $$('th,td', tr).forEach(function (cell) { out.push({ cell: cell, col: c, span: cell.colSpan || 1 }); c += cell.colSpan || 1; }); return out; }
function cellAt(tr, col) { var r = rowCells(tr); for (var i = 0; i < r.length; i++) if (col >= r[i].col && col < r[i].col + r[i].span) return r[i].span === 1 ? r[i].cell : null; return null; }
function cellVal(td) {
  if (!td) return { e: 1 };
  var x = td.querySelector('input,select');
  var t = x ? (x.tagName === 'SELECT' ? ((x.options[x.selectedIndex] || {}).text || '') : x.value) : td.innerText;
  t = String(t || '').trim();
  if (!t || t === '—') return { e: 1 };
  if (t === '-') return { n: 0 };
  var n = t.replace(/[,\s₮%]/g, '').replace(/^\((.*)\)$/, '-$1');
  if (/^-?\d+(\.\d+)?$/.test(n) && !/^\d+\.\d+\./.test(t)) return { n: +n };
  return { s: t.toLowerCase() };
}
function cmpVal(a, b) {
  if (a.e || b.e) return a.e && b.e ? 0 : a.e ? 1 : -1;
  if (a.n !== undefined && b.n !== undefined) return a.n - b.n;
  if (a.n !== undefined) return -1; if (b.n !== undefined) return 1;
  return a.s.localeCompare(b.s, 'mn', { numeric: true, sensitivity: 'base' });
}
function isDataRow(tr) { return !/(^|\s)(hdr|tot|gtot|sub)(\s|$)/.test(tr.className); }
function applySort(tbl, st) {
  var tb = tbl.tBodies[0]; if (!tb) return;
  var rows = Array.prototype.slice.call(tb.rows);
  rows.forEach(function (tr, i) { if (tr.dataset.oi === undefined) tr.dataset.oi = i; });
  if (!st) { rows.sort(function (a, b) { return a.dataset.oi - b.dataset.oi; }); tbl.classList.remove('sorted'); }
  else {
    var data = rows.filter(isDataRow), rest = rows.filter(function (r) { return !isDataRow(r); });
    var vals = data.map(function (tr) { return { tr: tr, v: cellVal(cellAt(tr, st.col)) }; });
    vals.sort(function (a, b) { var c = cmpVal(a.v, b.v); if (a.v.e || b.v.e) return c; return (st.dir === 'desc' ? -c : c) || (a.tr.dataset.oi - b.tr.dataset.oi); });
    rows = vals.map(function (x) { return x.tr; }).concat(rest);
    tbl.classList.add('sorted');
  }
  rows.forEach(function (tr) { tb.appendChild(tr); });
}
function markHeads(tbl, st) {
  headGrid(tbl).forEach(function (h) {
    if (!h.cell.classList.contains('srt')) return;
    h.cell.classList.remove('asc', 'desc');
    var on = st && st.col === h.col;
    if (on) h.cell.classList.add(st.dir);
    h.cell.querySelector('.si').textContent = on ? (st.dir === 'asc' ? '▲' : '▼') : '↕';
  });
}
function freezeCols(tbl) {
  var n = FZ[tbl.id]; if (!n || tbl.closest('.rep')) return;
  var thead = tbl.tHead;
  if (thead && thead.rows.length > 1) tbl.style.setProperty('--h1', thead.rows[0].offsetHeight + 'px');
  // багануудын өргөн: бүх нүд colspan=1 байх эхний мөрөөс
  var ref = null;
  $$('tbody tr', tbl).some(function (tr) { var rc = rowCells(tr); if (rc.length >= n && rc.slice(0, n).every(function (x) { return x.span === 1; }) && tr.offsetParent !== null) { ref = rc; return true; } return false; });
  if (!ref) return;
  var lefts = [0]; for (var i = 1; i <= n; i++) lefts[i] = lefts[i - 1] + ref[i - 1].cell.getBoundingClientRect().width;
  var setCell = function (cell, col, span) {
    if (col < n && col + span <= n) { cell.classList.add('fz'); cell.style.left = lefts[col] + 'px'; cell.classList.toggle('fzl', col + span === n); }
    else if (col < n && span > 1) { cell.classList.add('fz'); cell.style.left = '0px'; }
  };
  headGrid(tbl).forEach(function (h) { setCell(h.cell, h.col, h.span); });
  $$('tbody tr, tfoot tr', tbl).forEach(function (tr) { rowCells(tr).forEach(function (x) { setCell(x.cell, x.col, x.span); }); });
}
function fitWraps() {
  var V = $('#view'); if (!V) return;
  var vtop = V.getBoundingClientRect().top, vh = window.innerHeight;
  $$('.tbl-wrap', V).forEach(function (w) {
    if (w.style.maxHeight === 'none' || w.closest('.card') || w.closest('.modal') || w.closest('.rep')) return;
    var top = w.getBoundingClientRect().top - vtop + V.scrollTop;
    w.style.maxHeight = Math.max(300, vh - vtop - top - 20) + 'px';
  });
}
function enhanceTables(root) {
  setTimeout(fitWraps, 0);
  $$('table.t', root || document).forEach(function (tbl, idx) {
    var sortable = !tbl.closest('.rep') && !NOSORT[tbl.id] && tbl.tHead;
    if (sortable && !tbl.dataset.enh) {
      tbl.dataset.enh = '1';
      var key = tbl.id || (S.route + ':' + idx);
      headGrid(tbl).forEach(function (h) {
        if (h.span !== 1 || !h.cell.textContent.trim()) return;
        h.cell.classList.add('srt'); h.cell.title = 'Дарж эрэмбэлэх';
        h.cell.insertAdjacentHTML('beforeend', '<span class="si">↕</span>');
        h.cell.addEventListener('click', function () {
          if (tbl.id === 'tJ') {
            var k = JCOLS[h.col], cur = S.jSort;
            S.jSort = !cur || cur.k !== k ? { k: k, dir: 'asc', col: h.col } : cur.dir === 'asc' ? { k: k, dir: 'desc', col: h.col } : null;
            render(); return;
          }
          var cur2 = S.sorts[key];
          var st = !cur2 || cur2.col !== h.col ? { col: h.col, dir: 'asc' } : cur2.dir === 'asc' ? { col: h.col, dir: 'desc' } : null;
          S.sorts[key] = st; applySort(tbl, st); markHeads(tbl, st); freezeCols(tbl);
        });
      });
      if (tbl.id === 'tJ') markHeads(tbl, S.jSort ? { col: S.jSort.col, dir: S.jSort.dir } : null);
      else if (S.sorts[key]) { applySort(tbl, S.sorts[key]); markHeads(tbl, S.sorts[key]); }
    }
    freezeCols(tbl);
  });
}
var _rzT; window.addEventListener('resize', function () { clearTimeout(_rzT); _rzT = setTimeout(function () { $$('table.t').forEach(freezeCols); fitWraps(); }, 150); });

var VIEWS = {};
function render() {
  if (!S.data) return;
  if (!S.data.initialized && !S.data.journal.length && !S.data.accounts.length) { renderWelcome(); return; }
  renderShell();
  var v = VIEWS[S.route] || VIEWS.dash;
  try { v($('#view')); enhanceTables($('#view')); } catch (e) { console.error(e); $('#view').innerHTML = '<div class="card bd">Алдаа: ' + esc(e.message) + '</div>'; }
  $('#view').scrollTop = 0;
}
function page(title, sub, tools) { return '<div class="page-h"><div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div class="tools">' + (tools || '') + '</div></div>'; }
function tabs(list, cur, base) { return '<div class="tabs">' + list.map(function (t) { return '<a class="' + (t[0] === cur ? 'on' : '') + '" data-go="' + base + '?tab=' + t[0] + '">' + t[1] + '</a>'; }).join('') + '</div>'; }

function renderWelcome() {
  $('#view').innerHTML = '<div class="welcome"><div class="card"><h1>Тавтай морил 👋</h1><p class="muted">Жижиг, дунд аж ахуйн нэгжийн санхүүгийн бүртгэлийн программ. Нягтлан бодогч зөвхөн журнал бичнэ — гүйлгээ баланс, СБТ, ОДТ, МГТ, ӨӨТ, ААНОАТ, татварын сарын нэгтгэл автоматаар гарна.</p>' +
    '<div class="choice"><button id="wBlank"><b>🆕 Шинээр эхлэх</b><span class="muted small">92 данстай стандарт дансны төлөвлөгөө, 131 гүйлгээний загвартай хоосон систем</span></button><button id="wDemo"><b>🎓 Демо өгөгдлөөр турших</b><span class="muted small">«Цариурт ойл ХХК»-ийн 2026 оны жишээ журнал, эхний үлдэгдэлтэй</span></button></div></div></div>';
  $('#wBlank').onclick = function () { api('setup', { demo: false }).then(function (d) { S.data = d; recompute(); go('info'); }); };
  $('#wDemo').onclick = function () { api('setup', { demo: true }).then(function (d) { S.data = d; recompute(); go('dash'); }); };
}

// ============================================================
//  САМБАР
// ============================================================
VIEWS.dash = function (el) {
  var r = S.res, k = r.kpi;
  function card(label, v, p, isPct, invert) {
    var d = '';
    if (p !== undefined && p !== null && p !== '' && !isPct) { var ch = p ? (v - p) / Math.abs(p) : 0; if (p) d = '<span class="d ' + ((ch >= 0) !== !!invert ? 'up' : 'dn') + '">' + (ch >= 0 ? '▲ ' : '▼ ') + Math.abs(ch * 100).toFixed(1) + '%</span> '; }
    return '<div class="card kpi"><div class="l">' + label + '</div><div class="v ' + (v < 0 ? 'neg' : '') + '">' + (isPct ? (isPct === 'x' ? v.toFixed(2) + 'x' : pct(v)) : fmt(v)) + '</div><div class="p">' + d + (p !== undefined && p !== '' ? (isPct ? 'Өмнөх: ' + (isPct === 'x' ? (+p).toFixed(2) + 'x' : pct(+p)) : 'Өмнөх: ' + fmt(p)) : '') + '</div></div>';
  }
  var nm = k.revenue ? k.netProfit / k.revenue : 0, gm = k.revenue ? k.grossProfit / k.revenue : 0;
  var pnm = k.pRevenue ? k.pNet / k.pRevenue : 0, pgm = k.pRevenue ? k.pGross / k.pRevenue : 0;
  var ocr = r.bs.open['2.1.1.13'] ? r.bs.open['1.1.11'] / r.bs.open['2.1.1.13'] : 0, ode = r.bs.open['2.3.9'] ? r.bs.open['2.2'] / r.bs.open['2.3.9'] : 0;
  var h = page('Самбар', esc(S.data.info.name || '') + ' · ' + (S.data.info.start || '') + ' — ' + (S.data.info.end || ''), '<button class="btn pri" id="dNew">＋ Шинэ бичилт</button>');
  h += '<div class="sec-t">Орлого, ашиг (ОДТ · тайлант үе)</div><div class="grid g6 mb">' + card('Борлуулалтын орлого', k.revenue, k.pRevenue) + card('Нийт ашиг', k.grossProfit, k.pGross) + card('Татварын өмнөх ашиг', k.pbt, k.pPbt) + card('Цэвэр ашиг', k.netProfit, k.pNet) + card('Цэвэр ашгийн маржин', nm, pnm, true) + card('Нийт ашгийн маржин', gm, pgm, true) + '</div>';
  h += '<div class="sec-t">Санхүүгийн байдал (СБТ · эцэст / эхэнд)</div><div class="grid g6 mb">' + card('Мөнгө, түүнтэй адилтгах', k.cash, k.oCash) + card('Нийт хөрөнгө', k.assets, k.oAssets) + card('Өр төлбөр', k.liabilities, k.oLiab, false, true) + card('Эздийн өмч', k.equity, k.oEquity) + card('Эргэлтийн харьцаа', k.currentRatio, ocr, 'x') + card('Өр / Өмч', k.debtEquity, ode, 'x') + '</div>';

  // Сарын график
  var m = r.monthly, max = Math.max.apply(null, m.map(function (x) { return Math.max(x.income, x.expense, 1); }));
  var W = 640, Hh = 200, bw = W / 12;
  var bars = m.map(function (x, i) {
    var hi = x.income / max * (Hh - 30), he = x.expense / max * (Hh - 30);
    return '<rect x="' + (i * bw + 8) + '" y="' + (Hh - 20 - hi) + '" width="' + (bw / 2 - 8) + '" height="' + Math.max(hi, 0) + '" fill="#0e7c7b" rx="2"><title>' + monthName(x.month) + ' орлого: ' + fmt(x.income) + '</title></rect>' +
      '<rect x="' + (i * bw + bw / 2) + '" y="' + (Hh - 20 - he) + '" width="' + (bw / 2 - 8) + '" height="' + Math.max(he, 0) + '" fill="#e0a43a" rx="2"><title>' + monthName(x.month) + ' зардал: ' + fmt(x.expense) + '</title></rect>' +
      '<text x="' + (i * bw + bw / 2) + '" y="' + (Hh - 5) + '" font-size="11" text-anchor="middle" fill="#6b7685">' + x.month + '</text>';
  }).join('');
  h += '<div class="grid g2 mb"><div class="card"><div class="hd"><h3>Сарын орлого, зардал</h3><div class="legend" style="margin-left:auto"><span><i style="background:#0e7c7b"></i>Орлого</span><span><i style="background:#e0a43a"></i>Зардал</span></div></div><div class="bd"><svg viewBox="0 0 ' + W + ' ' + Hh + '" width="100%" role="img" aria-label="Сарын орлого зардлын график"><line x1="0" x2="' + W + '" y1="' + (Hh - 20) + '" y2="' + (Hh - 20) + '" stroke="#e2e7ee"/>' + bars + '</svg>' +
    '<div class="tbl-wrap mt" style="max-height:none"><table class="t" id="tMon"><thead><tr><th>Сар</th><th class="num">Орлого</th><th class="num">Зардал</th><th class="num">Ашиг (алдагдал)</th><th class="num">Баримт</th></tr></thead><tbody>' +
    m.filter(function (x) { return x.count; }).map(function (x) { return '<tr class="click" data-go="journal?m=' + x.month + '"><td>' + monthName(x.month) + '</td>' + numCell(x.income) + numCell(x.expense) + numCell(x.profit) + '<td class="num">' + x.docCount + '</td></tr>'; }).join('') +
    '</tbody><tfoot><tr><td>Нийт</td>' + numCell(m.reduce(function (s, x) { return s + x.income; }, 0)) + numCell(m.reduce(function (s, x) { return s + x.expense; }, 0)) + numCell(m.reduce(function (s, x) { return s + x.profit; }, 0)) + '<td class="num">' + m.reduce(function (s, x) { return s + x.docCount; }, 0) + '</td></tr></tfoot></table></div></div></div>';

  // Хугацаа + бөглөх
  h += '<div class="grid" style="align-content:start"><div class="card"><div class="hd"><h3>⏰ Тайлангийн хугацаа</h3><a class="small" style="margin-left:auto" data-go="tax?tab=dl">Бүгд →</a></div><div class="bd" style="padding:8px 16px">' +
    r.deadlines.slice(0, 6).map(function (x) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line2)"><span class="grow">' + esc(x.name) + '<div class="small muted">' + esc(x.period) + ' · ' + x.date + '</div></span><span class="chip ' + (x.days < 0 ? 'err' : x.days <= 3 ? 'warn' : x.days <= 10 ? 'info' : 'gray') + '">' + (x.days < 0 ? Math.abs(x.days) + ' хоног хэтэрсэн' : x.days === 0 ? 'Өнөөдөр' : x.days + ' хоног') + '</span></div>'; }).join('') + '</div></div>' +
    '<div class="card"><div class="hd"><h3>📝 Бөглөх / шалгах зүйл</h3></div><div class="bd" style="padding:8px 16px">' +
    r.fill.map(function (f) { return '<div class="row" style="padding:5px 0"><span class="st">' + (f.ok ? '✅' : f.info || f.soft ? 'ℹ️' : '⚠️') + '</span><span class="grow">' + esc(f.name) + (f.detail && !f.ok ? '<div class="small muted">' + esc(f.detail) + '</div>' : '') + '</span>' + (f.ok ? '' : '<a class="small" data-go="' + f.go + '">Засах →</a>') + '</div>'; }).join('') + '</div></div></div></div>';

  // Шалгалт
  h += '<div class="card"><div class="hd"><h3>Хяналтын шалгалт</h3><span class="chip ' + (r.summary.errors ? 'err' : 'ok') + '" style="margin-left:auto">' + (r.summary.errors ? '❌ ' + r.summary.errors + ' алдаа' : '✅ Тайлан тэнцэж байна') + '</span></div><div class="tbl-wrap" style="border:0;border-radius:0 0 10px 10px;max-height:none"><table class="t" id="tChk"><thead><tr><th>#</th><th>Шалгалт</th><th class="num">Шалгах дүн</th><th class="num">Тулгах дүн</th><th class="num">Зөрүү</th><th>Төлөв</th><th>Юу шалгах вэ</th></tr></thead><tbody>' +
    r.checks.map(function (c, i) {
      var st = c.kind === 'info' ? '<span class="chip info">ℹ️ Мэдээлэл</span>' : c.ok ? '<span class="chip ok">✅ OK</span>' : c.kind === 'warn' ? '<span class="chip warn">⚠️ Анхаар</span>' : '<span class="chip err">❌ Зөрүүтэй</span>';
      var isCnt = c.kind !== 'check';
      return '<tr class="' + (!c.ok && c.kind !== 'info' ? (c.kind === 'warn' ? 'warn' : 'err') : '') + '"><td>' + (i + 1) + '</td><td>' + esc(c.name) + '</td><td class="num">' + (isCnt ? c.a : fmt(c.a)) + '</td><td class="num">' + (isCnt ? (c.kind === 'info' ? '' : 0) : fmt(c.b)) + '</td><td class="num">' + (isCnt ? (c.kind === 'info' ? '' : c.diff) : fmt(c.diff)) + '</td><td>' + st + '</td><td class="small wrap">' + esc(c.hint) + ' <a data-go="' + c.go + '">→</a></td></tr>';
    }).join('') + '</tbody></table></div></div>';
  el.innerHTML = h;
  $('#dNew').onclick = function () { openEntry(); };
};

// ============================================================
//  ЕРӨНХИЙ МЭДЭЭЛЭЛ
// ============================================================
VIEWS.info = function (el) {
  var i = S.data.info;
  var F = function (k, label, req, type, hint, opts) {
    var v = i[k] == null ? '' : i[k];
    var inp = opts ? '<select class="inp" name="' + k + '">' + opts.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'
      : '<input class="inp" name="' + k + '" type="' + (type || 'text') + '" value="' + esc(v) + '">';
    return '<label class="f">' + label + (req ? ' <span class="req">*</span>' : '') + inp + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>';
  };
  el.innerHTML = page('Ерөнхий мэдээлэл', 'Бүх тайлангийн толгой, нүүр хуудас, гарын үсгийн хэсэгт эндээс автоматаар орно. <span style="color:var(--err)">*</span> — заавал бөглөнө', '<button class="btn pri" id="iSave">💾 Хадгалах</button>') +
    '<form id="iForm"><div class="card mb"><div class="hd"><h3>Байгууллага</h3></div><div class="bd grid g4">' +
    F('name', 'Байгууллагын нэр', 1) + F('reg', 'Регистрийн дугаар', 1, 'text', '7 оронтой тоо') + F('form', 'Өмчийн хэлбэр', 0, 0, 0, ['ХХК', 'ХК', 'ТББ', 'ХЗХ', 'Хоршоо', 'ТӨҮГ', 'Бусад']) + F('activity', 'Үйл ажиллагааны чиглэл') +
    F('address', 'Хаяг', 0, 0, 'Аймаг/дүүрэг, сум/хороо, гудамж, тоот') + F('phone', 'Утас') + F('email', 'И-мэйл', 0, 'email') + F('director', 'Захирал (гарын үсэгт)', 1) +
    F('accountant', 'Ерөнхий нягтлан бодогч', 1) + F('taxOffice', 'Харьяа татварын хэлтэс') + F('vatPayer', 'НӨАТ суутган төлөгч', 0, 0, 0, ['Тийм', 'Үгүй']) + F('currency', 'Мөнгөн нэгж', 0, 0, 0, ['Төгрөг (₮)', 'Мянган төгрөг']) +
    F('stateReg', 'Улсын бүртгэлийн дугаар') + F('founded', 'Үүсгэн байгуулагдсан огноо', 0, 'date') + F('bank', 'Үндсэн харилцах банк, данс', 0, 0, 'Жишээ: Хаан банк 5000xxxxxx') + F('standard', 'Санхүүгийн тайлагналын стандарт', 0, 0, 0, ['НББОУС (IFRS)', 'ЖДҮ-ийн НББОУС (IFRS for SMEs)']) +
    '</div></div><div class="card"><div class="hd"><h3>Тайлант үе</h3></div><div class="bd grid g4">' +
    F('start', 'Эхлэх огноо', 1, 'date') + F('end', 'Дуусах огноо', 1, 'date') + F('reportDate', 'Тайлан гаргасан огноо', 0, 'date', 'Хоосон бол дуусах огноо') + F('lockDate', 'Хаасан огноо 🔒', 0, 'date', 'Энэ өдрөөс өмнөх гүйлгээг засах, нэмэхгүй (сар хаах)') +
    '</div></div></form>';
  if (!ownerOK()) { var lk = $('#iForm [name=lockDate]'); if (lk) { lk.disabled = true; lk.title = OWNER_NOTE + ' өөрчилнө'; } }
  $('#iSave').onclick = function () {
    var o = JSON.parse(JSON.stringify(S.data.info));
    $$('#iForm [name]').forEach(function (x) { if (!x.disabled) o[x.name] = x.value.trim(); });
    if (!o.name) return toast('Байгууллагын нэр заавал', 'e');
    if (o.reg && !/^\d{7}$/.test(o.reg)) return toast('Регистрийн дугаар 7 оронтой тоо байна', 'e');
    if (!o.start || !o.end) return toast('Тайлант үеийн огноог оруулна уу', 'e');
    api('saveInfo', { info: o }).then(function (r) { S.data.info = r.info; recompute(); toast('Хадгаллаа', 's'); render(); });
  };
};

// ============================================================
//  ЭХНИЙ ҮЛДЭГДЭЛ
// ============================================================
VIEWS.opening = function (el) {
  var tab = S.params.tab || 'acc';
  var h = page('Эхний үлдэгдэл', 'Тайлант үеийн эхэнд (' + (S.data.info.start || '') + ') данс бүрийн үлдэгдэл, харилцагчийн тооцоо, өмнөх үеийн тайлангийн дүн', '');
  h += tabs([['acc', 'Данс (СБТ)'], ['cp', 'Харилцагч'], ['prior', 'Өмнөх үеийн ОДТ · МГТ · ӨӨТ']], tab, 'opening');
  if (tab === 'acc') h += openingAcc(); else if (tab === 'cp') h += openingCp(); else h += openingPrior();
  el.innerHTML = h;
  if (tab === 'acc') bindOpeningAcc(); else if (tab === 'cp') bindOpeningCp(); else bindOpeningPrior();
};
function openingAcc() {
  var op = {}; S.data.opening.forEach(function (o) { op[o.code] = o; });
  var lines = S.data.lines.bs, h = '';
  lines.forEach(function (l) {
    var accs = S.data.accounts.filter(function (a) { return a.bs === l[0]; });
    if (!accs.length) { if (['1', '1.1', '1.2', '2', '2.1', '2.1.1', '2.1.2', '2.3'].indexOf(l[0]) >= 0) h += '<tr class="hdr"><td>' + l[0] + '</td><td colspan="4">' + esc(l[1]) + '</td></tr>'; return; }
    h += '<tr class="tot"><td>' + l[0] + '</td><td>' + esc(l[1]) + '</td><td></td><td class="num" data-ls="' + l[0] + '" data-side="dt"></td><td class="num" data-ls="' + l[0] + '" data-side="kt"></td></tr>';
    accs.forEach(function (a) {
      var o = op[a.code] || {};
      h += '<tr><td></td><td style="padding-left:24px">' + a.code + ' ' + esc(a.name) + '</td><td class="muted small">' + a.side + '</td><td><input class="inp num" data-c="' + a.code + '" data-l="' + l[0] + '" data-s="dt" value="' + fmtN(o.dt) + '"></td><td><input class="inp num" data-c="' + a.code + '" data-l="' + l[0] + '" data-s="kt" value="' + fmtN(o.kt) + '"></td></tr>';
    });
  });
  var pl = S.data.accounts.filter(function (a) { return !a.bs && op[a.code]; });
  pl.forEach(function (a) { var o = op[a.code]; h += '<tr class="warn"><td></td><td>⚠ ' + a.code + ' ' + esc(a.name) + ' (орлого/зардлын данс эхний үлдэгдэлтэй байх ёсгүй)</td><td></td><td><input class="inp num" data-c="' + a.code + '" data-s="dt" value="' + fmtN(o.dt) + '"></td><td><input class="inp num" data-c="' + a.code + '" data-s="kt" value="' + fmtN(o.kt) + '"></td></tr>'; });
  return '<div class="row mb"><span id="opSt" class="chip"></span><span id="opBs" class="chip"></span><span class="grow"></span><button class="btn danger" id="opClr">🗑 Бүгдийг арилгах</button><button class="btn pri" id="opSave">💾 Хадгалах</button></div>' +
    '<div class="tbl-wrap"><table class="t edit" id="tOpen"><thead><tr><th style="width:80px">Мөр</th><th>Үзүүлэлт / Данс</th><th>Тал</th><th class="num" style="width:180px">Дебет</th><th class="num" style="width:180px">Кредит</th></tr></thead><tbody>' + h + '</tbody><tfoot><tr><td></td><td>НИЙТ</td><td></td><td class="num" id="opDt"></td><td class="num" id="opKt"></td></tr></tfoot></table></div>';
}
function bindOpeningAcc() {
  var calc = function () {
    var dt = 0, kt = 0, L = {}, A = 0, P = 0;
    $$('#tOpen input').forEach(function (x) {
      var v = parseNum(x.value); if (x.dataset.s === 'dt') dt += v; else kt += v;
      var l = x.dataset.l; if (l) { L[l + x.dataset.s] = (L[l + x.dataset.s] || 0) + v; var a = S.res.ix.acc[x.dataset.c]; var sign = x.dataset.s === 'dt' ? 1 : -1; if (a.type === 'Хөрөнгө') A += sign * v; else P -= sign * v; }
    });
    $$('#tOpen [data-ls]').forEach(function (td) { td.textContent = fmt(L[td.dataset.ls + td.dataset.side] || 0); });
    $('#opDt').textContent = fmt(dt); $('#opKt').textContent = fmt(kt);
    var ok = Math.abs(dt - kt) < 0.5;
    $('#opSt').className = 'chip ' + (ok ? 'ok' : 'err'); $('#opSt').textContent = ok ? '✅ Дт = Кт тэнцүү' : '❌ Зөрүү: ' + fmt(dt - kt);
    var ok2 = Math.abs(A - P) < 0.5;
    $('#opBs').className = 'chip ' + (ok2 ? 'ok' : 'warn'); $('#opBs').textContent = (ok2 ? '✅ ' : '⚠ ') + 'Хөрөнгө ' + fmt(A) + ' · Өр+Өмч ' + fmt(P);
  };
  numInputs($('#tOpen'), calc); calc();
  $('#opSave').onclick = function () {
    var m = {};
    $$('#tOpen input').forEach(function (x) { var c = x.dataset.c; m[c] = m[c] || { code: c, dt: 0, kt: 0 }; m[c][x.dataset.s] = parseNum(x.value); });
    var list = Object.keys(m).map(function (k) { return m[k]; });
    api('saveOpening', { list: list }).then(function (r) { S.data.opening = r.opening; recompute(); toast('Эхний үлдэгдэл хадгалагдлаа', 's'); });
  };
  $('#opClr').onclick = function () {
    confirmDlg('Дансны болон харилцагчийн бүх эхний үлдэгдлийг устгах уу?', { danger: true, ok: 'Устгах', typed: 'УСТГА' }).then(function (y) {
      if (!y) return; api('clearOpening').then(function (r) { S.data.opening = []; S.data.cpOpening = []; recompute(); render(); toast('Арилгалаа', 's'); });
    });
  };
}
function openingCp() {
  var op = {}; S.data.cpOpening.forEach(function (o) { op[o.cp] = o.amount; });
  var chk = S.res.cpChk;
  return '<div class="row mb"><span class="muted small">Эерэг (+) дүн = авлага, сөрөг (−) дүн = өглөг. Харилцагчийн төрлийн авлага/өглөгийн дансанд хуваарилагдана.</span><span class="grow"></span><button class="btn" data-go="cps">＋ Харилцагч нэмэх</button><button class="btn pri" id="ocSave">💾 Хадгалах</button></div>' +
    (chk.length ? '<div class="card mb" style="border-color:#f0d9a6"><div class="bd"><b>⚠ Дансны эхний үлдэгдэл ба харилцагчийн хуваарилалтын зөрүү</b><table class="t mt"><thead><tr><th>Данс</th><th class="num">Дансны эхний үлдэгдэл</th><th class="num">Харилцагчид хуваарилсан</th><th class="num">Зөрүү</th></tr></thead><tbody>' + chk.map(function (c) { return '<tr><td>' + accLabel(c.code) + '</td>' + numCell(c.account) + numCell(c.allocated) + numCell(c.diff) + '</tr>'; }).join('') + '</tbody></table></div></div>' : '<div class="chip ok mb">✅ Харилцагчийн эхний үлдэгдэл дансны үлдэгдэлтэй таарч байна</div>') +
    '<div class="tbl-wrap"><table class="t edit" id="tCpo"><thead><tr><th>Код</th><th>Харилцагч</th><th>Төрөл</th><th>Авлага / өглөгийн данс</th><th class="num" style="width:200px">Эхний үлдэгдэл (+/−)</th></tr></thead><tbody>' +
    S.data.counterparties.map(function (c) { var t = S.res.ix.cpType[c.type] || {}; return '<tr><td>' + c.code + '</td><td>' + esc(c.name) + '</td><td class="small">' + esc(c.type) + '</td><td class="small muted">' + (c.recv || t.recv || '') + ' / ' + (c.pay || t.pay || '') + '</td><td><input class="inp num" data-cp="' + c.code + '" value="' + (op[c.code] ? op[c.code].toLocaleString('en-US') : '') + '"></td></tr>'; }).join('') +
    '</tbody><tfoot><tr><td></td><td>НИЙТ</td><td></td><td></td><td class="num" id="cpoT"></td></tr></tfoot></table></div>';
}
function bindOpeningCp() {
  var calc = function () { var t = 0; $$('#tCpo input').forEach(function (x) { t += parseNum(x.value); }); $('#cpoT').textContent = fmt(t); };
  numInputs($('#tCpo'), calc, true); calc();
  $('#ocSave').onclick = function () {
    var list = $$('#tCpo input').map(function (x) { return { cp: x.dataset.cp, amount: parseNum(x.value) }; }).filter(function (x) { return x.amount; });
    api('saveOpening', { list: S.data.opening, cpOpening: list }).then(function (r) { S.data.cpOpening = r.cpOpening; recompute(); render(); toast('Хадгаллаа', 's'); });
  };
}
function openingPrior() {
  var p = S.data.prior || { is: {}, cf: {}, eq: {} }; p.eq = p.eq || {};
  var calcLines = { '3': 1, '18': 1, '20': 1, '22': 1, '23': 1, '24': 1, '25': 1 };
  var isH = S.data.lines.is.map(function (l) { return '<tr' + (calcLines[l[0]] ? ' class="tot"' : '') + '><td>' + l[0] + '</td><td>' + esc(l[1]) + '</td><td>' + (calcLines[l[0]] ? '<span class="muted small">автомат</span>' : '<input class="inp num" data-is="' + l[0] + '" value="' + fmtN(p.is[l[0]]) + '">') + '</td></tr>'; }).join('');
  var cfH = S.data.lines.cf.filter(function (l) { return l[0].split('.').length === 3 || l[0] === '3.4' || l[0] === '5'; }).map(function (l) { return '<tr><td>' + l[0] + '</td><td>' + esc(l[1]) + '</td><td><input class="inp num" data-cf="' + l[0] + '" value="' + fmtN(p.cf[l[0]]) + '"></td></tr>'; }).join('');
  var cols = S.res.eq.cols;
  var eqRow = function (key, label, single) { return '<tr><td>' + label + '</td>' + cols.map(function (c, i) { var col = i + 1; if (single && col !== 7) return '<td></td>'; var v = single ? p.eq[key] : (p.eq[key] || {})[col]; return '<td><input class="inp num" data-eq="' + key + '" data-col="' + col + '" value="' + fmtN(v) + '"></td>'; }).join('') + '</tr>'; };
  return '<div class="row mb"><span class="muted small">Өмнөх онд энэ программаар ажилласан бол «Он хаах» үед автоматаар бөглөгдөнө.</span><span class="grow"></span><button class="btn pri" id="prSave">💾 Хадгалах</button></div>' +
    '<div class="grid g2"><div class="card"><div class="hd"><h3>ОДТ — өмнөх үеийн дүн</h3></div><div class="tbl-wrap" style="border:0"><table class="t edit"><tbody>' + isH + '</tbody></table></div></div>' +
    '<div class="card"><div class="hd"><h3>МГТ — өмнөх үеийн дүн</h3><span class="hint">Мөнгө гарсан мөрийг эерэгээр</span></div><div class="tbl-wrap" style="border:0;max-height:640px"><table class="t edit"><tbody>' + cfH + '</tbody></table></div></div></div>' +
    '<div class="card mt"><div class="hd"><h3>ӨӨТ — өмнөх оны хөдөлгөөн</h3></div><div class="tbl-wrap" style="border:0"><table class="t edit"><thead><tr><th>Үзүүлэлт</th>' + cols.map(function (c) { return '<th class="num">' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
    eqRow('open', 'Өмнөх оны эхний үлдэгдэл') + eqRow('profit', 'Цэвэр ашиг (алдагдал)', true) + eqRow('oci', 'Бусад дэлгэрэнгүй орлого') + eqRow('chg', 'Өмчид гарсан өөрчлөлт') + eqRow('div', 'Зарласан ногдол ашиг (эерэгээр)', true) +
    '</tbody></table></div><div class="bd small muted">Шалгалт: өмнөх оны эцсийн дүн = тайлант оны эхний эздийн өмч (' + fmt(S.res.eq.openCur) + '). Одоогийн тооцоо: ' + fmt(S.res.eq.priorEnd) + '</div></div>';
}
function bindOpeningPrior() {
  numInputs($('#view'), null, true);
  $('#prSave').onclick = function () {
    var p = { is: {}, cf: {}, eq: { open: {}, oci: {}, chg: {} } };
    $$('[data-is]').forEach(function (x) { var v = parseNum(x.value); if (v) p.is[x.dataset.is] = v; });
    $$('[data-cf]').forEach(function (x) { var v = parseNum(x.value); if (v) p.cf[x.dataset.cf] = v; });
    $$('[data-eq]').forEach(function (x) { var v = parseNum(x.value); var k = x.dataset.eq; if (k === 'profit' || k === 'div') { if (v) p.eq[k] = v; } else if (v) p.eq[k][x.dataset.col] = v; });
    api('savePrior', { prior: p }).then(function (r) { S.data.prior = r.prior; recompute(); render(); toast('Хадгаллаа', 's'); });
  };
}
function numInputs(root, onChange, allowNeg) {
  $$('input.num', root).forEach(function (x) {
    x.addEventListener('focus', function () { S.lastNumInput = x; var v = parseNum(x.value); x.value = v ? String(v) : ''; x.select(); });
    x.addEventListener('blur', function () { var v = parseNum(x.value); if (!allowNeg && v < 0) v = Math.abs(v); x.value = v ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''; if (onChange) onChange(); });
    x.addEventListener('input', function () { if (onChange) onChange(); });
    x.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); var all = $$('input', root); var i = all.indexOf(x); if (all[i + 1]) all[i + 1].focus(); }
      if (e.key === '=' ) { e.preventDefault(); try { var v = evalExpr(x.value); x.value = String(v); } catch (er) { } }
    });
  });
}
function evalExpr(s) { s = String(s).replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/'); if (!/^[\d+\-*/().\s%]+$/.test(s)) throw new Error('bad'); s = s.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)'); return Math.round(Function('"use strict";return (' + s + ')')() * 100) / 100; }

// ============================================================
//  ЖУРНАЛ
