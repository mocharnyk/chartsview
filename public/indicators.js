import { tr } from './i18n.js';
import { C } from './theme.js';
import { sessions, openInterest, funding } from './levels.js';

// Відкриті графіки: за номером і за об'єктом бібліотеки
export const views = new Map();

// Формули як у TradingView: RSI за Вайлдером, MACD без множника 2, VWAP від початку доби UTC.
export const sma = (v, n) => { let s = 0; return v.map((x, i) => { s += x; if (i >= n) s -= v[i - n]; return i >= n - 1 ? s / n : undefined; }); };
export function smooth(v, n, k) { // перше значення: середнє за n
  const out = Array(v.length).fill(undefined);
  const start = v.findIndex(x => x !== undefined);
  if (start < 0 || v.length < start + n) return out;
  let p = 0;
  for (let i = start; i < start + n; i++) p += v[i] / n;
  out[start + n - 1] = p;
  for (let i = start + n; i < v.length; i++) out[i] = p += (v[i] - p) * k;
  return out;
}
export const ema = (v, n) => smooth(v, n, 2 / (n + 1));
export function rsi(v, n) {
  const d = i => (i ? v[i] - v[i - 1] : undefined);
  const up = smooth(v.map((_, i) => i ? Math.max(d(i), 0) : undefined), n, 1 / n), dn = smooth(v.map((_, i) => i ? Math.max(-d(i), 0) : undefined), n, 1 / n);
  return up.map((u, i) => u === undefined ? undefined : dn[i] === 0 ? (u === 0 ? 50 : 100) : 100 - 100 / (1 + u / dn[i]));
}
export function macd(v, f, s, g) {
  const a = ema(v, f), b = ema(v, s), dif = v.map((_, i) => b[i] === undefined || a[i] === undefined ? undefined : a[i] - b[i]), sig = ema(dif, g);
  return dif.map((x, i) => ({ dif: x, sig: sig[i], hist: sig[i] === undefined ? undefined : x - sig[i] }));
}
export function boll(v, n, m) {
  const mid = sma(v, n);
  return mid.map((x, i) => {
    if (x === undefined) return {};
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (v[j] - x) ** 2;
    const d = Math.sqrt(s / n) * m;
    return { mid: x, up: x + d, dn: x - d };
  });
}
export function vwap(bars) {
  if (bars.length > 1 && bars[1].timestamp - bars[0].timestamp >= 864e5) return bars.map(() => ({}));
  let day, pv = 0, vol = 0;
  return bars.map(b => {
    const d = Math.floor(b.timestamp / 864e5);
    if (d !== day) { day = d; pv = vol = 0; }
    pv += (b.high + b.low + b.close) / 3 * b.volume; vol += b.volume;
    return vol ? { vwap: pv / vol } : {};
  });
}

const close = d => d.map(b => b.close);
const lines = (tag, ps) => ps.map((p, i) => ({ key: 'l' + i, title: `${tag} ${p}: `, type: 'line' }));
const colors = (...c) => ({ lines: c.map(color => ({ color, size: 1, style: 'solid', smooth: false, dashedValue: [2, 2] })) });
const multi = fn => (d, ind) => { const s = ind.calcParams.map(p => fn(close(d), p)); return d.map((_, i) => Object.fromEntries(s.map((x, j) => ['l' + j, x[i]]))); };

