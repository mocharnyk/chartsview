import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'market-'));
const { merge, order, pack, remember, sampleAt, unpack } = await import('../server/market.js');
const M = 6e4, row = (base, source, price, volume, x = {}) => ({ a: { base, source, mult: 1, ...x.a }, price, volume, change: 0, funding: 0, listed: null, ...x, a: { base, source, mult: 1, ...x.a } });

test('one row per coin, the most traded contract; a different price is another coin', () => {
  const r = merge([row('PEPE', 'okx', .00001, 5), row('PEPE', 'binance', .01, 9, { a: { mult: 1000 } }), row('AI', 'binance', 2, 7), row('AI', 'bybit', 50, 3)]);
  assert.deepEqual(r.map(x => x.a.base + ' ' + x.a.source), ['PEPE binance', 'AI binance', 'AI bybit']);
});
test('a coin is new only if it is new on every exchange', () => {
  assert.equal(merge([row('X', 'binance', 1, 9, { listed: 500 }), row('X', 'okx', 1.01, 2, { listed: 100 })])[0].listed, 100);
});
test('order: rows without data go last in both directions', () => {
  const list = [row('A', 's', 1, 1, { change: null }), row('B', 's', 1, 1, { change: -3 }), row('C', 's', 1, 1, { change: 4 })];
  assert.equal(order(list, 'up').map(x => x.a.base).join(''), 'CBA');
  assert.equal(order(list, 'down').map(x => x.a.base).join(''), 'BCA');
  assert.equal(order(list, 'constructor').map(x => x.a.base).join(''), 'CBA');
});
test('samples: one a minute, the last hour, nothing when the server has not watched long enough', () => {
  const list = [];
  for (let i = 0; i <= 90; i++) { remember(list, i * M, new Map([['A', i]])); remember(list, i * M + 9000, new Map([['A', -1]])); }
  assert.equal(list.length, 64); assert.equal(sampleAt(list, 90 * M, 5 * M).get('A'), 85); assert.equal(sampleAt(list, 90 * M, 60 * M).get('A'), 30);
  assert.equal(sampleAt(list.slice(-10), 90 * M, 60 * M), null); assert.equal(sampleAt([], 90 * M, 5 * M), null);
});
test('samples survive a restart, old ones are dropped', () => {
  const back = unpack(JSON.parse(JSON.stringify(pack(new Map([['okx', [[1 * M, new Map([['A', 1]])], [80 * M, new Map([['A', 2]])]]]])))), 90 * M);
  assert.deepEqual([...back.get('okx')[0][1]], [['A', 2]]); assert.equal(back.get('okx').length, 1);
});
