import { tr } from './i18n.js';
import { LIST, views } from './indicators.js';
import { Drawings } from './drawings.js';
import { autoLevels } from './levels.js';
import { Legend } from './legend.js';
import { C } from './theme.js';
import { ICON } from './icons.js';
import { TFS, MAX_BARS } from './ranges.js';
import { dateText, timeTicks } from './scale.js';

export { TFS };
const kc = window.klinecharts, enc = encodeURIComponent, DAY = 864e5, SPACE = { min: .5, max: 50 };
// Як у TradingView: BTCUSDT це спот, BTCUSDT.P безстроковий ф'ючерс, BTCUSDT/ETHUSDT парний графік (legs: дві його частини)
export const coin = a => (a.legs ? title(a.legs[0]) + '/' : (a.mult > 1 ? a.mult : '') + a.base);
export const tail = a => (a.legs ? title(a.legs[1]) : a.quote + (a.market === 'perp' ? '.P' : ''));
export const title = a => coin(a) + tail(a);
export const num = (n, p) => n.toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p }).replace(/,/g, ' ');
const period = tf => ({ type: TFS[tf][1], span: TFS[tf][2] });
const toBar = ([timestamp, open, high, low, close, volume]) => ({ timestamp, open, high, low, close, volume });

const styles = (type = 'candle_solid') => {
  const { up, down, dim, line, grid, tag, tagInk, size, family } = C, text = { family, size };
  const axis = { axisLine: { color: line }, tickLine: { show: false }, tickText: { ...text, color: dim } };
  const cross = { line: { color: dim + 'a0' }, text: { ...text, color: tagInk, backgroundColor: tag, borderColor: tag, borderRadius: 4 } };
  return {
    grid: { horizontal: { color: grid }, vertical: { color: grid } },
    candle: {
      type, area: { lineSize: 2, lineColor: C.blue, smooth: false, value: 'close', backgroundColor: [{ offset: 0, color: C.blue + '03' }, { offset: 1, color: C.blue + '30' }], point: { show: false } },
      tooltip: { showRule: 'none' }, // підписи малює legend.js
      bar: { upColor: up, downColor: down, noChangeColor: dim, upBorderColor: up, downBorderColor: down, upWickColor: up, downWickColor: down },
      priceMark: {
        last: { upColor: up, downColor: down, noChangeColor: dim, text: { ...text, borderRadius: 4 }, extendTexts: [{ show: true, style: 'fill', position: 'below_price', updateInterval: 1000, size: size - 1, paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2, color: '#fff', backgroundColor: null, family, weight: 'normal', borderStyle: 'solid', borderColor: 'transparent', borderSize: 0, borderDashedValue: [2, 2], borderRadius: 4 }] },
        high: { color: dim, textFamily: family, textSize: size - 1 }, low: { color: dim, textFamily: family, textSize: size - 1 },
      },
    },
    overlay: { text },
    indicator: { bars: [{ style: 'fill', upColor: up + '70', downColor: down + '70', noChangeColor: dim + '70' }] },
    xAxis: axis, yAxis: axis, separator: { color: line }, crosshair: { horizontal: cross, vertical: cross },
  };
};

