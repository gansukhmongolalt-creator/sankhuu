// Ажиллуулах: node tests/engine.test.js
// Нягтлан бодох тооцооны шинж чанарын тест: санамсаргүй журнал дээр тайлангууд уялдаж байгаа эсэх
const fs = require('fs'), path = require('path'), vm = require('vm');
const J = f => path.join(__dirname, '..', 'js', f);
const E = require(J('engine.js'));
const ctx = {}; vm.createContext(ctx); ['seed-1.js', 'seed-2.js', 'seed-3.js'].forEach(f => vm.runInContext(fs.readFileSync(J(f), 'utf8'), ctx));
const SEED = JSON.parse(vm.runInContext('JSON.stringify(SEED)', ctx));
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = a => a[Math.floor(rnd() * a.length)];
const base = JSON.parse(JSON.stringify(SEED.defaults));
const accs = base.accounts.filter(a => a.code && !/57010/.test(a.code)).map(a => a.code);
const cps = (SEED.demo.counterparties || []).map(c => c.code);
const SKIP = /ААНОАТ: журнал|Харилцагч сонгоогүй|Харилцагчийн эхний|Тайлант үеэс гадуур|Хасах үлдэгдэлтэй|Журналын давхар|СБТ\/ОДТ мөргүй/;
let fails = {}, runs = 300;
for (let t = 0; t < runs; t++) {
  const d = JSON.parse(JSON.stringify(base));
  d.info = Object.assign({}, SEED.demo.info, { lockDate: '' });
  d.counterparties = SEED.demo.counterparties;
  // санамсаргүй эхний үлдэгдэл (тэнцсэн)
  const op = {}; let bal = 0;
  const bsAccs = base.accounts.filter(a => a.bs && !a.is).map(a => a.code);
  for (let i = 0; i < 6; i++) { const a = pick(bsAccs), v = Math.round(rnd() * 5e6); op[a] = (op[a] || 0) + v; bal += v; }
  const eqAcc = accs.find(c => /^53/.test(c)) || '53010';
  d.opening = Object.keys(op).map(c => ({ code: c, dt: op[c], kt: 0 })).concat([{ code: eqAcc, dt: 0, kt: bal }]);
  d.journal = [];
  const n = 5 + Math.floor(rnd() * 60);
  for (let i = 0; i < n; i++) {
    const m = 1 + Math.floor(rnd() * 12), day = 1 + Math.floor(rnd() * 27);
    const date = '2026-' + String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    let dt = pick(accs), kt = pick(accs); if (dt === kt) continue;
    d.journal.push({ id: 'j' + i, grp: 'g' + i, date, doc: 'ЖБ-' + i, desc: 'r', dt, kt, amt: Math.round(rnd() * 3e6) + 1, cp: rnd() < 0.5 ? pick(cps) : '', cf: '' });
  }
  let r;
  try { r = E.compute(d); } catch (e) { fails['EXCEPTION ' + e.message] = (fails['EXCEPTION ' + e.message] || 0) + 1; continue; }
  r.checks.filter(c => !c.ok && c.kind === 'check' && !SKIP.test(c.name)).forEach(c => { fails[c.name] = (fails[c.name] || 0) + 1; if (fails[c.name] === 1) console.log('first fail', t, c.name, c.a, c.b, c.diff, c.hint || ''); });
  // нэмэлт шалгалт: ОДТ цэвэр ашиг = ӨӨТ-ийн ашгийн мөр, мөнгөн хөрөнгө ≥?
  const tbD = Object.values(r.tb.byCode).reduce((s, a) => s + (+a.cdt || 0), 0), tbK = Object.values(r.tb.byCode).reduce((s, a) => s + (+a.ckt || 0), 0);
  if (Math.abs(tbD - tbK) > 0.5) { fails['TB close Dt≠Kt'] = (fails['TB close Dt≠Kt'] || 0) + 1; }
  // Он хаах → дараагийн оны эхний үлдэгдэл = энэ оны эцсийн
  try {
    const y = E.yearClose(d);
    const d2 = Object.assign({}, d, y.data || y);
    const r2 = E.compute(d2);
    const k1 = r.bs.close, k2 = r2.bs.open;
    ['1.3', '2.4', '1.1.1', '2.3.9'].forEach(k => { if (Math.abs((k1[k] || 0) - (k2[k] || 0)) > 0.5) { const nm = 'Он хаасны дараа эхний ' + k + ' ≠ өмнөх эцсийн'; fails[nm] = (fails[nm] || 0) + 1; if (fails[nm] === 1) console.log('first', nm, k1[k], k2[k]); } });
    r2.checks.filter(c => !c.ok && c.kind === 'check' && !SKIP.test(c.name)).forEach(c => { const nm = 'Он хаасны дараа: ' + c.name; fails[nm] = (fails[nm] || 0) + 1; if (fails[nm] === 1) console.log('first', nm, c.a, c.b, c.hint || ''); });
  } catch (e) { fails['yearClose EXC ' + e.message] = (fails['yearClose EXC ' + e.message] || 0) + 1; }
}
console.log('runs', runs, 'failures', JSON.stringify(fails, null, 1));
// Эхний үлдэгдэлд орлогын данс → тусгай хяналт улаан гарах ёстой
const d0 = JSON.parse(JSON.stringify(Object.assign({}, SEED.defaults, SEED.demo)));
{ const rd = E.compute(d0); if (rd.summary.errors) fails['demo has errors'] = 1; if (rd.checks.some(c => !c.ok && c.kind === 'warn')) fails['demo has warnings: ' + rd.checks.filter(c => !c.ok && c.kind === 'warn').map(c => c.name).join(', ')] = 1; }
d0.opening.push({ code: '11010', dt: 5, kt: 0 }, { code: '61010', dt: 0, kt: 5 });
if (!E.compute(d0).checks.some(c => /орлого\/зардлын данс/.test(c.name) && !c.ok)) fails['P&L opening not flagged'] = 1;
if (Object.keys(fails).length) { console.error('FAIL'); process.exit(1); } else console.log('ALL OK');
