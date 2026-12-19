// Реєстр джерел. Щоб додати нове (Hyperliquid, DEX), напишіть модуль із тими ж
// методами, що в sources/, і додайте його сюди. Актив: "джерело:ринок:ідентифікатор".
import binance from './sources/binance.js';
import bybit from './sources/bybit.js';
import okx from './sources/okx.js';
import { QUOTES } from './util.js';
import { makePair, legIds } from './pair.js';

export const sources = { binance, bybit, okx };
const lists = new Map(), vols = new Map();

// Застарілі дані віддаємо одразу, а оновлюємо у фоні: перше відкриття не гальмує
export async function cached(map, key, ttl, load) {
  const hit = map.get(key) || {};
  map.set(key, hit);
  if (!hit.loading && Date.now() - (hit.at || 0) > ttl) {
    hit.at = Date.now();
    hit.loading = load().then(v => { hit.value = v; hit.good = Date.now(); }, e => {
      hit.at = Date.now() - ttl + (hit.value ? 30000 : 3000); // скоро спробуємо ще
      hit.error = e;
    }).finally(() => { hit.loading = null; });
  }
  if (hit.value && Date.now() - hit.good < ttl * 10) return hit.value;
  if (hit.loading) await hit.loading;
  if (!hit.value) throw hit.error;
  return hit.value;
}
const list = (s, market) => cached(lists, s.id + market, 6 * 36e5, async () =>
  (await s.instruments(market)).map(i => ({ ...i, id: `${s.id}:${market}:${i.raw}`, source: s.id, sourceName: s.name, market })));
const tickers = (s, market) => cached(vols, s.id + market, 60000, () => s.tickers(market));

// Завантажити обсяги всіх бірж одночасно, а не по черзі
const volumes = markets => Promise.allSettled(Object.values(sources).flatMap(s => markets.map(m => tickers(s, m))));

export async function all() {
  const jobs = Object.values(sources).flatMap(s => s.markets.map(m => list(s, m)));
  const ok = (await Promise.allSettled(jobs)).filter(r => r.status === 'fulfilled').flatMap(r => r.value);
  // Акції та метали позначають Binance і OKX, для Bybit беремо ту саму позначку
  const tradfi = new Set(ok.filter(i => i.kind === 'tradfi').map(i => i.base));
  return ok.map(i => (i.market === 'perp' && tradfi.has(i.base) ? { ...i, kind: 'tradfi' } : i));
}

export async function asset(id) {
  const legs = legIds(id);
  if (legs.length === 2) {
    const [a, b] = await Promise.all(legs.map(asset));
    const [x, y] = await Promise.all([a, b].map(i => tickers(sources[i.source], i.market).then(t => t.get(i.raw)?.price, () => 0)));
    return makePair(a, b, x / y);
  }
  const [src, market] = id.split(':'), s = Object.hasOwn(sources, src) && sources[src];
  if (!s || !s.markets.includes(market)) throw Object.assign(new Error('Невідомий актив'), { status: 404 });
  const found = (await list(s, market)).find(i => i.id === id);
  if (!found) throw Object.assign(new Error('Такого активу на біржі немає'), { status: 404 });
  return found;
}

const NAMES = {
  GOLD: 'XAU', ЗОЛОТО: 'XAU', SILVER: 'XAG', СРІБЛО: 'XAG', NASDAQ: 'QQQ', НАСДАК: 'QQQ', SP500: 'SPY', 'S&P': 'SPY', СПУ: 'SPY',
  NVIDIA: 'NVDA', НВІДІА: 'NVDA', TESLA: 'TSLA', ТЕСЛА: 'TSLA', APPLE: 'AAPL', MICROSOFT: 'MSFT', GOOGLE: 'GOOGL', AMAZON: 'AMZN',
  WTI: 'CL', BRENT: 'BZ',
  BITCOIN: 'BTC', БІТКОЇН: 'BTC', ETHEREUM: 'ETH', ЕФІР: 'ETH',
};

