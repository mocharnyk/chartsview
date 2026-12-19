import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'terminal-')); // тести не чіпають справжню базу
const { legIds, makePair, ratios, weeks, live, pairQuote } = await import('../server/pair.js');
const { couples, sides } = await import('../server/catalog.js');
const { setState, stats } = await import('../server/store.js');

const DAY = 864e5, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const item = (id, base, quote, volume) => { const [source, market, raw] = id.split(':'); return { id, source, sourceName: source, market, raw, base, quote, volume, mult: 1 }; };
const btc = item('binance:spot:BTCUSDT', 'BTC', 'USDT', 9), eth = item('binance:spot:ETHUSDT', 'ETH', 'USDT', 8);

test('парна свічка: ділимо поелементно, крайні числа стають максимумом і мінімумом', () => {
  const [[t, o, h, l, c, v]] = ratios([[5, 100, 120, 80, 110, 7]], [[5, 10, 11, 5, 10, 3]]);
  assert.deepEqual([t, v], [5, 0]); near(o, 10); near(c, 11); near(h, 16); near(l, 10); // 80/5 = 16 більше за 120/11
});
test('парні свічки: лише спільний час, тиша посередині тримає останнє закриття', () => {
  const b = (t, p) => [t, p, p, p, p, 1];
  const r = ratios([b(1, 10), b(2, 20), b(3, 30), b(4, 40), b(5, 50)], [b(2, 2), b(4, 4)]);
  assert.deepEqual(r.map(x => [x[0], x[4]]), [[2, 10], [3, 15], [4, 10]]);
  assert.deepEqual(ratios([], [b(1, 1)]), []);
});
test('тиждень складається з денних відношень, неповний початок відкидається', () => {
  const mon = Date.UTC(2026, 11, 14), d = (n, h) => [mon + n * DAY, 1, h, 1, 1, 0], days = [d(-2, 9), d(-1, 5), d(0, 2), d(1, 7), d(2, 3)];
  assert.deepEqual(weeks(days, true), [[mon, 1, 7, 1, 1, 0]]);
  assert.equal(weeks(days, false).length, 2);
});
test('ідентифікатор, точність і зміна за добу', () => {
  const p = makePair(btc, eth, 31.04213);
  assert.equal(p.id, 'pair:pair:binance:spot:BTCUSDT/binance:spot:ETHUSDT');
  assert.deepEqual(legIds(p.id), [btc.id, eth.id]); assert.deepEqual(legIds(btc.id), [btc.id]);
  assert.deepEqual([31.04, .0322, 5e9, 1e-10, NaN].map(x => makePair(btc, eth, x).precision), [3, 6, 0, 14, 4]);
  const q = pairQuote({ price: 110, change: 10 }, { price: 5, change: 25 });
  near(q.price, 22); near(q.change, -12);
});
test('пошук пари: та сама біржа і той самий ринок, спершу спот', () => {
  const all = [btc, eth, item('okx:spot:BTC-USDT', 'BTC', 'USDT', 5), item('okx:spot:ETH-USDT', 'ETH', 'USDT', 4), item('binance:perp:BTCUSDT', 'BTC', 'USDT', 90), item('binance:perp:ETHUSDT', 'ETH', 'USDT', 80),
    item('binance:spot:BTCUSDC', 'BTC', 'USDC', 3), item('bybit:spot:VVVUSDT', 'VVV', 'USDT', 2), item('binance:perp:ETHFIUSDT', 'ETHFI', 'USDT', 1)];
  const ids = (text, o) => couples(all, sides(text), o).map(p => p.map(x => x.id).join(' '));
  assert.deepEqual(ids('btcusdt/ethusdt'), ['binance:spot:BTCUSDT binance:spot:ETHUSDT', 'okx:spot:BTC-USDT okx:spot:ETH-USDT', 'binance:perp:BTCUSDT binance:perp:ETHUSDT']);
  assert.deepEqual(ids('BTC.P / eth.p'), ['binance:perp:BTCUSDT binance:perp:ETHUSDT']);
  assert.deepEqual(ids('btcusdt.p/btcusdt'), ['binance:perp:BTCUSDT binance:spot:BTCUSDT']);
  assert.deepEqual(ids('btc/eth', { market: 'perp' }), ['binance:perp:BTCUSDT binance:perp:ETHUSDT']);
  assert.deepEqual(ids('vvv/btcusdt'), ['bybit:spot:VVVUSDT binance:spot:BTCUSDT']); // на одній біржі їх немає
  assert.deepEqual(ids('btc/щось'), []);
  assert.deepEqual([sides('btc/usdt'), sides('btc/'), sides('btc'), sides('btc/usdc.p')], [null, null, null, null]);
});
test('живі свічки пари: чекаємо обидві історії, тихий актив не зупиняє графік', async () => {
  const mk = bars => { const l = { seed: async () => bars, stream: f => { l.push = f; return () => { l.off = true; }; } }; return l; };
  const a = mk([[0, 10, 10, 10, 10, 1]]), b = mk([[0, 2, 2, 2, 2, 1]]), got = [], stop = live([a, b], '1m', x => got.push(x && [x[0], x[4]]));
  a.push([0, 10, 12, 10, 12, 1]); assert.deepEqual(got, []);
  await new Promise(r => setTimeout(r, 5));
  a.push([0, 10, 14, 10, 14, 1]); a.push([6e4, 14, 16, 14, 16, 1]); b.push([6e4, 2, 4, 2, 4, 1]);
  assert.deepEqual(got, [[0, 7], [6e4, 8], [6e4, 4]]);
  a.push(null); assert.equal(got.at(-1), null);
  stop(); assert.ok(a.off && b.off);
});
test('живий тиждень пари не губить максимуму попередніх днів', async () => {
  const mon = Date.UTC(2026, 11, 14), d = (n, p) => [mon + n * DAY, p, p, p, p, 1], mk = bars => { const l = { seed: async () => bars, stream: f => { l.push = f; return () => {}; } }; return l; };
  const a = mk([d(-1, 99), d(0, 30), d(1, 50), d(2, 40)]), b = mk([d(-1, 1), d(0, 1), d(1, 1), d(2, 1)]), got = [];
  live([a, b], '1w', x => got.push(x)); await new Promise(r => setTimeout(r, 5));
  a.push(d(2, 41));
  assert.deepEqual(got, [[mon, 30, 50, 30, 41, 0]]);
});
test('у вотчлісті пара: на сервері зберігаються обидві складові', () => {
  setState('', 'lists', [{ id: 'main', name: 'Основний', items: [makePair(btc, eth, 31).id] }]);
  assert.deepEqual(stats().assets.filter(a => !a.orphaned).map(a => a.id).filter(id => id === btc.id || id === eth.id || id.startsWith('pair')).sort(), [btc.id, eth.id]);
});