// main: на самому графіку, інакше в окремій панелі. short: підпис на графіку. perp: є лише у ф'ючерсів. vol: потрібен обсяг.
export const LIST = [
  { name: 'T_MA', short: 'MA', title: tr`MA, проста середня`, group: tr`На графіку`, main: true, params: [50, 200] },
  { name: 'T_EMA', short: 'EMA', title: tr`EMA, експоненційна середня`, main: true, params: [20, 50], on: true },
  { name: 'T_BOLL', short: 'BB', title: 'Bollinger Bands', main: true, params: [20, 2], fixed: true },
  { name: 'T_VWAP', short: 'VWAP', title: tr`VWAP, за добу`, main: true, params: [], vol: true },
  { name: 'T_DAY', short: tr`Рівні дня`, title: tr`Рівні дня: вчора й відкриття`, group: tr`Рівні та обсяг за цінами`, main: true, levels: 'day', params: [], on: true },
  { name: 'T_WEEK', short: tr`Рівні тижня`, title: tr`Рівні тижня`, main: true, levels: 'week', params: [] },
  { name: 'T_MONTH', short: tr`Рівні місяця`, title: tr`Рівні місяця`, main: true, levels: 'month', params: [] },
  { name: 'T_SESS', short: tr`Сесії`, title: tr`Сесії: Азія, Лондон, Нью-Йорк (до 1г)`, main: true, params: [] },
  { name: 'T_PROF', short: tr`Профіль обсягу`, title: tr`Профіль обсягу видимої частини`, main: true, params: [], vol: true },
  { name: 'T_VOL', short: tr`Обсяг`, title: tr`Обсяг унизу графіка ціни`, main: true, params: [], on: true, vol: true },
  { name: 'VOL', short: tr`Обсяг`, title: tr`Обсяг окремою панеллю`, group: tr`Окремі панелі`, params: [], vol: true },
  { name: 'T_RSI', short: 'RSI', title: 'RSI', params: [14], on: true, fixed: true },
  { name: 'T_MACD', short: 'MACD', title: 'MACD', params: [12, 26, 9], fixed: true },
  { name: 'T_OI', short: tr`Відкр. інтерес`, title: tr`Відкритий інтерес, у монетах`, params: [], perp: true },
  { name: 'T_FUND', short: tr`Фандинг, %`, title: tr`Фандинг`, params: [], perp: true },
];

