// Парний графік, як у TradingView через «/»: ціна одного активу, поділена на ціну іншого.
// Ідентифікатор: "pair:pair:<актив>/<актив>". Окремо не зберігається: свічки щоразу рахуються з двох складових.
import { aggregate, bucket } from './util.js';

const PRE = 'pair:pair:';
export const pairId = (a, b) => `${PRE}${a.id}/${b.id}`;
// З чого складається актив: у пари дві частини, у звичайного він сам
export const legIds = id => (id.startsWith(PRE) ? id.slice(PRE.length).split('/') : [id]);

// П'ять значущих цифр: 31.042, 0.032214
const digits = price => (price > 0 ? Math.max(0, Math.min(14, 4 - Math.floor(Math.log10(price)))) : 4);
export const makePair = (a, b, price) => ({
  id: pairId(a, b), source: 'pair', market: 'pair', kind: 'pair', raw: `${a.id}/${b.id}`,
  sourceName: a.source === b.source ? a.sourceName : `${a.sourceName} / ${b.sourceName}`,
  base: `${a.base}/${b.base}`, quote: '', mult: 1, precision: digits(price), legs: [a, b],
});

// Відкриття ділиться на відкриття, максимум на максимум і так далі, а крайні з цих чотирьох чисел стають максимумом і мінімумом.
// Справжні максимум і мінімум відношення зі свічок дізнатись не можна; TradingView рахує так само. Обсягу в пари немає.
function ratio(a, b) {
  const x = [1, 2, 3, 4].map(i => a[i] / b[i]);
  return [a[0], x[0], Math.max(...x), Math.min(...x), x[3], 0];
}
const flat = (t, price) => [t, price, price, price, price, 0];
// Дві історії в одну. Якщо посередині в одного активу свічки немає (не було угод), його ціна стоїть на останньому закритті.
export function ratios(A, B) {
  const out = [], end = Math.min(A.at(-1)?.[0] ?? -1, B.at(-1)?.[0] ?? -1);
  let i = 0, j = 0, a = null, b = null;
  while (i < A.length || j < B.length) {
    const t = Math.min(A[i]?.[0] ?? Infinity, B[j]?.[0] ?? Infinity);
    if (t > end) break;
    a = A[i]?.[0] === t ? A[i++] : a && flat(t, a[4]);
    b = B[j]?.[0] === t ? B[j++] : b && flat(t, b[4]);
    if (a && b) out.push(ratio(a, b));
  }
  return out;
}
// Тижневі свічки TradingView складає з денних відношень, а не ділить тижневі: інакше губляться максимуми всередині тижня
export const baseTf = tf => (tf === '1w' ? '1d' : tf);
export function weeks(days, more) {
  const out = aggregate(days, '1w');
  if (more && out.length && days[0][0] !== out[0][0]) out.shift(); // початок цього тижня на попередній сторінці
  return out;
}

export const pairQuote = (a, b) => ({ price: a.price / b.price, change: a.change == null || b.change == null ? null : ((1 + a.change / 100) / (1 + b.change / 100) - 1) * 100 });

// Живі свічки двох активів в одну. legs: [{ stream(слухач) -> відписка, seed() -> останні свічки }]
export function live(legs, tf, cb) {
  const seen = [[], []], ready = [false, false], timers = [];
  let sent = 0, off = false;
  const put = (n, bars, fresh) => {
    const all = new Map(seen[n].map(b => [b[0], b]));
    for (const b of bars) if (fresh || !all.has(b[0])) all.set(b[0], b);
    seen[n] = [...all.values()].sort((x, y) => x[0] - y[0]).slice(-8);
  };
  const load = n => legs[n].seed().then(bars => { put(n, bars, false); ready[n] = true; }, () => { if (!off) timers[n] = setTimeout(load, 5000, n); });
  const stops = legs.map((leg, n) => {
    load(n);
    return leg.stream(b => {
      if (!b) { seen[n] = []; ready[n] = false; clearTimeout(timers[n]); load(n); return cb(null); }
      put(n, [b], true);
      if (!ready[0] || !ready[1]) return;
      const t = b[0], rows = ratios(...seen.map(s => (s.length && s.at(-1)[0] < t ? [...s, flat(t, s.at(-1)[4])] : s)));
      const at = bucket(t, tf), bar = (tf === '1w' ? aggregate(rows, tf) : rows).find(x => x[0] === at);
      if (bar && at >= sent) { sent = at; cb(bar); }
    });
  });
  return () => { off = true; timers.forEach(clearTimeout); for (const stop of stops) stop(); };
}
