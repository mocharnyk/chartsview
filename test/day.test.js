import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'terminal-')); // тести не чіпають справжню базу
const { closeBefore, recheck, dayChange } = await import('../server/day.js');
const { pairQuote } = await import('../server/pair.js');

const DAY = 864e5, day = 20 * DAY, bar = (t, o, c) => [t, o, Math.max(o, c), Math.min(o, c), c, 1];

test('зміна рахується від закриття вчорашньої доби, а не від сьогоднішнього відкриття', () => {
  assert.deepEqual(closeBefore([bar(day - 2 * DAY, 1, 2), bar(day - DAY, 2, 3), bar(day, 3.1, 4)], day), { close: 3, exact: true });
});
test('немає вчорашньої свічки: беремо останню відому, а новий актив рахуємо від першої ціни', () => {
  assert.deepEqual(closeBefore([bar(day - 3 * DAY, 1, 2)], day), { close: 2, exact: false });
  assert.deepEqual(closeBefore([bar(day, 5, 6)], day), { close: 5, exact: true });
  assert.equal(closeBefore([], day), null);
});
test('у першу хвилину доби закриття перечитується, далі тримається до кінця доби', () => {
  assert.equal(recheck(true, day, day + 2000), day + 6e4);
  assert.equal(recheck(true, day, day + 6e4), day + DAY);
  assert.equal(recheck(false, day, day + 6e4), day + 6 * 6e4);
});
test('поки закриття невідоме, зміни немає і в пари теж', () => {
  assert.equal(dayChange('binance:spot:BTCUSDT', 1), null);
  assert.equal(pairQuote({ price: 4, change: null }, { price: 2, change: 1 }).change, null);
  assert.equal(pairQuote({ price: 4, change: null }, { price: 2, change: 1 }).price, 2);
});
