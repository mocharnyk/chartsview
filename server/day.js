// Зміна ціни, як у TradingView: від закриття попередньої доби за UTC, а не за останні 24 години
import { asset } from './catalog.js';
import { candles } from './store.js';
import { bucket, sleep, TF } from './util.js';

const DAY = TF['1d'], MIN = 6e4;
const known = new Map(), loading = new Map(); // актив -> { day, close, again: коли перечитати }

// Актив, що з'явився сьогодні, рахуємо від його першої ціни
export function closeBefore(bars, day) {
  const prev = bars.findLast(b => b[0] < day);
  if (prev) return { close: prev[4], exact: prev[0] === day - DAY };
  return bars.length ? { close: bars[0][1], exact: true } : null;
}
// У першу хвилину доби біржа ще може віддати незакриту вчорашню свічку, тому тоді перечитуємо
export const recheck = (exact, day, now) => (!exact ? now + 5 * MIN : now < day + MIN ? day + MIN : day + DAY);

async function load(id, day) {
  try {
    const a = await asset(id);
    const r = closeBefore((await candles(a, '1d', day, 2)).bars, day) || closeBefore((await candles(a, '1d', undefined, 2)).bars, day);
    if (!(r?.close > 0)) throw new Error('немає денних свічок');
    known.set(id, { day, close: r.close, again: recheck(r.exact, day, Date.now()) });
  } catch (e) {
    known.set(id, { ...known.get(id), again: Date.now() + MIN / 2 });
    console.warn('day', id, e.message);
  }
}
// Дочитати, чого бракує. Довго не чекаємо: ціни важливіші, відсоток прийде з наступним оновленням
export async function loadDays(ids, now = Date.now()) {
  const day = bucket(now, '1d'), due = ids.filter(id => !(known.get(id)?.again > now));
  if (!due.length) return;
  for (const id of due) if (!loading.has(id)) loading.set(id, load(id, day).finally(() => loading.delete(id)));
  await Promise.race([Promise.all(due.map(id => loading.get(id))), sleep(1500)]);
}
export function dayChange(id, price, now = Date.now()) {
  const k = known.get(id);
  return k?.day === bucket(now, '1d') ? (price / k.close - 1) * 100 : null;
}
