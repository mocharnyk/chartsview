export const TF = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5 };
export const QUOTES = ['USDT', 'USDC', 'USD'];
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// Початок свічки. Тижні починаються з понеділка, а 1.01.1970 був четвер.
export const bucket = (t, tf) => {
  const shift = tf === '1w' ? 4 * 864e5 : 0;
  return Math.floor((t - shift) / TF[tf]) * TF[tf] + shift;
};

// 0.00010 -> 4, 1e-8 -> 8, 1 -> 0
export function decimals(tick) {
  const s = Number(tick).toFixed(14).replace(/0+$/, '');
  return s.endsWith('.') ? 0 : s.split('.')[1].length;
}

// 1000PEPE -> PEPE x1000, щоб порівнювати ту саму монету на різних біржах.
export function normBase(raw) {
  let m = raw.match(/^(1000000|100000|10000|1000)([A-Z].*)$/);
  if (m) return { base: m[2], mult: +m[1] };
  m = raw.match(/^([A-Z]{2,})(1000)$/);
  if (m) return { base: m[1], mult: +m[2] };
  return { base: raw, mult: 1 };
}

const pausedUntil = {};
export async function getJson(url) {
  const host = new URL(url).host;
  if ((pausedUntil[host] || 0) > Date.now()) throw new Error(`${host}: пауза через ліміт запитів`);
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (r.status === 429 || r.status === 418) {
    pausedUntil[host] = Date.now() + (Number(r.headers.get('retry-after')) || 60) * 1000;
    throw new Error(`${host}: перевищено ліміт запитів`);
  }
  if (!r.ok) throw new Error(`${host}: HTTP ${r.status} ${(await r.text()).slice(0, 150)}`);
  return r.json();
}

export function aggregate(rows, tf) {
  const out = [];
  for (const [t, o, h, l, c, v] of rows) {
    const b = bucket(t, tf), last = out[out.length - 1];
    if (last && last[0] === b) {
      last[2] = Math.max(last[2], h);
      last[3] = Math.min(last[3], l);
      last[4] = c;
      last[5] += v;
    } else out.push([b, o, h, l, c, v]);
  }
  return out;
}

// Кілька сторінок історії від нової до старої. Збій давнішої сторінки не губить уже отримане.
export async function pages(max, load) {
  let out = await load();
  for (let i = 1; i < max && out.length; i++) {
    const first = out[0][0];
    const older = (await load(first).catch(() => [])).filter(x => x[0] < first);
    if (!older.length) break;
    out = older.concat(out);
  }
  return out;
}
