import { candles } from './store.js';
import { TF } from './util.js';

// Розподіл обсягу за цінами. Обсяг свічки ділиться рівномірно між її мінімумом
// і максимумом: точніше без потоку угод не зробити, тому беремо дрібні свічки.
export function profile(rows, n) {
  let lo = Infinity, hi = -Infinity;
  for (const r of rows) { if (r[2] > hi) hi = r[2]; if (r[3] < lo) lo = r[3]; }
  if (!(hi > lo)) return null;
  const step = (hi - lo) / n, up = Array(n).fill(0), down = Array(n).fill(0);
  for (const [, o, h, l, c, v] of rows) {
    const side = c >= o ? up : down, a = (l - lo) / step, b = (h - lo) / step;
    if (b - a < 1e-9) { side[Math.min(n - 1, Math.floor(a))] += v; continue; }
    for (let i = Math.floor(a); i < Math.min(n, Math.ceil(b)); i++) side[i] += v * Math.max(0, Math.min(b, i + 1) - Math.max(a, i)) / (b - a);
  }
  const all = up.map((x, i) => x + down[i]), total = all.reduce((s, x) => s + x, 0);
  if (!total) return null;
  const poc = all.indexOf(Math.max(...all));
  // Зона вартості: від POC додаємо більший із сусідніх рядів, доки не набереться 70%
  let a = poc, b = poc, sum = all[poc];
  while (sum < total * 0.7) {
    const below = a > 0 ? all[a - 1] : -1, above = b < n - 1 ? all[b + 1] : -1;
    if (above >= below) sum += all[++b]; else sum += all[--a];
  }
  return { lo, step, up, down, pocRow: poc, from: a, to: b, poc: lo + (poc + 0.5) * step, val: lo + a * step, vah: lo + (b + 1) * step };
}

// Найдрібніший таймфрейм, який на цьому відрізку дає не більше 1500 свічок
export const fineTf = span => ['1m', '5m', '15m', '1h', '4h', '1d'].find(tf => span / TF[tf] <= 1500) || '1d';

const cache = new Map();
async function load(a, from, to) {
  const tf = fineTf(to - from), rows = [];
  let end = to >= Date.now() - TF[tf] ? undefined : to - 1;
  for (let i = 0; i < 8; i++) {
    const { bars } = await candles(a, tf, end, 1000);
    if (!bars.length) break;
    rows.push(...bars.filter(b => b[0] >= from && b[0] < to));
    if (bars[0][0] <= from) break;
    end = bars[0][0] - 1;
  }
  return { tf, rows };
}
// Гроші й обсяг за відрізок: з них рахується VWAP, коли його початок давніший за завантажені свічки
export const sums = rows => rows.reduce((s, [, , h, l, c, v]) => ({ pv: s.pv + (h + l + c) / 3 * v, vol: s.vol + v }), { pv: 0, vol: 0 });
export const rangeSums = async (a, from, to) => sums((await load(a, from, to)).rows);
export async function rangeProfile(a, from, to, n) {
  const key = [a.id, from, to, n].join('|'), hit = cache.get(key);
  if (hit && Date.now() - hit.at < 20000) return hit.value;
  const { tf, rows } = await load(a, from, to);
  const p = rows.length ? profile(rows, n) : null, value = p && { ...p, tf };
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 60) cache.delete(cache.keys().next().value);
  return value;
}
