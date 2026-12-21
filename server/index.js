import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { sources, asset, search, compare, cached } from './catalog.js';
import { rangeProfile, rangeSums } from './profile.js';
import { candles, getState, setState, stats, worker } from './store.js';
import { user, profiles, addProfile, renameProfile, removeProfile, cleanLists, cleanFlags } from './users.js';
import { TF } from './util.js';
import { legIds, baseTf, live, pairQuote } from './pair.js';
import { loadDays, dayChange } from './day.js';
import { gate } from './gate.js';
import { alerts, startAlerts } from './alerts.js';
import { market, startMarket } from './market.js';
import { logoStore } from './logos.js';

const PORT = Number(process.env.PORT) || 8787;
const SITE = { host: (process.env.PUBLIC_HOST || '').toLowerCase(), key: process.env.ACCESS_KEY || '' };
const bad = (m, status = 400) => Object.assign(new Error(m), { status });
const STATE_KEY = /^(lists|prefs|flags|drawings:\S{3,120})$/;
const who = q => user(q.get('u') || 'local');

const histories = new Map();
const logo = logoStore();
const api = {
  'GET /api/search': q => search(q.get('q') || '', { market: q.get('market'), quote: q.get('quote') }),
  'GET /api/market': q => market(Object.fromEntries(['kind', 'period', 'sort', 'source', 'min'].map(k => [k, q.get(k)]))),
  'GET /api/compare': q => compare(q.get('base') || '', q.get('market') === 'spot' ? 'spot' : 'perp', q.get('quote')),
  // Усе потрібне для запуску сторінки одним запитом: профілі, списки, налаштування й активи з них
  'GET /api/boot': async q => {
    const list = profiles(), me = list.find(p => p.id === q.get('u'))?.id || (list.length === 1 ? list[0].id : null);
    if (!me) return { profiles: list, me: null };
    const lists = getState(me, 'lists'), prefs = getState(me, 'prefs');
    const ids = [...new Set([...(lists || []).flatMap(l => l.items), ...(prefs?.panes || []).map(p => p?.asset)])].filter(id => typeof id === 'string' && id).slice(0, 300);
    return { profiles: list, me, lists, prefs, flags: getState(me, 'flags'), assets: (await Promise.allSettled(ids.map(asset))).filter(r => r.status === 'fulfilled').map(r => r.value) };
  },
  'GET /api/assets': async q => {
    const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 200);
    return (await Promise.allSettled(ids.map(asset))).filter(r => r.status === 'fulfilled').map(r => r.value);
  },
  'GET /api/candles': async q => {
    const tf = q.get('tf'), end = q.get('end') ? Number(q.get('end')) : undefined;
    if (!Object.hasOwn(TF, tf) || Number.isNaN(end)) throw bad('Невірний запит');
    const limit = Math.min(5000, Math.max(1, Math.floor(Number(q.get('limit'))) || 1000));
    return candles(await asset(q.get('id') || ''), tf, end, limit);
  },
  'GET /api/derivs': async q => {
    const a = await asset(q.get('id') || '');
    return a.market === 'perp' ? sources[a.source].derivs(a) : null;
  },
  // Історія фандингу ('funding', частка) або відкритого інтересу ('oi', у монетах)
  'GET /api/history': async q => {
    const a = await asset(q.get('id') || ''), tf = q.get('tf'), kind = q.get('kind') === 'funding' ? 'funding' : 'oi';
    if (!Object.hasOwn(TF, tf)) throw bad('Невірний таймфрейм');
    if (a.market !== 'perp') return [];
    return cached(histories, [a.id, kind, kind === 'oi' ? tf : ''].join('|'), 60000, () => sources[a.source].history(a, kind, tf));
  },
  'GET /api/profile': async q => {
    const from = Number(q.get('from')), to = Number(q.get('to')), rows = Math.round(Number(q.get('rows')));
    if (!(to > from) || !(rows >= 10 && rows <= 200)) throw bad('Невірний діапазон');
    return rangeProfile(await asset(q.get('id') || ''), from, to, rows);
  },
  'GET /api/vwap': async q => {
    const from = Number(q.get('from')), to = Number(q.get('to'));
    if (!(to > from && from > 0)) throw bad('Невірний діапазон');
    return rangeSums(await asset(q.get('id') || ''), from, to);
  },
  'PUT /api/subs': (q, body) => subscribe(q.get('cid') || '', body),
  'GET /api/stats': () => stats(),
  'GET /api/profiles': () => profiles(),
  'PUT /api/profiles': (q, body) => {
    const id = String(body?.id || '');
    let added;
    if (body?.op === 'add') added = addProfile(body.name).id;
    else if (body?.op === 'rename') renameProfile(id, body.name);
    else if (body?.op === 'remove') { removeProfile(id); for (const c of clients.values()) if (c.user === id) send(c.res, 'gone', id); }
    else throw bad('Невірна дія');
    return { list: profiles(), added };
  },
  'GET /api/alerts': q => alerts.view(who(q)),
  'PUT /api/alerts': (q, body) => alerts.change(who(q), body),
  'GET /api/state': q => getState(who(q), q.get('key') || ''),
  'PUT /api/state': async (q, body) => {
    const key = q.get('key') || '', u = who(q);
    if (key === 'watchlist') throw bad('термінал оновлено, натисніть F5'); // сторінка попередньої версії
    if (!STATE_KEY.test(key)) throw bad('Невірний ключ');
    setState(u, key, key === 'lists' ? await cleanLists(body, getState(u, key) || [], asset) : key === 'flags' ? cleanFlags(body) : body);
    // Інші вікна цього профілю мають одразу побачити зміни, інакше їхня стара копія затерла б нові малюнки
    if (key !== 'prefs') for (const [cid, c] of clients) if (c.user === u && cid !== q.get('cid')) send(c.res, 'state', key);
    return { ok: true };
  },
};

