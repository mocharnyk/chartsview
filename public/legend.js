import { tr } from './i18n.js';
import { LIST } from './indicators.js';
import { big } from './drawings.js';
import { C } from './theme.js';
import { ICON } from './icons.js';
import { TFS, title, num } from './view.js';

// Підписи на графіку: актив, ціни свічки під курсором і рядок на кожен індикатор.
// Кнопки індикатора (сховати, параметри, прибрати): на графіку ціни в самому рядку,
// в окремій панелі завжди праворуч угорі, біля шкали.
const el = (tag, className, ...kids) => { const e = document.createElement(tag); if (className) e.className = className; e.append(...kids); return e; };
const button = (icon, tip, onclick) => { const b = el('button'); b.innerHTML = icon; b.ariaLabel = b.dataset.tip = tip; b.onclick = onclick; return b; };

export class Legend {
  constructor(view) {
    this.view = view; this.key = ''; this.rows = [];
    this.name = el('span'); this.fold = button('', '', () => view.host.foldInds(view)); this.fold.className = 'lf';
    this.head = el('div', 'lt', this.name, this.fold); this.price = el('div', 'lp'); this.list = el('div', 'li');
    this.box = el('div', 'legend', this.head, this.price, this.list);
    // «А» і «Л» у порожньому куті між шкалами
    this.auto = button(tr`А`, tr`Авто: свічки самі вміщаються по висоті`, () => view.setAuto(!view.auto)); this.log = button(tr`Л`, tr`Логарифмічна шкала`, () => view.host.setLog(view));
    this.corner = el('div', 'corner', this.auto, this.log);
    view.cell.append(this.box, this.corner);
  }
  // Викликається дуже часто, тому малюємо не частіше за кадр
  paint() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; if (!this.view.dead) this.#paint(); }); }

  #paint() {
    const v = this.view, { chart, asset: a } = v, data = chart.getDataList();
    if (!a) return;
    const shown = LIST.filter(i => v.conf(i).on && chart.getIndicators({ name: i.name }).length);
    // У маленькому вікні підписи короткі, а список згорнутий, доки його не розгорнуть
    const { width, height } = chart.getSize('candle_pane', 'main') ?? { width: 0, height: 0 };
    this.small = width < 460 || height < 220;
    this.box.classList.toggle('small', this.small); this.box.style.maxHeight = Math.max(0, height - 8) + 'px';
    const key = JSON.stringify([v.cfg.hideLevels, this.folded, shown.map(i => [i.name, v.conf(i).params, v.conf(i).hide])]);
    if (key !== this.key) { this.key = key; this.#build(shown); }
    this.corner.style.width = v.cell.clientWidth - width + 'px'; this.corner.style.height = (chart.getSize('x_axis_pane', 'main')?.height ?? 22) + 'px';
    this.auto.classList.toggle('on', v.auto); this.log.classList.toggle('on', !!v.cfg.log);
    this.name.textContent = `${title(a)}, ${a.sourceName} · ${TFS[v.cfg.tf][0]}`;

    const x = v.cross?.x, last = data.length - 1;
    const i = x == null ? last : Math.max(0, Math.min(last, chart.convertFromPixel([{ x }])[0].dataIndex ?? last)), c = data[i];
    this.#values(this.price, c ? this.#ohlc(c, data[i - 1]) : []);
    for (const r of this.rows) {
      const ind = chart.getIndicators({ name: r.i.name })[0];
      if (!ind) continue;
      if (r.sub) {
        const { top = 0, height: tall = 0 } = chart.getSize(ind.paneId) ?? {};
        r.sub.hidden = r.acts.hidden = tall < 20; // панель не вмістилась у низьке вікно
        r.sub.style.top = top + 3 + 'px';
        r.acts.style.top = top + 2 + 'px'; r.acts.style.right = v.cell.clientWidth - width + 4 + 'px';
        r.acts.classList.toggle('small', this.small);
      }
      this.#values(r.values, ind.visible ? this.#results(r.i, ind, i) : []);
    }
  }
  get folded() { return this.view.cfg.fold ?? !!this.small; }
  #ohlc(c, prev) {
    const base = prev?.close ?? c.open, d = (c.close / base - 1) * 100, color = c.close >= c.open ? C.up : C.down, p = this.view.asset.precision;
    return (this.small ? [['', c.close]] : [[tr`В`, c.open], [tr`Макс`, c.high], [tr`Мін`, c.low], [tr`З`, c.close]]).map(([label, x]) => [label, num(x, p), color]).concat([['', (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2) + '%', d >= 0 ? C.up : C.down]]);
  }
  #results(i, ind, at) {
    if (i.name === 'T_VOL') { const b = this.view.chart.getDataList()[at]; return b ? [['', big(b.volume ?? 0), b.close >= b.open ? C.up : C.down]] : []; }
    const now = ind.result[at] || {}, p = i.name === 'T_MACD' ? this.view.asset.precision + 1 : ind.precision;
    let line = 0;
    return ind.figures.flatMap(f => {
      const color = f.type === 'line' ? ind.styles?.lines?.[line++ % ind.styles.lines.length]?.color : f.styles?.({ data: { current: now, prev: ind.result[at - 1] } })?.color;
      if (f.title === undefined) return [];
      const x = now[f.key];
      return [['', typeof x !== 'number' ? '—' : ind.shouldFormatBigNumber ? big(x) : num(x, p), color?.slice(0, 7) || C.ink]];
    });
  }
  // Ті самі елементи лише отримують нові числа, щоб не збивати наведення
  #values(box, list) {
    while (box.children.length > list.length) box.lastChild.remove();
    while (box.children.length < list.length) box.append(el('span', '', el('i'), el('b')));
    list.forEach(([label, value, color], n) => { const [i, b] = box.children[n].children; i.textContent = label; b.textContent = value; b.style.color = color; });
  }
  #build(shown) {
    const v = this.view, fold = this.folded, main = shown.filter(i => i.main);
    for (const r of this.rows) if (r.sub) { r.sub.remove(); r.acts.remove(); }
    this.rows = shown.filter(i => !i.main || !fold).map(i => {
      const conf = v.conf(i), off = conf.hide || v.hiddenByKey(i), values = el('span', 'lv');
      const name = el('span', 'ln', i.short + (conf.params.length ? ' ' + conf.params.join(' ') : ''));
      const acts = el('span', 'la', button(off ? ICON.eyeOff : ICON.eye, off ? tr`Показати` : tr`Сховати`, () => v.host.hideInd(v, i)),
        ...(conf.params.length ? [button(ICON.gear, tr`Параметри`, () => v.host.editInd(v, i))] : []), button(ICON.cross, tr`Прибрати з графіка`, () => v.host.removeInd(v, i)));
      const row = el('div', 'lr' + (off ? ' off' : ''), name, values, ...(i.main ? [acts] : [])), sub = i.main ? null : el('div', 'legend sub', row);
      row.dataset.name = acts.dataset.name = i.name;
      if (sub) { acts.className = 'la pane'; v.cell.append(sub, acts); }
      return { i, row, values, sub, acts };
    });
    this.list.replaceChildren(...this.rows.filter(r => !r.sub).map(r => r.row));
    this.fold.hidden = main.length < (this.small ? 1 : 2);
    this.fold.innerHTML = ICON.down; this.fold.classList.toggle('up', !fold); if (fold) this.fold.append(String(main.length));
    this.fold.ariaLabel = this.fold.dataset.tip = fold ? tr`Показати індикатори` : tr`Згорнути список індикаторів`;
  }
}
