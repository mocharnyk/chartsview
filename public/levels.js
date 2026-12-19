import { tr } from './i18n.js';
// Автоматичні рівні, торгові сесії та профіль обсягу: розрахунки без графіка, щоб їх можна було перевірити тестами.
const DAY = 864e5;
const START = {
  day: t => t - t % DAY,
  week: t => { const d = t - t % DAY; return d - (new Date(d).getUTCDay() + 6) % 7 * DAY; },
  month: t => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); },
};
const NAMES = {
  day: [tr`Макс. вчора`, tr`Мін. вчора`, tr`Закр. вчора`, tr`Відкр. дня`],
  week: [tr`Макс. мин. тижня`, tr`Мін. мин. тижня`, null, tr`Відкр. тижня`],
  month: [tr`Макс. мин. місяця`, tr`Мін. мин. місяця`, null, tr`Відкр. місяця`],
};
// daily: денні свічки [час, відкр, макс, мін, закр] від старої до нової; остання ще триває
export function autoLevels(daily) {
  const out = {}, last = daily.at(-1);
  for (const kind of Object.keys(START)) {
    out[kind] = [];
    if (!last) continue;
    const from = START[kind](last[0]), prevFrom = START[kind](from - 1), n = NAMES[kind];
    const now = daily.filter(b => b[0] >= from), prev = daily.filter(b => b[0] >= prevFrom && b[0] < from);
    const add = (price, label) => label && out[kind].push({ price, label, from });
    if (prev.length) { add(Math.max(...prev.map(b => b[2])), n[0]); add(Math.min(...prev.map(b => b[3])), n[1]); if (Math.abs(prev.at(-1)[4] / now[0][1] - 1) > 5e-4) add(prev.at(-1)[4], n[2]); } // на цілодобовому ринку закриття збігається з відкриттям
    // Відкриття періоду чесне лише тоді, коли є саме його перша свічка
    if (now[0][0] === from) add(now[0][1], n[3]);
  }
  return out;
}

// Години місцеві, тому літній і зимовий час враховано
export const SESSIONS = [
  { name: tr`Азія`, zone: 'Asia/Tokyo', from: 9, to: 18, color: 'gold' },
  { name: tr`Лондон`, zone: 'Europe/London', from: 8, to: 17, color: 'blue' },
  { name: tr`Нью-Йорк`, zone: 'America/New_York', from: 8, to: 17, color: 'violet' },
];
const clocks = new Map();
export function zoneOffset(zone, t) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
  const p = Object.fromEntries(clocks.get(zone).formatToParts(t).map(x => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 6e4) * 6e4;
}
const times = new Map();
export function sessionTime(s, day) { // day: північ UTC
  const k = s.zone + day;
  if (!times.has(k)) { const off = zoneOffset(s.zone, day + 12 * 36e5); times.set(k, [day + s.from * 36e5 - off, day + s.to * 36e5 - off]); }
  return times.get(k);
}
const lower = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = lo + hi >> 1; bars[m].timestamp < t ? lo = m + 1 : hi = m; } return lo; };
export function sessions(bars, maxDays = 60) {
  if (!bars.length) return [];
  const out = [], end = START.day(bars.at(-1).timestamp);
  for (let day = Math.max(START.day(bars[0].timestamp), end - maxDays * DAY); day <= end; day += DAY) {
    if ([0, 6].includes(new Date(day).getUTCDay())) continue; // у вихідні сесій немає
    for (const s of SESSIONS) {
      const [a, b] = sessionTime(s, day), i = lower(bars, a), j = lower(bars, b) - 1;
      if (j < i || a < bars[0].timestamp) continue;
      let hi = -Infinity, lo = Infinity;
      for (let k = i; k <= j; k++) { if (bars[k].high > hi) hi = bars[k].high; if (bars[k].low < lo) lo = bars[k].low; }
      out.push({ s, i, j, hi, lo });
    }
  }
  return out;
}

// Ряди [час, значення] зводимо до свічок. Відкритий інтерес: останнє виміряне значення до кінця свічки.
export function holdSeries(bars, rows, step, tol) {
  let j = 0;
  return bars.map(({ timestamp: t }) => {
    while (j < rows.length && rows[j][0] <= t + step) j++;
    return j && rows[j - 1][0] > t - tol ? rows[j - 1][1] : undefined;
  });
}
export const openInterest = (bars, rows, step) => holdSeries(bars, rows, step, Math.max(2 * step, 6e5)); // нова свічка тримає попереднє значення, доки біржа не дасть наступне
// Фандинг: ставка діє до наступного нарахування; на денних і тижневих свічках показуємо суму за свічку
export function funding(bars, rows, step) {
  if (step < DAY) return holdSeries(bars, rows, step - 1000, 8 * 36e5);
  let j = 0;
  return bars.map(({ timestamp: t }) => {
    let sum;
    while (j < rows.length && rows[j][0] < t) j++;
    for (; j < rows.length && rows[j][0] < t + step; j++) sum = (sum ?? 0) + rows[j][1];
    return sum;
  });
}

export function position({ entry, stop, target, deposit, pct, lev }) {
  const risk = deposit * pct / 100, d = Math.abs(entry - stop), qty = d ? risk / d : 0, margin = qty * entry / lev;
  return { risk, qty, value: qty * entry, margin, rr: d ? Math.abs(target - entry) / d : 0, profit: qty * Math.abs(target - entry), over: margin > deposit * 1.0001 };
}
