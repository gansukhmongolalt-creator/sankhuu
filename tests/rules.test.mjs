// Firestore аюулгүйн дүрмийн тест — Firebase emulator дээр ажиллана (GitHub Actions)
// Гараар: npx firebase-tools emulators:exec --only firestore --project demo-sankhuu "node --test tests/rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { test, before, after, beforeEach } from 'node:test';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, addDoc, serverTimestamp, writeBatch, arrayUnion, arrayRemove, Timestamp, query, where } from 'firebase/firestore';

const OWNER = { uid: 'uO', email: 'gansukh1114@gmail.com' };
const OWNER2 = { uid: 'uO2', email: 'gansukhmongolalt@gmail.com' };
const EDITOR = { uid: 'uE', email: 'editor@gmail.com' };
const VIEWER = { uid: 'uV', email: 'viewer@gmail.com' };
const STRANGER = { uid: 'uS', email: 'stranger@gmail.com' };
const INVITED = { uid: 'uI', email: 'invited@gmail.com' };
const TRIAL = { uid: 'uT', email: 'trial@gmail.com' };
const EXPIRED = { uid: 'uX', email: 'expired@gmail.com' };
const CONTROL = { uid: 'uC', email: 'control@gmail.com' };
const DAY = 86400000;
const ts = ms => Timestamp.fromMillis(ms);
const LOCK = '2026-03-31';
const O = 'orgs/o1/';
let env;

const db = u => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-sankhuu',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const f = ctx.firestore();
    await setDoc(doc(f, 'orgs/o1'), {
      name: 'Тест ХХК', owner: OWNER.uid, memberUids: [OWNER.uid, EDITOR.uid, VIEWER.uid],
      members: { uO: { email: OWNER.email, role: 'owner' }, uE: { email: EDITOR.email, role: 'editor' }, uV: { email: VIEWER.email, role: 'viewer' } },
      invites: [INVITED.email], inviteRoles: { [INVITED.email]: 'viewer' }, lockDate: LOCK
    });
    await setDoc(doc(f, O + 'journal/locked'), { j: '{}', minDate: '2026-02-01' });
    await setDoc(doc(f, O + 'journal/open'), { j: '{}', minDate: '2026-05-01' });
    await setDoc(doc(f, O + 'kv/info'), { j: '{}', lockDate: LOCK });
    await setDoc(doc(f, O + 'rows/accounts~11010'), { j: '{}' });
    await setDoc(doc(f, O + 'counters/КО_2026'), { n: 5 });
    await setDoc(doc(f, O + 'audit/a1'), { j: '{}', by: OWNER.email });
    await setDoc(doc(f, O + 'tables/cfCodes'), { j: '{}' });
    // SaaS
    await setDoc(doc(f, 'config/public'), { brand: 'X', plans: [] });
    await setDoc(doc(f, 'config/admins'), { control: [CONTROL.email] });
    await setDoc(doc(f, 'subs/uT'), { plan: 'starter', maxOrgs: 2, status: 'ACTIVE', unlimited: false, expiresAt: ts(Date.now() + 30 * DAY) });
    await setDoc(doc(f, 'profiles/uT'), { email: TRIAL.email, name: 'T', phone: '', orgIds: ['t1'] });
    await setDoc(doc(f, 'orgs/t1'), { name: 'T1', owner: 'uT', memberUids: ['uT', 'uE'], members: { uT: { role: 'owner' }, uE: { role: 'editor' } }, invites: [] });
    await setDoc(doc(f, 'subs/uX'), { plan: 'trial', maxOrgs: 5, status: 'ACTIVE', unlimited: false, expiresAt: ts(Date.now() - DAY) });
    await setDoc(doc(f, 'profiles/uX'), { email: EXPIRED.email, orgIds: ['x1'] });
    await setDoc(doc(f, 'orgs/x1'), { name: 'X1', owner: 'uX', memberUids: ['uX', 'uE'], members: { uX: { role: 'owner' }, uE: { role: 'editor' } }, invites: [] });
    await setDoc(doc(f, 'orgs/x1/rows/accounts~1'), { j: '{}' });
    await setDoc(doc(f, 'payments/p1'), { uid: 'uT', email: TRIAL.email, status: 'PENDING', amount: 29900, cycle: 'MONTHLY', plan: 'starter' });
    await setDoc(doc(f, 'notices/all1'), { to: 'all', title: 't', message: 'm', by: 'x' });
    await setDoc(doc(f, 'notices/priv1'), { to: 'uX', title: 't', message: 'm', by: 'x' });
  });
});