// ---- живий потік у браузер ----
// Одне з'єднання на сторінку. Які графіки відкриті, сторінка повідомляє через PUT /api/subs.
const clients = new Map(); // id з'єднання -> { res, user, subs: Map("актив|тф" -> відписка) }
let lastQuotes = {}, quoting = false;
const send = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
function stream(q, res) {
  const cid = randomUUID(), c = { res, user: who(q), subs: new Map() };
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  clients.set(cid, c);
  res.on('close', () => { clients.delete(cid); for (const stop of c.subs.values()) stop(); c.subs.clear(); });
  send(res, 'hello', cid);
  send(res, 'quotes', lastQuotes);
}
const listen = (a, tf, cb) => (a.legs ? live(a.legs.map(l => ({ stream: f => sources[l.source].stream(l, baseTf(tf), f), seed: async () => (await candles(l, baseTf(tf), undefined, 8)).bars })), tf, cb)
  : sources[a.source].stream(a, tf, cb));
async function subscribe(cid, keys) {
  const c = clients.get(cid);
  if (!c) throw bad('З’єднання вже закрите', 410);
  if (!Array.isArray(keys) || keys.length > 8) throw bad('Невірний список');
  const want = new Map();
  for (const k of new Set(keys.map(String))) {
    const [id, tf] = k.split('|');
    if (!Object.hasOwn(TF, tf)) throw bad('Невірний таймфрейм');
    want.set(k, [await asset(id), tf]);
  }
  if (!clients.has(cid)) return { ok: true };
  for (const [k, stop] of c.subs) if (!want.has(k)) { stop(); c.subs.delete(k); }
  for (const [k, [a, tf]] of want) {
    if (!c.subs.has(k)) c.subs.set(k, listen(a, tf, b => (b ? send(c.res, 'bar', { k, b }) : send(c.res, 'resync', k))));
  }
  quotes();
  return { ok: true };
}
async function quotes() {
  if (quoting || !clients.size) return;
  quoting = true;
  try {
    const groups = {}, want = new Set([...[...new Set([...clients.values()].map(c => c.user))].flatMap(u => (getState(u, 'lists') || []).flatMap(l => l.items)), ...[...clients.values()].flatMap(c => [...c.subs.keys()].map(k => k.split('|')[0]))]);
    for (const id of new Set([...want].flatMap(legIds))) {
      const [s, m, ...rest] = id.split(':');
      ((groups[s] ??= {})[m] ??= []).push(rest.join(':'));
    }
    const out = {};
    await Promise.allSettled(Object.entries(groups).flatMap(([s, ms]) => Object.entries(ms).map(async ([m, raws]) => {
      const t = await sources[s].tickers(m, raws);
      for (const r of raws) if (t.has(r)) out[`${s}:${m}:${r}`] = t.get(r);
    })));
    await loadDays(Object.keys(out));
    for (const id in out) out[id] = { ...out[id], change: dayChange(id, out[id].price) };
    for (const id of want) { const [a, b] = legIds(id).map(x => out[x]); if (a && b) out[id] = pairQuote(a, b); }
    lastQuotes = out;
    for (const c of clients.values()) send(c.res, 'quotes', out);
  } finally { quoting = false; }
}
setInterval(quotes, 5000);
// Latest prices by asset id: one request per exchange and market
async function prices(ids) {
  const groups = {}, out = new Map();
  for (const id of ids) { const [s, m, ...rest] = id.split(':'); if (Object.hasOwn(sources, s) && rest.length) ((groups[s] ??= {})[m] ??= []).push(rest.join(':')); }
  await Promise.allSettled(Object.entries(groups).flatMap(([s, ms]) => Object.entries(ms).map(async ([m, raws]) => {
    const t = await sources[s].tickers(m, raws);
    for (const r of raws) if (t.has(r)) out.set(`${s}:${m}:${r}`, t.get(r).price);
  })));
  return out;
}
startMarket();
startAlerts({ listen, prices, contact: 'https://' + (SITE.host || 'localhost'), tell: (u, ev, data) => { for (const c of clients.values()) if (c.user === u) send(c.res, ev, data); } });

