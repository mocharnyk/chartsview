// Логотипи монет. Шукаємо по черзі: список активів Binance, значки OKX, список Binance Alpha.
// Картинки зберігаємо в себе (data/logos), тож браузер нікуди, крім нашого сервера, по них не ходить.
// Приймаємо лише PNG, JPEG і WebP з вузлів цих бірж. Bybit автоматичні запити до своїх списків не пускає.
import { mkdirSync } from 'node:fs';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOSTS = ['bin.bnbstatic.com', 'ex.bnbstatic.com', 'static.okx.com'], MAX = 300_000, DAY = 864e5, SOON = 10 * 6e4;
const LISTS = {
  main: ['https://www.binance.com/bapi/asset/v2/public/asset/asset/get-all-asset', rows => rows.map(x => [x.assetCode, x.logoUrl])],
  // У Binance Alpha назви не унікальні: беремо лише ті, що трапляються один раз, щоб не показати чужий значок
  alpha: ['https://www.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/cex/alpha/all/token/list', rows => {
    const n = new Map();
    for (const x of rows) n.set(x.symbol, (n.get(x.symbol) || 0) + 1);
    return rows.filter(x => n.get(x.symbol) === 1).map(x => [x.symbol, x.iconUrl]);
  }],
};
const okx = coin => `https://static.okx.com/cdn/oksupport/asset/currency/icon/${coin.toLowerCase()}.png`;

export const coinName = s => (typeof s === 'string' && /^[A-Z0-9]{1,15}$/.test(s) ? s : null);
// Тип картинки за першими байтами, а не за назвою файлу
export function kind(b) {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return 'png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}
export const allowed = url => { try { const u = new URL(url); return u.protocol === 'https:' && HOSTS.includes(u.host); } catch { return false; } };

// Повертає функцію logo(coin) -> { data, type } | { none: true } (такого логотипа немає) | { later: true } (зараз не вийшло)
export function logoStore(dir = join(process.env.DATA_DIR || fileURLToPath(new URL('../data', import.meta.url)), 'logos'), get = fetch) {
  mkdirSync(dir, { recursive: true });
  const lists = Object.fromEntries(Object.keys(LISTS).map(k => [k, { urls: new Map(), at: -Infinity, loading: null, ready: false }]));
  const jobs = new Map(), skip = new Map(), queue = [];
  let busy = 0;
  // Не більше чотирьох завантажень одночасно
  const slot = async fn => { if (busy >= 4) await new Promise(r => queue.push(r)); busy++; try { return await fn(); } finally { busy--; queue.shift()?.(); } };
  // Список оновлюється раз на добу; якщо не вийшло, лишається старий, а нова спроба за 10 хвилин
  async function catalog(name) {
    const s = lists[name], [url, pick] = LISTS[name];
    if (Date.now() - s.at < DAY) return s;
    s.loading ||= (async () => {
      try {
        const r = await get(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const rows = (await r.json()).data;
        if (!Array.isArray(rows)) throw new Error('несподівана відповідь');
        s.urls = new Map(pick(rows).filter(([coin, link]) => coinName(coin) && allowed(link)));
        s.at = Date.now(); s.ready = true;
      } catch (e) { s.at = Date.now() - DAY + SOON; console.warn(`logos: список ${name},`, e.message); }
      finally { s.loading = null; }
    })();
    await s.loading;
    return s;
  }
  // Картинка за адресою: Buffer, або null, якщо її там точно немає чи це не картинка; мережеві збої кидають помилку
  const grab = url => slot(async () => {
    const r = await get(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (r.status === 404 || r.status === 403) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (Number(r.headers.get('content-length')) > MAX) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length <= MAX && kind(b) ? b : null;
  });
  async function load(coin, file) {
    const from = name => async () => { const s = await catalog(name); if (!s.ready) throw new Error('немає списку'); return s.urls.get(coin); };
    let unsure = false;
    for (const find of [from('main'), () => okx(coin), from('alpha')]) {
      try {
        const url = await find(), b = url && allowed(url) ? await grab(url) : null;
        if (!b) continue;
        await writeFile(file + '.tmp', b); await rename(file + '.tmp', file);
        return { data: b, type: 'image/' + kind(b) };
      } catch { unsure = true; } // це джерело зараз недоступне: пробуємо наступне, а «немає» не запам'ятовуємо
    }
    const out = unsure ? { later: true } : { none: true };
    skip.set(coin, { until: Date.now() + (unsure ? SOON : DAY), out });
    return out;
  }
  return async function logo(name) {
    const coin = coinName(name);
    if (!coin) return { none: true };
    const file = join(dir, 'c-' + coin), b = await readFile(file).catch(() => null), type = b && kind(b);
    if (type) return { data: b, type: 'image/' + type };
    const s = skip.get(coin);
    if (s?.until > Date.now()) return s.out;
    if (!jobs.has(coin)) jobs.set(coin, load(coin, file).finally(() => jobs.delete(coin)));
    return jobs.get(coin);
  };
}
