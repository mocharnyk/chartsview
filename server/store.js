import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sources, asset } from './catalog.js';
import { TF, bucket, aggregate, sleep } from './util.js';
import { legIds, ratios, weeks } from './pair.js';

const dir = process.env.DATA_DIR || fileURLToPath(new URL('../data', import.meta.url));
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, 'terminal.db'));
db.exec(`PRAGMA auto_vacuum=INCREMENTAL; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS state(user TEXT, key TEXT, value TEXT, PRIMARY KEY(user,key)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS assets(n INTEGER PRIMARY KEY, id TEXT UNIQUE, orphaned INTEGER);
CREATE TABLE IF NOT EXISTS ranges(n INTEGER, tf TEXT, lo INTEGER, hi INTEGER, complete INTEGER DEFAULT 0, PRIMARY KEY(n,tf)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS candles(n INTEGER, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, PRIMARY KEY(n,tf,t)) WITHOUT ROWID;`);
const Q = Object.fromEntries(Object.entries({
  get: 'SELECT value FROM state WHERE user=? AND key=?',
  set: 'INSERT INTO state VALUES(?,?,?) ON CONFLICT DO UPDATE SET value=excluded.value',
  lists: "SELECT value FROM state WHERE key='lists'",
  drop: 'DELETE FROM state WHERE user=? AND key=?',
  dropAll: 'DELETE FROM state WHERE user=?',
  asset: 'SELECT * FROM assets WHERE id=?',
  assets: 'SELECT * FROM assets',
  addAsset: 'INSERT INTO assets(id) VALUES(?)',
  orphan: 'UPDATE assets SET orphaned=? WHERE n=?',
  range: 'SELECT * FROM ranges WHERE n=? AND tf=?',
  setRange: 'INSERT INTO ranges VALUES(?,?,?,?,?) ON CONFLICT DO UPDATE SET lo=excluded.lo,hi=excluded.hi,complete=excluded.complete',
  put: 'INSERT INTO candles VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO UPDATE SET o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v',
  read: 'SELECT t,o,h,l,c,v FROM candles WHERE n=? AND tf=? AND t>=? AND t<=? ORDER BY t',
  trim: 'DELETE FROM candles WHERE n=? AND tf=? AND t<?',
}).map(([k, sql]) => [k, db.prepare(sql)]));
const tx = fn => {
  db.exec('BEGIN');
  try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
};

export const getState = (user, key) => { const r = Q.get.get(user, key); return r ? JSON.parse(r.value) : null; };
export const setState = (user, key, value) => {
  Q.set.run(user, key, JSON.stringify(value));
  if (key === 'lists') reconcile();
};
export const dropState = (user, key) => { if (key) Q.drop.run(user, key); else { Q.dropAll.run(user); reconcile(); } };

const DAY = 864e5, GRACE = 7 * DAY;
const KEEP = { '1m': 90 * DAY, '1h': Infinity, '1d': Infinity };
// Зберігаємо три базові таймфрейми, решту рахуємо з них
const BASE = { '1m': '1m', '5m': '1m', '15m': '1m', '30m': '1m', '1h': '1h', '4h': '1h', '1d': '1d', '1w': '1d' };

// Свічки зберігаються лише для активів, які є хоча б в одному вотчлісті. Від парного графіка зберігаються обидві складові.
export function reconcile(now = Date.now()) {
  const want = new Set(Q.lists.all().flatMap(r => JSON.parse(r.value)).flatMap(l => l.items).flatMap(legIds));
  for (const id of want) if (!Q.asset.get(id)) Q.addAsset.run(id);
  for (const a of Q.assets.all()) {
    if (want.has(a.id)) { if (a.orphaned) Q.orphan.run(null, a.n); }
    else if (!a.orphaned) Q.orphan.run(now, a.n);
    else if (now - a.orphaned > GRACE) {
      tx(() => { for (const t of ['candles', 'ranges', 'assets']) db.prepare(`DELETE FROM ${t} WHERE n=?`).run(a.n); });
      db.exec('PRAGMA incremental_vacuum');
    }
  }
}

function save(n, tf, rows, lo, hi, complete) {
  tx(() => {
    for (const r of rows) Q.put.run(n, tf, ...r);
    Q.setRange.run(n, tf, lo, hi, complete ? 1 : 0);
  });
}

// Дописати свіжі свічки. Діапазон lo..hi завжди суцільний, без пропусків.
const syncing = new Map();
function syncTail(n, a, tf) {
  const k = n + tf;
  if (!syncing.has(k)) syncing.set(k, tail(n, a, tf).finally(() => syncing.delete(k)));
  return syncing.get(k);
}
async function tail(n, a, tf) {
  const src = sources[a.source], r = Q.range.get(n, tf);
  if (!r) {
    const rows = await src.candles(a, tf, { limit: src.pageSize });
    if (rows.length) save(n, tf, rows, rows[0][0], rows.at(-1)[0], false);
    return;
  }
  const missing = Math.ceil((Date.now() - r.hi) / TF[tf]) + 1;
  let rows = await src.candles(a, tf, { limit: Math.min(src.pageSize, Math.max(missing, 2)) });
  while (rows.length && rows[0][0] > r.hi) { // сервер довго був вимкнений
    const older = await src.candles(a, tf, { end: rows[0][0] - 1, limit: src.pageSize });
    if (!older.length) break;
    rows = older.concat(rows);
    await sleep(250);
  }
  const cur = Q.range.get(n, tf); // поки чекали, історія могла дорости вниз
  if (rows.length && cur) save(n, tf, rows.filter(x => x[0] >= r.hi), cur.lo, Math.max(cur.hi, rows.at(-1)[0]), cur.complete);
}

