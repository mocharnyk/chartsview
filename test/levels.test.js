import test from 'node:test';
import assert from 'node:assert/strict';
import { autoLevels, sessionTime, sessions, SESSIONS, holdSeries, openInterest, funding, position } from '../public/levels.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'terminal-')); // тести не чіпають справжню базу
const { profile, fineTf } = await import('../server/profile.js');

const DAY = 864e5, H = 36e5, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const bars = (n, step, from = 0) => Array.from({ length: n }, (_, i) => ({ timestamp: from + i * step, open: 1, high: 2 + i % 5, low: 1 - i % 3, close: 1.5, volume: 1 }));

test('рівні вчорашнього дня, минулого тижня і місяця', () => {
  // 25 листопада … 17 грудня 2026 (четвер); ціна росте на 1 щодня, розрив на відкритті 0.5
  const from = Date.UTC(2026, 10, 1), d = Array.from({ length: 47 }, (_, i) => [from + i * DAY, 100 + i, 110 + i, 90 + i, 100.5 + i]);
  const l = autoLevels(d), get = (k, n) => l[k].find(x => x.label === n)?.price;
  assert.equal(new Date(d.at(-1)[0]).toISOString().slice(0, 10), '2026-12-17');
  assert.equal(get('day', 'Макс. вчора'), 155); assert.equal(get('day', 'Мін. вчора'), 135); assert.equal(get('day', 'Закр. вчора'), 145.5); assert.equal(get('day', 'Відкр. дня'), 146);
  // минулий тиждень: 7–13 грудня, індекси 36…42
  assert.equal(get('week', 'Макс. мин. тижня'), 152); assert.equal(get('week', 'Мін. мин. тижня'), 126); assert.equal(get('week', 'Відкр. тижня'), 143);
  // листопад: індекси 0…29
  assert.equal(get('month', 'Макс. мин. місяця'), 139); assert.equal(get('month', 'Мін. мин. місяця'), 90); assert.equal(get('month', 'Відкр. місяця'), 130);
});
test('на цілодобовому ринку закриття не дублює відкриття; без початку місяця відкриття немає', () => {
  const from = Date.UTC(2026, 11, 16), l = autoLevels([[from, 10, 12, 9, 11], [from + DAY, 11, 13, 10, 12]]);
  assert.deepEqual(l.day.map(x => x.label), ['Макс. вчора', 'Мін. вчора', 'Відкр. дня']);
  assert.deepEqual(l.month, []);
  assert.deepEqual(autoLevels([]), { day: [], week: [], month: [] });
});
test('сесії враховують літній і зимовий час', () => {
  const utc = (i, day) => sessionTime(SESSIONS[i], day).map(t => (t - day) / H), winter = Date.UTC(2026, 11, 17), summer = Date.UTC(2026, 6, 15);
  assert.deepEqual([0, 1, 2].map(i => utc(i, winter)), [[0, 9], [8, 17], [13, 22]]);
  assert.deepEqual([0, 1, 2].map(i => utc(i, summer)), [[0, 9], [7, 16], [12, 21]]);
});
test('сесія бере максимум і мінімум лише своїх свічок, у вихідні сесій немає', () => {
  const day = Date.UTC(2026, 11, 17), b = bars(24, H, day), s = sessions(b);
  assert.deepEqual(s.map(x => [x.s.name, x.i, x.j]), [['Азія', 0, 8], ['Лондон', 8, 16], ['Нью-Йорк', 13, 21]]);
  assert.equal(s[0].hi, Math.max(...b.slice(0, 9).map(x => x.high)));
  assert.equal(sessions(bars(24, H, Date.UTC(2026, 11, 19))).length, 0);
});
test('відкритий інтерес: значення на кінець свічки, задавнене не тягнеться', () => {
  assert.deepEqual(openInterest(bars(5, H), [[0, 1], [H, 2], [2 * H, 3]], H), [2, 3, 3, 3, undefined]);
  assert.deepEqual(holdSeries(bars(2, H), [], H, H), [undefined, undefined]);
});
test('фандинг: діє до наступного нарахування, на денній свічці сума', () => {
  const rows = [[0, .01], [8 * H, .02], [16 * H, -.01], [24 * H, .05]];
  const f = funding(bars(26, H), rows, H);
  assert.deepEqual([f[0], f[7], f[8], f[16], f[23], f[24]], [.01, .01, .02, -.01, -.01, .05]);
  const d = funding(bars(2, DAY), rows, DAY); near(d[0], .02); near(d[1], .05);
});
test('позиція: розмір від ризику, маржа, R/R', () => {
  const r = position({ entry: 100, stop: 95, target: 115, deposit: 1000, pct: 1, lev: 5 });
  assert.deepEqual([r.risk, r.qty, r.value, r.margin, r.rr, r.profit, r.over], [10, 2, 200, 40, 3, 30, false]);
  assert.equal(position({ entry: 100, stop: 99.9, target: 101, deposit: 1000, pct: 2, lev: 1 }).over, true);
  assert.equal(position({ entry: 100, stop: 105, target: 85, deposit: 1000, pct: 1, lev: 5 }).rr, 3); // шорт
});
test('профіль: обсяг не губиться, POC і зона вартості 70%', () => {
  const rows = [[0, 10, 20, 10, 20, 100], [1, 14, 16, 14, 15, 300], [2, 18, 18, 18, 18, 50]], p = profile(rows, 10), sum = a => a.reduce((s, x) => s + x, 0);
  near(sum(p.up) + sum(p.down), 450, 1e-6);
  assert.ok(p.poc > 14 && p.poc < 16);
  const inside = sum(p.up.slice(p.from, p.to + 1)) + sum(p.down.slice(p.from, p.to + 1));
  assert.ok(inside >= 450 * .7);
  assert.equal(profile([[0, 5, 5, 5, 5, 1]], 10), null);
});
test('профіль бере дрібні свічки, але не забагато', () => {
  assert.equal(fineTf(DAY), '1m'); assert.equal(fineTf(5 * DAY), '5m'); assert.equal(fineTf(400 * DAY), '1d'); assert.equal(fineTf(60 * DAY), '1h');
});
