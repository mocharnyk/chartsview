import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { documentElement: { dataset: {} } };
const { RANGES, pickTf, rangeTip, tfForDate, TFS, MAX_BARS } = await import('../public/ranges.js');
const { timeLabels, logPrices, dateText } = await import('../public/scale.js');
const DAY = 864e5, H = 36e5, now = Date.UTC(2026, 11, 17, 12), range = id => RANGES.find(r => r.id === id);

test('період бере найдрібніші свічки, які вміщаються на екран', () => {
  assert.equal(pickTf(range('1Д').tfs, DAY, 1200), '5m');
  assert.equal(pickTf(range('1Д').tfs, DAY, 310), '15m');
  assert.equal(pickTf(range('Все').tfs, 20 * DAY, 1200), '1h');
  assert.equal(pickTf(range('Все').tfs, 7 * 365 * DAY, 1200), '1w');
});
test('початок періоду: календарні місяці, кінець короткого місяця', () => {
  assert.equal(range('3М').from(now), Date.UTC(2026, 8, 17, 12));
  assert.equal(range('1М').from(Date.UTC(2026, 2, 31)), Date.UTC(2026, 1, 28));
  assert.equal(range('1Р').from(Date.UTC(2028, 1, 29)), Date.UTC(2027, 1, 28));
  assert.equal(range('YTD').from(now), Date.UTC(2026, 0, 1));
});
test('підказка періоду читається правильно', () => {
  assert.equal(rangeTip(range('5Р'), '1w'), '5 років у тижневих свічках');
  assert.equal(rangeTip(range('3М'), '4h'), '3 місяці в 4-годинних свічках');
});
test('для давньої дати береться старший таймфрейм, свіжа лишає свій', () => {
  assert.equal(tfForDate('1m', now - DAY, now), '1m');
  const tf = tfForDate('1m', now - 365 * DAY, now);
  assert.equal(tf, '30m'); assert.ok(365 * DAY / TFS[tf][3] <= MAX_BARS);
  assert.equal(tfForDate('1w', 0, now), '1w');
});
const labels = (start, step, n, space) => timeLabels(i => start + i * step, 1, n, step, space);
test('на денних свічках місяці, рік виділено', () => {
  const l = labels(Date.UTC(2025, 9, 15), DAY, 150, 2.5);
  assert.deepEqual(l.map(x => x.text), ['Лис', 'Гру', '2026', 'Лют', 'Бер']);
  assert.deepEqual(l.filter(x => x.bold).map(x => x.text), ['2026']);
});
test('числа не злипаються з назвою наступного місяця', () => {
  for (const space of [8, 10, 14, 25, 35, 50]) {
    const l = labels(Date.UTC(2025, 0, 1), DAY, 420, space);
    for (let i = 1; i < l.length; i++) assert.ok((l[i].i - l[i - 1].i) * space >= 36, `${l[i - 1].text} і ${l[i].text} за ширини ${space}`);
  }
});
test('підписи не залежать від того, звідки почали', () => {
  const at = i => Date.UTC(2026, 0, 1) + i * H, a = timeLabels(at, 1, 400, H, 10), b = timeLabels(at, 57, 400, H, 10);
  assert.deepEqual(a.filter(x => x.i >= 57), b);
});
test('круглі ціни на логарифмічній шкалі', () => {
  const p = logPrices(Math.log10(3600), Math.log10(130000), .12);
  assert.ok(p.length > 6 && p.every(x => x > 3600 && x < 130000) && p.includes(10000) && p.includes(100000));
  for (let i = 1; i < p.length; i++) assert.ok(Math.log10(p[i] / p[i - 1]) >= .12 - 1e-9);
  const small = logPrices(Math.log10(.00001), Math.log10(.0004), .15, 1e-7);
  assert.ok(small.length > 5 && small.every(x => Math.abs(x * 1e7 - Math.round(x * 1e7)) < 1e-6));
});
test('дата під курсором', () => {
  assert.equal(dateText(Date.UTC(2023, 11, 15), DAY), 'Пт 15 Гру 2023');
  assert.equal(dateText(Date.UTC(2023, 11, 11), 7 * DAY), '11 Гру 2023');
});
