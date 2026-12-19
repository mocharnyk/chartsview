import { tr, plural } from './i18n.js';
import { views, profileRects } from './indicators.js';
import { position } from './levels.js';
import { C, ink } from './theme.js';
import { ICON } from './icons.js';

export const TOOLS = [
  { name: 'segment', title: tr`Лінія тренду`, key: 'alt+t', icon: ICON.segment },
  { name: 'rayLine', title: tr`Промінь`, key: 'alt+y', icon: ICON.rayLine },
  { name: 'straightLine', title: tr`Пряма в обидва боки`, icon: ICON.straightLine },
  { name: 't_arrow', title: tr`Стрілка`, key: 'alt+a', icon: ICON.t_arrow },
  { name: 'horizontalStraightLine', title: tr`Горизонтальний рівень`, key: 'alt+h', icon: ICON.horizontalStraightLine },
  { name: 'horizontalRayLine', title: tr`Горизонтальний промінь`, key: 'alt+j', icon: ICON.horizontalRayLine },
  { name: 'verticalStraightLine', title: tr`Вертикальна лінія`, key: 'alt+v', icon: ICON.verticalStraightLine },
  { name: 't_cross', title: tr`Перехрестя`, icon: ICON.t_cross },
  { name: 't_channel', title: tr`Паралельний канал`, key: 'alt+c', icon: ICON.t_channel },
  { name: 't_fork', title: tr`Вила Ендрюса`, icon: ICON.t_fork },
  { name: 't_rect', title: tr`Прямокутник`, key: 'alt+r', icon: ICON.t_rect },
  { name: 't_oval', title: tr`Еліпс`, icon: ICON.t_oval },
  { name: 't_tri', title: tr`Трикутник`, icon: ICON.t_tri },
  { name: 't_brush', title: tr`Пензель`, key: 'alt+k', icon: ICON.t_brush },
  { name: 't_fib', title: tr`Фібоначчі, корекція`, key: 'alt+f', icon: ICON.t_fib },
  { name: 't_fibext', title: tr`Фібоначчі, розширення за трендом`, icon: ICON.t_fibext },
  { name: 't_long', title: tr`Позиція лонг`, key: 'alt+b', icon: ICON.t_long },
  { name: 't_short', title: tr`Позиція шорт`, key: 'alt+s', icon: ICON.t_short },
  { name: 't_prof', title: tr`Профіль обсягу відрізка`, key: 'alt+p', icon: ICON.t_prof },
  { name: 't_avwap', title: tr`VWAP від точки`, key: 'alt+w', icon: ICON.t_avwap },
  { name: 't_text', title: tr`Текст`, key: 'alt+n', icon: ICON.t_text },
  { name: 't_tag', title: tr`Мітка ціни`, icon: ICON.t_tag },
  { name: 't_up', title: tr`Мітка вгору`, icon: ICON.t_up },
  { name: 't_down', title: tr`Мітка вниз`, icon: ICON.t_down },
  { name: 't_wave', title: tr`Хвилі Елліотта, 1–5`, icon: ICON.t_wave },
  { name: 't_abc', title: tr`Корекція ABC`, icon: ICON.t_abc },
  { name: 't_ruler', title: tr`Лінійка`, key: 'alt+m', icon: ICON.t_ruler },
  { name: 't_range', title: tr`Вимір, що лишається`, icon: ICON.t_range },
];
export const COLORS = ['#5b8def', '#26a67a', '#e5534b', '#e9b949', '#c678dd', '#d9dee6'];
// Заливка фігур за замовчуванням, у відсотках
export const FILL = { t_rect: 13, t_oval: 13, t_tri: 13, t_channel: 9, t_fork: 7, t_fib: 0 };
// З чого починає новий інструмент, доки для нього не запам'ятали свого
export const FIRST = { t_up: { color: COLORS[1] }, t_down: { color: COLORS[2] } };
export const ROWS = [24, 48, 96, 150];
// Рівень, колір, false: спершу вимкнено
export const FIBS = {
  t_fib: [[0, 'dim'], [0.236, 'down'], [0.382, 'orange'], [0.5, 'up'], [0.618, 'teal'], [0.705, 'gold', false], [0.786, 'blue'], [1, 'dim'], [1.272, 'violet', false], [1.618, 'gold', false]],
  t_fibext: [[0, 'dim'], [0.382, 'orange'], [0.5, 'teal', false], [0.618, 'teal'], [0.786, 'blue', false], [1, 'up'], [1.272, 'blue'], [1.618, 'gold'], [2, 'violet'], [2.618, 'down'], [3.618, 'orange', false]],
};
// Увімкнені рівні з кольорами. Свої рівні, яких немає у списку, беруть колір за значенням
const TONES = ['violet', 'gold', 'blue', 'orange', 'teal'];
const fibs = (name, o) => {
  const all = FIBS[name], on = o.extendData.levels;
  return on ? [...on].sort((x, y) => x - y).map(k => [k, all.find(x => x[0] === k)?.[1] || TONES[Math.abs(Math.round(k * 1000)) % TONES.length]]) : all.filter(x => x[2] !== false);
};
// Чорний чи білий текст на кольоровому тлі
const onColor = hex => { const v = parseInt(hex.slice(1, 7), 16); return ((v >> 16) * 299 + ((v >> 8) & 255) * 587 + (v & 255) * 114) / 1000 > 150 ? '#101114' : '#ffffff'; };
const STYLE = ['color', 'size', 'dash', 'fill', 'levels', 'rows', 'extL', 'extR', 'mono', 'noPrice', 'bg']; // запам'ятовується для кожного інструмента
const TEXT = { backgroundColor: 'transparent', borderColor: 'transparent', get size() { return C.size; }, paddingLeft: 2, paddingRight: 2, paddingTop: 2, paddingBottom: 2 };

// Малюнки, на яких можна написати підпис
export const LABELED = ['segment', 'rayLine', 'straightLine', 'horizontalStraightLine', 'horizontalRayLine', 't_rect', 't_cross', 't_tag', 't_up', 't_down'];
const label = (o, x, y, align = 'center', baseline = 'bottom') => (o.extendData.text ? [{ type: 'text', ignoreEvent: true, attrs: { x, y, text: o.extendData.text, align, baseline }, styles: { ...TEXT, color: ink(o.extendData.color) } }] : []);
const newId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const builtin = {}; // вбудовані лінії бібліотеки, якими вони були до нас