const auto = i => !!i.levels || i.name === 'T_SESS' || i.name === 'T_PROF'; // ховаються разом клавішами Alt+L
let seq = 0;
// Один графік: свої актив, таймфрейм та індикатори. host: те, що спільне для всієї сторінки.
export class ChartView {
  constructor(cell, cfg, host) {
    Object.assign(this, { cell, cfg, host, id: 'v' + ++seq, asset: null, push: null, price: null, req: 0, opening: 0, n: 0, levels: null, visible: null, histories: new Map(), profiles: new Map(), sums: new Map(), cross: null });
    const box = document.createElement('div');
    box.className = 'chart'; cell.append(box);
    const chart = this.chart = kc.init(box, {
      locale: 'uk', zoomAnchor: { main: 'cursor', xAxis: 'last_bar' }, styles: styles(cfg.type), thousandsSeparator: { sign: ' ' },
      formatter: { formatExtendText: ({ data }) => this.countdown(data), formatDate: ({ timestamp }) => dateText(timestamp, this.step) },
      layout: { barSpaceLimit: SPACE },
    });
    chart.overrideXAxis({ createTicks: ({ range, bounding }) => timeTicks(chart, this.step, range, bounding.width) });
    if (cfg.log) this.#axisType();
    views.set(this.id, this); views.set(chart, this);
    this.drawings = new Drawings(chart, {
      save: doc => host.saveDoc(this, doc), onSelect: d => host.onSelect(this, d), onDone: () => host.onToolDone(this), brushing: () => host.brushing(), log: () => !!cfg.log, askText: host.askText, editPosition: d => host.editPosition(this, d),
      styleOf: host.styleOf, keepStyle: host.keepStyle, onMenu: id => host.onMenu(this, id), copying: host.copying, askLabel: host.askLabel, openSettings: d => host.settings(this, d),
      context: () => ({ risk: host.risk(), base: this.asset && !this.asset.legs ? coin(this.asset) : '' }),
      levels: () => [...Object.entries(this.levels || {}).flatMap(([k, l]) => (this.shown(k) ? l.map(x => x.price) : [])), ...(this.visible ? [this.visible.poc, this.visible.vah, this.visible.val] : [])],
    });
    chart.setDataLoader({ getBars: p => this.#load(p), subscribeBar: ({ callback }) => { this.push = callback; host.resub(); }, unsubscribeBar: () => { this.push = null; } });
    this.resizer = new ResizeObserver(() => { this.#fit(); chart.resize(); if (this.range) this.#respread(); this.#range(); this.#edge(); this.legend.paint(); });
    this.resizer.observe(box);
    chart.subscribeAction('onVisibleRangeChange', () => this.#range());
    this.legend = new Legend(this);
    // Кнопка «до останньої свічки»: видно, коли графік відгорнули в історію
    const back = this.back = document.createElement('button');
    back.className = 'toLast'; back.hidden = true; back.innerHTML = ICON.toEnd; back.ariaLabel = back.dataset.tip = tr`До останньої свічки`;
    back.onclick = () => chart.scrollToRealTime(250); cell.append(back);
    chart.subscribeAction('onVisibleRangeChange', () => this.#edge());
    chart.subscribeAction('onCrosshairChange', c => { this.setCross(c); host.onCross(this, c); });
    chart.subscribeAction('onPaneDrag', () => this.legend.paint());
    const out = () => { this.setCross(null); host.onCross(this, null); };
    box.addEventListener('mousemove', e => { if (this.cross && e.clientX - box.getBoundingClientRect().left > (chart.getSize('candle_pane', 'main')?.width ?? 0)) out(); }); // курсор на шкалі ціни
    for (const a of ['onScroll', 'onZoom']) chart.subscribeAction(a, () => { this.#mark(null); host.onMove(this); });
    // Шкалу ціни тягнуть мишею чи пальцем: запам'ятовуємо, якою вона була, і оновлюємо кнопку «А»
    const on = (names, fn) => { for (const n of names.split(' ')) cell.addEventListener(n, fn, { capture: true, passive: true }); };
    const free = () => { this.axis.base = null; this.legend.paint(); for (const n of ['pointerup', 'touchend']) removeEventListener(n, free, true); }; // відпустити можуть і за межами графіка
    on('pointerdown', () => { const a = this.axis; a.base = { ...a.getRange() }; for (const n of ['pointerup', 'touchend']) addEventListener(n, free, true); });
    on('pointermove touchmove wheel dblclick', () => this.legend.paint());
    box.addEventListener('mouseleave', out);
    this.timer = setInterval(() => this.#range(), 30000);
    this.suited = LIST.map(i => i.name).join();
    for (const i of LIST) this.applyInd(i);
  }
  dispose() {
    this.dead = true; this.push = null; this.req++; this.opening++; this.#drop();
    clearInterval(this.timer); clearTimeout(this.rangeTimer); this.resizer.disconnect();
    views.delete(this.id); views.delete(this.chart);
    kc.dispose(this.chart); this.cell.remove();
  }
  #edge() {
    const n = this.chart.getDataList().length, s = this.chart.getSize('candle_pane', 'main');
    this.back.hidden = !s || !n || n - this.chart.getVisibleRange().to < 3;
    if (!this.back.hidden) { this.back.style.left = s.width - 46 + 'px'; this.back.style.top = s.height - 46 + 'px'; }
  }
  setType(type) { this.cfg.type = type; this.chart.setStyles(styles(type)); }
  // Час і ціна під точкою графіка ціни; null, якщо точка на шкалі чи в нижній панелі
  pointAt(x, y) {
    const s = this.chart.getSize('candle_pane', 'main');
    if (!s || x < 0 || y < 0 || x > s.width || y > s.height) return null;
    const p = this.chart.convertFromPixel([{ x, y }], { paneId: 'candle_pane' })[0];
    return p?.value === undefined ? null : { timestamp: p.timestamp ?? undefined, value: p.value };
  }
  get step() { return TFS[this.cfg.tf][3]; }
  get key() { return this.asset ? `${this.asset.id}|${this.cfg.tf}` : null; }
  setCross(c) { this.cross = c; this.legend.paint(); this.host.onSpot(this, c); }

  // ---- сповіщення про ціну ----
  setAlerts(list) { this.alerts = list; this.#paintAlerts(); }
  #paintAlerts() {
    const { chart, asset: a } = this;
    chart.removeOverlay({ groupId: 'alerts' });
    if (!a || this.replay || !chart.getDataList().length) return;
    for (const x of this.alerts || []) if (x.asset === a.id) chart.createOverlay({ id: 'al' + x.id, groupId: 'alerts', name: 't_alert', points: [{ value: x.price }], extendData: { text: x.note || tr`сповіщення`, label: p => num(p, a.precision) },
      onRightClick: e => { e.preventDefault?.(); }, onDoubleClick: () => this.host.openAlerts(),
      onPressedMoveEnd: ({ overlay }) => { const p = +overlay.points[0].value.toFixed(a.precision); if (p !== x.price) this.host.moveAlert(x.id, p); } });
  }

  // ---- повтор історії ----
  // replay.t: мить, до якої графік «дожив». Видно лише свічки, що до неї вже закрились
  barAt(x) { const i = this.chart.convertFromPixel([{ x }])[0]?.dataIndex; return this.chart.getDataList()[i]?.timestamp ?? null; }
  startReplay(t) { this.#drop(); this.replay = { t, next: [] }; this.#rewind(); }
  stopReplay() { this.replay = null; this.#rewind(); }
  #rewind() { this.drawings.cancel(); this.visible = null; this.#suit(); this.chart.resetData(); }
  replayBack() {
    const r = this.replay, list = this.chart.getDataList(), last = list.at(-1);
    if (list.length < 2) return false;
    r.next.unshift([last.timestamp, last.open, last.high, last.low, last.close, last.volume]); r.t = last.timestamp;
    this.chart.resetData(); return true;
  }
  async replayNext() {
    const r = this.replay, { key, step, push } = this;
    if (!push || this.loaded !== key) return true; // ще вантажиться
    const last = this.chart.getDataList().at(-1)?.timestamp ?? r.t - step; // на більшому таймфреймі вона може бути раніша за r.t
    for (let from = last; !r.next.length && from + step <= Date.now(); from += 250 * step) {
      const got = await this.host.api(`candles?id=${enc(this.asset.id)}&tf=${this.cfg.tf}&limit=260&end=${from + 250 * step - 1}`);
      if (r !== this.replay || key !== this.key) return true;
      r.next = got.bars.filter(b => b[0] > last && b[0] + step <= Date.now());
    }
    if (push !== this.push) return true;
    const b = r.next.shift();
    if (!b) return false;
    r.t = b[0] + step; push(toBar(b));
    this.price = b[4]; this.host.onPrice(this); this.legend.paint();
    return true;
  }
  countdown(bar) {
    const s = Math.floor((bar.timestamp + this.step - Date.now()) / 1000);
    if (s < 0) return '';
    const two = n => String(n).padStart(2, '0'), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return d ? tr`${d}д ${h}г` : h ? `${h}:${two(m)}:${two(s % 60)}` : `${two(m)}:${two(s % 60)}`;
  }

  // ---- шкала ціни ----
  get axis() { return this.chart.getYAxes({ paneId: 'candle_pane' })[0]; }
  get auto() { return this.axis.getAutoCalcTickFlag(); }
  // Авто: свічки самі вміщаються по висоті. Без нього графік можна тягнути вгору і вниз.
  setAuto(on) { if (on) this.#axisType(); else this.axis.setRange(this.axis.getRange()); this.legend.paint(); }
  setLog(on) { this.cfg.log = on; this.#axisType(); this.legend.paint(); }
  #axisType() { this.chart.overrideYAxis({ paneId: 'candle_pane', name: this.cfg.log ? 't_log' : 'normal' }); }

  // ---- період і дата ----
  // goal: { range, from } весь відрізок до сьогодні або { at } дата посередині.
  // Обіцянка повертає { first, more }: з якого часу є свічки і чи є давніші. null: поки вантажилось, відкрили щось інше.
  go(tf, goal) {
    return new Promise(done => {
      const g = { ...goal, done };
      if (tf !== this.cfg.tf) return this.setTf(tf, g);
      this.#drop(); this.goal = g;
      if (this.loaded === this.key && (!this.more || this.chart.getDataList()[0]?.timestamp <= this.#need(g))) this.#reach();
      else this.chart.resetData();
    });
  }
  #drop() { const g = this.goal; this.goal = null; g?.done(null); this.#mark(null); }
  #mark(range) { if (this.range !== range) { this.range = range; this.host.onRange(this); } }
  get width() { return this.chart.getSize('candle_pane', 'main')?.width || 0; }
  #need(g) { return g.from ?? g.at - this.width / this.chart.getBarSpace().bar * this.step / 2; } // з якого часу потрібні свічки
  #index(t) { // свічка, на яку припадає t
    const list = this.chart.getDataList();
    let lo = 0, hi = list.length - 1;
    while (lo < hi) { const m = lo + hi >> 1; list[m].timestamp < t ? lo = m + 1 : hi = m; }
    return lo && list[lo].timestamp > t ? lo - 1 : lo;
  }
  #spread() { // останні span свічок на всю ширину, праворуч трохи місця
    const { chart, width } = this, pad = Math.min(60, width * .06);
    chart.setBarSpace(Math.max(SPACE.min, Math.min(SPACE.max, (width - pad) / this.span)));
    chart.scrollToDataIndex(chart.getDataList().length - 1); chart.scrollByDistance(-pad);
  }
  // Вікно стало ширшим чи вужчим: вибраний період знову на всю ширину. Нову ширину бібліотека знає лише з наступного кадру.
  #respread() {
    const old = this.width;
    requestAnimationFrame(() => { const r = this.range; if (this.dead || !r || !this.width || this.width === old) return; this.#spread(); this.#mark(r); });
  }
  #reach() {
    const g = this.goal, { chart, width } = this, list = chart.getDataList(), last = list.length - 1;
    if (!g) return;
    this.goal = null;
    if (last < 0) return g.done(null);
    if (g.range) { this.span = last - this.#index(g.from) + 1; this.#spread(); }
    else {
      const at = this.#index(g.at);
      chart.scrollToDataIndex(Math.round(at + width / 2 / chart.getBarSpace().bar));
      const cross = { x: chart.convertToPixel({ dataIndex: at }).x, y: 0, paneId: 'sync' }; // показуємо, де ця дата, доки не зрушить курсор
      chart.executeAction('onCrosshairChange', cross); this.setCross(cross);
    }
    this.setAuto(true); this.#mark(g.range || null);
    g.done({ first: list[0].timestamp, more: this.more });
  }

  // ---- дані ----
  async open(a) {
    const mine = ++this.opening, doc = await this.host.loadDoc(this, a.id);
    if (mine !== this.opening) return;
    if (this.replay) this.replay.next = [];
    this.#drop(); this.asset = a; this.cfg.asset = a.id; this.price = null; this.levels = null; this.visible = null;
    this.profiles.clear(); this.histories.clear(); this.sums.clear();
    this.chart.removeOverlay({ groupId: 'd' });
    this.drawings.cancel(); this.drawings.doc = doc;
    this.drawings.select(null);
    this.#suit();
    this.#loadLevels();
    this.chart.setSymbol({ ticker: `${title(a)}, ${a.sourceName}`, pricePrecision: a.precision, volumePrecision: 2 });
    if (!this.chart.getPeriod()) this.chart.setPeriod(period(this.cfg.tf));
  }
  setTf(tf, goal = null) {
    if (tf === this.cfg.tf) return;
    this.#drop(); this.goal = goal;
    if (this.replay) this.replay.next = [];
    this.drawings.cancel(); this.cfg.tf = tf; this.visible = null; this.sums.clear();
    if (this.asset) this.chart.setPeriod(period(tf));
  }
  async #load({ type, callback }) {
    if (!this.asset) return;
    if (type === 'backward') return callback([], false);
    if (type === 'init') { this.req++; this.loaded = null; }
    const mine = this.req, { asset, chart } = this, first = chart.getDataList()[0];
    try {
      const till = type === 'init' && this.replay?.t, end = type === 'forward' && first ? `&end=${first.timestamp - 1}` : till ? `&end=${till - 1}` : '';
      const r = await this.host.api(`candles?id=${enc(asset.id)}&tf=${this.cfg.tf}${end}`);
      if (mine !== this.req) return;
      if (type === 'init' && this.goal) await this.#older(r, () => mine === this.req);
      if (mine !== this.req) return;
      this.more = r.more && r.bars.length > 0;
      if (till) r.bars = r.bars.filter(b => b[0] + this.step <= till); // незакрита свічка видала б майбутнє
      callback(r.bars.map(toBar), { forward: this.more, backward: false });
      if (type !== 'init') return;
      this.loaded = this.key;
      this.cell.dataset.error = '';
      chart.resize(); this.drawings.render(); this.#paintAlerts(); this.#range();
      this.price = r.bars.at(-1)?.[4] ?? null; this.host.onPrice(this); this.legend.paint(); this.#reach(); this.host.onLoad(this);
    } catch (e) {
      if (mine !== this.req) return;
      if (type === 'forward') { this.host.notice(tr`Не вдалося завантажити давнішу історію: ` + e.message); return callback([], { forward: true, backward: false }); }
      this.cell.dataset.error = tr`Графік не завантажився: ` + e.message + tr`. Пробую ще раз…`;
      setTimeout(() => { if (mine === this.req) chart.resetData(); }, 5000);
    }
  }
  // Період чи дата давніші за першу сторінку свічок: дописуємо до r старіші, доки не дістанемо
  async #older(r, fresh) {
    for (let n = 0; n < 40 && r.more && r.bars.length && r.bars.length < MAX_BARS * 1.1 && this.goal && r.bars[0][0] > this.#need(this.goal); n++) {
      const p = await this.host.api(`candles?id=${enc(this.asset.id)}&tf=${this.cfg.tf}&limit=5000&end=${r.bars[0][0] - 1}`).catch(() => null);
      if (!fresh() || !p) return;
      r.more = p.more && p.bars.length > 0; r.bars = p.bars.concat(r.bars);
    }
  }
  async onBar(b) {
    const push = this.push, last = this.chart.getDataList().at(-1);
    if (!push || this.replay) return;
    if (last && b[0] > last.timestamp + this.step) await this.catchUp();
    if (push !== this.push) return;
    push(toBar(b));
    this.price = b[4]; this.host.onPrice(this); this.legend.paint();
    if (this.dailyAt && b[0] >= this.dailyAt + DAY && Date.now() - this.levelsTry > 60000) this.#loadLevels(); // почалася нова доба
  }
  // Після сну чи розриву зв'язку дописуємо пропущені свічки
  async catchUp() {
    const push = this.push, last = this.chart.getDataList().at(-1);
    if (!last || !push || this.replay) return;
    const r = await this.host.api(`candles?id=${enc(this.asset.id)}&tf=${this.cfg.tf}`).catch(() => null);
    if (!r || push !== this.push) return;
    if (r.bars[0]?.[0] > last.timestamp) return this.chart.resetData();
    for (const b of r.bars) if (b[0] >= last.timestamp) push(toBar(b));
  }
  // Історія фандингу чи відкритого інтересу. Старі дані віддаємо одразу, свіжі підвантажуються у фоні.
  history(kind) {
    const k = kind === 'oi' ? this.key : kind, old = this.histories.get(k);
    if (old && Date.now() - old.at < 60000) return old.rows ?? old.wait;
    const e = { at: Date.now(), rows: old?.rows };
    e.wait = this.host.api(`history?kind=${kind}&tf=${this.cfg.tf}&id=${enc(this.asset.id)}`).then(r => (e.rows = r), () => (e.rows ??= []));
    this.histories.set(k, e);
    return e.rows ?? e.wait;
  }

  // ---- рівні та профіль ----
  async #loadLevels() {
    const a = this.asset;
    this.levelsTry = Date.now();
    const r = await this.host.api(`candles?id=${enc(a.id)}&tf=1d&limit=70`).catch(() => null);
    if (a !== this.asset || this.dead || !r?.bars.length) return;
    this.levels = autoLevels(r.bars); this.dailyAt = r.bars.at(-1)[0];
    this.redraw('T_DAY', 'T_WEEK', 'T_MONTH');
  }
  shown(kind) { const i = LIST.find(x => x.levels === kind); const c = this.conf(i); return c.on && !c.hide && !this.cfg.hideLevels; }
  redraw(...names) { for (const name of names) if (this.chart.getIndicators({ name }).length) this.chart.overrideIndicator({ name, extendData: { v: this.id, n: ++this.n } }); }
  #range() {
    clearTimeout(this.rangeTimer);
    const prof = this.conf(LIST.find(i => i.name === 'T_PROF'));
    if (!prof.on || prof.hide || this.asset?.legs) return;
    this.rangeTimer = setTimeout(async () => {
      const list = this.chart.getDataList(), { from, to } = this.chart.getVisibleRange(), bars = list.slice(from, to), key = this.key;
      if (!bars.length) return;
      const rows = Math.max(24, Math.min(90, Math.round(this.cell.clientHeight / 9))), mine = this.rangeNo = (this.rangeNo || 0) + 1;
      const p = await this.#fetchProfile(bars[0].timestamp, bars.at(-1).timestamp + this.step, rows).catch(() => null);
      if (mine !== this.rangeNo || key !== this.key || this.dead) return;
      this.visible = p; this.redraw('T_PROF');
    }, 200);
  }
  #fetchProfile(from, to, rows) { return this.host.api(`profile?id=${enc(this.asset.id)}&from=${from}&to=${to}&rows=${rows}`); }
  // Профіль відрізка для інструмента малювання: повертає готовий або null і домальовує, коли дані прийдуть
  profile(id, from, to, rows = 48) {
    to += this.step;
    if (this.replay) to = Math.min(to, this.replay.t);
    const live = to > Date.now(), key = [from, to, rows, live ? Math.floor(Date.now() / 6e4) : ''].join(), e = this.profiles.get(id) || {};
    if (e.key === key) return e.data;
    const same = e.range === from + '-' + to;
    clearTimeout(e.timer);
    const next = { key, range: from + '-' + to, data: same ? e.data : null };
    next.timer = setTimeout(async () => {
      next.data = await this.#fetchProfile(from, to, rows).catch(() => null);
      if (this.profiles.get(id) === next && !this.dead) { const d = this.drawings.find(id); if (d) this.drawings.refresh(d); }
    }, 250);
    this.profiles.set(id, next);
    return next.data;
  }

  // VWAP від точки: звідки рахувати далі за свічками графіка і що вже накопичено до того.
  // Якщо точка давніша за завантажене, початок питаємо в сервера; null, доки відповіді немає.
  vwapStart(from) {
    const list = this.chart.getDataList(), first = list[0]?.timestamp;
    if (first === undefined) return null;
    if (from >= first) return { to: from, pv: 0, vol: 0 };
    const e = this.sums.get(from) || {};
    this.sums.set(from, e);
    if (e.want !== first) {
      e.want = first;
      this.host.api(`vwap?id=${enc(this.asset.id)}&from=${from}&to=${first}`).then(r => {
        if (this.sums.get(from) !== e || e.want !== first || this.dead) return;
        e.base = { to: first, ...r };
        for (const d of this.drawings.items) if (d.name === 't_avwap') this.drawings.refresh(d);
      }, () => setTimeout(() => { if (e.want === first) e.want = null; }, 5000));
    }
    return e.base || null;
  }

  // ---- індикатори ----
  hiddenByKey(i) { return !!this.cfg.hideLevels && auto(i); }
  // Обсяг під ціною ввімкнено, доки для графіка не вибрано окрему панель обсягу
  conf(i) { return { on: i.name === 'T_VOL' ? !this.cfg.inds.VOL?.on : !!i.on, params: i.params, ...this.cfg.inds[i.name] }; }
  // Фандинг і відкритий інтерес є лише у ф'ючерсів, а в парного графіка немає обсягу: такі індикатори чекають, доки відкриють інший актив
  // У повторі ховаємо те, що рахується від сьогодні й видало б майбутнє
  suits(i) { const a = this.asset; if (this.replay && (i.levels || i.perp || i.name === 'T_PROF')) return false; return !a || !((i.perp && a.market !== 'perp') || (i.vol && a.legs)); }
  #suit() {
    const now = LIST.filter(i => this.suits(i)).map(i => i.name).join();
    if (now === this.suited) return;
    this.suited = now;
    for (const i of LIST) if (!i.main && this.chart.getIndicators({ name: i.name }).length) this.chart.removeIndicator({ name: i.name }); // усі панелі заново, щоб лишався їхній порядок
    for (const i of LIST) this.applyInd(i);
  }
  applyInd(i) {
    const c = this.conf(i), { chart } = this, exists = chart.getIndicators({ name: i.name }).length;
    this.legend.paint();
    if (!c.on || !this.suits(i)) { if (exists) { chart.removeIndicator({ name: i.name }); this.#fit(); chart.resize(); } return; }
    const def = { name: i.name, calcParams: c.params, extendData: { v: this.id }, visible: !c.hide && !this.hiddenByKey(i) };
    if (exists) { chart.overrideIndicator(def); if (i.name === 'T_PROF') this.#range(); }
    else if (i.main) { chart.createIndicator({ ...def, paneId: 'candle_pane' }, true); if (i.name === 'T_PROF') this.#range(); }
    else {
      chart.createIndicator(def); this.size = null; this.#fit();
    }
    chart.resize(); // інакше нова висота застосується лише після першого кліку і зсуне точку малювання
  }
  #fit() { // висота нижніх панелей залежить від висоти графіка
    const h = this.cell.clientHeight, size = h < 420 ? 52 : h < 700 ? 66 : 100;
    if (!h) return;
    // У дуже низькому вікні (телефон боком) свічки важливіші: панелі, на які не вистачає місця, ховаються, доки вікно не стане вищим
    const ids = LIST.flatMap(i => !i.main && this.chart.getIndicators({ name: i.name })[0]?.paneId || []), fits = Math.max(0, Math.floor((h - 94) / size)), key = size + '|' + ids.slice(fits);
    if (key === this.size) return;
    this.size = key;
    const head = size < 60 ? 20 : 25, room = size - head - 4; // зверху місце для підпису й кнопок, щоб їх не перекривали стовпчики
    ids.forEach((id, n) => {
      if (n >= fits) return this.chart.setPaneOptions({ id, height: 0, minHeight: 0 });
      this.chart.setPaneOptions({ id, height: size, minHeight: 40 }); this.chart.overrideYAxis({ paneId: id, gap: { top: head / room, bottom: 4 / room } });
    });
  }
  restyle() {
    this.chart.setStyles(styles(this.cfg.type));
    for (const i of LIST) { if (this.chart.getIndicators({ name: i.name }).length) this.chart.removeIndicator({ name: i.name }); this.applyInd(i); }
    this.drawings.render(); this.#paintAlerts(); this.legend.paint();
  }
  toggleLevels() { this.cfg.hideLevels = !this.cfg.hideLevels; for (const i of LIST) if (auto(i)) this.applyInd(i); return this.cfg.hideLevels; }
}