const orgOf = u => ({ name: 'X', owner: u.uid, memberUids: [u.uid], members: {}, invites: [] });
test('байгууллага үүсгэх: хуучин эзэмшигч хязгааргүй, эрхгүй хүн үгүй', async () => {
  await assertSucceeds(setDoc(doc(db(OWNER2), 'orgs/new1'), orgOf(OWNER2)));
  await assertFails(setDoc(doc(db(STRANGER), 'orgs/new2'), orgOf(STRANGER)));
  await assertFails(setDoc(doc(anon(), 'orgs/new3'), orgOf({ uid: 'x' })));
});

test('гадны хүн юу ч уншиж чадахгүй', async () => {
  await assertFails(getDoc(doc(db(STRANGER), 'orgs/o1')));
  await assertFails(getDoc(doc(db(STRANGER), O + 'journal/open')));
  await assertFails(getDoc(doc(anon(), O + 'rows/accounts~11010')));
});

test('зөвхөн харах: уншина, бичихгүй', async () => {
  const v = db(VIEWER);
  await assertSucceeds(getDoc(doc(v, O + 'journal/open')));
  await assertFails(setDoc(doc(v, O + 'rows/accounts~11010'), { j: '{"x":1}' }));
  await assertFails(setDoc(doc(v, O + 'journal/new'), { j: '{}', minDate: '2026-06-01' }));
  await assertFails(addDoc(collection(v, O + 'audit'), { j: '{}', by: VIEWER.email, at: serverTimestamp() }));
});

test('засах эрх: нээлттэй үед бичнэ, хаагдсан үед үгүй', async () => {
  const e = db(EDITOR);
  await assertSucceeds(setDoc(doc(e, O + 'rows/accounts~11010'), { j: '{"x":1}' }));
  await assertSucceeds(setDoc(doc(e, O + 'journal/new'), { j: '{}', minDate: '2026-06-01' }));
  await assertFails(setDoc(doc(e, O + 'journal/old'), { j: '{}', minDate: '2026-03-31' }));
  await assertFails(setDoc(doc(e, O + 'journal/nodate'), { j: '{}' }));
  await assertFails(setDoc(doc(e, O + 'journal/locked'), { j: '{"x":1}', minDate: '2026-06-01' }));
  await assertFails(setDoc(doc(e, O + 'journal/open'), { j: '{}', minDate: '2026-01-10' }));
  await assertFails(deleteDoc(doc(e, O + 'journal/locked')));
  await assertSucceeds(deleteDoc(doc(e, O + 'journal/open')));
});

test('эзэмшигч хаагдсан үеийг засна', async () => {
  const o = db(OWNER);
  await assertSucceeds(setDoc(doc(o, O + 'journal/locked'), { j: '{"fix":1}', minDate: '2026-02-01' }));
  await assertSucceeds(deleteDoc(doc(o, O + 'journal/locked')));
});

test('хаасан огноог зөвхөн эзэмшигч өөрчилнө', async () => {
  const e = db(EDITOR);
  await assertSucceeds(setDoc(doc(e, O + 'kv/info'), { j: '{"name":"a"}', lockDate: LOCK }));
  await assertFails(setDoc(doc(e, O + 'kv/info'), { j: '{}', lockDate: '' }));
  await assertFails(deleteDoc(doc(e, O + 'kv/info')));
  await assertFails(updateDoc(doc(e, 'orgs/o1'), { lockDate: '' }));
  await assertSucceeds(setDoc(doc(db(OWNER), O + 'kv/info'), { j: '{}', lockDate: '2026-06-30' }));
  await assertSucceeds(updateDoc(doc(db(OWNER), 'orgs/o1'), { lockDate: '2026-06-30' }));
});

test('дугаарын тоолуур зөвхөн өснө', async () => {
  const e = db(EDITOR);
  await assertSucceeds(setDoc(doc(e, O + 'counters/КО_2026'), { n: 6 }));
  await assertFails(setDoc(doc(e, O + 'counters/КО_2026'), { n: 3 }));
  await assertFails(deleteDoc(doc(e, O + 'counters/КО_2026')));
  await assertSucceeds(setDoc(doc(e, O + 'counters/cp'), { n: 1000001 }));
  await assertFails(setDoc(doc(db(VIEWER), O + 'counters/x'), { n: 1 }));
});

