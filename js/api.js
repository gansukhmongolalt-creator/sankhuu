/**
 * ============================================================
 *  API — өгөгдөл хадгалах, засах бүх үйлдэл (сервер талын логик)
 *  Store (хадгалах сан) нь Google Sheets эсвэл (урьдчилан харах үед) localStorage.
 * ============================================================
 */
var SCHEMA = {
  accounts: { sheet: 'Данс', cols: [['code', 'Код', 's'], ['name', 'Дансны нэр', 's'], ['type', 'Төрөл', 's'], ['side', 'Хэвийн тал', 's'], ['bs', 'СБТ мөр', 's'], ['is', 'ОДТ мөр', 's'], ['cfIn', 'МГТ код (орох)', 's'], ['cfOut', 'МГТ код (гарах)', 's'], ['eq', 'ӨӨТ багана', 's'], ['tax', 'Татварын тэмдэглэгээ', 's']] },
  cfCodes: { sheet: 'МГТ_код', cols: [['code', 'Код', 's'], ['name', 'Үзүүлэлт', 's']] },
  cpTypes: { sheet: 'Харилцагчийн_төрөл', cols: [['type', 'Төрөл', 's'], ['recv', 'Авлагын данс', 's'], ['pay', 'Өглөгийн данс', 's'], ['other', 'Бусад тооцооны данс', 's'], ['note', 'Тайлбар', 's']] },
  docTypes: { sheet: 'Баримтын_төрөл', cols: [['prefix', 'Угтвар', 's'], ['name', 'Баримтын төрөл', 's'], ['digits', 'Оронгийн тоо', 'n'], ['last', 'Сүүлийн дугаар', 'n']] },
  templates: { sheet: 'Гүйлгээний_загвар', cols: [['id', 'ID', 's'], ['cat', 'Ангилал', 's'], ['desc', 'Гүйлгээний утга', 's'], ['dt', 'Дт код', 's'], ['kt', 'Кт код', 's'], ['example', 'Жишээ', 's'], ['note', 'Тайлбар', 's'], ['cf', 'МГТ код', 's']] },
  counterparties: { sheet: 'Харилцагч', cols: [['code', 'Код', 's'], ['name', 'Нэр', 's'], ['reg', 'Регистр', 's'], ['type', 'Төрөл', 's'], ['recv', 'Авлагын данс', 's'], ['pay', 'Өглөгийн данс', 's'], ['note', 'Тайлбар', 's'], ['status', 'Төлөв', 's']] },
  opening: { sheet: 'Эхний_үлдэгдэл', cols: [['code', 'Дансны код', 's'], ['dt', 'Дебет', 'n'], ['kt', 'Кредит', 'n']] },
  cpOpening: { sheet: 'Харилцагч_эхний', cols: [['cp', 'Харилцагчийн код', 's'], ['amount', 'Дүн (+авлага / −өглөг)', 'n']] },
  journal: { sheet: 'Журнал', cols: [['id', 'ID', 's'], ['date', 'Огноо', 'd'], ['doc', 'Баримт №', 's'], ['desc', 'Гүйлгээний утга', 's'], ['dt', 'Дебет данс', 's'], ['kt', 'Кредит данс', 's'], ['amt', 'Дүн (₮)', 'n'], ['cp', 'Харилцагч', 's'], ['cf', 'МГТ код', 's'], ['grp', 'Баримтын ID', 's'], ['created', 'Бүртгэсэн', 's'], ['user', 'Хэрэглэгч', 's']] },
  audit: { sheet: 'Аудит', cols: [['time', 'Огноо, цаг', 's'], ['user', 'Хэрэглэгч', 's'], ['action', 'Үйлдэл', 's'], ['detail', 'Дэлгэрэнгүй', 's']] }
};

var DEFAULT_INFO = { name: '', reg: '', form: 'ХХК', activity: '', address: '', phone: '', email: '', director: '', accountant: '', taxOffice: '', vatPayer: 'Тийм',
  currency: 'Төгрөг (₮)', stateReg: '', founded: '', bank: '', standard: 'НББОУС (IFRS)', start: '', end: '', reportDate: '', lockDate: '',
  deadlines: { vat: 10, pit: 10, ssi: 10, citQ: 20, annual: '02-10', half: '07-20' } };