// Викликається знову після зміни стилю, щоб лінії взяли нові кольори
export function register(kc) {
  const PAL = [C.gold, C.blue, C.violet, C.teal, C.orange];
  // Підписи на графіку малює legend.js. Бібліотека викликає цю функцію після кожного перемалювання, тож числа завжди свіжі.
  const quiet = { createTooltipDataSource: ({ chart }) => { views.get(chart)?.legend.paint(); return { name: '', calcParamsText: '', features: [], legends: [] }; } };
  const price = { ...quiet, series: 'price', precision: 2, shouldOhlc: false };
  kc.registerIndicator({ ...price, name: 'T_MA', shortName: 'MA', calcParams: [50, 200], styles: colors(...PAL), regenerateFigures: p => lines('MA', p), calc: multi(sma) });
  kc.registerIndicator({ ...price, name: 'T_EMA', shortName: 'EMA', calcParams: [20, 50], styles: colors(...PAL.slice(1), PAL[0]), regenerateFigures: p => lines('EMA', p), calc: multi(ema) });
  kc.registerIndicator({ ...price, name: 'T_BOLL', shortName: 'BB', calcParams: [20, 2], styles: colors(C.dim, C.orange, C.dim),
    figures: [{ key: 'up', title: tr`Верх: `, type: 'line' }, { key: 'mid', title: tr`Середня: `, type: 'line' }, { key: 'dn', title: tr`Низ: `, type: 'line' }],
    calc: (d, i) => boll(close(d), ...i.calcParams) });
  kc.registerIndicator({ ...quiet, name: 'VOL', shortName: tr`Обсяг`, series: 'volume', precision: 0, shouldFormatBigNumber: true, minValue: 0,
    figures: [{ key: 'v', title: '', type: 'bar', baseValue: 0, styles: ({ data }) => ({ style: 'fill', color: (data.current?.up ? C.up : C.down) + '70' }) }],
    calc: d => d.map(b => ({ v: b.volume, up: b.close >= b.open })) });
  kc.registerIndicator({ ...price, name: 'T_VWAP', shortName: 'VWAP', styles: colors(C.teal), figures: [{ key: 'vwap', title: 'VWAP: ', type: 'line' }], calc: vwap });
  kc.registerIndicator({ ...quiet, name: 'T_RSI', shortName: 'RSI', precision: 2, calcParams: [14], minValue: 0, maxValue: 100, styles: colors(C.violet),
    figures: [{ key: 'rsi', title: 'RSI: ', type: 'line' }], calc: (d, i) => rsi(close(d), i.calcParams[0]).map(x => ({ rsi: x })),
    draw: ({ ctx, bounding, yAxis }) => {
      ctx.save(); ctx.strokeStyle = C.dim + '80'; ctx.setLineDash([4, 4]);
      for (const l of [30, 70]) { const y = Math.round(yAxis.convertToPixel(l)) + .5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(bounding.width, y); ctx.stroke(); }
      ctx.restore(); return false;
    } });
  kc.registerIndicator({ ...quiet, name: 'T_MACD', shortName: 'MACD', precision: 4, calcParams: [12, 26, 9], styles: colors(C.blue, C.orange),
    figures: [{ key: 'dif', title: 'MACD: ', type: 'line' }, { key: 'sig', title: tr`Сигнал: `, type: 'line' },
      { key: 'hist', title: tr`Гіст.: `, type: 'bar', baseValue: 0, styles: ({ data }) => { const c = data.current?.hist ?? 0, p = data.prev?.hist ?? 0; return { style: 'fill', color: (c >= 0 ? C.up : C.down) + (Math.abs(c) >= Math.abs(p) ? 'cc' : '66') }; } }],
    calc: (d, i) => macd(close(d), ...i.calcParams) });

  // Ці індикатори беруть дані не зі свічок, а з власника графіка (view)
  for (const [name, kind] of [['T_DAY', 'day'], ['T_WEEK', 'week'], ['T_MONTH', 'month']]) {
    kc.registerIndicator({ ...price, name, shortName: '', draw: p => { drawLevels(p, kind); return true; } });
  }
  kc.registerIndicator({ ...price, name: 'T_SESS', shortName: '', zLevel: -1, calc: (d, i) => (views.get(i.extendData?.v)?.step <= 36e5 ? sessions(d) : []), draw: p => { drawSessions(p); return true; } });
  kc.registerIndicator({ ...price, name: 'T_PROF', shortName: '', zLevel: -1, draw: p => { drawProfile(p); return true; } });
  kc.registerIndicator({ ...price, name: 'T_VOL', shortName: '', zLevel: -1, draw: p => { drawVolume(p); return true; } });
  const feed = (kind, map) => async function calc(d, i) {
    const v = views.get(i.extendData?.v);
    if (!v?.asset) return [];
    const key = v.key, rows = await v.history(kind);
    return key === v.key ? map(d, rows, v.step) : calc(v.chart.getDataList(), i); // поки чекали, графік переключили
  };
  kc.registerIndicator({ ...quiet, name: 'T_OI', shortName: tr`Відкр. інтерес`, precision: 0, shouldFormatBigNumber: true, styles: colors(C.teal),
    figures: [{ key: 'oi', title: '', type: 'line' }], calc: feed('oi', (d, rows, step) => openInterest(d, rows, step).map(oi => ({ oi }))) });
  kc.registerIndicator({ ...quiet, name: 'T_FUND', shortName: tr`Фандинг, %`, precision: 4, styles: colors(C.dim),
    figures: [{ key: 'z', type: 'line' }, { key: 'f', title: '', type: 'bar', baseValue: 0, styles: ({ data }) => ({ style: 'fill', color: ((data.current?.f ?? 0) >= 0 ? C.up : C.down) + '99' }) }],
    calc: feed('funding', (d, rows, step) => funding(d, rows, step).map(x => ({ z: 0, f: x === undefined ? undefined : x * 100 }))) });
}