let lib;
export function register(kc) {
  lib = kc;
  const base = { needDefaultPointFigure: true, needDefaultXAxisFigure: true, needDefaultYAxisFigure: true };
  const box = ([a, b]) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
  const stroke = o => ({ color: ink(o.extendData.color), size: o.extendData.size, style: o.extendData.dash ? 'dashed' : 'solid', dashedValue: [6, 4] });

  const fill = (o, name) => ink(o.extendData.color) + Math.round((o.extendData.fill ?? FILL[name]) * 2.55).toString(16).padStart(2, '0');

  // Лінія тренду: може тягнутися до краю графіка вліво, вправо чи в обидва боки
  kc.registerOverlay({ ...base, name: 'segment', totalStep: 3, createPointFigures: ({ overlay: o, coordinates: [a, b], bounding: { width: W, height: H } }) => {
    if (!b) return [];
    let [l, r] = a.x <= b.x ? [a, b] : [b, a];
    const { extL, extR } = o.extendData, k = (r.y - l.y) / (r.x - l.x);
    if (r.x - l.x < .5) { if (extL || extR) [l, r] = [{ x: l.x, y: 0 }, { x: l.x, y: H }]; }
    else { if (extR && r.x < W) r = { x: W, y: r.y + k * (W - r.x) }; if (extL && l.x > 0) l = { x: 0, y: l.y - k * l.x }; }
    return [{ type: 'line', attrs: { coordinates: [l, r] }, styles: stroke(o) }, ...label(o, (a.x + b.x) / 2, (a.y + b.y) / 2 - 5)];
  } });

  // Прямокутник: зона може тягнутися до правого краю графіка
  const zone = (o, c, W) => { const r = box(c); if (o.extendData.extR && r.x + r.width < W) r.width = W - r.x; return r; };
  kc.registerOverlay({ ...base, name: 't_rect', totalStep: 3, createPointFigures: ({ overlay: o, coordinates: c, bounding: { width: W } }) => {
    if (c.length < 2) return [];
    const r = zone(o, c, W);
    return [{ type: 'rect', attrs: r, styles: { style: 'stroke_fill', color: fill(o, 't_rect'), borderColor: ink(o.extendData.color), borderSize: o.extendData.size, borderStyle: o.extendData.dash ? 'dashed' : 'solid', borderDashedValue: [6, 4] } }, ...label(o, r.x + 6, r.y + 5, 'left', 'top')];
  } });
  // Вбудовані промені й рівні: ті самі, але з підписом
  for (const name of ['rayLine', 'straightLine', 'horizontalStraightLine', 'horizontalRayLine']) {
    const own = builtin[name] ||= new (kc.getOverlayClass(name))();
    kc.registerOverlay({ ...base, name, totalStep: own.totalStep, performEventPressedMove: own.performEventPressedMove, performEventMoveForDrawing: own.performEventMoveForDrawing, createPointFigures: p => {
      const figs = [].concat(own.createPointFigures(p) ?? []), o = p.overlay, [a, b] = p.coordinates;
      if (!a) return figs;
      if (name === 'horizontalStraightLine') return [...figs, ...label(o, p.bounding.width - 6, a.y - 3, 'right')];
      if (name === 'horizontalRayLine') return [...figs, ...(b && b.x < a.x ? label(o, a.x - 6, a.y - 3, 'right') : label(o, a.x + 6, a.y - 3, 'left'))];
      return b ? [...figs, ...label(o, (a.x + b.x) / 2, (a.y + b.y) / 2 - 5)] : figs;
    } });
  }

  kc.registerOverlay({ ...base, name: 't_channel', totalStep: 4, createPointFigures: ({ overlay: o, coordinates: [a, b, c] }) => {
    if (!b) return [];
    const out = [{ type: 'line', attrs: { coordinates: [a, b] }, styles: stroke(o) }];
    if (c) {
      const on = b.x === a.x ? a.y : a.y + (b.y - a.y) * (c.x - a.x) / (b.x - a.x), d = c.y - on;
      const a2 = { x: a.x, y: a.y + d }, b2 = { x: b.x, y: b.y + d };
      out.unshift({ type: 'polygon', attrs: { coordinates: [a, b, b2, a2] }, styles: { style: 'fill', color: fill(o, 't_channel') } });
      out.push({ type: 'line', attrs: { coordinates: [a2, b2] }, styles: stroke(o) });
    }
    return out;
  } });

  // Корекція Фібоначчі. Як у TradingView: 0 на другій точці, 1 на першій.
  // Можна продовжити рівні вліво чи вправо, залити смуги між ними, сховати ціни, зробити всі рівні одного кольору.
  kc.registerOverlay({ ...base, name: 't_fib', totalStep: 3, createPointFigures: ({ chart, overlay: o, coordinates: [a, b], bounding: { width: W }, yAxis }) => {
    if (!b) return [];
    const e = o.extendData, p = chart.getSymbol()?.pricePrecision ?? 2, x1 = e.extL ? 0 : Math.min(a.x, b.x), x2 = e.extR ? W : Math.max(a.x, b.x), [pa, pb] = o.points;
    const rows = fibs('t_fib', o).map(([k, tone]) => { const price = pb.value + (pa.value - pb.value) * k; return { k, price, y: yAxis.convertToPixel(price), color: e.mono ? ink(e.color) : C[tone] }; });
    const alpha = Math.round((e.fill ?? 0) * 2.55).toString(16).padStart(2, '0');
    const bands = e.fill ? rows.slice(1).map((r, i) => ({ type: 'rect', ignoreEvent: true, attrs: { x: x1, y: Math.min(r.y, rows[i].y), width: x2 - x1, height: Math.abs(r.y - rows[i].y) }, styles: { style: 'fill', color: r.color + alpha } })) : [];
    let shown = NaN; // підписи, що злиплися б, пропускаємо
    return [...bands, ...rows.flatMap(({ k, price, y, color }) => {
      const tight = Math.abs(y - shown) < 13, text = e.noPrice ? String(k) : `${k} (${price.toFixed(p)})`;
      if (!tight) shown = y;
      return [
        { type: 'line', attrs: { coordinates: [{ x: x1, y }, { x: x2, y }] }, styles: { ...stroke(o), color } },
        ...(tight ? [] : [{ type: 'text', ignoreEvent: true, attrs: e.extL ? { x: 4, y: y - 2, text, align: 'left', baseline: 'bottom' } : { x: x1 - 4, y, text, align: 'right', baseline: 'middle' }, styles: { ...TEXT, color } }]),
      ];
    })];
  } });

  // Розширення: перші дві точки задають хід, третя, звідки він повторюється
  kc.registerOverlay({ ...base, name: 't_fibext', totalStep: 4, createPointFigures: ({ chart, overlay: o, coordinates: [a, b, c], bounding, yAxis }) => {
    if (!b) return [];
    const path = { type: 'line', attrs: { coordinates: c ? [a, b, c] : [a, b] }, styles: { ...stroke(o), color: C.dim, size: 1, style: 'dashed' } };
    if (!c) return [path];
    const e = o.extendData, p = chart.getSymbol()?.pricePrecision ?? 2, [pa, pb, pc] = o.points.map(x => x.value), w = Math.max(90, Math.abs(b.x - a.x));
    const x2 = e.extR ? bounding.width : c.x + w, room = !e.extR && x2 + 120 < bounding.width;
    let shown = NaN;
    return [path, ...fibs('t_fibext', o).flatMap(([k, tone]) => {
      const color = e.mono ? ink(e.color) : C[tone], price = pc + (pb - pa) * k, y = yAxis.convertToPixel(price), tight = Math.abs(y - shown) < 13, text = e.noPrice ? String(k) : `${k} (${price.toFixed(p)})`;
      if (!tight) shown = y;
      return [{ type: 'line', attrs: { coordinates: [{ x: c.x, y }, { x: x2, y }] }, styles: { ...stroke(o), color } },
        ...(tight ? [] : [{ type: 'text', ignoreEvent: true, attrs: { x: room ? x2 + 4 : c.x - 4, y, text, align: room ? 'left' : 'right', baseline: 'middle' }, styles: { ...TEXT, color } }])];
    })];
  } });

  // Текст: за бажання на тлі з рамкою, щоб читався поверх свічок
  kc.registerOverlay({ ...base, name: 't_text', totalStep: 2, createPointFigures: ({ overlay: o, coordinates: [a] }) => {
    const e = o.extendData, color = ink(e.color), plate = e.bg ? { style: 'stroke_fill', backgroundColor: C.panel, borderColor: color, borderSize: 1, borderRadius: 5, paddingLeft: 7, paddingRight: 7, paddingTop: 4, paddingBottom: 4 } : {};
    return [{ type: 'text', attrs: { x: a.x, y: a.y, text: e.text || tr`Текст`, align: 'left', baseline: 'bottom' }, styles: { ...TEXT, ...plate, size: C.size + 1 + e.size, color } }];
  } });

  // Перехрестя: рівень і вертикаль через одну точку
  kc.registerOverlay({ ...base, name: 't_cross', totalStep: 2, createPointFigures: ({ overlay: o, coordinates: [a], bounding: { width: W, height: H } }) => (!a ? [] : [
    { type: 'line', attrs: { coordinates: [{ x: 0, y: a.y }, { x: W, y: a.y }] }, styles: stroke(o) },
    { type: 'line', attrs: { coordinates: [{ x: a.x, y: 0 }, { x: a.x, y: H }] }, styles: stroke(o) }, ...label(o, W - 6, a.y - 3, 'right')]) });

  kc.registerOverlay({ ...base, name: 't_tri', totalStep: 4, createPointFigures: ({ overlay: o, coordinates: c }) => (c.length < 2 ? [] : c.length < 3 ? [{ type: 'line', attrs: { coordinates: c }, styles: stroke(o) }] : [
    { type: 'polygon', attrs: { coordinates: c }, styles: { style: 'stroke_fill', color: fill(o, 't_tri'), borderColor: ink(o.extendData.color), borderSize: o.extendData.size, borderStyle: o.extendData.dash ? 'dashed' : 'solid', borderDashedValue: [6, 4] } }]) });

  // Мітка ціни: виноска з ціною точки і, за бажання, коротким підписом
  kc.registerOverlay({ ...base, name: 't_tag', totalStep: 2, createPointFigures: ({ chart, overlay: o, coordinates: [a] }) => {
    const price = o.points[0]?.value;
    if (!a || price === undefined) return [];
    const e = o.extendData, color = ink(e.color), text = (e.text ? e.text + '  ' : '') + group(price.toFixed(chart.getSymbol()?.pricePrecision ?? 2));
    return [{ type: 'line', attrs: { coordinates: [a, { x: a.x + 16, y: a.y - 16 }] }, styles: { color, size: 1, style: 'solid' } },
      { type: 'text', attrs: { x: a.x + 16, y: a.y - 16, text, align: 'left', baseline: 'bottom' }, styles: { ...TEXT, style: 'fill', size: C.size + e.size - 1, color: onColor(color), backgroundColor: color, borderRadius: 5, paddingLeft: 7, paddingRight: 7, paddingTop: 4, paddingBottom: 4 } }];
  } });

  // Мітки вгору і вниз: стрілка вістрям у точку, підпис з протилежного боку
  for (const [name, up] of [['t_up', 1], ['t_down', -1]]) kc.registerOverlay({ ...base, name, totalStep: 2, createPointFigures: ({ overlay: o, coordinates: [a] }) => {
    if (!a) return [];
    const k = 5 + o.extendData.size * 2.5, y = a.y + up * 4, at = (dx, dy) => ({ x: a.x + dx * k, y: y + up * dy * k });
    return [{ type: 'polygon', attrs: { coordinates: [at(0, 0), at(-1, 1.3), at(-.4, 1.3), at(-.4, 2.7), at(.4, 2.7), at(.4, 1.3), at(1, 1.3)] }, styles: { style: 'fill', color: ink(o.extendData.color) } },
      ...label(o, a.x, y + up * (k * 2.7 + 4), 'center', up > 0 ? 'top' : 'bottom')];
  } });

  // Лінійка: стрілки по ціні й часу та картка з підсумком. Усе малюється однією фігурою.
  kc.registerFigure({ name: 't_measure', checkEventOn: () => false, draw: (ctx, { a, b, up, lines, W, H }) => {
    const color = up ? C.up : C.down, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y), mx = x + w / 2, my = y + h / 2;
    ctx.save();
    ctx.fillStyle = color + '1f'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 1.5; ctx.lineCap = ctx.lineJoin = 'round';
    // Стрілка від початку до кінця виміру; коротку не малюємо, бо вістря злилося б
    const arrow = (x1, y1, x2, y2) => {
      const len = Math.hypot(x2 - x1, y2 - y1), k = Math.min(7, len / 2);
      if (len < 8) return;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.moveTo(x2 - k * (ux + uy * .7), y2 - k * (uy - ux * .7)); ctx.lineTo(x2, y2); ctx.lineTo(x2 - k * (ux - uy * .7), y2 - k * (uy + ux * .7)); ctx.stroke();
    };
    arrow(mx, a.y, mx, b.y); arrow(a.x, my, b.x, my);
    for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fillStyle = C.bg; ctx.fill(); ctx.stroke(); }
    // Картка стоїть з того боку, куди міряли, але ніколи не виходить за край графіка
    const font = i => (i ? `${C.size}px ${C.family}` : `600 ${C.size + 3}px ${C.family}`), step = C.size + 7, pad = 12;
    const cw = Math.max(...lines.map((t, i) => { ctx.font = font(i); return ctx.measureText(t).width; })) + pad * 2, ch = C.size + 3 + step * (lines.length - 1) + pad * 2 - 2;
    const below = b.y > a.y, fits = v => v >= 6 && v + ch <= H - 6, spots = [below ? y + h + 12 : y - ch - 12, below ? y - ch - 12 : y + h + 12];
    const cx = Math.max(6, Math.min(W - cw - 6, mx - cw / 2)), cy = spots.find(fits) ?? Math.max(6, Math.min(H - ch - 6, spots[0]));
    ctx.shadowColor = '#00000055'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 10); ctx.fillStyle = C.panel; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = 1; ctx.strokeStyle = C.line; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    lines.forEach((t, i) => { ctx.font = font(i); ctx.fillStyle = i ? (i === 1 ? C.ink : C.dim) : color; ctx.fillText(t, cx + cw / 2, cy + pad + (i ? C.size + 3 + 7 + step * (i - 1) : 0)); });
    ctx.restore();
  } });
  const measure = ({ chart, overlay: o, coordinates: [a, b], bounding }) => {
    const [p1, p2] = o.points, diff = p2.value - p1.value, digits = chart.getSymbol()?.pricePrecision ?? 2, sign = diff >= 0 ? '+' : '−';
    const list = chart.getDataList(), idx = t => { let lo = 0, hi = list.length; while (lo < hi) { const m = lo + hi >> 1; list[m].timestamp < t ? lo = m + 1 : hi = m; } return lo; };
    const step = list.length > 1 ? list[1].timestamp - list[0].timestamp : 1, end = list.at(-1)?.timestamp ?? 0;
    const pos = t => (t > end ? list.length - 1 + Math.round((t - end) / step) : idx(t)), [i, j] = [pos(p1.timestamp), pos(p2.timestamp)].sort((x, y) => x - y);
    const ms = Math.abs(p2.timestamp - p1.timestamp), d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.round(ms % 36e5 / 6e4);
    const time = [d && d + tr` д`, h && h + tr` год`, !d && m && m + tr` хв`].filter(Boolean).join(' ') || tr`0 хв`, vol = list.slice(i, j + 1).reduce((s, x) => s + x.volume, 0);
    return [{ type: 't_measure', ignoreEvent: true, attrs: { a, b, up: diff >= 0, W: bounding.width, H: bounding.height, lines: [
      `${sign}${Math.abs(diff / p1.value * 100).toFixed(2)}%`, tr`${sign}${group(Math.abs(diff).toFixed(digits))}  за ${time}`, candlesWord(j - i) + (vol ? tr`, обсяг ${big(vol)}` : '')] } }];
  };
  kc.registerOverlay({ ...base, name: 't_ruler', totalStep: 3, needDefaultPointFigure: false, needDefaultXAxisFigure: false, createPointFigures: p => (p.coordinates[1] ? measure(p) : []) });
  // Невидимий прямокутник потрібен, щоб вимір можна було вибрати й посунути
  kc.registerOverlay({ ...base, name: 't_range', totalStep: 3, needDefaultXAxisFigure: false, createPointFigures: p => (p.coordinates[1] ? [{ type: 'rect', attrs: box(p.coordinates), styles: { style: 'fill', color: 'transparent' } }, ...measure(p)] : []) });

  kc.registerOverlay({ ...base, name: 't_arrow', totalStep: 3, createPointFigures: ({ overlay: o, coordinates: [a, b] }) => {
    if (!b) return [];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = Math.min(9 + o.extendData.size * 2, len), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const head = [[1, -1], [1, 1]].map(([, n]) => ({ x: b.x - k * (ux + n * uy * .55), y: b.y - k * (uy - n * ux * .55) }));
    return [{ type: 'line', attrs: { coordinates: [a, b] }, styles: stroke(o) }, { type: 'line', attrs: { coordinates: [head[0], b, head[1]] }, styles: { ...stroke(o), style: 'solid' } }];
  } });

  kc.registerOverlay({ ...base, name: 't_oval', totalStep: 3, createPointFigures: ({ overlay: o, coordinates: c }) => {
    if (c.length < 2) return [];
    const { x, y, width: w, height: h } = box(c), coordinates = Array.from({ length: 56 }, (_, i) => ({ x: x + w / 2 + w / 2 * Math.cos(i * Math.PI / 28), y: y + h / 2 + h / 2 * Math.sin(i * Math.PI / 28) }));
    return [{ type: 'polygon', attrs: { coordinates }, styles: { style: 'stroke_fill', color: fill(o, 't_oval'), borderColor: ink(o.extendData.color), borderSize: o.extendData.size, borderStyle: o.extendData.dash ? 'dashed' : 'solid', borderDashedValue: [6, 4] } }];
  } });

  // Пензель: бібліотека сама збирає точки, доки натиснуто кнопку чи палець
  kc.registerOverlay({ ...base, name: 't_brush', totalStep: 2, drawingMode: 'continuous', needDefaultPointFigure: false, needDefaultXAxisFigure: false, needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay: o, coordinates }) => (coordinates.length < 2 ? [] : [{ type: 'line', attrs: { coordinates }, styles: stroke(o) }]) });

  // Вила: середня лінія з першої точки через середину між другою й третьою, дві паралельні через самі точки
  kc.registerOverlay({ ...base, name: 't_fork', totalStep: 4, createPointFigures: ({ overlay: o, coordinates: [a, b, c], bounding }) => {
    if (!b) return [];
    if (!c) return [{ type: 'line', attrs: { coordinates: [a, b] }, styles: stroke(o) }];
    const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 }, dx = m.x - a.x, dy = m.y - a.y, k = bounding.width * 3 / Math.max(1, Math.hypot(dx, dy)), far = p => ({ x: p.x + dx * k, y: p.y + dy * k });
    const line = (p, r) => ({ type: 'line', attrs: { coordinates: [p, r] }, styles: stroke(o) });
    return [{ type: 'polygon', attrs: { coordinates: [b, far(b), far(c), c] }, styles: { style: 'fill', color: fill(o, 't_fork') } }, line(b, c), line(a, far(a)), line(b, far(b)), line(c, far(c))];
  } });

  // Хвилі: ламана з підписами над вершинами й під западинами
  const waves = (name, labels) => kc.registerOverlay({ ...base, name, totalStep: labels.length + 1, createPointFigures: ({ overlay: o, coordinates: c }) => [
    ...(c.length > 1 ? [{ type: 'line', attrs: { coordinates: c }, styles: stroke(o) }] : []),
    ...c.map((p, i) => { const top = p.y < (c[i - 1] ?? c[i + 1] ?? p).y; return { type: 'text', ignoreEvent: true, attrs: { x: p.x, y: p.y + (top ? -8 : 8), text: labels[i], align: 'center', baseline: top ? 'bottom' : 'top' }, styles: { ...TEXT, size: C.size + 2, weight: '600', color: ink(o.extendData.color) } }; }),
  ] });
  waves('t_wave', ['0', '1', '2', '3', '4', '5']); waves('t_abc', ['0', 'A', 'B', 'C']);

  // VWAP від вибраної свічки до останньої
  kc.registerOverlay({ ...base, name: 't_avwap', totalStep: 2, needDefaultYAxisFigure: false, createPointFigures: ({ chart, overlay: o, coordinates: [a], bounding, xAxis, yAxis }) => {
    const list = chart.getDataList(), from = o.points[0]?.timestamp, start = from === undefined ? null : views.get(chart)?.vwapStart(from);
    if (!start || !a) return [];
    const { from: lo, to: hi } = chart.getVisibleRange(), color = ink(o.extendData.color), coordinates = [];
    let { pv, vol } = start, value;
    list.forEach((b, i) => {
      if (b.timestamp < start.to) return;
      pv += (b.high + b.low + b.close) / 3 * b.volume; vol += b.volume;
      if (!vol) return;
      value = pv / vol;
      if (i >= lo - 1 && i <= hi + 1) coordinates.push({ x: xAxis.convertToPixel(i), y: yAxis.convertToPixel(value) });
    });
    if (coordinates.length < 2) return [];
    const end = coordinates.at(-1), text = 'VWAP ' + value.toFixed(chart.getSymbol()?.pricePrecision ?? 2), room = end.x + 6 + text.length * C.size * .6 < bounding.width;
    return [{ type: 'line', attrs: { coordinates }, styles: stroke(o) }, ...(hi >= list.length - 1 ? [{ type: 'text', ignoreEvent: true, attrs: room ? { x: end.x + 6, y: end.y, text, align: 'left', baseline: 'middle' } : { x: bounding.width - 4, y: end.y + 6, text, align: 'right', baseline: 'top' }, styles: { ...TEXT, color } }] : [])];
  } });

  // Профіль обсягу для вибраного відрізка часу. Висота рамки береться з самих цін.
  kc.registerOverlay({ ...base, name: 't_prof', totalStep: 3, needDefaultYAxisFigure: false, createPointFigures: ({ chart, overlay: o, coordinates: [a, b], yAxis, bounding }) => {
    if (!b) return [];
    const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), [from, to] = o.points.map(p => p.timestamp).sort((x, y) => x - y);
    const back = { type: 'rect', attrs: { x: x1, y: 0, width: x2 - x1, height: bounding.height }, styles: { style: 'fill', color: C.blue + '0f' } };
    const p = o.currentStep === -1 || o.extendData.ready ? views.get(chart)?.profile(o.id, from, to, o.extendData.rows) : null;
    if (!p) return [back];
    const y = v => yAxis.convertToPixel(v), rows = profileRects(p, (x2 - x1) * .6, y);
    const bars = (val, side, color) => ({ type: 'rect', ignoreEvent: true, attrs: rows.filter(r => r.value === val).map(r => ({ x: side === 'up' ? x1 : x1 + r.up, y: r.y, width: r[side], height: r.h })), styles: { style: 'fill', color } });
    const line = (v, color, dash) => ({ type: 'line', attrs: { coordinates: [{ x: x1, y: y(v) }, { x: x2, y: y(v) }] }, styles: { color, size: 1, style: dash ? 'dashed' : 'solid', dashedValue: [2, 3] } });
    const d = chart.getSymbol()?.pricePrecision ?? 2;
    return [{ ...back, attrs: { ...back.attrs, y: y(p.vah), height: y(p.val) - y(p.vah) } },
      bars(true, 'up', C.up + '80'), bars(true, 'down', C.down + '80'), bars(false, 'up', C.up + '38'), bars(false, 'down', C.down + '38'),
      line(p.vah, C.dim, true), line(p.val, C.dim, true), line(p.poc, C.gold),
      { type: 'text', ignoreEvent: true, attrs: { x: x2 + 4, y: y(p.poc), text: 'POC ' + p.poc.toFixed(d), align: 'left', baseline: 'middle' }, styles: { ...TEXT, color: C.gold } }];
  } });

  // Позиція: точки [вхід, ціль, стоп]. Ціль і стоп завжди на правому краї.
  kc.registerOverlay({ ...base, name: 't_anchor', totalStep: 2, createPointFigures: () => [] });
  kc.registerOverlay({ ...base, name: 't_pos', totalStep: 4, createPointFigures: ({ chart, overlay: o, coordinates: [e, t, s] }) => {
    if (!s) return [];
    const x = Math.min(e.x, t.x), w = Math.abs(e.x - t.x), [pe, pt, ps] = o.points.map(p => p.value), d = chart.getSymbol()?.pricePrecision ?? 2;
    const r = position({ entry: pe, target: pt, stop: ps, ...o.extendData.risk }), long = o.extendData.side === 'long', full = o.extendData.sel;
    const area = (y, color) => ({ type: 'rect', attrs: { x, y: Math.min(e.y, y), width: w, height: Math.abs(e.y - y) }, styles: { style: 'fill', color } });
    const tag = (y, text, color, below) => ({ type: 'text', ignoreEvent: true, attrs: { x: x + w / 2, y: y + (below ? 5 : -5), text, align: 'center', baseline: below ? 'top' : 'bottom' }, styles: { ...TEXT, backgroundColor: color, color: '#fff', paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3, borderRadius: 4 } });
    const off = v => (v >= pe ? '+' : '−') + Math.abs((v / pe - 1) * 100).toFixed(2) + '%';
    const out = [area(t.y, C.up + '2e'), area(s.y, C.down + '2e'), { type: 'line', attrs: { coordinates: [{ x, y: e.y }, { x: x + w, y: e.y }] }, styles: { color: C.ink, size: 1 } }];
    const rr = 'R/R ' + r.rr.toFixed(2);
    if (!full) return [...out, { ...tag(e.y, rr, '#3a3e46', !long) }];
    return [...out,
      tag(t.y, tr`Ціль ${pt.toFixed(d)} (${off(pt)})  +${money(r.profit)}`, '#1d8462', !long),
      tag(s.y, tr`Стоп ${ps.toFixed(d)} (${off(ps)})  −${money(r.risk)}`, '#c2443d', long),
      tag(e.y, tr`${rr}  ${o.extendData.base ? `${amount(r.qty)} ${o.extendData.base}` : money(r.value)}  маржа ${money(r.margin)}${r.over ? tr` (понад депозит)` : ''}`, r.over ? '#a35a12' : '#3a3e46', !long)];
  } });
}
export const big = n => (n >= 1e9 ? (n / 1e9).toFixed(2) + tr` млрд` : n >= 1e6 ? (n / 1e6).toFixed(1) + tr` млн` : n >= 1e4 ? (n / 1e3).toFixed(1) + tr` тис` : String(+n.toPrecision(4)));
const group = s => s.replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ' ');
export const candlesWord = n => n + ' ' + plural(n, tr`свічка`, tr`свічки`, tr`свічок`);
export const money = n => (n >= 1000 ? Math.round(n).toLocaleString('en-US').replace(/,/g, ' ') : n.toFixed(2)) + ' $';
export const amount = n => (n >= 1000 ? Math.round(n).toLocaleString('en-US').replace(/,/g, ' ') : String(+n.toPrecision(4)));
// Ціль і стоп рухаються разом по часу і не перескакують через вхід
function keepPosition(side, pts, i, prev) {
  const [e, t, s] = pts, up = side === 'long' ? 1 : -1;
  if (i === 1) { s.timestamp = t.timestamp; s.dataIndex = t.dataIndex; }
  if (i === 2) { t.timestamp = s.timestamp; t.dataIndex = s.dataIndex; }
  const gap = Math.abs(prev[1].value - prev[2].value) * .01;
  if (i === 0) e.value = up > 0 ? Math.min(t.value - gap, Math.max(s.value + gap, e.value)) : Math.max(t.value + gap, Math.min(s.value - gap, e.value));
  if (i === 1) t.value = up > 0 ? Math.max(t.value, e.value + gap) : Math.min(t.value, e.value - gap);
  if (i === 2) s.value = up > 0 ? Math.min(s.value, e.value - gap) : Math.max(s.value, e.value + gap);
}

