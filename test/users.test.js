import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'terminal-'));
const { setState, getState, stats } = await import('../server/store.js');
const A = 'binance:perp:ENAUSDT', B = 'binance:spot:BTCUSDC';
// База попередньої версії: один користувач, один вотчліст
setState('local', 'watchlist', [A]); setState('local', 'drawings:' + A, [{ id: 'x' }]);
const u = await import('../server/users.js');

test('стара база переходить у профіль без втрат', () => {
  assert.deepEqual(u.profiles().map(p => p.id), ['local']);
  assert.deepEqual(getState('local', 'lists'), [{ id: 'main', name: 'Основний', items: [A] }]);
  assert.equal(getState('local', 'watchlist'), null);
  assert.equal(getState('local', 'drawings:' + A).length, 1);
  assert.deepEqual(stats().assets.map(a => [a.id, a.orphaned]), [[A, null]]);
});

test('профілі не бачать даних одне одного, а видалення чистить лише свої', () => {
  const p = u.addProfile('  Друг ');
  assert.equal(p.name, 'Друг');
  assert.equal(getState(p.id, 'drawings:' + A), null);
  assert.equal(getState(p.id, 'lists')[0].items.length, 9);
  setState(p.id, 'drawings:' + A, []);
  assert.equal(getState('local', 'drawings:' + A).length, 1);
  assert.throws(() => u.addProfile('друг'), /вже є/);
  assert.throws(() => u.addProfile('   '), /Назва/);
  u.renameProfile(p.id, 'Партнер');
  assert.equal(u.profiles()[1].name, 'Партнер');
  u.removeProfile(p.id);
  assert.equal(getState(p.id, 'lists'), null);
  assert.throws(() => u.user(p.id), /вже немає/);
  assert.equal(getState('local', 'lists')[0].items[0], A);
  assert.throws(() => u.removeProfile('local'), /Останній/);
});

test('вотчлісти перевіряються перед збереженням', async () => {
  const old = getState('local', 'lists'), asked = [], asset = async id => { asked.push(id); if (id === 'bad') throw new Error('немає'); };
  const ok = await u.cleanLists([{ id: 'main', name: ' Мій  список ', items: [A, A, B], extra: 1 }, { id: 'l2', name: 'Порожній', items: [] }], old, asset);
  assert.deepEqual(ok, [{ id: 'main', name: 'Мій список', items: [A, B] }, { id: 'l2', name: 'Порожній', items: [] }]);
  assert.deepEqual(asked, [B]);
  const no = (x, re) => assert.rejects(u.cleanLists(x, old, asset), re);
  await no([], /від 1 до/); await no([{ id: 'a', name: '', items: [] }], /Назва/); await no([{ id: 'a', name: 'a', items: ['bad'] }], /немає/);
  await no([{ id: 'a', name: 'a', items: [] }, { id: 'a', name: 'b', items: [] }], /Невірний/); await no([A], /Невірний/);
  await no([{ id: 'a', name: 'a', items: Array.from({ length: 201 }, (_, i) => 'x' + i) }], /не більше 200/);
});

test('flags: only known colour numbers are kept', () => {
  assert.deepEqual(u.cleanFlags({ 'binance:perp:BTCUSDT': 3, a: 0, b: 10, c: '2', d: 1.5, ['x'.repeat(121)]: 1 }), { 'binance:perp:BTCUSDT': 3 });
  assert.throws(() => u.cleanFlags([1]), /Невірний/); assert.throws(() => u.cleanFlags(null), /Невірний/);
});
