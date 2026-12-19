import test from 'node:test';
import assert from 'node:assert/strict';
import { bucket, decimals, normBase, aggregate } from '../server/util.js';
import { depth, coverage, rank, pairs } from '../server/catalog.js';
import { ema, rsi, macd, boll, vwap } from '../public/indicators.js';
import { sums } from '../server/profile.js';
import { thin } from '../public/drawings.js';

test('тиждень починається з понеділка', () => {
  assert.equal(new Date(bucket(Date.UTC(2026, 11, 17, 9), '1w')).toISOString(), '2026-12-14T00:00:00.000Z');
});
test('точність ціни', () => {
  assert.deepEqual(['0.10', '0.00000001', '1', '0.0000001000'].map(decimals), [1, 8, 0, 7]);
});
test('множник у назві монети', () => {
  assert.deepEqual(normBase('1000PEPE'), { base: 'PEPE', mult: 1000 });
  assert.deepEqual(normBase('SHIB1000'), { base: 'SHIB', mult: 1000 });
  assert.deepEqual(normBase('1INCH'), { base: '1INCH', mult: 1 });
});
test('старший таймфрейм з молодшого', () => {
  assert.deepEqual(aggregate([[0, 1, 5, 1, 2, 1], [6e4, 2, 3, 0, 3, 1], [3e5, 3, 4, 3, 4, 2]], '5m'), [[0, 1, 5, 0, 3, 2], [3e5, 3, 4, 3, 4, 2]]);
});
test('глибина рахує лише рівні всередині смуги', () => {
  const book = { bids: [[99.9, 1], [90, 100]], asks: [[100.1, 1], [110, 100]], limit: 2 };
  assert.equal(Math.round(depth(book, 0.005)), 200);
  assert.ok(Math.abs(coverage(book) - 0.1) < 1e-9);
  assert.equal(coverage({ ...book, limit: 100 }), Infinity);
});
test('RSI за Вайлдером збігається з відомим прикладом', () => {
  const v = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00, 46.03];
  const r = rsi(v, 14);
  assert.equal(r[13], undefined);
  assert.ok(Math.abs(r[14] - 70.46) < 0.1, String(r[14]));
  assert.ok(Math.abs(r[15] - 66.25) < 0.1, String(r[15]));
});
test('EMA, MACD, Bollinger, VWAP на простих рядах', () => {
  const flat = Array(60).fill(10);
  assert.equal(ema(flat, 20).at(-1), 10);
  assert.equal(macd(flat, 12, 26, 9).at(-1).hist, 0);
  assert.deepEqual(boll(flat, 20, 2).at(-1), { mid: 10, up: 10, dn: 10 });
  assert.equal(Math.round(boll([1, 2, 3, 4, 5], 5, 2).at(-1).up * 1000), 5828);
  const b = (t, p, volume) => ({ timestamp: t, high: p, low: p, close: p, volume });
  assert.deepEqual(vwap([b(0, 10, 1), b(6e4, 20, 3), b(864e5, 30, 1)]).map(x => x.vwap), [10, 17.5, 30]);
});
test('майже однакова глибина: вирішує обсяг', () => {
  const r = rank([{ id: 'a', depth: 100, volume: 1 }, { id: 'b', depth: 90, volume: 9 }, { id: 'c', depth: 50, volume: 99 }, { id: 'd', depth: 999, volume: 999, suspicious: true }]);
  assert.deepEqual(r.map(x => x.id), ['b', 'a', 'c', 'd']);
});
test('пошук: кожна біржа окремо, однакові пари поруч', () => {
  const i = (id, base, quote, volume) => ({ id, base, quote, volume, market: id.split(':')[1], raw: id.split(':')[2] });
  const all = [i('bybit:perp:BTCUSDT', 'BTC', 'USDT', 6), i('okx:perp:BTC-USDT-SWAP', 'BTC', 'USDT', 9), i('binance:perp:BTCUSDT', 'BTC', 'USDT', 16), i('binance:perp:BTCUSDC', 'BTC', 'USDC', 8),
    i('bybit:perp:BTCPERP', 'BTC', 'USDC', 1), i('binance:spot:BTCUSDT', 'BTC', 'USDT', 3), i('binance:spot:WBTCUSDT', 'WBTC', 'USDT', 99)];
  const ids = (q, o) => pairs(all, q, o).map(x => x.id);
  assert.deepEqual(ids('btc'), ['binance:perp:BTCUSDT', 'okx:perp:BTC-USDT-SWAP', 'bybit:perp:BTCUSDT', 'binance:perp:BTCUSDC', 'bybit:perp:BTCPERP', 'binance:spot:BTCUSDT', 'binance:spot:WBTCUSDT']);
  assert.deepEqual(ids('btc/usdc.p'), ['binance:perp:BTCUSDC', 'bybit:perp:BTCPERP']);
  assert.deepEqual(ids('btcusdt', { market: 'spot' }), ['binance:spot:BTCUSDT']);
  assert.deepEqual(ids('біткоїн', { quote: 'USDC' }), ['binance:perp:BTCUSDC', 'bybit:perp:BTCPERP']);
});
test('VWAP від точки: початок із сервера дає те саме, що всі свічки', () => {
  const rows = [[0, 9, 12, 8, 10, 5], [1, 10, 14, 10, 12, 3], [2, 12, 13, 9, 11, 7]], all = sums(rows), a = sums(rows.slice(0, 2)), b = sums(rows.slice(2));
  assert.ok(Math.abs(all.pv / all.vol - (a.pv + b.pv) / (a.vol + b.vol)) < 1e-12);
  assert.deepEqual(sums([[0, 1, 6, 3, 3, 2]]), { pv: 8, vol: 2 });
});
test('пензель: зайві точки зникають, кути лишаються', () => {
  const line = Array.from({ length: 50 }, (_, i) => ({ x: i, y: 0 })), up = Array.from({ length: 50 }, (_, i) => ({ x: 50, y: i }));
  assert.deepEqual(thin([...line, ...up]).map(p => [p.x, p.y]), [[0, 0], [50, 0], [50, 49]]);
  assert.equal(thin([{ x: 1, y: 1 }]).length, 1);
  assert.ok(thin(Array.from({ length: 300 }, (_, i) => ({ x: Math.cos(i / 48) * 80, y: Math.sin(i / 48) * 80 }))).length < 60);
});
