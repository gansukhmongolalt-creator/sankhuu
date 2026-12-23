/**
 * ============================================================
 *  САНХҮҮГИЙН БҮРТГЭЛИЙН СИСТЕМ — ТООЦООЛЛЫН ХӨДӨЛГҮҮР (Engine)
 *  Нэг кодыг сервер (Apps Script) болон хөтөч хоёуланд ажиллуулна.
 *  Журнал бол цорын ганц оролт: бүх тайлан эндээс тооцогдоно.
 *  Сангийн сайдын 2017 оны 361-р тушаалын маягтын мөрөөр.
 * ============================================================
 */
var Engine = (function () {
  'use strict';

  var R = function (x) { return Math.round((+x || 0) * 100) / 100; };
  var EPS = 0.5;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  // ---------- Туслах ----------
  function sum(arr, f) { var s = 0; for (var i = 0; i < arr.length; i++) s += f ? (+f(arr[i]) || 0) : (+arr[i] || 0); return R(s); }
  function isCashLine(a) { return a && a.bs === '1.1.1'; }
  function isPL(a) { return a && (a.type === 'Орлого' || a.type === 'Зардал'); }
  function lineDepth(l) { return String(l).split('.').length; }
  function startsWith(s, p) { return String(s).indexOf(p) === 0; }
  function monthOf(d) { return +String(d).substr(5, 2); }
  function yearOf(d) { return +String(d).substr(0, 4); }
  function parseList(s) { return String(s || '').split(/[,;\s]+/).filter(function (x) { return x; }); }

  /** Өгөгдлийг индексжүүлнэ */
  function index(data) {
    var acc = {}, cp = {}, cpType = {};
    (data.accounts || []).forEach(function (a) { acc[String(a.code)] = a; });
    (data.counterparties || []).forEach(function (c) { cp[String(c.code)] = c; });
    (data.cpTypes || []).forEach(function (t) { cpType[t.type] = t; });
    return { acc: acc, cp: cp, cpType: cpType };
  }

  /** Харилцагчийн тооцооны дансны жагсаалт */
  function cpAccounts(c, ix) {
    var t = ix.cpType[c.type] || {};
    var set = {};
    [c.recv || t.recv, c.pay || t.pay].concat(parseList(t.other)).forEach(function (x) { if (x) set[String(x)] = true; });
    return set;
  }

  /** Зөвхөн нэг харилцагчид хамаарах данс (Татвар, НД, Банк г.м.) → харилцагч автоматаар оноох */
  function exclusiveMap(data, ix) {
    var count = {}, owner = {};
    (data.counterparties || []).forEach(function (c) {
      if (c.status === 'Идэвхгүй') return;
      var t = ix.cpType[c.type] || {};
      var s = {};
      [c.pay || t.pay].concat(parseList(t.other)).forEach(function (x) { if (x) s[String(x)] = 1; });
      Object.keys(s).forEach(function (k) { count[k] = (count[k] || 0) + 1; owner[k] = c.code; });
    });
    var m = {};
    Object.keys(count).forEach(function (k) { if (count[k] === 1) m[k] = owner[k]; });
    return m;
  }

  // ============================================================
  //  1. ЖУРНАЛЫН МӨР ШАЛГАХ, БАЯЖУУЛАХ
  // ============================================================
  function annotate(data, ix) {
    var info = data.info || {};
    var start = info.start || '0000-01-01', end = info.end || '9999-12-31';
    var req = {}; (data.requiredCpAccounts || []).forEach(function (c) { req[String(c)] = 1; });
    var excl = exclusiveMap(data, ix);
    var seen = {};
    var rows = (data.journal || []).map(function (j, i) {
      var r = {};
      for (var k in j) r[k] = j[k];
      r._i = i;
      r.dt = String(j.dt || '').trim(); r.kt = String(j.kt || '').trim();
      r.amt = R(j.amt);
      r.errors = []; r.warns = []; r.infos = [];
      var A = ix.acc[r.dt], B = ix.acc[r.kt];
      if (!r.date || !DATE_RE.test(String(r.date))) r.errors.push('Огноо буруу');
      if (!A) r.errors.push(r.dt ? 'Дт данс олдсонгүй: ' + r.dt : 'Дт данс хоосон');
      if (!B) r.errors.push(r.kt ? 'Кт данс олдсонгүй: ' + r.kt : 'Кт данс хоосон');
      if (r.dt && r.dt === r.kt) r.errors.push('Дт = Кт ижил данс');
      if (!(r.amt > 0)) r.errors.push('Дүн 0-ээс их байх ёстой');
      if (!String(r.desc || '').trim()) r.warns.push('Гүйлгээний утга хоосон');
      if (r.cp && !ix.cp[String(r.cp)]) r.errors.push('Харилцагч олдсонгүй: ' + r.cp);

      // Харилцагч автоматаар
      // Тал бүрийн харилцагч: зөвхөн нэг харилцагчийн данс (татвар, НД, банк) бол тэр харилцагч, үгүй бол мөрийн харилцагч
      var rc = r.cp ? String(r.cp) : '';
      r.cpDt = excl[r.dt] || rc; r.cpKt = excl[r.kt] || rc;
      r.cpEff = rc || r.cpDt || r.cpKt;
      r.cpAuto = !rc && !!r.cpEff;
      if ((req[r.dt] && !r.cpDt) || (req[r.kt] && !r.cpKt)) r.warns.push('Харилцагч сонгоогүй (' + (req[r.dt] && !r.cpDt ? r.dt : r.kt) + ')');

      // Тайлант үе
      r.inPeriod = !!(r.date && r.date >= start && r.date <= end);
      if (r.date && DATE_RE.test(String(r.date)) && !r.inPeriod) r.infos.push('Үеэс гадуур');

      // МГТ
      r.cfCode = ''; r.cfDir = 0;
      if (A && B) {
        var ca = isCashLine(A), cb = isCashLine(B);
        if (ca && !cb) { r.cfDir = 1; r.cfCode = j.cf || B.cfIn || ''; }
        else if (cb && !ca) { r.cfDir = -1; r.cfCode = j.cf || A.cfOut || ''; }
        if (r.cfDir !== 0) {
          if (!r.cfCode) r.errors.push('МГТ код тодорхойгүй — Тохиргоонд дансны МГТ код оруулах эсвэл мөрөнд сонгоно');
          else if (r.cfCode !== '3.4') {
            var p = String(r.cfCode).split('.');
            if ((r.cfDir === 1 && p[1] !== '1') || (r.cfDir === -1 && p[1] !== '2'))
              r.errors.push('МГТ кодын чиглэл буруу (' + r.cfCode + ' — мөнгө ' + (r.cfDir === 1 ? 'орж' : 'гарч') + ' байна)');
          }
        }
        // Гараар хаалт
        if ((r.dt === '57010' && isPL(B)) || (r.kt === '57010' && isPL(A))) r.warns.push('Гараар хийсэн хаалтын бичилт (57010) — систем автоматаар хаадаг');
      }
      // Давхардал
      var key = [r.date, r.doc, r.dt, r.kt, r.amt, r.desc].join('|');
      if (seen[key] !== undefined) { r.warns.push('Давхар мөр (№' + (seen[key] + 1) + '-тэй ижил)'); r.dup = true; }
      else seen[key] = i;
      // Түгжээ
      if (info.lockDate && r.date && r.date <= info.lockDate) r.locked = true;

      r.ok = r.errors.length === 0;
      r.post = r.ok && r.inPeriod; // тайланд орох эсэх
      r.status = r.errors.length ? 'error' : r.warns.length ? 'warn' : r.infos.length ? 'info' : 'ok';
      return r;
    });
    return rows;
  }

  // ============================================================
  //  2. ГҮЙЛГЭЭ БАЛАНС
  // ============================================================
  function trialBalance(data, ix, rows) {
    var map = {};
    (data.accounts || []).forEach(function (a) { map[a.code] = { code: a.code, name: a.name, type: a.type, side: a.side, odt: 0, okt: 0, tdt: 0, tkt: 0 }; });
    (data.opening || []).forEach(function (o) {
      var m = map[String(o.code)]; if (!m) return;
      m.odt = R(m.odt + (+o.dt || 0)); m.okt = R(m.okt + (+o.kt || 0));
    });
    rows.forEach(function (r) {
      if (!r.post) return;
      map[r.dt].tdt = R(map[r.dt].tdt + r.amt);
      map[r.kt].tkt = R(map[r.kt].tkt + r.amt);
    });
    var list = Object.keys(map).map(function (k) {
      var m = map[k];
      m.open = R(m.odt - m.okt);
      m.close = R(m.open + m.tdt - m.tkt);
      m.cdt = m.close > 0 ? m.close : 0;
      m.ckt = m.close < 0 ? -m.close : 0;
      m.used = !!(m.odt || m.okt || m.tdt || m.tkt);
      return m;
    }).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    var tot = { odt: sum(list, function (x) { return x.odt; }), okt: sum(list, function (x) { return x.okt; }),
      tdt: sum(list, function (x) { return x.tdt; }), tkt: sum(list, function (x) { return x.tkt; }),
      cdt: sum(list, function (x) { return x.cdt; }), ckt: sum(list, function (x) { return x.ckt; }) };
    return { rows: list, byCode: map, total: tot };
  }

  // ============================================================
  //  3. ОРЛОГЫН ДЭЛГЭРЭНГҮЙ ТАЙЛАН (ОДТ)
  // ============================================================
  var IS_INCOME = { '1': 1, '4': 1, '5': 1, '6': 1, '7': 1, '8': 1, '13': 1, '14': 1, '15': 1, '16': 1, '17': 1, '21': 1 };
  function incomeStatement(data, ix, tb) {
    var L = {}, detail = {};
    (data.lines.is || []).forEach(function (l) { L[l[0]] = 0; detail[l[0]] = []; });
    (data.accounts || []).forEach(function (a) {
      if (!a.is) return;
      var t = tb.byCode[a.code]; if (!t) return;
      var mv = R(t.tkt - t.tdt + (t.okt - t.odt)); // кредит эерэг
      var key = String(a.is);
      var val = IS_INCOME[key] ? mv : -mv;
      if (L[key] === undefined) { L[key] = 0; detail[key] = []; }
      L[key] = R(L[key] + val);
      if (val) detail[key].push({ code: a.code, name: a.name, amount: val });
    });
    var g = function (k) { return +L[k] || 0; };
    L['3'] = R(g('1') - g('2'));
    L['18'] = R(g('3') + g('4') + g('5') + g('6') + g('7') + g('8') - g('9') - g('10') - g('11') - g('12') + g('13') + g('14') + g('15') + g('16') + g('17'));
    L['20'] = R(g('18') - g('19'));
    L['22'] = R(g('20') + g('21'));
    var mv = function (code) { var t = tb.byCode[code]; return t ? R(t.tkt - t.tdt) : 0; };
    L['23.1'] = mv('54010'); L['23.2'] = mv('55010'); L['23.3'] = L['23.3'] || 0;
    L['23'] = R(g('23.1') + g('23.2') + g('23.3'));
    L['24'] = R(g('22') + g('23'));
    L['25'] = '';
    var P = {}, pr = (data.prior && data.prior.is) || {};
    Object.keys(L).forEach(function (k) { P[k] = +pr[k] || 0; });
    var pg = function (k) { return +P[k] || 0; };
    if (!pr['3']) P['3'] = R(pg('1') - pg('2'));
    if (!pr['18']) P['18'] = R(pg('3') + pg('4') + pg('5') + pg('6') + pg('7') + pg('8') - pg('9') - pg('10') - pg('11') - pg('12') + pg('13') + pg('14') + pg('15') + pg('16') + pg('17'));
    if (!pr['20']) P['20'] = R(pg('18') - pg('19'));
    if (!pr['22']) P['22'] = R(pg('20') + pg('21'));
    if (!pr['23']) P['23'] = R(pg('23.1') + pg('23.2') + pg('23.3'));
    if (!pr['24']) P['24'] = R(pg('22') + pg('23'));
    P['25'] = '';
    var out = (data.lines.is || []).map(function (l) {
      return { line: l[0], name: l[1], prior: P[l[0]], current: L[l[0]], detail: detail[l[0]] || [],
        bold: ['3', '18', '20', '22', '24'].indexOf(l[0]) >= 0, sub: l[0].indexOf('.') > 0 };
    });
    return { rows: out, cur: L, prior: P, netProfit: L['22'] };
  }

  // ============================================================
  //  4. САНХҮҮГИЙН БАЙДЛЫН ТАЙЛАН (СБТ)
  // ============================================================
  function balanceSheet(data, ix, tb, isr) {
    var O = {}, C = {}, det = {};
    (data.lines.bs || []).forEach(function (l) { O[l[0]] = 0; C[l[0]] = 0; det[l[0]] = []; });
    (data.accounts || []).forEach(function (a) {
      if (!a.bs) return;
      var t = tb.byCode[a.code]; if (!t) return;
      var sign = a.type === 'Хөрөнгө' ? 1 : -1;
      var o = R(sign * t.open), c = R(sign * t.close);
      if (O[a.bs] === undefined) { O[a.bs] = 0; C[a.bs] = 0; det[a.bs] = []; }
      O[a.bs] = R(O[a.bs] + o); C[a.bs] = R(C[a.bs] + c);
      if (o || c) det[a.bs].push({ code: a.code, name: a.name, open: o, close: c });
    });
    // Ашиг/алдагдал хуримтлагдсан ашигт
    C['2.3.7'] = R((C['2.3.7'] || 0) + isr.netProfit);
    // Орлого/зардлын эхний үлдэгдэл (байх ёсгүй ч байвал) хуримтлагдсан ашигт
    var plOpen = 0;
    (data.accounts || []).forEach(function (a) { if (isPL(a)) { var t = tb.byCode[a.code]; if (t) plOpen += -t.open; } });
    if (plOpen) { O['2.3.7'] = R(O['2.3.7'] + plOpen); C['2.3.7'] = R(C['2.3.7'] + plOpen); }

    function tot(M) {
      var s = function (ks) { return R(ks.reduce(function (a, k) { return a + (+M[k] || 0); }, 0)); };
      M['1.1.11'] = s(['1.1.1', '1.1.2', '1.1.3', '1.1.4', '1.1.5', '1.1.6', '1.1.7', '1.1.8', '1.1.9', '1.1.10']);
      M['1.2.10'] = s(['1.2.1', '1.2.2', '1.2.3', '1.2.4', '1.2.5', '1.2.6', '1.2.7', '1.2.8', '1.2.9']);
      M['1.3'] = s(['1.1.11', '1.2.10']);
      M['2.1.1.13'] = s(['2.1.1.1', '2.1.1.2', '2.1.1.3', '2.1.1.4', '2.1.1.5', '2.1.1.6', '2.1.1.7', '2.1.1.8', '2.1.1.9', '2.1.1.10', '2.1.1.11', '2.1.1.12']);
      M['2.1.2.6'] = s(['2.1.2.1', '2.1.2.2', '2.1.2.3', '2.1.2.4', '2.1.2.5']);
      M['2.2'] = s(['2.1.1.13', '2.1.2.6']);
      M['2.3.1'] = s(['2.3.1.1', '2.3.1.2', '2.3.1.3']);
      M['2.3.9'] = s(['2.3.1', '2.3.2', '2.3.3', '2.3.4', '2.3.5', '2.3.6', '2.3.7', '2.3.8']);
      M['2.4'] = s(['2.2', '2.3.9']);
    }
    tot(O); tot(C);
    var headers = { '1': 1, '1.1': 1, '1.2': 1, '2': 1, '2.1': 1, '2.1.1': 1, '2.1.2': 1, '2.3': 1 };
    var totals = { '1.1.11': 1, '1.2.10': 1, '1.3': 1, '2.1.1.13': 1, '2.1.2.6': 1, '2.2': 1, '2.3.9': 1, '2.4': 1, '2.3.1': 1 };
    var out = (data.lines.bs || []).map(function (l) {
      var k = l[0];
      return { line: k, name: l[1], header: !!headers[k], total: !!totals[k], open: headers[k] ? '' : O[k], close: headers[k] ? '' : C[k], detail: det[k] || [] };
    });
    return { rows: out, open: O, close: C };
  }

  // ============================================================
  //  5. МӨНГӨН ГҮЙЛГЭЭНИЙ ТАЙЛАН (МГТ) — шууд арга
  // ============================================================
  function cfTotals(V) {
    var M = {}; for (var k in V) M[k] = +V[k] || 0;
    var s = function (p) { var t = 0; for (var k in M) if (startsWith(k, p) && lineDepth(k) === 3) t += M[k]; return R(t); };
    ['1', '2', '3'].forEach(function (x) {
      M[x + '.1'] = s(x + '.1.'); M[x + '.2'] = s(x + '.2.');
      M[x + '.3'] = R(M[x + '.1'] - M[x + '.2']);
    });
    M['3.4'] = +M['3.4'] || 0;
    M['4'] = R(M['1.3'] + M['2.3'] + M['3.3'] + M['3.4']);
    return M;
  }
  function cashFlow(data, ix, rows, tb) {
    var V = {}, detail = {};
    rows.forEach(function (r) {
      if (!r.post || !r.cfDir || !r.cfCode) return;
      var c = r.cfCode;
      var amt = c === '3.4' ? r.amt * r.cfDir : r.amt;
      V[c] = R((V[c] || 0) + amt);
    });
    var M = cfTotals(V);
    var open = 0, close = 0;
    (data.accounts || []).forEach(function (a) { if (isCashLine(a)) { var t = tb.byCode[a.code]; if (t) { open += t.open; close += t.close; } } });
    M['5'] = R(open); M['6'] = R(open + M['4']);
    var P = cfTotals((data.prior && data.prior.cf) || {});
    P['5'] = +((data.prior && data.prior.cf) || {})['5'] || 0;
    P['6'] = R(P['5'] + P['4']);
    var heads = { '1': 1, '2': 1, '3': 1 };
    var bold = { '1.1': 1, '1.2': 1, '1.3': 1, '2.1': 1, '2.2': 1, '2.3': 1, '3.1': 1, '3.2': 1, '3.3': 1, '4': 1, '5': 1, '6': 1 };
    var out = (data.lines.cf || []).map(function (l) {
      var k = l[0];
      return { line: k, name: l[1], header: !!heads[k], bold: !!bold[k], prior: heads[k] ? '' : (P[k] || 0), current: heads[k] ? '' : (M[k] || 0) };
    });
    return { rows: out, cur: M, prior: P, cashClose: R(close) };
  }

  // ============================================================
  //  6. ӨМЧИЙН ӨӨРЧЛӨЛТИЙН ТАЙЛАН (ӨӨТ)
  // ============================================================
  function equityStatement(data, ix, tb, isr) {
    var cols = ['1', '2', '3', '4', '5', '6', '7'];
    var z = function () { var o = {}; cols.forEach(function (c) { o[c] = 0; }); return o; };
    var open = z(), mv = z();
    (data.accounts || []).forEach(function (a) {
      if (!a.eq) return;
      var t = tb.byCode[a.code]; if (!t) return;
      open[a.eq] = R(open[a.eq] - t.open);
      mv[a.eq] = R(mv[a.eq] - (t.tdt - t.tkt));
    });
    var pe = (data.prior && data.prior.eq) || {};
    var pOpen = z(); cols.forEach(function (c) { pOpen[c] = +((pe.open || {})[c]) || 0; });
    var row = function (o) { var r = z(); cols.forEach(function (c) { r[c] = R(o[c] || 0); }); return r; };
    function addAll(list) { var r = z(); list.forEach(function (x) { cols.forEach(function (c) { r[c] = R(r[c] + (+x[c] || 0)); }); }); return r; }
    var y = yearOf((data.info || {}).start) || new Date().getFullYear();
    var p1 = row(pOpen), p2 = row((pe.adj || {})), p3 = row({ '7': +pe.profit || 0 }), p4 = row(pe.oci || {}), p5 = row(pe.chg || {}), p6 = row({ '7': -(+pe.div || 0) }), p7 = row(pe.real || {});
    var p2s = addAll([p1, p2]);
    var p8 = addAll([p2s, p3, p4, p5, p6, p7]);
    var c9 = z(), c10 = addAll([row(open), c9]);
    var c11 = row({ '7': isr.netProfit });
    var c12 = row({ '4': mv['4'], '5': mv['5'] });
    var c13 = row({ '1': mv['1'], '2': mv['2'], '3': mv['3'], '6': mv['6'] });
    var c14 = row({ '7': mv['7'] });
    var c15 = z();
    var c16 = addAll([c10, c11, c12, c13, c14, c15]);
    var plOpen = 0;
    (data.accounts || []).forEach(function (a) { if (isPL(a)) { var t = tb.byCode[a.code]; if (t) plOpen += -t.open; } });
    if (plOpen) { c16['7'] = R(c16['7'] + plOpen); }
    var T = function (r) { return R(cols.reduce(function (s, c) { return s + r[c]; }, 0)); };
    var lab = data.lines.eq || [];
    var defs = [
      ['', (y - 2) + '-12-31-ний үлдэгдэл', p1], ['1', lab[1] ? lab[1][1] : '', p2], ['2', 'Залруулсан үлдэгдэл', p2s], ['3', 'Тайлант үеийн цэвэр ашиг (алдагдал)', p3],
      ['4', 'Бусад дэлгэрэнгүй орлого', p4], ['5', 'Өмчид гарсан өөрчлөлт', p5], ['6', 'Зарласан ногдол ашиг', p6], ['7', 'Дахин үнэлгээний нэмэгдлийн хэрэгжсэн дүн', p7],
      ['8', (y - 1) + '-12-31-ний үлдэгдэл', p8], ['9', 'Нягтлан бодох бүртгэлийн бодлогын өөрчлөлтийн нөлөө, алдааны залруулга', c9], ['10', 'Залруулсан үлдэгдэл', c10],
      ['11', 'Тайлант үеийн цэвэр ашиг (алдагдал)', c11], ['12', 'Бусад дэлгэрэнгүй орлого', c12], ['13', 'Өмчид гарсан өөрчлөлт', c13],
      ['14', 'Зарласан ногдол ашиг', c14], ['15', 'Дахин үнэлгээний нэмэгдлийн хэрэгжсэн дүн', c15], ['16', y + '-12-31-ний үлдэгдэл', c16]
    ];
    var out = defs.map(function (d) { var r = { line: d[0], name: d[1], total: T(d[2]), bold: ['', '2', '8', '10', '16'].indexOf(d[0]) >= 0 }; cols.forEach(function (c) { r['c' + c] = d[2][c]; }); return r; });
    var priorEntered = T(p1) !== 0 || T(p3) !== 0;
    return { rows: out, end: T(c16), openCur: T(row(open)), priorEnd: T(p8), priorEntered: priorEntered,
      cols: ['Өмч', 'Халаасны хувьцаа', 'Нэмж төлөгдсөн капитал', 'Хөрөнгийн дахин үнэлгээний нэмэгдэл', 'Гадаад валютын хөрвүүлэлтийн нөөц', 'Эздийн өмчийн бусад хэсэг', 'Хуримтлагдсан ашиг'] };
  }

  // ============================================================
  //  7. ААНОАТ (ТТ-02) — 2 алхам
  // ============================================================
  function citCalc(data, ix, tb, isr) {
    var tax = data.tax || {};
    var pbt = isr.cur['18'] || 0;
    var nonDed = 0, nonDedList = [];
    (data.accounts || []).forEach(function (a) {
      if (a.tax !== 'Хасагдахгүй') return;
      var t = tb.byCode[a.code]; if (!t) return;
      var v = R(t.tdt - t.tkt); if (v) { nonDed += v; nonDedList.push({ code: a.code, name: a.name, amount: v }); }
    });
    nonDed = R(nonDed);
    var other = +tax.otherNonDed || 0, exempt = +tax.exempt || 0, special = +tax.special || 0, loss = +tax.lossCarry || 0;
    var taxable = Math.max(0, R(pbt + nonDed + other - exempt - special - loss));
    var revenue = isr.cur['1'] || 0;
    var suggested = revenue <= 300000000 ? '1%' : (taxable <= 6000000000 ? '10%' : 'Шатлал');
    var option = tax.option || '10%';
    var brackets = tax.brackets || [[0, 0.10], [6000000000, 0.15], [10000000000, 0.25]];
    var due = 0;
    if (taxable > 0) {
      if (option === 'Шатлал') {
        for (var i = 0; i < brackets.length; i++) {
          var lo = brackets[i][0], hi = i + 1 < brackets.length ? brackets[i + 1][0] : Infinity;
          if (taxable > lo) due += (Math.min(taxable, hi) - lo) * brackets[i][1];
        }
      } else due = taxable * (parseFloat(option) / 100);
    }
    due = Math.round(due);
    var t95 = tb.byCode['95010'];
    var booked = t95 ? R(t95.tdt - t95.tkt) : 0;
    var diff = R(due - booked);
    var t33 = tb.byCode['31033'];
    return { pbt: pbt, nonDed: nonDed, nonDedList: nonDedList, other: other, exempt: exempt, special: special, loss: loss,
      taxable: taxable, revenue: revenue, option: option, suggested: suggested, due: due, booked: booked, diff: diff,
      effRate: pbt ? due / pbt : 0, paid: t33 ? t33.tdt : 0, payable: t33 ? -t33.close : 0,
      entry: Math.round(diff) === 0 ? null : (diff > 0 ? { dt: '95010', kt: '31033', amt: diff } : { dt: '31033', kt: '95010', amt: -diff }) };
  }

  // ============================================================
  //  8. ХАРИЛЦАГЧИЙН ТООЦОО
  // ============================================================
  function counterpartyBalances(data, ix, rows) {
    var openMap = {};
    (data.cpOpening || []).forEach(function (o) { openMap[String(o.cp)] = R((openMap[String(o.cp)] || 0) + (+o.amount || 0)); });
    var list = (data.counterparties || []).map(function (c) {
      var set = cpAccounts(c, ix);
      var dt = 0, kt = 0, n = 0;
      var cc = String(c.code);
      rows.forEach(function (r) {
        if (!r.post) return;
        if (set[r.dt] && r.cpDt === cc) { dt += r.amt; n++; }
        if (set[r.kt] && r.cpKt === cc) { kt += r.amt; n++; }
      });
      var open = openMap[String(c.code)] || 0;
      var close = R(open + dt - kt);
      return { code: c.code, name: c.name, type: c.type, reg: c.reg, open: open, dt: R(dt), kt: R(kt), close: close, n: n,
        accounts: Object.keys(set).join(', '), status: close > EPS ? 'Авлага' : close < -EPS ? 'Өглөг' : 'Тооцоо барагдсан' };
    });
    var tot = { open: sum(list, function (x) { return x.open; }), dt: sum(list, function (x) { return x.dt; }), kt: sum(list, function (x) { return x.kt; }), close: sum(list, function (x) { return x.close; }) };
    return { rows: list, total: tot };
  }

  /** Харилцагчийн эхний үлдэгдлийн хуваарилалтыг дансны эхний үлдэгдэлтэй тулгах */
  function cpOpeningCheck(data, ix, tb) {
    var alloc = {};
    (data.cpOpening || []).forEach(function (o) {
      var c = ix.cp[String(o.cp)]; if (!c) return;
      var t = ix.cpType[c.type] || {};
      var a = +o.amount > 0 ? (c.recv || t.recv) : (c.pay || t.pay);
      if (!a) return;
      alloc[a] = R((alloc[a] || 0) + (+o.amount || 0));
    });
    var req = {}; (data.requiredCpAccounts || []).forEach(function (c) { req[String(c)] = 1; });
    var keys = {}; Object.keys(alloc).forEach(function (k) { keys[k] = 1; }); Object.keys(req).forEach(function (k) { keys[k] = 1; });
    var out = [];
    Object.keys(keys).forEach(function (k) {
      var t = tb.byCode[k]; var acc = t ? t.open : 0;
      var a = alloc[k] || 0;
      if (Math.abs(acc - a) > EPS) out.push({ code: k, account: acc, allocated: a, diff: R(acc - a) });
    });
    return out;
  }

  // ============================================================
  //  9. САРЫН ҮЗҮҮЛЭЛТ, ТАТВАРЫН САРЫН НЭГТГЭЛ
  // ============================================================
  function monthly(data, ix, rows) {
    var m = []; for (var i = 1; i <= 12; i++) m.push({ month: i, income: 0, expense: 0, profit: 0, count: 0, docs: {} });
    rows.forEach(function (r) {
      if (!r.post) return;
      var x = m[monthOf(r.date) - 1]; if (!x) return;
      x.count++; x.docs[r.doc] = 1;
      var A = ix.acc[r.dt], B = ix.acc[r.kt];
      if (B.type === 'Орлого') x.income += r.amt;
      if (A.type === 'Орлого') x.income -= r.amt;
      if (A.type === 'Зардал') x.expense += r.amt;
      if (B.type === 'Зардал') x.expense -= r.amt;
    });
    m.forEach(function (x) { x.income = R(x.income); x.expense = R(x.expense); x.profit = R(x.income - x.expense); x.docCount = Object.keys(x.docs).length; delete x.docs; });
    return m;
  }

  function taxMonthly(data, ix, rows) {
    var m = []; for (var i = 1; i <= 12; i++) m.push({ month: i, vatSales: 0, vatPurch: 0, vatPay: 0, vatRev: 0, pit: 0, ssi: 0, vatPaid: 0, pitPaid: 0, ssiPaid: 0 });
    rows.forEach(function (r) {
      if (!r.post) return;
      var x = m[monthOf(r.date) - 1]; if (!x) return;
      var A = ix.acc[r.dt], B = ix.acc[r.kt];
      var cashA = isCashLine(A), cashB = isCashLine(B);
      if (r.kt === '31031' && r.dt !== '12040') x.vatSales += r.amt;
      if (r.dt === '31031' && r.kt !== '12040' && !cashB) x.vatSales -= r.amt;
      if (r.dt === '12040' && r.kt !== '31031') x.vatPurch += r.amt;
      if (r.kt === '12040' && r.dt !== '31031') x.vatPurch -= r.amt;
      if (B.tax === 'НӨАТ-тай орлого') x.vatRev += r.amt;
      if (A.tax === 'НӨАТ-тай орлого') x.vatRev -= r.amt;
      if (r.kt === '31032') x.pit += r.amt;
      if (r.kt === '31040') x.ssi += r.amt;
      if (cashB && r.dt === '31031') x.vatPaid += r.amt;
      if (cashB && r.dt === '31032') x.pitPaid += r.amt;
      if (cashB && r.dt === '31040') x.ssiPaid += r.amt;
    });
    m.forEach(function (x) { for (var k in x) if (k !== 'month') x[k] = R(x[k]); x.vatPay = R(x.vatSales - x.vatPurch); });
    return m;
  }

  // ============================================================
  //  10. ТАЙЛАНГИЙН ХУГАЦААНЫ САНУУЛГА
  // ============================================================
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function deadlines(data, todayStr) {
    var dl = (data.info && data.info.deadlines) || {};
    var vat = +dl.vat || 10, pit = +dl.pit || 10, ssi = +dl.ssi || 10, citQ = +dl.citQ || 20;
    var annual = dl.annual || '02-10', half = dl.half || '07-20';
    var today = todayStr ? new Date(todayStr + 'T00:00:00') : new Date();
    today.setHours(0, 0, 0, 0);
    var out = [];
    var y = today.getFullYear(), mo = today.getMonth();
    function push(name, kind, d, period) {
      var days = Math.round((d - today) / 86400000);
      out.push({ name: name, kind: kind, date: ymd(d), period: period, days: days });
    }
    // Сар бүрийн (өмнөх сарын) тайлан — энэ болон дараа сар
    for (var k = 0; k < 2; k++) {
      var dm = new Date(y, mo + k, 1);
      var pm = new Date(y, mo + k - 1, 1);
      var per = pm.getFullYear() + ' оны ' + (pm.getMonth() + 1) + '-р сар';
      push('НӨАТ-ын тайлан (ТТ-03)', 'Татвар', new Date(dm.getFullYear(), dm.getMonth(), vat), per);
      push('ХХОАТ суутгал', 'Татвар', new Date(dm.getFullYear(), dm.getMonth(), pit), per);
      push('НДШ-ийн тайлан', 'НД', new Date(dm.getFullYear(), dm.getMonth(), ssi), per);
    }
    // Улирлын ААНОАТ
    for (var q = 0; q < 5; q++) {
      var qm = Math.floor(mo / 3) * 3 + q * 3; // дараагийн улирлын эхний сар
      var d = new Date(y, qm, citQ);
      var qq = new Date(y, qm - 1, 1);
      var qn = Math.floor(qq.getMonth() / 3) + 1;
      if (qn === 4) continue; // жилийн тайлантай давхцана
      push('ААНОАТ улирлын тайлан (ТТ-02)', 'Татвар', d, qq.getFullYear() + ' оны ' + qn + '-р улирал');
    }
    var am = annual.split('-');
    var ay = new Date(y, +am[0] - 1, +am[1]); if (ay < today) ay = new Date(y + 1, +am[0] - 1, +am[1]);
    push('Санхүүгийн жилийн тайлан (e-balance)', 'Санхүү', ay, (ay.getFullYear() - 1) + ' он');
    push('ААНОАТ жилийн тайлан (ТТ-02)', 'Татвар', ay, (ay.getFullYear() - 1) + ' он');
    var hm = half.split('-');
    var hy = new Date(y, +hm[0] - 1, +hm[1]); if (hy < today) hy = new Date(y + 1, +hm[0] - 1, +hm[1]);
    push('Санхүүгийн хагас жилийн тайлан', 'Санхүү', hy, hy.getFullYear() + ' оны I хагас');
    out = out.filter(function (x) { return x.days >= -3; });
    out.sort(function (a, b) { return a.days - b.days; });
    return out.slice(0, 8);
  }

  // ============================================================
  //  11. ХЯНАЛТЫН ШАЛГАЛТ
  // ============================================================
  function checks(data, ix, rows, tb, bs, cf, eq, cit, cpChk) {
    var C = [];
    function chk(name, a, b, hint, go, kind) {
      var d = R(a - b);
      C.push({ name: name, a: a, b: b, diff: d, ok: Math.abs(d) < EPS, kind: kind || 'check', hint: hint, go: go });
    }
    function cnt(name, n, hint, go, kind) { C.push({ name: name, a: n, b: 0, diff: n, ok: n === 0, kind: kind || 'count', hint: hint, go: go }); }
    chk('Эхний үлдэгдэл: Дт = Кт', tb.total.odt, tb.total.okt, 'Эхний үлдэгдэл хэсгийн нийт дүнг тэнцүүлнэ', 'opening');
    chk('Гүйлгээ: Дт = Кт', tb.total.tdt, tb.total.tkt, 'Журналд алдаатай мөр байгаа эсэх', 'journal');
    chk('Эцсийн үлдэгдэл: Дт = Кт', tb.total.cdt, tb.total.ckt, 'Гүйлгээ баланс', 'tb');
    chk('СБТ эхэнд: Хөрөнгө = Өр + Өмч', bs.open['1.3'], bs.open['2.4'], 'Дансны СБТ мөр, эхний үлдэгдэл', 'opening');
    chk('СБТ эцэст: Хөрөнгө = Өр + Өмч', bs.close['1.3'], bs.close['2.4'], 'Дансны СБТ мөрийн холбоос', 'bs');
    chk('МГТ эцсийн үлдэгдэл = СБТ мөнгө (1.1.1)', cf.cur['6'], bs.close['1.1.1'], 'Журналын МГТ код, чиглэл', 'cf');
    chk('ӨӨТ эцсийн үлдэгдэл = СБТ эздийн өмч (2.3.9)', eq.end, bs.close['2.3.9'], 'Эздийн өмчийн дансны хөдөлгөөн', 'eq');
    if (eq.priorEntered) chk('ӨӨТ өмнөх оны эцэс = тайлант оны эхэн', eq.priorEnd, eq.openCur, 'Эхний үлдэгдэл → Өмнөх үеийн ӨӨТ', 'opening');
    var err = rows.filter(function (r) { return r.errors.length; }).length;
    cnt('Журналын алдаатай мөр', err, 'Журналд улаанаар шүүж засна', 'journal?f=error');
    var out = rows.filter(function (r) { return r.ok && !r.inPeriod; }).length;
    C.push({ name: 'Тайлант үеэс гадуурх мөр', a: out, b: 0, diff: 0, ok: true, kind: 'info', hint: 'Тайланд орохгүй — Ерөнхий мэдээллийн тайлант үеийг шалгана', go: 'journal?f=info' });
    var noLine = (data.accounts || []).filter(function (a) { return !a.bs && !a.is; }).length;
    cnt('СБТ/ОДТ мөргүй данс', noLine, 'Тохиргоо → Дансны төлөвлөгөө', 'accounts');
    // Орлого, зардлын данс он бүр хаагддаг — эхний үлдэгдэлтэй бол СБТ тэнцэхгүй, ААНОАТ буруу бодогдоно
    var plOpen = (data.opening || []).filter(function (o) { return isPL(ix.acc[o.code]) && (Math.abs(+o.dt || 0) > EPS || Math.abs(+o.kt || 0) > EPS); });
    cnt('Эхний үлдэгдэлд орлого/зардлын данс', plOpen.length, plOpen.length ? 'Орлого, зардлын данс эхний үлдэгдэлгүй байна — өмнөх оны ашгийг 53xxx хуримтлагдсан ашигт оруулна. Данс: ' + plOpen.map(function (o) { return o.code; }).join(', ') : 'Орлого, зардлын данс эхний үлдэгдэлгүй', 'opening');
    chk('ААНОАТ: журнал = тооцоо', cit.booked, cit.due, 'Татвар → ААНОАТ хэсгээс бичилтийг нэг товчоор хийнэ', 'cit');
    var neg = tb.rows.filter(function (t) { var a = ix.acc[t.code]; return a && a.type === 'Хөрөнгө' && a.side === 'Дт' && t.close < -EPS; });
    cnt('Хасах үлдэгдэлтэй хөрөнгийн данс', neg.length, neg.length ? 'Данс: ' + neg.map(function (x) { return x.code; }).join(', ') : 'Касс, харилцах, авлагын хасах үлдэгдэл = бичилтийн алдаа', 'tb');
    cnt('Журналын давхар мөр', rows.filter(function (r) { return r.dup; }).length, 'Ижил огноо, баримт, данс, дүнтэй мөрийн илүүг устгана', 'journal?f=warn');
    cnt('Гараар хийсэн хаалтын бичилт (57010)', rows.filter(function (r) { return r.warns.some(function (w) { return w.indexOf('хаалт') >= 0; }); }).length, 'Орлого/зардлыг 57010 руу хаасан мөрийг устгана (систем автоматаар хаана)', 'journal?f=warn');
    cnt('Харилцагч сонгоогүй мөр (авлага/өглөг)', rows.filter(function (r) { return r.post && r.warns.some(function (w) { return w.indexOf('Харилцагч сонгоогүй') === 0; }); }).length, 'Авлага, өглөгийн мөрөнд харилцагч сонгоно', 'journal?f=warn', 'warn');
    cnt('Харилцагчийн эхний үлдэгдлийн хуваарилалт', cpChk.length, cpChk.length ? cpChk.map(function (x) { return x.code + ': зөрүү ' + x.diff; }).join('; ') : 'Дансны эхний үлдэгдэл = харилцагчийн эхний үлдэгдлийн нийлбэр', 'opening?tab=cp', 'warn');
    return C;
  }

  function fillItems(data, ix, eq) {
    var i = data.info || {}, F = [];
    F.push({ name: 'Байгууллагын нэр', ok: !!i.name, go: 'info' });
    F.push({ name: 'Регистрийн дугаар (7 оронтой)', ok: /^\d{7}$/.test(String(i.reg || '')), go: 'info' });
    F.push({ name: 'Захирал, ерөнхий нягтлан бодогчийн нэр', ok: !!(i.director && i.accountant), go: 'info' });
    F.push({ name: 'Тайлант үе (эхлэх, дуусах огноо)', ok: !!(i.start && i.end && i.end >= i.start), go: 'info' });
    F.push({ name: 'Тайлан гаргасан огноо ≥ үе дуусах', ok: !i.reportDate || i.reportDate >= i.end, go: 'info', info: !i.reportDate });
    var pis = (data.prior && data.prior.is) || {};
    F.push({ name: 'Өмнөх үеийн ОДТ', ok: Object.keys(pis).some(function (k) { return +pis[k]; }), go: 'opening?tab=prior' });
    var pcf = (data.prior && data.prior.cf) || {};
    F.push({ name: 'Өмнөх үеийн МГТ', ok: Object.keys(pcf).some(function (k) { return +pcf[k]; }), go: 'opening?tab=prior', soft: true });
    F.push({ name: 'Өмнөх үеийн ӨӨТ', ok: eq.priorEntered, go: 'opening?tab=prior', soft: true });
    var noCf = (data.accounts || []).filter(function (a) { return !isCashLine(a) && a.code !== '21090' && a.code !== '22090' && a.code !== '77010' && a.code !== '26010' && a.code !== '43010' && a.code !== '54010' && a.code !== '55010' && (!a.cfIn || !a.cfOut) && a.code !== '57010'; });
    F.push({ name: 'МГТ кодгүй данс', ok: noCf.length === 0, go: 'accounts', detail: noCf.map(function (a) { return a.code; }).join(', '), soft: true });
    return F;
  }

  // ============================================================
  //  12. ЕРӨНХИЙ ДЭВТЭР, ТООЦОО НИЙЛЭХ АКТ
  // ============================================================
  function ledger(data, code, cpCode) {
    var ix = index(data);
    var rows = annotate(data, ix);
    var tb = trialBalance(data, ix, rows);
    code = String(code || '');
    var t = tb.byCode[code];
    var bal = t ? t.open : 0;
    if (cpCode) {
      bal = 0;
      var c = ix.cp[String(cpCode)];
      (data.cpOpening || []).forEach(function (o) {
        if (String(o.cp) !== String(cpCode) || !c) return;
        var ty = ix.cpType[c.type] || {};
        var a = +o.amount > 0 ? (c.recv || ty.recv) : (c.pay || ty.pay);
        if (String(a) === code) bal += +o.amount;
      });
    }
    var open = R(bal);
    var out = [];
    rows.filter(function (r) { return r.post && ((r.dt === code && (!cpCode || r.cpDt === String(cpCode))) || (r.kt === code && (!cpCode || r.cpKt === String(cpCode)))); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a._i - b._i; })
      .forEach(function (r) {
        var d = r.dt === code ? r.amt : 0, k = r.kt === code ? r.amt : 0;
        bal = R(bal + d - k);
        out.push({ _i: r._i, date: r.date, doc: r.doc, desc: r.desc, corr: r.dt === code ? r.kt : r.dt, corrName: (ix.acc[r.dt === code ? r.kt : r.dt] || {}).name, dt: d, kt: k, bal: bal, cp: r.cpEff, cpName: (ix.cp[r.cpEff] || {}).name || '' });
      });
    return { code: code, name: (ix.acc[code] || {}).name || '', open: open, rows: out, tdt: sum(out, function (x) { return x.dt; }), tkt: sum(out, function (x) { return x.kt; }), close: bal };
  }

  function reconAct(data, cpCode) {
    var ix = index(data);
    var rows = annotate(data, ix);
    var c = ix.cp[String(cpCode)]; if (!c) return null;
    var set = cpAccounts(c, ix);
    var open = 0;
    (data.cpOpening || []).forEach(function (o) { if (String(o.cp) === String(cpCode)) open += +o.amount || 0; });
    var bal = R(open), out = [];
    var cc = String(cpCode);
    rows.filter(function (r) { return r.post && ((set[r.dt] && r.cpDt === cc) || (set[r.kt] && r.cpKt === cc)); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a._i - b._i; })
      .forEach(function (r) {
        var d = (set[r.dt] && r.cpDt === cc) ? r.amt : 0, k = (set[r.kt] && r.cpKt === cc) ? r.amt : 0;
        bal = R(bal + d - k);
        out.push({ date: r.date, doc: r.doc, desc: r.desc, dt: d, kt: k, bal: bal });
      });
    return { cp: c, open: R(open), rows: out, tdt: sum(out, function (x) { return x.dt; }), tkt: sum(out, function (x) { return x.kt; }), close: bal };
  }

  // ============================================================
  //  13. ОН ХААХ — дараа оны өгөгдөл бэлтгэх
  // ============================================================
  function yearClose(data) {
    var res = compute(data);
    var opening = [];
    var re = 0;
    res.tb.rows.forEach(function (t) {
      var a = res.ix.acc[t.code];
      if (isPL(a)) { re += -t.close; return; }
      if (t.code === '57010') { re += -t.close; return; }
      if (Math.abs(t.close) > 0.004) opening.push({ code: t.code, dt: t.close > 0 ? t.close : 0, kt: t.close < 0 ? -t.close : 0 });
    });
    re = R(re);
    if (re) opening.push({ code: '57010', dt: re < 0 ? -re : 0, kt: re > 0 ? re : 0 });
    var priorIS = {}; res.is.rows.forEach(function (r) { if (r.current !== '' && +r.current) priorIS[r.line] = r.current; });
    var priorCF = {}; Object.keys(res.cf.cur).forEach(function (k) { if (lineDepth(k) === 3 || k === '3.4') { if (+res.cf.cur[k]) priorCF[k] = res.cf.cur[k]; } });
    priorCF['5'] = res.cf.cur['5'];
    var er = res.eq.rows;
    var g = function (line) { return er.filter(function (r) { return r.line === line; })[0]; };
    var pick = function (r) { var o = {}; for (var c = 1; c <= 7; c++) if (r['c' + c]) o[c] = r['c' + c]; return o; };
    var priorEQ = { open: pick(g('10')), profit: g('11').c7, oci: pick(g('12')), chg: pick(g('13')), div: -(g('14').c7 || 0) };
    var cpOpening = res.cps.rows.filter(function (c) { return Math.abs(c.close) > EPS; }).map(function (c) { return { cp: c.code, amount: c.close }; });
    var i = data.info || {};
    var ny = function (d) { if (!d) return ''; var y = +d.substr(0, 4) + 1; return y + d.substr(4); };
    return { opening: opening, cpOpening: cpOpening, prior: { is: priorIS, cf: priorCF, eq: priorEQ },
      info: { start: ny(i.start), end: ny(i.end), reportDate: ny(i.reportDate), lockDate: i.end },
      ok: res.summary.errors === 0, summary: res.summary };
  }

  // ============================================================
  //  НЭГТГЭЛ
  // ============================================================
  function compute(data, opts) {
    opts = opts || {};
    var ix = index(data);
    var rows = annotate(data, ix);
    var tb = trialBalance(data, ix, rows);
    var isr = incomeStatement(data, ix, tb);
    var bs = balanceSheet(data, ix, tb, isr);
    var cf = cashFlow(data, ix, rows, tb);
    var eq = equityStatement(data, ix, tb, isr);
    var cit = citCalc(data, ix, tb, isr);
    var cps = counterpartyBalances(data, ix, rows);
    var cpChk = cpOpeningCheck(data, ix, tb);
    var ch = checks(data, ix, rows, tb, bs, cf, eq, cit, cpChk);
    var fill = fillItems(data, ix, eq);
    var mon = monthly(data, ix, rows);
    var tax = taxMonthly(data, ix, rows);
    var dl = deadlines(data, opts.today);
    var errors = ch.filter(function (c) { return !c.ok && c.kind !== 'info' && c.kind !== 'warn'; }).length;
    var kpi = {
      revenue: isr.cur['1'], grossProfit: isr.cur['3'], pbt: isr.cur['18'], netProfit: isr.cur['22'],
      pRevenue: isr.prior['1'], pGross: isr.prior['3'], pPbt: isr.prior['18'], pNet: isr.prior['22'],
      cash: bs.close['1.1.1'], assets: bs.close['1.3'], liabilities: bs.close['2.2'], equity: bs.close['2.3.9'],
      oCash: bs.open['1.1.1'], oAssets: bs.open['1.3'], oLiab: bs.open['2.2'], oEquity: bs.open['2.3.9'],
      currentRatio: bs.close['2.1.1.13'] ? bs.close['1.1.11'] / bs.close['2.1.1.13'] : 0,
      debtEquity: bs.close['2.3.9'] ? bs.close['2.2'] / bs.close['2.3.9'] : 0,
      receivable: bs.close['1.1.2'], payable: bs.close['2.1.1.1']
    };
    return { ix: ix, rows: rows, tb: tb, is: isr, bs: bs, cf: cf, eq: eq, cit: cit, cps: cps, cpChk: cpChk, checks: ch, fill: fill,
      monthly: mon, tax: tax, deadlines: dl, kpi: kpi,
      summary: { errors: errors, rows: rows.length, errorRows: rows.filter(function (r) { return r.errors.length; }).length, warnRows: rows.filter(function (r) { return r.warns.length; }).length } };
  }

  /** Баримтын угтвар: мөнгөн данс ба чиглэлээр */
  function docPrefix(data, dt, kt) {
    var ix = index(data);
    var A = ix.acc[String(dt)], B = ix.acc[String(kt)];
    var cashA = A && isCashLine(A), cashB = B && isCashLine(B);
    var isKassa = function (c) { return String(c) === '11010'; };
    if (cashA && cashB) return isKassa(kt) ? 'КЗ' : isKassa(dt) ? 'КО' : 'БЗ'; // мөнгөн шилжүүлэг
    if (cashA) return isKassa(dt) ? 'КО' : 'БО';
    if (cashB) return isKassa(kt) ? 'КЗ' : 'БЗ';
    return 'ЖБ';
  }

  /** НӨАТ салгах: нийт дүнгээс (НӨАТ орсон) */
  function splitVat(gross, rate) { rate = rate == null ? 0.1 : rate; var net = Math.round(gross / (1 + rate) * 100) / 100; return { net: net, vat: R(gross - net) }; }

  return { compute: compute, ledger: ledger, reconAct: reconAct, yearClose: yearClose, docPrefix: docPrefix, splitVat: splitVat, round: R, isCashLine: isCashLine };
})();
if (typeof module !== 'undefined') module.exports = Engine;