test('аудит: зөвхөн нэмнэ, хэн гэдгийг хуурахгүй', async () => {
  const e = db(EDITOR);
  await assertSucceeds(addDoc(collection(e, O + 'audit'), { j: '{"action":"t"}', by: EDITOR.email, at: serverTimestamp() }));
  await assertFails(addDoc(collection(e, O + 'audit'), { j: '{}', by: OWNER.email, at: serverTimestamp() }));
  await assertFails(addDoc(collection(e, O + 'audit'), { j: '{}', by: EDITOR.email, at: new Date(2020, 0, 1) }));
  await assertFails(addDoc(collection(e, O + 'audit'), { j: '{}', by: EDITOR.email, at: serverTimestamp(), extra: 1 }));
  await assertFails(updateDoc(doc(db(OWNER), O + 'audit/a1'), { j: 'changed' }));
  await assertFails(deleteDoc(doc(db(OWNER), O + 'audit/a1')));
  await assertSucceeds(getDoc(doc(db(VIEWER), O + 'audit/a1')));
});

test('урилга: зөвхөн урьсан эрхээрээ нэгдэнэ', async () => {
  const i = db(INVITED);
  await assertSucceeds(getDoc(doc(i, 'orgs/o1')));
  await assertFails(updateDoc(doc(i, 'orgs/o1'), { memberUids: arrayUnion(INVITED.uid), ['members.' + INVITED.uid]: { email: INVITED.email, role: 'editor' } }));
  await assertSucceeds(updateDoc(doc(i, 'orgs/o1'), { memberUids: arrayUnion(INVITED.uid), ['members.' + INVITED.uid]: { email: INVITED.email, role: 'viewer' } }));
  await assertFails(updateDoc(doc(db(STRANGER), 'orgs/o1'), { memberUids: arrayUnion(STRANGER.uid) }));
});

test('эзэмшлийг шилжүүлэх боломжгүй, гишүүн эрхээ өөрөө өсгөхгүй', async () => {
  await assertFails(updateDoc(doc(db(OWNER), 'orgs/o1'), { owner: EDITOR.uid }));
  await assertFails(updateDoc(doc(db(VIEWER), 'orgs/o1'), { ['members.' + VIEWER.uid + '.role']: 'editor' }));
});

test('хуучин tables/*: шинээр бичихгүй, шилжүүлэхэд устгана', async () => {
  const e = db(EDITOR);
  await assertFails(setDoc(doc(e, O + 'tables/accounts'), { j: '{}' }));
  await assertSucceeds(deleteDoc(doc(e, O + 'tables/cfCodes')));
});

test('багц бичилт (400 мөр) дүрмийн хязгаарт багтана', async () => {
  const e = db(EDITOR), b = writeBatch(e);
  for (let k = 0; k < 400; k++) b.set(doc(e, O + 'rows/templates~T' + k), { j: '{}' });
  b.set(doc(e, O + 'journal/b1'), { j: '{}', minDate: '2026-07-01' });
  await assertSucceeds(b.commit());
});

// ======================= SaaS =======================
test('туршилт: хэрэглэгч зөвхөн 7 хоног, ≤5 байгууллагатай эрх үүсгэнэ', async () => {
  const s = db(STRANGER), base = { plan: 'trial', unlimited: false, status: 'ACTIVE' };
  await assertFails(setDoc(doc(s, 'subs/uS'), { ...base, maxOrgs: 50, expiresAt: ts(Date.now() + 7 * DAY) }));
  await assertFails(setDoc(doc(s, 'subs/uS'), { ...base, maxOrgs: 5, expiresAt: ts(Date.now() + 40 * DAY) }));
  await assertFails(setDoc(doc(s, 'subs/uS'), { ...base, plan: 'premium', maxOrgs: 5, expiresAt: ts(Date.now() + 7 * DAY) }));
  await assertFails(setDoc(doc(s, 'subs/uS'), { plan: 'x', unlimited: true, maxOrgs: 9999, status: 'ACTIVE', expiresAt: ts(Date.now() + 7 * DAY) }));
  await assertFails(setDoc(doc(s, 'subs/uOther'), { ...base, maxOrgs: 5, expiresAt: ts(Date.now() + 7 * DAY) }));
  await assertSucceeds(setDoc(doc(s, 'subs/uS'), { ...base, maxOrgs: 5, expiresAt: ts(Date.now() + 7 * DAY) }));
  await assertFails(updateDoc(doc(s, 'subs/uS'), { expiresAt: ts(Date.now() + 365 * DAY) }));
  await assertSucceeds(setDoc(doc(db(OWNER2), 'subs/uO2'), { plan: 'unlimited', unlimited: true, maxOrgs: 9999, status: 'ACTIVE', expiresAt: ts(Date.now() + 3650 * DAY) }));
});