async function backfill(n, a, tf) {
  const src = sources[a.source], r = Q.range.get(n, tf);
  if (!r || r.complete || r.lo <= Date.now() - KEEP[tf]) return false;
  const rows = await src.candles(a, tf, { end: r.lo - 1, limit: src.pageSize });
  const cur = Q.range.get(n, tf);
  if (!cur) return false;
  save(n, tf, rows, rows.length ? rows[0][0] : cur.lo, cur.hi, !rows.length);
  return rows.length > 0;
}

// n денних свічок одного активу: біржа віддає їх сторінками
async function days(a, end, n) {
  let r = await candles(a, '1d', end, n), bars = r.bars;
  for (let i = 1; i < 12 && r.more && r.bars.length && bars.length < n; i++) { r = await candles(a, '1d', bars[0][0] - 1, n - bars.length); bars = r.bars.concat(bars); }
  return { bars, more: r.more && r.bars.length > 0 };
}
async function pairCandles(a, tf, end, limit) {
  const week = tf === '1w', [x, y] = await Promise.all(a.legs.map(l => (week ? days(l, end, limit * 7) : candles(l, tf, end, limit))));
  const more = x.more && y.more, rows = ratios(x.bars, y.bars);
  return { bars: week ? weeks(rows, more) : rows, more, from: 'pair' };
}

export async function candles(a, tf, end, limit) {
  if (a.legs) return pairCandles(a, tf, end, limit);
  const src = sources[a.source], rec = Q.asset.get(a.id), base = BASE[tf];
  if (rec && Q.range.get(rec.n, base)) {
    if (!end) await syncTail(rec.n, a, base).catch(e => console.warn('tail', a.id, e.message));
    const r = Q.range.get(rec.n, base);
    const to = end ?? r.hi, from = bucket(to, tf) - (limit - 1) * TF[tf];
    if (r.hi + TF[base] > to && (from >= r.lo || r.complete)) {
      const rows = Q.read.all(rec.n, base, from, to).map(x => [x.t, x.o, x.h, x.l, x.c, x.v]);
      return { bars: tf === base ? rows : aggregate(rows, tf), more: from > r.lo || !r.complete, from: 'db' };
    }
  }
  const bars = await src.candles(a, tf, { end, limit: Math.min(limit, src.pageSize) });
  return { bars, more: bars.length > 0, from: 'exchange' };
}

export function stats() {
  const s = p => Object.values(db.prepare('PRAGMA ' + p).get())[0];
  return {
    bytes: s('page_count') * s('page_size'),
    assets: Q.assets.all().map(a => ({ id: a.id, orphaned: a.orphaned })), // свічок не рахуємо: на великій базі це зупиняло сервер на секунди
  };
}

export async function worker() {
  let lastClean = 0, lastSlow = 0;
  for (;;) {
    const started = Date.now(), slow = started - lastSlow > 5 * 6e4;
    if (slow) lastSlow = started;
    if (started - lastClean > 36e5) {
      lastClean = started;
      reconcile();
      for (const { n } of Q.assets.all()) {
        const r = Q.range.get(n, '1m'), cut = bucket(started - KEEP['1m'], '1m');
        if (r && r.lo < cut - DAY) tx(() => { Q.trim.run(n, '1m', cut); Q.setRange.run(n, '1m', cut, r.hi, 0); });
      }
    }
    const active = () => Q.assets.all().filter(a => !a.orphaned);
    for (const rec of active()) {
      try {
        const a = await asset(rec.id);
        for (const tf of ['1d', '1h', '1m']) {
          if (tf === '1m' || slow || !Q.range.get(rec.n, tf)) { await syncTail(rec.n, a, tf); await sleep(100); }
        }
      } catch (e) { console.warn('sync', rec.id, e.message); }
    }
    // Решту хвилини докачуємо давню історію, спершу старші таймфрейми
    for (let busy = true; busy && Date.now() - started < 6e4;) {
      busy = false;
      for (const tf of ['1d', '1h', '1m']) {
        for (const rec of active()) {
          if (Date.now() - started > 6e4) break;
          try {
            if (await backfill(rec.n, await asset(rec.id), tf)) { busy = true; await sleep(300); }
          } catch (e) { console.warn('backfill', rec.id, tf, e.message); await sleep(1000); }
        }
        if (busy) break;
      }
    }
    await sleep(Math.max(1000, 6e4 - (Date.now() - started)));
  }
}