// «btcusdt.p» -> BTCUSDT лише серед ф'ючерсів
function parse(text, market) {
  const q = text.trim().toUpperCase().replace(/[-/\s]/g, '');
  return /\.P?$/.test(q) ? [q.replace(/\.P?$/, ''), 'perp'] : [q, market];
}
// 0: саме те, що написали, 1: назва так починається, 2: текст десь усередині
function ranker(q) {
  const alias = q.length > 2 ? Object.entries(NAMES).filter(([n]) => n.startsWith(q)).map(([, b]) => b) : [];
  return { alias, rank: i => (i.base === q || i.base + i.quote === q || alias.includes(i.base) ? 0 : i.base.startsWith(q) ? 1 : 2) };
}
// Кожна біржа окремим рядком. Та сама пара стоїть поруч, першою біржа з найбільшим обсягом.
export function pairs(items, text, { market: only, quote } = {}) {
  const [q, market] = parse(text, only), { alias, rank } = ranker(q);
  const found = items.filter(i => (!market || i.market === market) && (!quote || i.quote === quote)
    && (!q || i.base.includes(q) || (i.base + i.quote).startsWith(q) || i.raw.replaceAll('-', '').startsWith(q) || alias.includes(i.base)));
  const pair = i => [i.base, i.quote, i.market].join('|'), total = new Map();
  for (const i of found) total.set(pair(i), (total.get(pair(i)) || 0) + i.volume);
  return found.toSorted((a, b) => rank(a) - rank(b) || total.get(pair(b)) - total.get(pair(a)) || pair(a).localeCompare(pair(b)) || b.volume - a.volume).slice(0, 120);
}
// «btcusdt/ethusdt»: дві частини парного графіка. «btc/usdt» це звичайна пара.
export function sides(text) {
  const s = text.split('/').map(x => x.trim());
  return s.length === 2 && s[0] && s[1] && !QUOTES.includes(parse(s[1])[0]) ? s : null;
}
// Пропонуємо однакове з однаковим: та сама біржа, спот зі спотом, ф'ючерс із ф'ючерсом. Різні біржі лише тоді, коли інакше ніяк.
export function couples(items, [left, right], only = {}) {
  const side = (text, max) => {
    const found = pairs(items, text, only), { rank } = ranker(parse(text)[0]), exact = found.filter(i => rank(i) === 0), bases = [...new Set(found.map(i => i.base))].slice(0, max);
    return exact.length ? exact : found.filter(i => bases.includes(i.base));
  };
  const L = side(left, 3), R = side(right, 8), p = [left, right].map(t => parse(t)[1] === 'perp'), typed = p[0] || p[1];
  const apart = (a, b) => (a.source === b.source ? 0 : 4) + ((typed ? (a.market === 'perp') === p[0] && (b.market === 'perp') === p[1] : a.market === b.market) ? 0 : 2) + (a.quote === b.quote ? 0 : 1);
  const groups = new Map(); // «BTC/ETH» -> варіанти
  for (const a of L) for (const b of R) {
    if (a.id === b.id) continue;
    const k = a.base + '/' + b.base, o = { a, b, far: apart(a, b), volume: Math.min(a.volume, b.volume) };
    if (groups.has(k)) groups.get(k).push(o); else groups.set(k, [o]);
  }
  return [...groups.values()].flatMap(g => {
    const near = Math.min(...g.map(o => o.far)), names = new Set();
    return g.filter(o => o.far === near).sort((x, y) => (x.a.market === 'perp') - (y.a.market === 'perp') || y.volume - x.volume)
      .filter(({ a, b }) => { const n = [a.market, a.quote, b.market, b.quote].join(); return near < 4 || (!names.has(n) && names.add(n)); });
  }).slice(0, 60).map(o => [o.a, o.b]);
}

export async function search(text, only = {}) {
  const two = sides(text), market = two ? only.market : parse(text, only.market)[1], markets = market ? [market] : ['spot', 'perp'], volume = new Map(), price = new Map();
  await volumes(markets);
  for (const s of Object.values(sources)) for (const m of markets) {
    for (const [raw, t] of await tickers(s, m).catch(() => [])) { volume.set(`${s.id}:${m}:${raw}`, t.volume); price.set(`${s.id}:${m}:${raw}`, t.price); }
  }
  const items = (await all()).map(i => ({ ...i, volume: volume.get(i.id) || 0 }));
  return two ? couples(items, two, only).map(([a, b]) => makePair(a, b, price.get(a.id) / price.get(b.id))) : pairs(items, text, only);
}

const middle = book => (book.bids[0][0] + book.asks[0][0]) / 2;
// Скільки грошей стоїть у межах band від середньої ціни
export function depth(book, band) {
  const mid = middle(book);
  const sum = side => side.reduce((s, [p, q]) => (Math.abs(p / mid - 1) <= band + 1e-12 ? s + p * q : s), 0);
  return sum(book.bids) + sum(book.asks);
}
// Біржа віддає обмежену кількість рівнів, тож отриманий стакан може не сягати 0,5%
export function coverage(book) {
  const mid = middle(book);
  const side = s => (s.length < book.limit ? Infinity : Math.abs(s.at(-1)[0] / mid - 1));
  return Math.min(side(book.bids), side(book.asks));
}

export async function compare(base, market, quote) {
  const mine = (await all()).filter(i => i.base === base && i.market === market && (!quote || i.quote === quote));
  await volumes([market]);
  const best = new Map(); // на кожній біржі беремо найбільшу за обсягом пару
  for (const i of mine) {
    const t = (await tickers(sources[i.source], market).catch(() => null))?.get(i.raw);
    const r = { ...i, volume: t?.volume || 0 };
    if (!best.has(i.source) || best.get(i.source).volume < r.volume) best.set(i.source, r);
  }
  const rows = await Promise.all([...best.values()].map(async r => {
    try {
      const book = await sources[r.source].book(r);
      return book.bids.length && book.asks.length ? { ...r, book } : r;
    } catch (e) { console.warn('book', r.id, e.message); return r; }
  }));
  const live = rows.filter(r => r.book);
  // Однакова смуга для всіх, інакше порівняння було б нечесним
  const band = Math.min(0.005, ...live.map(r => coverage(r.book)));
  const price = r => middle(r.book) / r.mult;
  const main = live.toSorted((a, b) => b.volume - a.volume)[0];
  const items = rows.map(r => {
    const { book, ...rest } = r;
    if (!book) return { ...rest, depth: null, spread: null, suspicious: false };
    return {
      ...rest, depth: depth(book, band), spread: (book.asks[0][0] / book.bids[0][0] - 1) * 100,
      // Той самий тикер, але ціна зовсім інша: найімовірніше, це інша монета
      suspicious: Math.abs(price(r) / price(main) - 1) > 0.1,
    };
  });
  return { band: band * 100, items: rank(items) };
}

// Стакан змінюється щосекунди. Коли глибина майже однакова (у межах 20%),
// вирішує обсяг за добу, інакше лідер стрибав би між біржами.
export function rank(items) {
  const top = Math.max(0, ...items.filter(i => !i.suspicious).map(i => i.depth ?? 0));
  const tier = i => (i.suspicious ? 2 : (i.depth ?? -1) >= top * 0.8 ? 0 : 1);
  return items.toSorted((a, b) => tier(a) - tier(b) || (tier(a) === 0 ? 0 : (b.depth ?? -1) - (a.depth ?? -1)) || b.volume - a.volume);
}