test('профайл: өөрийнхөө, хоосон жагсаалттай үүсгэнэ', async () => {
  await assertFails(setDoc(doc(db(STRANGER), 'profiles/uS'), { email: STRANGER.email, orgIds: ['a'] }));
  await assertFails(setDoc(doc(db(STRANGER), 'profiles/uS'), { email: 'other@gmail.com', orgIds: [] }));
  await assertSucceeds(setDoc(doc(db(STRANGER), 'profiles/uS'), { email: STRANGER.email, name: 'S', orgIds: [] }));
  await assertFails(getDoc(doc(db(STRANGER), 'profiles/uT')));
  await assertSucceeds(getDoc(doc(db(CONTROL), 'profiles/uT')));
});

test('байгууллагын хязгаар: багцын тооноос хэтрэхгүй', async () => {
  const t = db(TRIAL);
  const mk = async (id) => { const b = writeBatch(t); b.set(doc(t, 'orgs/' + id), orgOf(TRIAL)); b.update(doc(t, 'profiles/uT'), { orgIds: arrayUnion(id) }); return b.commit(); };
  await assertFails(setDoc(doc(t, 'orgs/solo'), orgOf(TRIAL)));          // профайлд нэмэхгүй бол үгүй
  await assertSucceeds(mk('t2'));                                        // 2 / 2
  await assertFails(mk('t3'));                                           // 3 > 2
  await assertFails(updateDoc(doc(t, 'profiles/uT'), { orgIds: ['t2'] })); // байгаа байгууллагыг жагсаалтаас хасаж хууран мэхлэхгүй
  const b = writeBatch(t); b.delete(doc(t, 'orgs/t2')); b.update(doc(t, 'profiles/uT'), { orgIds: arrayRemove('t2') });
  await assertSucceeds(b.commit());                                      // устгасан байгууллагыг хасна
  await assertSucceeds(mk('t4'));
});

test('хугацаа дууссан: зөвхөн унших, шинэ байгууллага үүсгэхгүй', async () => {
  await assertSucceeds(getDoc(doc(db(EDITOR), 'orgs/x1/rows/accounts~1')));
  await assertFails(setDoc(doc(db(EDITOR), 'orgs/x1/rows/accounts~1'), { j: '{"a":1}' }));
  await assertFails(setDoc(doc(db(EXPIRED), 'orgs/x1/rows/accounts~1'), { j: '{"a":1}' }));
  await assertFails(setDoc(doc(db(EXPIRED), 'orgs/x1/journal/n'), { j: '{}', minDate: '2026-06-01' }));
  const x = db(EXPIRED), b = writeBatch(x);
  b.set(doc(x, 'orgs/x2'), orgOf(EXPIRED)); b.update(doc(x, 'profiles/uX'), { orgIds: arrayUnion('x2') });
  await assertFails(b.commit());
  await assertSucceeds(setDoc(doc(db(EDITOR), 'orgs/t1/rows/accounts~1'), { j: '{"a":1}' })); // хүчинтэй эзэмшигчийнх
});

test('хаагдсан эрх (SUSPENDED): бичихгүй', async () => {
  await env.withSecurityRulesDisabled(async c => { await updateDoc(doc(c.firestore(), 'subs/uT'), { status: 'SUSPENDED' }); });
  await assertFails(setDoc(doc(db(EDITOR), 'orgs/t1/rows/accounts~1'), { j: '{"a":2}' }));
  await assertSucceeds(getDoc(doc(db(EDITOR), 'orgs/t1')));
});

