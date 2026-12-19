import test from 'node:test';
import assert from 'node:assert/strict';
import { sorted } from '../public/order.js';

test('порядок вотчліста: свій, за зміною, обсягом і назвою', () => {
  const l = ['a', 'c', 'b', 'x'].map(id => ({ id })), q = { a: { change: 1, volume: 5 }, b: { change: -3, volume: 9 }, c: { change: 7, volume: 1 } };
  const go = by => sorted(l, by, q, a => a.id).map(a => a.id).join('');
  assert.deepEqual(['', 'up', 'down', 'vol', 'name', 'щось'].map(go), ['acbx', 'cabx', 'bacx', 'bacx', 'abcx', 'acbx']);
});
