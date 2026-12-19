import { tr } from './i18n.js';
import { C } from './theme.js';

// Шкали графіка: підписи часу з місяцями й роками та логарифмічна шкала ціни
const DAY = 864e5, MON = [tr`Січ`, tr`Лют`, tr`Бер`, tr`Кві`, tr`Тра`, tr`Чер`, tr`Лип`, tr`Сер`, tr`Вер`, tr`Жов`, tr`Лис`, tr`Гру`], WEEK = [tr`Нд`, tr`Пн`, tr`Вт`, tr`Ср`, tr`Чт`, tr`Пт`, tr`Сб`];
const two = n => String(n).padStart(2, '0');
// Денна свічка біржі починається опівночі за UTC, тож її дату беремо за UTC. Дрібніші свічки показуємо за місцевим часом.
const parts = (t, utc) => {
  const d = new Date(t);
  return utc ? { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), min: 0, w: d.getUTCDay() } : { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), min: d.getHours() * 60 + d.getMinutes(), w: d.getDay() };
};
const clock = min => two(Math.floor(min / 60)) + ':' + two(min % 60);
export function dateText(t, step) {
  const p = parts(t, step >= DAY), day = `${p.d} ${MON[p.m]} ${p.y}`;
  return step >= 7 * DAY ? day : `${WEEK[p.w]} ${day}` + (step < DAY ? '  ' + clock(p.min) : '');
}

// Крок підписів: підпис стоїть там, де змінюється key. level: 0 час, 1 день, 2 місяць, 3 рік.
const month = p => p.y * 12 + p.m;
const STEPS = [
  ...[1, 2, 5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720].map(n => ({ level: 0, ms: n * 6e4, key: p => (month(p) * 31 + p.d) * 1440 + Math.floor(p.min / n) })),
  // Залишок місяця, коротший за крок, не підписуємо, щоб дата не злиплася з назвою наступного місяця
  ...[1, 2, 3, 5, 7, 10, 15].map(n => ({ level: 1, ms: n * DAY, key: p => month(p) * 31 + Math.min(Math.floor((p.d - 1) / n), Math.floor((new Date(Date.UTC(p.y, p.m + 1, 0)).getUTCDate() - n * .6) / n)) })),
  ...[1, 2, 3, 6].map(n => ({ level: 2, ms: n * 30.4 * DAY, key: p => p.y * 12 + Math.floor(p.m / n) })),
  ...[1, 2, 5, 10].map(n => ({ level: 3, ms: n * 365 * DAY, key: p => Math.floor(p.y / n) })),
];
export const timeStep = (step, space, gap = 64) => STEPS.find(s => s.ms >= step && (s.level || s.ms % step === 0) && s.ms / step * space >= gap) || STEPS.at(-1);
const BOLD = '⁠'; // невидима позначка на початку тексту: цей підпис виділити
// at(i): час свічки з номером i. Повертає номери свічок і підписи до них.
export function timeLabels(at, from, to, step, space) {
  const s = timeStep(step, space), utc = step >= DAY, out = [];
  let prev = parts(at(from - 1), utc);
  for (let i = from; i < to; i++) {
    const p = parts(at(i), utc);
    if (s.key(p) !== s.key(prev)) {
      const level = p.y !== prev.y ? 3 : p.m !== prev.m ? 2 : p.d !== prev.d ? 1 : 0;
      out.push({ i, text: [clock(p.min), String(p.d), MON[p.m], String(p.y)][level], bold: level > s.level });
    }
    prev = p;
  }
  return out;
}
export function timeTicks(chart, step, range, width) {
  const list = chart.getDataList(), last = list.length - 1;
  if (last < 0) return [];
  const at = i => (i <= last ? list[i].timestamp : list[last].timestamp + (i - last) * step);
  return timeLabels(at, Math.max(1, Math.floor(range.realFrom)), Math.ceil(range.realTo), step, chart.getBarSpace().bar)
    .map(({ i, text, bold }) => ({ coord: chart.convertToPixel({ dataIndex: i }).x, value: at(i), text: (bold ? BOLD : '') + text }))
    .filter(t => t.coord < width - C.size * 1.4); // край підпису сховався б під кнопками «А» і «Л»
}