// ---- http ----
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const FILES = new Map([
  ['/', 'public/index.html'],
  ...['app.js', 'view.js', 'style.css', 'indicators.js', 'drawings.js', 'legend.js', 'levels.js', 'theme.js', 'ranges.js', 'scale.js', 'icons.js', 'shot.js', 'phone.js', 'alerts.js', 'replay.js', 'order.js', 'strip.js', 'objects.js', 'settings.js', 'scan.js', 'i18n.js', 'en.js', 'sw.js', 'icon.svg', 'icon-m-180.png', 'icon-m-192.png', 'icon-m-512.png', 'icon-m-mask.png', 'app.webmanifest'].map(f => ['/' + f, 'public/' + f]),
  ['/klinecharts.js', 'node_modules/klinecharts/dist/umd/klinecharts.min.js'],
]);
// Браузер починає качати всі модулі разом зі сторінкою, а не дізнається про них по черзі
const PRELOAD = [...FILES.keys()].filter(p => p.endsWith('.js') && !['/sw.js', '/klinecharts.js'].includes(p)).map(p => `<link rel="modulepreload" href="${p}">`).join('\n');
async function readBody(req) {
  const parts = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 2e6) throw bad('Забагато даних', 413); parts.push(c); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw bad('Невірний JSON'); }
}
http.createServer(async (req, res) => {
  try {
    const pass = gate(req, SITE);
    if (pass.deny) throw bad(pass.deny === 404 ? 'Не знайдено' : 'Заборонено', pass.deny);
    if (pass.cookie) { res.writeHead(302, { location: '/', 'set-cookie': pass.cookie, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); return res.end(); }
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/api/stream') return stream(u.searchParams, res);
    if (req.method === 'GET' && u.pathname.startsWith('/logo/')) { // логотип монети; коли його немає, сторінка лишає кружечок з літерами
      const x = await logo(u.pathname.slice(6));
      res.writeHead(x.data ? 200 : 404, x.data ? { 'content-type': x.type, 'cache-control': 'private, max-age=2592000', 'x-content-type-options': 'nosniff' } : { 'cache-control': x.none ? 'private, max-age=86400' : 'no-store' });
      return res.end(x.data);
    }
    const fn = api[`${req.method} ${u.pathname}`];
    if (fn) {
      const out = await fn(u.searchParams, req.method === 'PUT' ? await readBody(req) : undefined);
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(out));
    }
    const f = FILES.get(u.pathname);
    if (!f) throw bad('Не знайдено', 404);
    let data = await readFile(new URL('../' + f, import.meta.url));
    // На iPhone застосунок має власні cookie, тому стартує з посилання для входу (сюди доходять лише ті, хто вже ввійшов)
    if (SITE.key && u.pathname === '/app.webmanifest') data = JSON.stringify({ ...JSON.parse(data), start_url: '/enter/' + SITE.key });
    if (u.pathname === '/') data = String(data).replace('</head>', PRELOAD + '\n</head>');
    // Файл не змінився: браузер бере свою копію, сервер відповідає одним рядком
    const tag = createHash('sha1').update(data).digest('base64url').slice(0, 20), head = { etag: `"${tag}"`, 'cache-control': 'no-cache' };
    if ((req.headers['if-none-match'] || '').includes(tag)) { res.writeHead(304, head); return res.end(); }
    res.writeHead(200, { ...head, 'content-type': MIME[extname(f)] + '; charset=utf-8' });
    res.end(data);
  } catch (e) {
    if (!e.status) console.warn(req.url, e.message);
    if (res.headersSent) return res.end();
    res.writeHead(e.status || 502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Термінал: http://localhost:${PORT}`));
search('').catch(() => {}); // прогріти списки
worker().catch(e => { console.error(e); process.exit(1); });