var KV_KEYS = ['info', 'tax', 'prior', 'requiredCpAccounts', 'lines', 'initialized', 'bankRules', 'bankPresets'];

function makeApi(store, SEED, Engine) {
  'use strict';
  var R = Engine.round;
  function now() { var d = new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function audit(action, detail) {
    try { store.append('audit', [{ time: now(), user: store.user(), action: action, detail: String(detail || '').slice(0, 500) }]); } catch (e) { }
  }
  function fail(msg) { throw new Error(msg); }

  function loadAll() {
    var info = store.getKV('info') || clone(DEFAULT_INFO);
    if (!info.deadlines) info.deadlines = clone(DEFAULT_INFO.deadlines);
    return {
      info: info,
      tax: store.getKV('tax') || { option: '10%' },
      prior: store.getKV('prior') || { is: {}, cf: {}, eq: {} },
      requiredCpAccounts: store.getKV('requiredCpAccounts') || SEED.defaults.requiredCpAccounts,
      lines: store.getKV('lines') || SEED.defaults.lines,
      accounts: store.get('accounts'),
      cfCodes: store.get('cfCodes'),
      cpTypes: store.get('cpTypes'),
      docTypes: store.get('docTypes'),
      templates: store.get('templates'),
      counterparties: store.get('counterparties'),
      opening: store.get('opening'),
      cpOpening: store.get('cpOpening'),
      journal: store.get('journal'),
      bankRules: store.getKV('bankRules') || [],
      bankPresets: store.getKV('bankPresets') || {},
      user: store.user(),
      initialized: !!store.getKV('initialized')
    };
  }

  function seedDefaults(withDemo) {
    var D = SEED.defaults;
    store.set('accounts', clone(D.accounts));
    store.set('cfCodes', clone(D.cfCodes));
    store.set('cpTypes', clone(D.cpTypes));
    store.set('docTypes', D.docTypes.map(function (d) { return { prefix: d.prefix, name: d.name, digits: d.digits, last: 0 }; }));
    store.set('templates', D.templates.map(function (t, i) { var o = clone(t); o.id = 'T' + (i + 1); return o; }));
    store.setKV('lines', D.lines);
    store.setKV('requiredCpAccounts', D.requiredCpAccounts);
    if (withDemo) loadDemoData(); else {
      store.setKV('info', clone(DEFAULT_INFO));
      store.set('counterparties', []); store.set('opening', []); store.set('cpOpening', []); store.set('journal', []);
      store.setKV('prior', { is: {}, cf: {}, eq: {} }); store.setKV('tax', { option: '10%' });
    }
    store.setKV('initialized', true);
  }

  function loadDemoData() {
    var X = SEED.demo;
    var info = clone(DEFAULT_INFO); for (var k in X.info) info[k] = X.info[k];
    store.setKV('info', info);
    store.set('counterparties', clone(X.counterparties));
    store.set('opening', clone(X.opening));
    store.set('cpOpening', clone(X.cpOpening));
    store.setKV('prior', clone(X.prior));
    store.setKV('tax', { option: '10%' });
    // Демо журналыг шинэ дугаарлалтаар (КО/КЗ/БО/БЗ/ЖБ)
    var groups = {}, order = [];
    X.journal.forEach(function (j) { var key = j.date + '|' + j.doc; if (!groups[key]) { groups[key] = []; order.push(key); } groups[key].push(j); });
    var docs = store.get('docTypes'); docs.forEach(function (d) { d.last = 0; });
    var data = { accounts: store.get('accounts') };
    var out = [];
    order.forEach(function (key) {
      var lines = groups[key];
      var pref = Engine.docPrefix(data, lines[0].dt, lines[0].kt);
      for (var i = 0; i < lines.length && pref === 'ЖБ'; i++) { var p = Engine.docPrefix(data, lines[i].dt, lines[i].kt); if (p !== 'ЖБ') pref = p; }
      var dt = docs.filter(function (d) { return d.prefix === pref; })[0];
      dt.last++;
      var doc = pref + '-' + ('0000' + dt.last).slice(-(dt.digits || 4));
      var grp = uid();
      lines.forEach(function (j) { out.push({ id: uid(), date: j.date, doc: doc, desc: j.desc, dt: j.dt, kt: j.kt, amt: j.amt, cp: j.cp, cf: j.cf || '', grp: grp, created: now(), user: 'demo' }); });
    });
    store.set('docTypes', docs);
    store.set('journal', out);
  }

  // ---------- Баримтын дугаар ----------
  function nextDoc(prefix) {
    var docs = store.get('docTypes');
    var d = docs.filter(function (x) { return x.prefix === prefix; })[0];
    if (!d) { d = { prefix: prefix, name: prefix, digits: 4, last: 0 }; docs.push(d); }
    // Журналд байгаа хамгийн их дугаараас доош орохгүй
    var max = +d.last || 0;
    store.get('journal').forEach(function (j) {
      var m = String(j.doc || '').match(/^(.+)-(\d+)$/);
      if (m && m[1] === prefix) max = Math.max(max, +m[2]);
    });
    d.last = max + 1;
    store.set('docTypes', docs);
    return prefix + '-' + ('000000' + d.last).slice(-(+d.digits || 4));
  }

  // ---------- Журналын баримт хадгалах ----------
  function validateLines(lines, info, accounts) {
    var acc = {}; accounts.forEach(function (a) { acc[String(a.code)] = a; });
    if (!lines || !lines.length) fail('Баримтад дор хаяж нэг мөр байх ёстой');
    lines.forEach(function (l, i) {
      var n = 'Мөр ' + (i + 1) + ': ';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(l.date || ''))) fail(n + 'огноо буруу');
      if (info.lockDate && l.date <= info.lockDate) fail(n + 'огноо ' + l.date + ' нь хаасан огноо (' + info.lockDate + ')-оос өмнө байна. Хаагдсан үеийг засахгүй — залруулах бичилт хийнэ.');
      if (!acc[String(l.dt)]) fail(n + 'Дебет данс олдсонгүй (' + (l.dt || 'хоосон') + ')');
      if (!acc[String(l.kt)]) fail(n + 'Кредит данс олдсонгүй (' + (l.kt || 'хоосон') + ')');
      if (String(l.dt) === String(l.kt)) fail(n + 'Дебет, кредит ижил данс байна');
      if (!(+l.amt > 0)) fail(n + 'дүн 0-ээс их байх ёстой');
      if (!String(l.desc || '').trim()) fail(n + 'гүйлгээний утга хоосон');
    });
  }

  function saveEntry(p) {
    var info = store.getKV('info') || {};
    var accounts = store.get('accounts');
    var lines = (p.lines || []).map(function (l) {
      return { date: String(l.date || p.date || ''), desc: String(l.desc || '').trim(), dt: String(l.dt || '').trim(), kt: String(l.kt || '').trim(), amt: R(l.amt), cp: String(l.cp || ''), cf: String(l.cf || '') };
    });
    validateLines(lines, info, accounts);
    var journal = store.get('journal');
    var grp = p.grp || uid();
    var old = journal.filter(function (j) { return j.grp === grp; });
    if (old.length && info.lockDate && old.some(function (j) { return j.date <= info.lockDate; })) fail('Хаагдсан үеийн баримтыг засах боломжгүй');
    var doc = String(p.doc || '').trim() || (old[0] && old[0].doc) || '';
    if (!doc) {
      var data = { accounts: accounts }, pref = 'ЖБ';
      for (var i = 0; i < lines.length; i++) { var pp = Engine.docPrefix(data, lines[i].dt, lines[i].kt); if (pp !== 'ЖБ') { pref = pp; break; } }
      doc = nextDoc(pref);
      if (store.claim) store.claim(grp, doc);
      journal = store.get('journal');
    }
    var user = store.user(), t = now(), creator = old[0] ? (old[0].user || '') : user, created0 = old[0] ? old[0].created : t;
    var rows = lines.map(function (l, i) {
      var prev = old[i];
      var r = { id: prev ? prev.id : uid(), date: l.date, doc: doc, desc: l.desc, dt: l.dt, kt: l.kt, amt: l.amt, cp: l.cp, cf: l.cf, grp: grp, created: prev ? prev.created : created0, user: prev ? (prev.user || creator) : creator };
      if (old.length) { r.edited = t; r.editedBy = user; }
      return r;
    });
    if (old.length) {
      // Байрыг нь хадгалж солих
      var first = -1, rest = [];
      journal.forEach(function (j, i) { if (j.grp === grp) { if (first < 0) first = rest.length; } else rest.push(j); });
      journal = rest.slice(0, first).concat(rows).concat(rest.slice(first));
      store.set('journal', journal);
      audit('Баримт засав', doc + ' · ' + rows.length + ' мөр · ' + R(rows.reduce(function (s, r) { return s + r.amt; }, 0)));
    } else {
      store.append('journal', rows);
      audit('Баримт нэмэв', doc + ' · ' + rows.length + ' мөр');
    }
    return { grp: grp, doc: doc, rows: rows };
  }

  /** Банкны хуулга / кассын бүртгэлийн импорт: нэг мөр (эсвэл НӨАТ-тай 2 мөр) = нэг баримт, нэг удаа бичнэ */
  function importBank(p) {
    var info = store.getKV('info') || {};
    var accounts = store.get('accounts');
    var groups = (p.groups || []).filter(function (g) { return g.lines && g.lines.length; });
    if (!groups.length) fail('Импортлох мөр алга');
    if (groups.length > 3000) fail('Нэг удаад 3000-аас ихгүй мөр импортлоно');
    var flat = [];
    groups.forEach(function (g) { g.lines.forEach(function (l) { flat.push({ date: String(l.date), desc: String(l.desc || '').trim() || 'Банкны гүйлгээ', dt: String(l.dt), kt: String(l.kt), amt: R(l.amt), cp: String(l.cp || ''), cf: String(l.cf || '') }); }); });
    validateLines(flat, info, accounts);
    var docs = store.get('docTypes'), journal = store.get('journal'), last = {};
    docs.forEach(function (d) { last[d.prefix] = +d.last || 0; });
    journal.forEach(function (j) { var m = String(j.doc || '').match(/^(.+)-(\d+)$/); if (m) last[m[1]] = Math.max(last[m[1]] || 0, +m[2]); });
    var data = { accounts: accounts }, user = store.user(), t = now(), out = [], k = 0;
    groups.forEach(function (g) {
      var lines = flat.slice(k, k + g.lines.length); k += g.lines.length;
      var pref = 'ЖБ';
      for (var i = 0; i < lines.length; i++) { var pp = Engine.docPrefix(data, lines[i].dt, lines[i].kt); if (pp !== 'ЖБ') { pref = pp; break; } }
      last[pref] = (last[pref] || 0) + 1;
      var dd = docs.filter(function (x) { return x.prefix === pref; })[0];
      if (!dd) { dd = { prefix: pref, name: pref, digits: 4, last: 0 }; docs.push(dd); }
      var doc = pref + '-' + ('000000' + last[pref]).slice(-(+dd.digits || 4));
      var grp = uid();
      if (store.claim) store.claim(grp, doc);
      lines.forEach(function (l) { out.push({ id: uid(), date: l.date, doc: doc, desc: l.desc, dt: l.dt, kt: l.kt, amt: l.amt, cp: l.cp, cf: l.cf, grp: grp, created: t, user: user }); });
    });
    docs.forEach(function (d) { if (last[d.prefix] !== undefined) d.last = last[d.prefix]; });
    store.set('docTypes', docs);
    store.append('journal', out);
    if (p.presetSig && p.preset) { var ps = store.getKV('bankPresets') || {}; ps[p.presetSig] = p.preset; store.setKV('bankPresets', ps); }
    audit('Банк/касс импорт', (p.source || '') + ' · ' + groups.length + ' баримт, ' + out.length + ' мөр');
    return { count: groups.length, rows: out, docTypes: docs, bankPresets: store.getKV('bankPresets') || {} };
  }

  function deleteEntry(p) {
    var info = store.getKV('info') || {};
    var journal = store.get('journal');
    var del = journal.filter(function (j) { return j.grp === p.grp; });
    if (!del.length) fail('Баримт олдсонгүй');
    if (info.lockDate && del.some(function (j) { return j.date <= info.lockDate; })) fail('Хаагдсан үеийн баримтыг устгах боломжгүй');
    store.set('journal', journal.filter(function (j) { return j.grp !== p.grp; }));
    audit('Баримт устгав', del[0].doc + ' · ' + del.length + ' мөр');
    return { grp: p.grp };
  }

  function importJournal(p) {
    // Excel-ээс хуулсан мөрүүд: баримт бүрийг (огноо+баримт№) нэг бүлэг болгоно
    var info = store.getKV('info') || {};
    var accounts = store.get('accounts');
    var lines = (p.rows || []).map(function (l) { return { date: l.date, doc: l.doc || '', desc: l.desc, dt: String(l.dt), kt: String(l.kt), amt: R(l.amt), cp: String(l.cp || ''), cf: String(l.cf || '') }; });
    validateLines(lines, info, accounts);
    var groups = {}, order = [];
    lines.forEach(function (l, i) { var key = l.doc ? l.date + '|' + l.doc : 'row' + i; if (!groups[key]) { groups[key] = []; order.push(key); } groups[key].push(l); });
    var n = 0;
    order.forEach(function (k) { var g = groups[k]; saveEntry({ doc: g[0].doc, lines: g }); n += g.length; });
    audit('Журнал импорт', n + ' мөр');
    return { count: n, journal: store.get('journal') };
  }

  // ---------- Лавлах, тохиргоо ----------
  function saveList(table, list, label) {
    store.set(table, list);
    audit(label || ('Хадгалав: ' + table), list.length + ' мөр');
    return store.get(table);
  }
  function saveAccounts(p) {
    var seen = {};
    (p.list || []).forEach(function (a, i) {
      a.code = String(a.code || '').trim();
      if (!/^\d{3,8}$/.test(a.code)) fail('Мөр ' + (i + 1) + ': дансны код буруу (' + a.code + ')');
      if (seen[a.code]) fail('Давхардсан код: ' + a.code); seen[a.code] = 1;
      if (!a.name) fail('Дансны нэр хоосон: ' + a.code);
      if (['Хөрөнгө', 'Өр төлбөр', 'Эздийн өмч', 'Орлого', 'Зардал'].indexOf(a.type) < 0) fail(a.code + ': төрөл буруу');
    });
    // Журналд ашиглагдаж буй дансыг устгахгүй
    var used = {}; store.get('journal').forEach(function (j) { used[j.dt] = 1; used[j.kt] = 1; });
    store.get('opening').forEach(function (o) { if (+o.dt || +o.kt) used[o.code] = 1; });
    Object.keys(used).forEach(function (c) { if (!seen[c]) fail('Данс ' + c + ' журнал/эхний үлдэгдэлд ашиглагдаж байгаа тул устгах боломжгүй'); });
    p.list.sort(function (a, b) { return a.code.localeCompare(b.code); });
    return saveList('accounts', p.list, 'Дансны төлөвлөгөө хадгалав');
  }
  function saveCounterparty(p) {
    var c = p.cp; if (!String(c.name || '').trim()) fail('Харилцагчийн нэр хоосон');
    if (c.reg && !/^[А-ЯӨҮЁа-яөүё]{2}\d{8}$|^\d{7}$/.test(String(c.reg).trim())) fail('Регистр буруу: байгууллага 7 оронтой тоо, иргэн 2 үсэг + 8 тоо');
    var list = store.get('counterparties');
    if (!c.code) {
      var max = 999999; list.forEach(function (x) { max = Math.max(max, +x.code || 0); });
      c.code = String(max + 1);
      if (store.claimCp) store.claimCp(c.code);
      list.push(c);
    } else {
      var f = false; list = list.map(function (x) { if (String(x.code) === String(c.code)) { f = true; return c; } return x; });
      if (!f) list.push(c);
    }
    if (!c.status) c.status = 'Идэвхтэй';
    store.set('counterparties', list);
    audit('Харилцагч хадгалав', c.code + ' ' + c.name);
    return { cp: c, list: list };
  }
  function deleteCounterparty(p) {
    var used = store.get('journal').some(function (j) { return String(j.cp) === String(p.code); }) || store.get('cpOpening').some(function (o) { return String(o.cp) === String(p.code) && +o.amount; });
    if (used) fail('Энэ харилцагч журнал/эхний үлдэгдэлд ашиглагдсан тул устгах боломжгүй. Төлөвийг «Идэвхгүй» болгоно уу.');
    var list = store.get('counterparties').filter(function (x) { return String(x.code) !== String(p.code); });
    store.set('counterparties', list);
    audit('Харилцагч устгав', p.code);
    return { list: list };
  }
  function saveOpening(p) {
    var list = (p.list || []).filter(function (o) { return +o.dt || +o.kt; }).map(function (o) { return { code: String(o.code), dt: R(o.dt), kt: R(o.kt) }; });
    store.set('opening', list);
    if (p.cpOpening) store.set('cpOpening', p.cpOpening.filter(function (o) { return +o.amount; }).map(function (o) { return { cp: String(o.cp), amount: R(o.amount) }; }));
    audit('Эхний үлдэгдэл хадгалав', list.length + ' данс');
    return { opening: store.get('opening'), cpOpening: store.get('cpOpening') };
  }

  function yearClose(p) {
    var data = loadAll();
    var y = Engine.yearClose(data);
    if (!y.ok && !p.force) fail('Хяналтын шалгалтад ' + y.summary.errors + ' алдаа байна. Эхлээд засна уу.');
    var backup = store.backup ? store.backup('Нөөц ' + (data.info.name || '') + ' ' + (data.info.end || '').slice(0, 4) + ' (он хаахаас өмнө)') : '';
    var year = (data.info.end || '').slice(0, 4);
    if (store.archive) store.archive('journal', 'Журнал_' + year);
    store.set('journal', []);
    store.set('opening', y.opening);
    store.set('cpOpening', y.cpOpening);
    store.setKV('prior', y.prior);
    var info = data.info; for (var k in y.info) info[k] = y.info[k];
    store.setKV('info', info);
    var docs = store.get('docTypes'); docs.forEach(function (d) { d.last = 0; }); store.set('docTypes', docs);
    audit('Он хаав', year + ' → ' + info.start.slice(0, 4));
    return { backup: backup, data: loadAll() };
  }

  var H = {
    load: function () { return loadAll(); },
    setup: function (p) { seedDefaults(!!p.demo); audit(p.demo ? 'Демо өгөгдөл ачаалав' : 'Шинэ (хоосон) эхлэв', ''); return loadAll(); },
    saveInfo: function (p) {
      var i = p.info;
      if (i.reg && !/^\d{7}$/.test(String(i.reg))) fail('Регистрийн дугаар 7 оронтой тоо байна');
      if (i.start && i.end && i.end < i.start) fail('Дуусах огноо эхлэхээс өмнө байна');
      store.setKV('info', i); audit('Ерөнхий мэдээлэл хадгалав', i.name); return { info: i };
    },
    saveTax: function (p) { store.setKV('tax', p.tax); audit('ААНОАТ тохиргоо', p.tax.option); return { tax: p.tax }; },
    savePrior: function (p) { store.setKV('prior', p.prior); audit('Өмнөх үеийн дүн хадгалав', ''); return { prior: p.prior }; },
    saveEntry: saveEntry,
    deleteEntry: deleteEntry,
    importJournal: importJournal,
    importBank: importBank,
    saveBankRules: function (p) { var l = (p.list || []).filter(function (r) { return String(r.kw || '').trim() && r.acc; }); store.setKV('bankRules', l); audit('Импортын дүрэм хадгалав', l.length + ' дүрэм'); return { list: l }; },
    saveAccounts: saveAccounts,
    resetAccounts: function () { return saveList('accounts', clone(SEED.defaults.accounts), 'Дансны төлөвлөгөөг анхдагч болгов'); },
    saveTemplates: function (p) { (p.list || []).forEach(function (t) { if (!t.id) t.id = 'T' + uid(); }); return saveList('templates', p.list, 'Загвар хадгалав'); },
    resetTemplates: function () { return saveList('templates', SEED.defaults.templates.map(function (t, i) { var o = clone(t); o.id = 'T' + (i + 1); return o; }), 'Загварыг анхдагч болгов'); },
    saveCpTypes: function (p) { return saveList('cpTypes', p.list, 'Харилцагчийн төрөл хадгалав'); },
    resetCpTypes: function () { return saveList('cpTypes', clone(SEED.defaults.cpTypes), 'Харилцагчийн төрлийг анхдагч болгов'); },
    saveDocTypes: function (p) { return saveList('docTypes', p.list, 'Баримтын төрөл хадгалав'); },
    saveRequiredCp: function (p) { store.setKV('requiredCpAccounts', p.list); return { list: p.list }; },
    saveCounterparty: saveCounterparty,
    deleteCounterparty: deleteCounterparty,
    saveOpening: saveOpening,
    clearOpening: function () { store.set('opening', []); store.set('cpOpening', []); audit('Эхний үлдэгдэл цэвэрлэв', ''); return { opening: [], cpOpening: [] }; },
    clearJournal: function () { var n = store.get('journal').length; if (store.archive) store.archive('journal', 'Журнал_устгасан_' + now().replace(/[: ]/g, '')); store.set('journal', []); audit('Журнал бүгдийг устгав', n + ' мөр (архивт хуулсан)'); return { journal: [] }; },
    clearAll: function () { if (store.backup) store.backup('Нөөц — бүгдийг арилгахаас өмнө ' + now()); seedDefaults(false); audit('Бүх өгөгдлийг арилгав', ''); return loadAll(); },
    yearClose: yearClose,
    backup: function () { if (!store.backup) fail('Энэ орчинд нөөц хуулбар хийх боломжгүй'); var url = store.backup('Нөөц ' + now()); audit('Нөөц хуулбар', url); return { url: url }; },
    exportTable: function (p) { if (!store.exportTable) fail('Энэ орчинд Sheet рүү гаргах боломжгүй — CSV татна уу'); return { url: store.exportTable(p.name, p.rows) }; },
    audit: function () { var a = store.get('audit'); return { rows: a.slice(-300).reverse() }; },
    team: function () { return { dataUrl: store.dataUrl ? store.dataUrl() : '', editors: store.editors ? store.editors() : [], appUrl: store.appUrl ? store.appUrl() : '' }; },
    addEditor: function (p) {
      var e = String(p.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) fail('Имэйл хаяг буруу');
      if (!store.addEditor) fail('Энэ орчинд боломжгүй');
      store.addEditor(e); audit('Хамтран ажиллагч нэмэв', e);
      return { editors: store.editors() };
    },
    removeEditor: function (p) { if (!store.removeEditor) fail('Энэ орчинд боломжгүй'); store.removeEditor(String(p.email)); audit('Хамтран ажиллагч хасав', p.email); return { editors: store.editors() }; },
    exportAll: function () {
      var dump = { app: 'sankhuu', version: 3, exported: now(), tables: {}, kv: {} };
      Object.keys(SCHEMA).forEach(function (t) { if (t !== 'audit') dump.tables[t] = store.get(t); });
      KV_KEYS.forEach(function (k) { dump.kv[k] = store.getKV(k); });
      return dump;
    },
    importAll: function (p) {
      var d = p.dump || {};
      if (d.app !== 'sankhuu' || !d.tables || !d.kv) fail('Энэ файл энэ программын нөөц биш байна');
      Object.keys(SCHEMA).forEach(function (t) { if (t !== 'audit' && d.tables[t]) store.set(t, d.tables[t]); });
      KV_KEYS.forEach(function (k) { if (d.kv[k] !== undefined && d.kv[k] !== null) store.setKV(k, d.kv[k]); });
      store.setKV('initialized', true);
      audit('Нөөцөөс сэргээв', (d.exported || '') + ' · ' + ((d.tables.journal || []).length) + ' мөр');
      return loadAll();
    }
  };

  return {
    handle: function (action, payload) {
      var h = H[action]; if (!h) fail('Үл мэдэгдэх үйлдэл: ' + action);
      var readOnly = action === 'load' || action === 'audit' || action === 'team';
      return readOnly ? h(payload || {}) : store.lock(function () { return h(payload || {}); });
    },
    SCHEMA: SCHEMA
  };
}
if (typeof module !== 'undefined') module.exports = { makeApi: makeApi, SCHEMA: SCHEMA, DEFAULT_INFO: DEFAULT_INFO };