// ---- логарифмічна шкала ----
// Готова в бібліотеці рахує log(1 + ціна), тому для монет, дешевших за долар, майже не відрізняється від звичайної.
const log = v => Math.log10(Math.max(v, 1e-12)), exp = v => 10 ** v;
const floorNice = x => { const p = 10 ** Math.floor(Math.log10(x)), k = x / p; return p * (k >= 5 ? 5 : k >= 2.5 ? 2.5 : k >= 2 ? 2 : 1); };
// Круглі ціни, відстань між якими не менша за gap (у логарифмі)
export function logPrices(from, to, gap, min = 0) {
  const out = [];
  for (let l = Math.floor(from), n = 0; l < to && n < 5000; n++) {
    const unit = Math.max(min, floorNice(exp(l + gap) - exp(l))), v = +(Math.ceil(exp(l) / unit - 1e-9) * unit).toPrecision(12);
    if (log(v) > from && log(v) < to) out.push(v);
    l = log(v) + gap;
  }
  return out;
}
export function register(kc) {
  kc.registerYAxis({
    name: 't_log', minSpan: () => 1e-5, valueToRealValue: log, displayValueToRealValue: log, realValueToValue: exp, realValueToDisplayValue: exp,
    createRange: ({ chart, defaultRange: r }) => {
      let { from, to } = r;
      if (!(from > 0)) { // лінія індикатора зайшла нижче нуля
        const { from: a, to: b } = chart.getVisibleRange();
        from = Math.min(to / 10, ...chart.getDataList().slice(a, b).map(x => x.low).filter(x => x > 0));
      }
      const realFrom = log(from), realTo = log(to);
      return { from, to, range: to - from, realFrom, realTo, realRange: realTo - realFrom, displayFrom: from, displayTo: to, displayRange: to - from };
    },
    // Бібліотека тягне й розтягує шкалу в цінах. Переводимо це в логарифм, щоб графік ішов рівно за курсором.
    // base: шкала на мить натискання, її запам'ятовує view.js
    setRange(r) {
      const b = this.base || this.getRange(), k = b.realRange / b.range, half = (r.to - r.from) * k / 2, mid = (b.realFrom + b.realTo) / 2 + (r.from + r.to - b.from - b.to) / 2 * k;
      const realFrom = mid - half, realTo = mid + half, from = exp(realFrom), to = exp(realTo);
      Object.getPrototypeOf(this).setRange.call(this, { from, to, range: to - from, realFrom, realTo, realRange: realTo - realFrom, displayFrom: from, displayTo: to, displayRange: to - from });
    },
    createTicks({ range, bounding: { height }, defaultTicks }) {
      if (range.realRange < .05) return defaultTicks; // на вузькому відрізку логарифм майже прямий
      const chart = this.getParent().getChart(), digits = chart.getSymbol()?.pricePrecision ?? 2, edge = C.size / height * range.realRange;
      const text = v => chart.getDecimalFold().format(chart.getThousandsSeparator().format(v.toFixed(digits)));
      return logPrices(range.realFrom + edge, range.realTo - edge, Math.max(40, height / 12) / height * range.realRange, 10 ** -digits).map(v => ({ text: text(v), coord: this.convertToPixel(v), value: v }));
    },
  });
  // Текст на графіку: підписи з позначкою малюємо яскравіше й жирніше
  const Text = kc.getFigureClass('text'), draw = (ctx, attrs, styles) => new Text({ attrs, styles }).draw(ctx);
  kc.registerFigure({
    name: 'text', checkEventOn: (p, attrs, styles) => new Text({ attrs, styles }).checkEventOn(p),
    draw: (ctx, attrs, styles) => {
      const all = [].concat(attrs), bold = all.filter(a => a.text?.[0] === BOLD);
      if (!bold.length) return draw(ctx, attrs, styles);
      draw(ctx, all.filter(a => !bold.includes(a)), styles);
      draw(ctx, bold.map(a => ({ ...a, text: a.text.slice(1) })), { ...styles, color: C.ink, weight: '600' });
    },
  });
}