test('төлбөр: хэрэглэгч PENDING илгээнэ, админ батална', async () => {
  const t = db(TRIAL), pay = { uid: 'uT', email: TRIAL.email, status: 'PENDING', amount: 59900, cycle: 'MONTHLY', plan: 'pro', receipt: '', createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(t, 'payments/p2'), pay));
  await assertFails(setDoc(doc(t, 'payments/p3'), { ...pay, status: 'APPROVED' }));
  await assertFails(setDoc(doc(t, 'payments/p4'), { ...pay, uid: 'uX' }));
  await assertFails(updateDoc(doc(t, 'payments/p1'), { status: 'APPROVED', reviewedBy: TRIAL.email }));
  await assertFails(getDoc(doc(db(STRANGER), 'payments/p1')));
  await assertSucceeds(getDocs(query(collection(t, 'payments'), where('uid', '==', 'uT'))));
  const c = db(CONTROL);
  await assertFails(updateDoc(doc(c, 'payments/p1'), { status: 'APPROVED', reviewedBy: CONTROL.email, amount: 1 }));
  const b = writeBatch(c);
  b.update(doc(c, 'payments/p1'), { status: 'APPROVED', reviewedBy: CONTROL.email, reviewedAt: serverTimestamp(), newExpiry: ts(Date.now() + 60 * DAY) });
  b.set(doc(c, 'subs/uT'), { plan: 'starter', maxOrgs: 5, status: 'ACTIVE', expiresAt: ts(Date.now() + 60 * DAY), lockedPrice: 29900 }, { merge: true });
  await assertSucceeds(b.commit());
  await assertFails(updateDoc(doc(c, 'payments/p1'), { status: 'REJECTED', reviewedBy: CONTROL.email }));  // дахин өөрчлөхгүй
  await assertFails(deleteDoc(doc(db(OWNER2), 'payments/p1')));
});

test('эрх засах: зөвхөн админ', async () => {
  await assertFails(updateDoc(doc(db(TRIAL), 'subs/uT'), { maxOrgs: 50 }));
  await assertFails(updateDoc(doc(db(EDITOR), 'subs/uT'), { maxOrgs: 50 }));
  await assertSucceeds(updateDoc(doc(db(CONTROL), 'subs/uT'), { expiresAt: ts(Date.now() + 90 * DAY) }));
  await assertSucceeds(updateDoc(doc(db(OWNER2), 'subs/uT'), { maxOrgs: 30 }));
  await assertSucceeds(getDoc(doc(db(EDITOR), 'subs/uT')));
});

test('тохиргоо: хүн бүр уншина, супер админ засна', async () => {
  await assertSucceeds(getDoc(doc(anon(), 'config/public')));
  await assertFails(setDoc(doc(db(CONTROL), 'config/public'), { brand: 'hack' }));
  await assertFails(setDoc(doc(db(CONTROL), 'config/admins'), { control: [CONTROL.email, 'x@gmail.com'] }));
  await assertSucceeds(setDoc(doc(db(OWNER2), 'config/public'), { brand: 'Шинэ' }, { merge: true }));
});

test('мэдэгдэл ба админы бүртгэл', async () => {
  await assertSucceeds(getDoc(doc(db(TRIAL), 'notices/all1')));
  await assertFails(getDoc(doc(db(TRIAL), 'notices/priv1')));
  await assertSucceeds(getDoc(doc(db(EXPIRED), 'notices/priv1')));
  await assertSucceeds(getDocs(query(collection(db(TRIAL), 'notices'), where('to', '==', 'all'))));
  await assertFails(addDoc(collection(db(TRIAL), 'notices'), { to: 'all', title: 'x', message: 'y', by: TRIAL.email, at: serverTimestamp() }));
  await assertSucceeds(addDoc(collection(db(CONTROL), 'notices'), { to: 'uT', title: 'x', message: 'y', by: CONTROL.email, at: serverTimestamp() }));
  await assertFails(addDoc(collection(db(TRIAL), 'adminLog'), { j: '{}', by: TRIAL.email, at: serverTimestamp() }));
  await assertSucceeds(addDoc(collection(db(CONTROL), 'adminLog'), { j: '{}', by: CONTROL.email, at: serverTimestamp() }));
  await assertFails(getDocs(collection(db(CONTROL), 'adminLog')));
  await assertSucceeds(getDocs(collection(db(OWNER2), 'adminLog')));
});