// Штрих пензля має сотні точок. Лишаємо тільки ті, без яких лінія відхилилася б більше ніж на eps пікселів.
export function thin(points, eps = 1) {
  if (points.length < 3) return points;
  const a = points[0], b = points.at(-1), len = Math.hypot(b.x - a.x, b.y - a.y);
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], d = len ? Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len : Math.hypot(p.x - a.x, p.y - a.y);
    if (d > far) { far = d; at = i; }
  }
  return far <= eps ? [a, b] : [...thin(points.slice(0, at + 1), eps).slice(0, -1), ...thin(points.slice(at), eps)];
}

// Розмітка одного активу. Якщо актив відкрито на кількох графіках, вони ділять один такий об'єкт.
export const newDoc = (items = [], broken = false) => ({ items, past: [], future: [], broken });

// Розмітка зберігається тут (items), а графік лише показує її копію.
export class Drawings {
  // host: save(doc), onSelect(d), onDone() після малювання, log() -> чи шкала логарифмічна, askText(value), editPosition(d), context() -> {risk, base}, levels() -> ціни для магніту
  constructor(chart, host) {
    Object.assign(this, { chart, host, doc: newDoc() });
    this.magnet = false; this.hidden = false; this.selected = null; this.pending = null; this.ruler = null;
    this.draft = null; // малюнок, який саме ставлять
  }
  get items() { return this.doc.items; }
  set items(x) { this.doc.items = x; }
  load(doc) { this.cancel(); this.doc = doc; this.render(); }
  get mode() { return this.magnet ? 'weak_magnet' : 'normal'; }

