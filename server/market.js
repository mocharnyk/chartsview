// Market screener: every perpetual future of every exchange in one table.
// Exchanges only report the 24-hour change, so prices are sampled once a minute here to get 5m, 15m and 1h.
import { all, cached, sources } from './catalog.js';
import { getState, setState } from './store.js';

const MIN = 6e4, HOUR = 36e5, NEW = 30 * 864e5, ROWS = 150;
export const PERIODS = { '5m': 5 * MIN, '15m': 15 * MIN, '1h': HOUR, '24h': 0 };
const latest = new Map(); // source -> cached Map(raw -> ticker)
const history = new Map(); // source -> [[time, Map(raw -> price)]], oldest first

export function remember(list, t, prices) {
  if (list.length && t - list.at(-1)[0] < MIN - 5000) return list;
  list.push([t, prices]);
  while (list.length && t - list[0][0] > HOUR + 3 * MIN) list.shift();
  return list;
}
// The sample nearest to `ago` milliseconds back, or null when the server has not been watching that long
export function sampleAt(list, now, ago) {
  let best = null;
  for (const s of list) if (!best || Math.abs(now - ago - s[0]) < Math.abs(now - ago - best[0])) best = s;
  return best && Math.abs(now - ago - best[0]) <= Math.max(1.5 * MIN, ago / 10) ? best[1] : null;
}

async function load(s) {
  const [prices, funding] = await Promise.all([s.tickers('perp'), s.fundings?.().catch(e => { console.warn('market', s.id, e.message); return null; })]);
  for (const [raw, t] of prices) t.funding ??= funding?.get(raw) ?? null;
  if (!history.has(s.id)) history.set(s.id, []);
  remember(history.get(s.id), Date.now(), new Map([...prices].map(([raw, t]) => [raw, t.price])));
  return prices;
}
const now = s => cached(latest, s.id, 8000, () => load(s));

// One row per coin: the contract with the largest volume. The same ticker at a very different price is another coin and keeps its own row.
export function merge(rows) {
  const coins = new Map();
  for (const r of rows.toSorted((a, b) => b.volume - a.volume)) {
    const price = r.price / r.a.mult, group = coins.get(r.a.base) || [];
    const same = group.find(g => Math.abs(g.price / g.a.mult / price - 1) < .1);
    if (!same) coins.set(r.a.base, [...group, { ...r }]);
    else if (r.listed && (!same.listed || r.listed < same.listed)) same.listed = r.listed; // new only if it is new everywhere
  }
  return [...coins.values()].flat();
}
const SORT = { up: ['change', -1], down: ['change', 1], vol: ['volume', -1], fundUp: ['funding', -1], fundDown: ['funding', 1], fresh: ['listed', -1] };
export function order(rows, by) {
  const [k, dir] = SORT[Object.hasOwn(SORT, by) ? by : 'up'];
  return rows.toSorted((a, b) => (a[k] == null) - (b[k] == null) || dir * (a[k] - b[k]) || b.volume - a.volume);
}

export async function market({ kind, period, sort, source, min }) {
  period = Object.hasOwn(PERIODS, period) ? period : '24h'; min = Number(min) || 0;
  const from = Object.values(sources).filter(s => !Object.hasOwn(sources, source || '') || s.id === source), t = Date.now();
  const tickers = new Map((await Promise.allSettled(from.map(async s => [s.id, await now(s)]))).filter(r => r.status === 'fulfilled').map(r => r.value));
  if (!tickers.size) throw Object.assign(new Error('Біржі не відповідають, спробуйте ще раз'), { status: 502 });
  const past = new Map(from.map(s => [s.id, PERIODS[period] ? sampleAt(history.get(s.id) || [], t, PERIODS[period]) : null]));
  const rows = [];
  for (const { listed, ...a } of await all()) {
    const x = a.market === 'perp' && tickers.get(a.source)?.get(a.raw);
    if (!x || !(x.price > 0)) continue;
    const old = past.get(a.source)?.get(a.raw);
    rows.push({ a, price: x.price, change: PERIODS[period] ? (old > 0 ? (x.price / old - 1) * 100 : null) : x.change, volume: x.volume, funding: x.funding, listed: listed || null });
  }
  const found = merge(rows).filter(r => r.volume >= min && (kind === 'fresh' ? r.listed > t - NEW : r.a.kind === (kind === 'tradfi' ? 'tradfi' : 'crypto')));
  // Minutes until the chosen period has data, after the server was started for the first time
  const first = Math.min(...from.map(s => history.get(s.id)?.[0]?.[0] ?? t));
  const wait = PERIODS[period] && ![...past.values()].some(Boolean) ? Math.max(1, Math.ceil((PERIODS[period] - (t - first)) / MIN)) : 0;
  return { rows: order(found, sort).slice(0, ROWS), total: found.length, wait };
}

// A restart takes seconds, so the samples are kept over it
export const pack = map => Object.fromEntries([...map].map(([id, list]) => [id, list.map(([t, p]) => [t, Object.fromEntries(p)])]));
export const unpack = (saved, t = Date.now()) => new Map(Object.entries(saved || {}).map(([id, list]) => [id, list.filter(s => t - s[0] < HOUR + 3 * MIN).map(([at, p]) => [at, new Map(Object.entries(p))])]));
export function startMarket() {
  for (const [id, list] of unpack(getState('', 'market'))) history.set(id, list);
  const sample = () => { for (const s of Object.values(sources)) now(s).catch(e => console.warn('market', s.id, e.message)); };
  sample(); setInterval(sample, MIN).unref();
  process.once('SIGTERM', () => { try { setState('', 'market', pack(history)); } finally { process.exit(0); } });
}
