// Firestore аюулгүйн дүрмийн тест — Firebase emulator дээр ажиллана (GitHub Actions)
// Гараар: npx firebase-tools emulators:exec --only firestore --project demo-sankhuu "node --test tests/rules.test.mjs"
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { test, before, after, beforeEach } from 'node:test';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, serverTimestamp, writeBatch, arrayUnion } from 'firebase/firestore';

const OWNER = { uid: 'uO', email: 'gansukh1114@gmail.com' };
const OWNER2 = { uid: 'uO2', email: 'gansukhmongolalt@gmail.com' };
const EDITOR = { uid: 'uE', email: 'editor@gmail.com' };
const VIEWER = { uid: 'uV', email: 'viewer@gmail.com' };
const STRANGER = { uid: 'uS', email: 'stranger@gmail.com' };
const INVITED = { uid: 'uI', email: 'invited@gmail.com' };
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
  });
});

test('байгууллага үүсгэх: зөвхөн зөвшөөрөгдсөн Gmail', async () => {
  const org = u => ({ name: 'X', owner: u.uid, memberUids: [u.uid], members: {}, invites: [] });
  await assertSucceeds(setDoc(doc(db(OWNER2), 'orgs/new1'), org(OWNER2)));
  await assertFails(setDoc(doc(db(STRANGER), 'orgs/new2'), org(STRANGER)));
  await assertFails(setDoc(doc(anon(), 'orgs/new3'), org({ uid: 'x' })));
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