  // Виклик після завантаження свічок: без них бібліотека не знає, де малювати
  render() {
    this.chart.removeOverlay({ groupId: 'd' });
    this.select(null);
    if (!this.chart.getDataList().length) return;
    for (const d of this.items) this.#create(d);
  }
  #look(d) {
    const color = ink(d.color), line = { color, size: d.size, style: d.dash ? 'dashed' : 'solid', dashedValue: [6, 4] };
    const point = { color, borderColor: color + '44', activeColor: color, activeBorderColor: color + '44' };
    return { lock: !!d.lock, visible: !this.hidden && !d.hide, mode: this.mode, modeSensitivity: 10, styles: { line, point }, extendData: { ...Object.fromEntries(STYLE.map(k => [k, d[k]])), text: d.text, side: d.side, sel: this.selected === d.id, ready: d.points.length > 0, ...(d.name === 't_pos' ? this.host.context() : {}) } };
  }
  #create(d) {
    this.chart.createOverlay({ id: d.id, groupId: 'd', name: d.name, points: structuredClone(d.points), ...this.#look(d), ...this.#events(d.id, d.name) });
  }
  #events(id, name) {
    const own = new (lib.getOverlayClass(name))();
    return {
      performEventMoveForDrawing: e => { this.#snap(e.performPoint); own.performEventMoveForDrawing?.(e); },
      performEventPressedMove: e => {
        this.grabbed = null;
        if (this.moving === id) this.#snap(e.performPoint);
        own.performEventPressedMove?.(e);
        const d = this.find(id);
        if (name === 't_pos' && d) keepPosition(d.side, e.points, e.performPointIndex, d.points);
      },
      onPressedMoveStart: e => { this.#untwin(); { const d = this.find(id); this.twin = d && !d.lock && this.host.copying() ? { ...structuredClone(d), id: newId() } : null; } this.moving = id; this.grabbed = this.host.log() ? this.chart.convertFromPixel({ y: e.y }).value : null; if (this.selected !== id) this.select(id); },
      // На логарифмічній шкалі вся фігура їде у відсотках, інакше вона перекошувалась би
      onPressedMoving: e => {
        if (this.twin && !this.twinShown) { this.twinShown = true; this.#create(this.twin); } // тягнуть із Ctrl: на старому місці лишається копія
        const d = this.grabbed > 0 && this.find(id), k = d && this.chart.convertFromPixel({ y: e.y }).value / this.grabbed;
        if (k > 0) e.overlay.points.forEach((p, i) => { if (d.points[i]?.value > 0) p.value = d.points[i].value * k; });
      },
      onSelected: () => this.select(id),
      onClick: () => this.select(id), // спрацьовує і тоді, коли бібліотека вважає об'єкт уже вибраним
      onDeselected: () => { if (this.selected === id) this.select(null); },
      onRightClick: e => { e.preventDefault?.(); this.select(id); if (this.find(id)) this.host.onMenu(id); },
      onDoubleClick: () => this.edit(id),
      onPressedMoveEnd: ({ overlay }) => {
        this.moving = null;
        const d = this.find(id), twin = this.twinShown && this.twin;
        if (!d) return this.#untwin();
        const pts = overlay.points.map(({ timestamp, value }) => ({ timestamp, value }));
        if (JSON.stringify(pts) === JSON.stringify(d.points)) return this.#untwin();
        this.twin = null; this.twinShown = false;
        this.commit(() => { if (twin) this.items.splice(this.items.indexOf(d), 0, twin); d.points = pts; this.#settle(d); });
        if (d.name === 't_avwap') this.chart.overrideOverlay({ id, points: structuredClone(d.points) });
      },
    };
  }
  find(id) { return this.items.find(d => d.id === id); }
  select(id) {
    const d = this.find(id), old = this.find(this.selected);
    this.selected = d ? id : null;
    for (const x of new Set([old, d])) if (x?.name === 't_pos') this.chart.overrideOverlay({ id: x.id, ...this.#look(x) });
    this.host.onSelect(d || null);
  }
  // Точка VWAP лежить на самій лінії, а не там, де клікнули
  #settle(d) {
    const p = d.points[0], b = d.name === 't_avwap' && this.chart.getDataList().find(x => x.timestamp === p.timestamp);
    if (b) p.value = (b.high + b.low + b.close) / 3;
  }
  // Штрих готовий: зберігаємо й одразу чекаємо на наступний, доки ввімкнено пензель
  #stroke(d, overlay) {
    const space = this.chart.getBarSpace().bar, y = value => this.chart.convertToPixel({ value }).y;
    const pts = thin(overlay.points.map(p => ({ x: p.dataIndex * space, y: y(p.value), p }))).map(({ p }) => ({ timestamp: p.timestamp, value: +p.value.toPrecision(10) }));
    setTimeout(() => {
      this.chart.removeOverlay({ id: d.id });
      if (pts.length > 1) { d.points = pts; this.commit(() => this.items.push(d)); this.#create(d); }
      if (this.host.brushing()) this.start('t_brush');
    });
  }
  // Додатковий магніт: до авторівнів і профілю обсягу, якщо вони ближче ніж 10 пікселів
  #snap(p) {
    if (!this.magnet || p?.value === undefined) return;
    const y = v => this.chart.convertToPixel({ value: v }).y, y0 = y(p.value);
    let best = 10;
    for (const v of this.host.levels()) { const d = Math.abs(y(v) - y0); if (d < best) { best = d; p.value = v; } }
  }

  start(name) {
    this.cancel();
    if (this.hidden) this.toggleHidden();
    const id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const side = { t_long: 'long', t_short: 'short' }[name], d = { id, name, points: [], color: COLORS[0], size: 1, dash: false, ...FIRST[name], ...this.host.styleOf(name) }, kind = side ? 't_anchor' : name;
    this.pending = id; this.draft = d;
    this.chart.createOverlay({
      id, groupId: name === 't_ruler' ? 'ruler' : 'd', name: kind, ...this.#look(d), ...(name === 't_ruler' ? { onRightClick: () => {} } : this.#events(id, kind)),
      onDrawEnd: ({ overlay }) => {
        this.pending = null;
        if (name === 't_brush') return this.#stroke(d, overlay);
        const points = overlay.points.map(({ timestamp, value }) => ({ timestamp, value }));
        if (name === 't_ruler') this.ruler = id;
        else if (side) setTimeout(() => { this.chart.removeOverlay({ id }); this.#place(d, side, points[0]); });
        else {
          d.points = points; this.#settle(d);
          this.commit(() => this.items.push(d));
          this.select(id);
          if (name === 't_text') this.editText(id, true);
          this.chart.overrideOverlay({ id, ...(name === 't_avwap' ? { points: structuredClone(d.points) } : {}), ...this.#look(d) });
        }
        this.host.onDone();
      },
    });
  }
  // Позиція ставиться одним кліком: стоп і ціль спершу беруться від видимого діапазону цін
  #place(d, side, at) {
    const { from, to } = this.chart.getVisibleRange(), all = this.chart.getDataList(), bars = all.slice(from, to), up = side === 'long' ? 1 : -1;
    const stop = (Math.max(...bars.map(b => b.high)) - Math.min(...bars.map(b => b.low))) * .08 || at.value * .01;
    const right = at.timestamp + Math.max(5, Math.round((to - from) * .18)) * (all[1].timestamp - all[0].timestamp);
    Object.assign(d, { name: 't_pos', side, points: [at, { timestamp: right, value: at.value + up * stop * 2 }, { timestamp: right, value: at.value - up * stop }] });
    this.commit(() => this.items.push(d));
    this.#create(d);
    this.select(d.id);
  }
  dropRuler() { if (this.ruler) { this.chart.removeOverlay({ id: this.ruler }); this.ruler = null; } }
  // Повертає true, якщо було що скасовувати
  cancel() {
    const id = this.pending || this.ruler;
    this.pending = this.ruler = null;
    if (id) this.chart.removeOverlay({ id });
    return !!id;
  }
  // Подвійний клік: у позиції вікно з цінами й ризиком, у решти налаштування
  edit(id = this.selected) { const d = this.find(id); if (!d) return; if (d.name === 't_pos') this.host.editPosition(d); else if (!d.lock) this.host.openSettings(d); }
  // З вікна налаштувань: стиль і ціни точок одним кроком історії
  apply(id, patch, values) {
    const d = this.find(id);
    if (!d) return;
    const moved = !!values?.some((v, i) => v > 0 && v !== d.points[i]?.value);
    if (!Object.keys(patch).length && !moved) return this.refresh(d);
    this.commit(() => { Object.assign(d, patch); if (!d.text) delete d.text; if (moved) d.points.forEach((p, i) => { if (values[i] > 0) p.value = values[i]; }); });
    if (moved) this.chart.overrideOverlay({ id, points: structuredClone(d.points) });
    const keep = Object.fromEntries(STYLE.filter(k => k in patch).map(k => [k, patch[k]]));
    if (Object.keys(keep).length) this.host.keepStyle(d.name, keep);
    this.refresh(d);
  }
  // Підпис на лінії, рівні чи зоні; порожній текст його прибирає
  async label(id = this.selected) {
    const d = this.find(id);
    if (!d || !LABELED.includes(d.name)) return;
    const text = await this.host.askLabel(d.text || '');
    if (text == null || text === (d.text || '') || !this.find(id)) return;
    this.commit(() => { if (text) d.text = text; else delete d.text; });
    this.refresh(d);
  }
  #untwin() { if (this.twinShown && this.twin) this.chart.removeOverlay({ id: this.twin.id }); this.twin = null; this.twinShown = false; }
  async editText(id, fresh) {
    const d = this.find(id);
    if (d?.name !== 't_text') return;
    const text = await this.host.askText(d.text || '');
    if (text) { this.commit(() => { d.text = text; }, !fresh); this.refresh(d); }
    else if (fresh) this.undo();
  }
  commit(change, history = true) {
    if (history) { const p = this.doc.past; p.push(JSON.stringify(this.items)); if (p.length > 100) p.shift(); this.doc.future = []; }
    change();
    this.host.save(this.doc);
  }
  refresh(d) { this.chart.overrideOverlay({ id: d.id, ...this.#look(d) }); if (this.selected === d.id) this.host.onSelect(d); }
  setPoints(d, values) { this.commit(() => d.points.forEach((p, i) => { p.value = values[i]; })); this.chart.overrideOverlay({ id: d.id, points: structuredClone(d.points) }); this.refresh(d); }
  refreshPositions() { for (const d of this.items) if (d.name === 't_pos') this.refresh(d); }
  // Властивості ще не поставленого малюнка
  restyle(patch) { if (this.pending && this.draft) { Object.assign(this.draft, patch); this.chart.overrideOverlay({ id: this.pending, ...this.#look(this.draft) }); } }
  // Поки тягнуть повзунок: показуємо, але не зберігаємо
  preview(patch) { const d = this.find(this.selected); if (d) this.chart.overrideOverlay({ id: d.id, ...this.#look({ ...d, ...patch }) }); }
  update(patch) {
    const d = this.find(this.selected);
    if (!d) return;
    this.commit(() => Object.assign(d, patch));
    if (STYLE.some(k => k in patch)) this.host.keepStyle(d.name, patch);
    this.refresh(d);
  }
  copy() { const d = this.find(this.selected); return d ? structuredClone(d) : null; }
  // Вставити копію. at: куди стає перша точка малюнка; без неї копія лягає трохи нижче оригіналу
  paste(src, at) {
    if (!src?.points.length || !this.chart.getDataList().length) return;
    const c = { ...structuredClone(src), id: newId() }, p0 = c.points[0];
    delete c.lock; delete c.hide;
    let dv = 0, dt = 0;
    if (at) { dv = at.value - (p0.value ?? at.value); dt = at.timestamp && p0.timestamp ? at.timestamp - p0.timestamp : 0; }
    else { const r = this.chart.getVisibleRange(), bars = this.chart.getDataList().slice(r.from, r.to); dv = -((Math.max(...bars.map(b => b.high)) - Math.min(...bars.map(b => b.low))) * 0.04 || 0); }
    c.points.forEach(p => { if (p.value !== undefined) p.value += dv; if (p.timestamp) p.timestamp += dt; });
    this.#settle(c);
    this.commit(() => this.items.push(c));
    this.#create(c); this.select(c.id);
  }
  duplicate() { this.paste(this.find(this.selected)); }
  // Готовий малюнок без кліків по графіку, наприклад рівень на ціні з меню
  add(name, points) {
    const d = { id: newId(), name, points, color: COLORS[0], size: 1, dash: false, ...FIRST[name], ...this.host.styleOf(name) };
    this.commit(() => this.items.push(d));
    this.#create(d); this.select(d.id);
  }
  remove() {
    const id = this.selected, d = this.find(id);
    if (!d || d.lock) return;
    this.commit(() => { this.items = this.items.filter(x => x.id !== id); });
    this.chart.removeOverlay({ id });
    this.select(null);
  }
  // Зі списку об'єктів: змінити чи видалити кілька малюнків одним кроком історії
  patch(ids, patch) {
    const all = this.items.filter(d => ids.includes(d.id));
    if (patch.hide && ids.includes(this.selected)) this.select(null);
    this.commit(() => all.forEach(d => Object.assign(d, patch)));
    for (const d of all) this.refresh(d);
  }
  drop(ids) {
    if (ids.includes(this.selected)) this.select(null);
    this.commit(() => { this.items = this.items.filter(d => !ids.includes(d.id)); });
    for (const id of ids) this.chart.removeOverlay({ id });
  }
  clear() { if (this.items.length) { this.commit(() => { this.items = []; }); this.render(); } }
  #travel(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(this.items));
    this.items = JSON.parse(from.pop());
    this.host.save(this.doc);
    this.render();
  }
  undo() {
    const brush = this.host.brushing();
    if (brush) this.cancel();
    if (brush || !this.cancel()) this.#travel(this.doc.past, this.doc.future);
    if (brush) this.start('t_brush');
  }
  redo() { this.#travel(this.doc.future, this.doc.past); }
  toggleMagnet() { this.magnet = !this.magnet; for (const d of this.items) this.chart.overrideOverlay({ id: d.id, mode: this.mode }); return this.magnet; }
  toggleHidden() { this.hidden = !this.hidden; for (const d of this.items) this.chart.overrideOverlay({ id: d.id, visible: !this.hidden && !d.hide }); return this.hidden; }
}
