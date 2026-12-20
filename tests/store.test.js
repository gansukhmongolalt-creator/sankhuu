// DbStore: хоёр хэрэглэгч нэгэн зэрэг ажиллах нөхцөлийн тест (Node, гадны сангүй)
// Ажиллуулах: node tests/store.test.js
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const J = f => path.join(__dirname, '..', 'js', f);
const DbStore = require(J('dbstore.js'));
const Engine = require(J('engine.js'));
const { makeApi } = require(J('api.js'));
// seed-1..3.js нь хөтчийн скрипт тул vm-ээр ачаална
const ctx = {}; vm.createContext(ctx);
['seed-1.js', 'seed-2.js', 'seed-3.js'].forEach(f => vm.runInContext(fs.readFileSync(J(f), 'utf8'), ctx));
const SEED = JSON.parse(vm.runInContext('JSON.stringify(SEED)', ctx));

function Server() {
  const docs = {}; const subs = []; let counters = {}; const audit = [];
  const notify = () => setTimeout(() => subs.forEach(f => f()), 3);
  function adapter(delay) {
    delay = delay || 0;
    const wait = () => new Promise(r => setTimeout(r, delay));
    return {
      doc: p => ({ set: (v, top) => wait().then(() => { docs[p] = JSON.parse(JSON.stringify(Object.assign({}, v, top || {}))); notify(); }), delete: () => wait().then(() => { delete docs[p]; notify(); }) }),
      commit: list => wait().then(() => { list.forEach(op => { if (op.del) delete docs[op.path]; else docs[op.path] = JSON.parse(JSON.stringify(Object.assign({}, op.data, op.top || {}))); }); notify(); }),
      reserve: (key, count, minStart) => wait().then(() => { const cur = counters[key] || 0, first = Math.max(cur + 1, minStart); counters[key] = first + count - 1; return first; }),
      addAudit: a => wait().then(() => { audit.push(a); }),
      queryAudit: n => Promise.resolve(audit.slice().reverse().slice(0, n)),
      collection: c => ({ onSnapshot: (next) => {
        let prev = {};
        const f = () => { const now = {}, ch = [];
          Object.keys(docs).filter(p => p.split('/')[0] === c).forEach(p => { const j = JSON.stringify(docs[p]); now[p] = j;
            if (prev[p] === undefined) ch.push({ type: 'added', doc: { id: p.slice(c.length + 1), metadata: {}, data: () => JSON.parse(j) } });
            else if (prev[p] !== j) ch.push({ type: 'modified', doc: { id: p.slice(c.length + 1), metadata: {}, data: () => JSON.parse(j) } }); });
          Object.keys(prev).forEach(p => { if (now[p] === undefined) ch.push({ type: 'removed', doc: { id: p.slice(c.length + 1), metadata: {} } }); });
          prev = now; next({ metadata: { fromCache: false }, docChanges: () => ch }); };
        subs.push(f); setTimeout(f, 1); return () => {}; } })
    };
  }
  return { docs, adapter, audit, counters: () => counters, hold: () => { const saved = subs.splice(0); return () => { saved.forEach(f => subs.push(f)); subs.forEach(f => f()); }; } };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function client(srv, who) { const S = DbStore(srv.adapter(2), who); await S.ready; return { S, api: makeApi(S, SEED, Engine) }; }
async function act(c, a, p) { const r = c.api.handle(a, p); const note = await c.S.flush(); return { r, note }; }

(async () => {
  const srv = Server();
  const A = await client(srv, 'a@gmail.com');
  await act(A, 'setup', { demo: true });
  await sleep(15); const keys = Object.keys(srv.docs);
  assert(keys.some(k => k.startsWith('rows/accounts~')), 'мөр тус бүрээр');
  assert(!keys.some(k => k.startsWith('tables/')), 'хуучин tables алга');
  assert(keys.filter(k => k.startsWith('journal/')).every(k => srv.docs[k].minDate), 'minDate бүгдэд');
  console.log('1 setup docs:', keys.length, 'rows:', keys.filter(k => k.startsWith('rows/')).length, 'audit:', srv.audit.length, srv.audit[0].user);

  const B = await client(srv, 'b@gmail.com');
  assert.strictEqual(B.api.handle('load').journal.length, A.api.handle('load').journal.length);

  // 2) Хоёулаа нэгэн зэрэг өөр өөр харилцагч засна (хоёр дахь нь хуучин кэштэй)
  const release = srv.hold();
  const cps = A.api.handle('load').counterparties;
  const c1 = Object.assign({}, cps[0], { note: 'A зассан' }), c2 = Object.assign({}, cps[1], { note: 'B зассан' });
  await act(A, 'saveCounterparty', { cp: c1 });
  await act(B, 'saveCounterparty', { cp: c2 });
  release(); await sleep(30);
  const fin = A.api.handle('load').counterparties;
  assert.strictEqual(fin.find(x => x.code === c1.code).note, 'A зассан');
  assert.strictEqual(fin.find(x => x.code === c2.code).note, 'B зассан');
  console.log('2 зэрэг засвар: хоёулаа хадгалагдсан ✓');

  // 3) Хоёулаа нэгэн зэрэг ШИНЭ харилцагч нэмнэ (ижил код авна) → нэг нь дараагийн код
  const rel2 = srv.hold();
  const r1 = await act(A, 'saveCounterparty', { cp: { name: 'А ХХК', type: cps[0].type } });
  const r2 = await act(B, 'saveCounterparty', { cp: { name: 'Б ХХК', type: cps[0].type } });
  rel2(); await sleep(30);
  const names = A.api.handle('load').counterparties.filter(x => /^[АБ] ХХК$/.test(x.name));
  assert.strictEqual(names.length, 2, 'хоёр шинэ харилцагч хоёулаа үлдсэн');
  assert.notStrictEqual(names[0].code, names[1].code);
  console.log('3 шинэ харилцагч код давхцал:', names.map(x => x.code + ' ' + x.name).join(', '), '| renamed:', JSON.stringify(r2.note.cpRenamed));

  // 4) Баримтын дугаар: хоёулаа нэгэн зэрэг кассын орлого → өөр дугаар
  const rel3 = srv.hold();
  const line = { date: A.api.handle('load').info.start, desc: 'Тест', dt: '1010', kt: '5010', amt: 1000 };
  const accs = A.api.handle('load').accounts.map(a => a.code);
  const dt = accs.find(c => c.startsWith('101')) || accs[0], kt = accs.find(c => c.startsWith('51')) || accs[1];
  line.dt = dt; line.kt = kt;
  const e1 = await act(A, 'saveEntry', { lines: [line] });
  const e2 = await act(B, 'saveEntry', { lines: [line] });
  rel3(); await sleep(30);
  console.log('4 дугаар: A =', e1.r.doc, '| B local =', e2.r.doc, '→ сервер', e2.note.renumbered[e2.r.grp] || '(өөрчлөгдөөгүй)');
  const docsNow = A.api.handle('load').journal.filter(j => j.grp === e1.r.grp || j.grp === e2.r.grp).map(j => j.doc);
  assert.strictEqual(new Set(docsNow).size, 2, 'хоёр өөр дугаар');
  assert.strictEqual(e1.r.rows[0].user, 'a@gmail.com');

  // 5) B хуучин кэштэй үедээ баримт устгахад A-гийн шинэ баримт устахгүй
  const rel4 = srv.hold();
  const e3 = await act(A, 'saveEntry', { lines: [line] });
  await act(B, 'deleteEntry', { grp: e1.r.grp });
  rel4(); await sleep(30);
  const j5 = A.api.handle('load').journal;
  assert(j5.some(j => j.grp === e3.r.grp), 'A-гийн шинэ баримт үлдсэн');
  assert(!j5.some(j => j.grp === e1.r.grp), 'устгасан нь устсан');
  console.log('5 хуучин кэштэй устгал: бусдын шинэ баримт хадгалагдсан ✓');

  // 6) Засварласан хүн, бүртгэсэн хүн
  await sleep(10);
  const ed = await act(B, 'saveEntry', { grp: e3.r.grp, lines: [Object.assign({}, line, { amt: 2000 })] });
  assert.strictEqual(ed.r.rows[0].user, 'a@gmail.com'); assert.strictEqual(ed.r.rows[0].editedBy, 'b@gmail.com');
  console.log('6 бүртгэсэн:', ed.r.rows[0].user, '| зассан:', ed.r.rows[0].editedBy, ed.r.rows[0].edited);

  // 7) Хуучин бүтцээс шилжүүлэх
  const old = Server();
  old.docs['tables/accounts'] = { rows: SEED.defaults.accounts };
  old.docs['tables/audit'] = { rows: [{ time: '2026-01-01 10:00', user: 'uid1', action: 'Хуучин', detail: '' }] };
  old.docs['journal/g1'] = { seq: 1, rows: [{ id: 'x', grp: 'g1', date: '2026-01-05', doc: 'ЖБ-0001', dt: '1010', kt: '3010', amt: 5 }] };
  old.docs['kv/info'] = { v: { name: 'Хуучин', start: '2026-01-01', end: '2026-12-31' } };
  const O = await client(old, 'owner@gmail.com');
  assert(O.S.needsMigration());
  assert.strictEqual(O.api.handle('load').accounts.length, SEED.defaults.accounts.length);
  await O.S.migrate(); await sleep(20);
  const ok = Object.keys(old.docs);
  assert(!ok.some(k => k.startsWith('tables/')), 'tables устсан');
  assert.strictEqual(ok.filter(k => k.startsWith('rows/accounts~')).length, SEED.defaults.accounts.length);
  assert.strictEqual(old.docs['journal/g1'].minDate, '2026-01-05');
  assert.strictEqual(old.audit[0].action, 'Хуучин');
  assert(!O.S.needsMigration());
  console.log('7 шилжүүлэлт: tables → rows', ok.filter(k => k.startsWith('rows/')).length, ', журнал minDate ✓, хуучин аудит ✓');

  // 8) Artifact горим (perRow:false) хуучин бүтцээрээ
  const w = Server(); const W = DbStore(w.adapter(1), 'u', { perRow: false }); await W.ready;
  const WA = makeApi(W, SEED, Engine); WA.handle('setup', { demo: false }); await W.flush();
  assert(Object.keys(w.docs).includes('tables/accounts') && Object.keys(w.docs).includes('tables/audit'));
  console.log('8 artifact горим: tables/* хэвээр ✓');
  console.log('ALL OK');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