// ---- малювання рівнів, сесій і профілю ----
const font = () => `${C.size - 1}px ${C.family}`;
const TONE = { day: 'gold', week: 'teal', month: 'violet' };
function hline(ctx, x1, x2, y) { y = Math.round(y) + .5; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); }
function drawLevels({ ctx, chart, bounding, yAxis }, kind) {
  const v = views.get(chart), list = v?.levels?.[kind];
  if (!list || v.step >= { day: 864e5, week: 6048e5, month: Infinity }[kind]) return;
  ctx.font = font(); ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
  ctx.strokeStyle = ctx.fillStyle = C[TONE[kind]]; ctx.globalAlpha = .85;
  for (const l of list) {
    const y = yAxis.convertToPixel(l.price), x = Math.max(0, chart.convertToPixel({ timestamp: l.from }).x);
    if (y < 0 || y > bounding.height || x > bounding.width) continue;
    const w = ctx.measureText(l.label).width;
    ctx.setLineDash([5, 4]); hline(ctx, Math.min(x, bounding.width - w - 60), bounding.width, y); ctx.setLineDash([]);
    ctx.fillText(l.label, bounding.width - 6, y - 7);
  }
}
function drawSessions({ ctx, chart, indicator, xAxis, yAxis }) {
  const { from, to } = chart.getVisibleRange(), half = chart.getBarSpace().bar / 2;
  ctx.font = font(); ctx.textBaseline = 'bottom'; ctx.setLineDash([]);
  for (const b of indicator.result) {
    if (b.j < from || b.i > to) continue;
    const x = xAxis.convertToPixel(b.i) - half, w = xAxis.convertToPixel(b.j) + half - x, y = yAxis.convertToPixel(b.hi), h = yAxis.convertToPixel(b.lo) - y;
    ctx.fillStyle = C[b.s.color];
    if (w > ctx.measureText(b.s.name).width) { ctx.globalAlpha = .9; ctx.fillText(b.s.name, x + 2, y - 2); }
    ctx.strokeStyle = C[b.s.color]; ctx.globalAlpha = .45; ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = .07; ctx.fillRect(x, y, w, h);
  }
}
// Обсяг за свічками: низькі стовпчики під ціною, найвищий з видимих займає п'яту частину висоти
function drawVolume({ ctx, chart, bounding, xAxis }) {
  const list = chart.getDataList(), { from, to } = chart.getVisibleRange(), space = chart.getBarSpace(), w = Math.max(1, Math.round(space.gapBar ?? space.bar * .8));
  let max = 0;
  for (let i = from; i < to; i++) max = Math.max(max, list[i]?.volume ?? 0);
  if (!max) return;
  const H = bounding.height, tall = Math.min(120, H * .2);
  ctx.save(); ctx.globalAlpha = .35;
  for (let i = from; i < to; i++) {
    const b = list[i];
    if (!b?.volume) continue;
    const h = Math.max(1, Math.round(b.volume / max * tall));
    ctx.fillStyle = b.close >= b.open ? C.up : C.down;
    ctx.fillRect(Math.round(xAxis.convertToPixel(i) - w / 2), H - h, w, h);
  }
  ctx.restore();
}
// Спільне для профілю видимої частини і для профілю виділеного відрізка
export function profileRects(p, width, toY) {
  const all = p.up.map((u, i) => u + p.down[i]), max = Math.max(...all);
  return all.map((a, i) => {
    const y2 = toY(p.lo + i * p.step), y1 = toY(p.lo + (i + 1) * p.step), k = width / max;
    return { y: y1, h: Math.max(1, y2 - y1 - (y2 - y1 > 3 ? 1 : 0)), up: p.up[i] * k, down: p.down[i] * k, value: i >= p.from && i <= p.to, poc: i === p.pocRow };
  });
}
function drawProfile({ ctx, chart, bounding, yAxis }) {
  const p = views.get(chart)?.visible;
  if (!p) return;
  const W = bounding.width, rows = profileRects(p, Math.min(W * .22, 260), x => yAxis.convertToPixel(x));
  // Малюється під свічками, тому перше намальоване лежить вище
  ctx.font = font(); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  for (const [price, label, color] of [[p.poc, 'POC', C.gold], [p.vah, 'VAH', C.dim], [p.val, 'VAL', C.dim]]) {
    const y = yAxis.convertToPixel(price);
    ctx.fillStyle = ctx.strokeStyle = color; ctx.globalAlpha = .8;
    ctx.fillText(label, W - Math.min(W * .22, 260) - 4, y - 1);
    ctx.setLineDash(label === 'POC' ? [] : [2, 3]); hline(ctx, 0, W, y);
  }
  for (const r of rows) {
    ctx.globalAlpha = r.value ? .42 : .18;
    ctx.fillStyle = C.up; ctx.fillRect(W - r.up, r.y, r.up, r.h);
    ctx.fillStyle = C.down; ctx.fillRect(W - r.up - r.down, r.y, r.down, r.h);
  }
}
