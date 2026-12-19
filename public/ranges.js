import { tr } from './i18n.js';
// Таймфрейми, готові періоди (1Д…Все) і вибір свічок під них. Без сторінки, тому легко перевіряти тестами.
const DAY = 864e5;
export const TFS = {
  '1m': [tr`1хв`, 'minute', 1, 6e4], '5m': [tr`5хв`, 'minute', 5, 3e5], '15m': [tr`15хв`, 'minute', 15, 9e5], '30m': [tr`30хв`, 'minute', 30, 18e5],
  '1h': [tr`1г`, 'hour', 1, 36e5], '4h': [tr`4г`, 'hour', 4, 144e5], '1d': [tr`1Д`, 'day', 1, DAY], '1w': [tr`1Т`, 'week', 1, 7 * DAY],
};
export const BARS = { '1m': tr`хвилинн`, '5m': tr`5-хвилинн`, '15m': tr`15-хвилинн`, '30m': tr`30-хвилинн`, '1h': tr`годинн`, '4h': tr`4-годинн`, '1d': tr`денн`, '1w': tr`тижнев` };
const back = days => now => now - days * DAY;
const months = n => now => { const d = new Date(now), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return +d; };
// tfs: від найдрібніших свічок; береться перший таймфрейм, з яким період вміщається на екран
export const RANGES = [
  { id: tr`1Д`, title: tr`1 день`, from: back(1), tfs: ['5m', '15m', '30m'] },
  { id: tr`5Д`, title: tr`5 днів`, from: back(5), tfs: ['15m', '30m', '1h'] },
  { id: tr`1М`, title: tr`1 місяць`, from: months(1), tfs: ['1h', '4h'] },
  { id: tr`3М`, title: tr`3 місяці`, from: months(3), tfs: ['4h', '1d'] },
  { id: tr`6М`, title: tr`6 місяців`, from: months(6), tfs: ['4h', '1d'] },
  { id: 'YTD', title: tr`Від початку року`, from: now => Date.UTC(new Date(now).getUTCFullYear(), 0, 1), tfs: ['1h', '4h', '1d'] },
  { id: tr`1Р`, title: tr`1 рік`, from: months(12), tfs: ['1d', '1w'] },
  { id: tr`5Р`, title: tr`5 років`, from: months(60), tfs: ['1d', '1w'] },
  { id: tr`Все`, title: tr`Уся історія`, from: () => 0, tfs: ['1h', '4h', '1d', '1w'] },
];
export const MIN_BAR = 1.6; // вужчі свічки зливаються в суцільну смугу
export const pickTf = (tfs, span, width) => tfs.find(tf => span / TFS[tf][3] <= width / MIN_BAR) || tfs.at(-1);
export const rangeTip = (r, tf) => tr`${r.title} ${/[аеєиіїоуюя]$/.test(r.title) ? tr`в` : tr`у`} ${BARS[tf]}их свічках`;
// Для давньої дати дрібних свічок було б занадто багато, тоді беремо старші
export const MAX_BARS = 20000;
export function tfForDate(tf, at, now) {
  const all = Object.keys(TFS);
  let i = all.indexOf(tf);
  while (i < all.length - 1 && (now - at) / TFS[all[i]][3] > MAX_BARS) i++;
  return all[i];
}
