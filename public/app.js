import { tr, LANG, LOCALE, text as serverText } from './i18n.js';
import { LIST, register as regInds } from './indicators.js';
import { TOOLS, COLORS, LABELED, FIRST, newDoc, money, amount, register as regDraw } from './drawings.js';
import { position } from './levels.js';
import { ChartView, TFS, title as name, coin, tail, num } from './view.js';
import { THEMES, useTheme } from './theme.js';
import { RANGES, BARS, pickTf, rangeTip, tfForDate } from './ranges.js';
import { register as regScale, dateText } from './scale.js';
import { ICON, badge, mark } from './icons.js';
import { shoot } from './shot.js';
import { phoneUi } from './phone.js';
import { alertsUi, registerAlert } from './alerts.js';
import { replayUi } from './replay.js';
import { stripUi } from './strip.js';
import { settingsUi, canSet } from './settings.js';
import { objectsUi } from './objects.js';
import { dragRows, SORTS, sorted } from './order.js';
import { scanUi, SCAN } from './scan.js';

const kc = window.klinecharts;
const $ = id => document.getElementById(id);
// Створення елементів: текст завжди вставляється як текст, не як HTML
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
let me = null, profiles = []; // me: профіль, у якому відкрито цю сторінку
async function api(path, body) {
  if (path.startsWith('state?')) path += '&u=' + me; else if (path === 'alerts') path += '?u=' + me;
  // Відповідь, яку сторінка попросила ще до запуску коду; годиться лише в перші секунди
  const pre = body === undefined && performance.now() < 15000 && window.early?.[path];
  if (pre) delete window.early[path];
  const r = (pre && await pre) || await fetch('/api/' + path, body === undefined ? {} : { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
  const d = await r.json().catch(() => ({ error: tr`Сервер не відповідає` }));
  if (!r.ok) throw new Error(serverText(d.error)); // сервер відповідає українською, сторінка перекладає
  return d;
}
const enc = encodeURIComponent;
const usd = n => n == null ? '—' : '$' + (n >= 1e9 ? (n / 1e9).toFixed(2) + tr` млрд` : n >= 1e6 ? (n / 1e6).toFixed(1) + tr` млн` : n >= 1e3 ? (n / 1e3).toFixed(0) + tr` тис` : n.toFixed(0));
const pct = n => n == null ? '—' : (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(2) + '%';
let noticeTimer;
function notice(text, ms = 5000, undo) { // undo: що зробити на «Повернути»
  clearTimeout(noticeTimer);
  $('notice').textContent = text || ''; $('notice').hidden = !text;
  if (undo) $('notice').append(h('button', { textContent: tr`Повернути`, onclick: () => { notice(''); undo(); } }));
  if (text && ms) noticeTimer = setTimeout(() => notice(''), ms);
}

// ---- стан ----
const LAYOUTS = { 1: 1, '2v': 2, '2h': 2, 4: 4 };
const phone = matchMedia('(max-width:760px), (hover:none) and (max-height:500px)'), hovers = matchMedia('(hover:hover)');
// Широке вікно: актив, керування графіком і показники стають в один ряд
const fitHead = () => { const rem = phone.matches ? 0 : innerWidth / parseFloat(getComputedStyle(document.documentElement).fontSize), c = document.documentElement.classList; c.toggle('wide', rem >= 124); c.toggle('roomy', rem >= 150); }; // roomy: у ряд вміщається ще й смуга малюнка
addEventListener('resize', fitHead); phone.addEventListener('change', fitHead);
let lists = [], watch = [], assets = new Map(), quotes = {}, flags = {}; // watch: активи вибраного вотчліста
let prefs = { layout: '1', active: 0, panes: [], sync: { cross: true, time: false, tf: false, asset: false }, risk: { deposit: 1000, pct: 1, lev: 5 }, watchOpen: innerWidth > 760, magnet: false, size: null, theme: 'graphite', last: {}, list: 'main', sort: '', favs: [], labels: false, colors: [], keep: false, styles: {}, scan: { ...SCAN }, v: 2 }; // favs: назви інструментів та індикаторів
const uiSize = () => prefs.size || 'm';
let prefsTimer;
const storePrefs = () => { prefsTimer = null; return api('state?key=prefs', prefs).catch(() => {}); };
const savePrefs = () => { clearTimeout(prefsTimer); prefsTimer = setTimeout(storePrefs, 400); };

useTheme(THEMES[document.documentElement.dataset.theme] ? document.documentElement.dataset.theme : 'graphite', uiSize());
regScale(kc); regInds(kc); regDraw(kc); registerAlert(kc);
kc.registerLocale('uk', { time: tr`Час: `, open: tr`В: `, high: tr`Макс: `, low: tr`Мін: `, close: tr`З: `, volume: tr`Обсяг: `, turnover: tr`Оборот: `, change: tr`Зміна: `, second: tr`с`, minute: tr`хв`, hour: tr`г`, day: tr`Д`, week: tr`Т`, month: tr`М`, year: tr`Р` });

// ---- кілька графіків ----
const views = new Map(); // номер графіка -> ChartView
let hover = null, panelOwner = null, saving = Promise.resolve();
const list = () => [...views.values()];
const active = () => views.get(prefs.active);
const cur = () => active()?.asset || null;
const host = {
  api, notice, resub, risk: () => prefs.risk, onSelect, onMove, onCross, editPosition, onToolDone: view => toolDone(view), brushing: () => tool === 't_brush',
  editInd: (view, i) => openInds(i.name), foldInds(view) { const to = !view.legend.folded; if (to === view.legend.small) delete view.cfg.fold; else view.cfg.fold = to; savePrefs(); view.legend.paint(); },
  hideInd(view, i) { if (view.hiddenByKey(i)) levels(); else setInd(view, i, { hide: !view.conf(i).hide }); },
  removeInd(view, i) { hideTip(); setInd(view, i, { on: false }); notice(tr`${i.short}: прибрано з графіка. Повернути можна кнопкою «Індикатори»`); },
  // Якщо актив уже відкрито на іншому графіку, розмітка в них спільна
  async loadDoc(view, id) {
    const twin = () => list().find(v => v !== view && v.asset?.id === id)?.drawings.doc;
    if (twin()) return twin();
    await saving;
    try { const items = await api('state?key=' + enc('drawings:' + id)); return twin() || newDoc(items || []); }
    catch { notice(tr`Не вдалося завантажити розмітку. Щоб її не затерти, нові малюнки не зберігатимуться, доки не відкриєте актив знову`, 0); return newDoc([], true); }
  },
  saveDoc(view, doc) {
    paintUndo(); objs.paint();
    for (const v of list()) if (v !== view && v.drawings.doc === doc) v.drawings.render();
    if (doc.broken) return;
    const key = enc('drawings:' + view.asset.id), body = JSON.parse(JSON.stringify(doc.items));
    saving = saving.then(() => api('state?key=' + key + '&cid=' + (cid || ''), body)).catch(() => notice(tr`Розмітку не збережено: сервер не відповідає`, 0));
  },
  styleOf: name => prefs.styles[name], keepStyle(name, patch) { prefs.styles[name] = { ...prefs.styles[name], ...patch }; savePrefs(); },
  onMenu(view, id) { menuFor = { view, id }; },
  onSpot: (view, c) => bells.cross(view, view === hover ? c : null), moveAlert: (id, price) => bells.move(id, price), openAlerts: () => bells.open(), onLoad: () => replay.paint(),
  onPrice(view) { if (view === active()) showPrice(); },
  onRange(view) { if (view === active()) ranges(); },
  setLog(view) { view.setLog(!view.cfg.log); savePrefs(); },
  askText: value => ask(tr`Текст на графіку`, value, 200), settings: (view, d) => openSettings(view, d),
  askLabel: value => ask(tr`Підпис на лінії. Порожнє поле прибирає підпис`, value, 60), copying: () => ctrlDown,
};
// Вікно з одним полем: текст на графіку, назва списку чи профілю
const ask = (label, value = '', max = 30) => new Promise(done => {
  const d = $('textDlg');
  $('textLabel').textContent = label; $('textIn').maxLength = max; $('textIn').value = value; d.returnValue = '';
  d.addEventListener('close', () => done(d.returnValue === 'ok' ? $('textIn').value.trim() : null), { once: true });
  d.showModal(); $('textIn').select();
});
const sure = (title, text, yes) => new Promise(done => {
  const d = $('sureDlg'), btn = (label, value, className = '') => h('button', { textContent: label, className, onclick: () => d.close(value) });
  d.returnValue = '';
  d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true });
  d.replaceChildren(h('h2', { textContent: title }), h('p', { textContent: text }), h('div', { className: 'row' }, btn(tr`Скасувати`, 'no'), btn(yes, 'yes', 'danger')));
  d.showModal();
});
$('textIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('textDlg').close('ok'); } };

function newPane() {
  const a = prefs.panes[prefs.active] || prefs.panes[0], used = new Set(prefs.panes.map(p => p.asset)), inds = structuredClone(a?.inds || {});
  for (const i of LIST) if (!i.main && i.name !== 'VOL') inds[i.name] = { ...inds[i.name], on: false }; // на малому графіку нижні панелі з'їдають місце
  return { asset: watch.find(id => !used.has(id)) || a?.asset || null, tf: a?.tf || '1h', inds };
}
function applyLayout() {
  const layout = phone.matches ? '1' : prefs.layout, n = LAYOUTS[layout];
  while (prefs.panes.length < n) prefs.panes.push(newPane());
  if (n > 1 && prefs.active >= n) prefs.active = 0;
  const want = n === 1 ? [prefs.active] : [...Array(n).keys()];
  stopTool();
  for (const [i, v] of views) if (!want.includes(i)) { if (panelOwner === v) onSelect(v, null); if (hover === v) hover = null; v.dispose(); views.delete(i); }
  $('grid').className = 'g' + layout;
  for (const i of want) {
    if (views.has(i)) continue;
    const cell = h('div', { className: 'cell' }); cell.style.order = i;
    $('grid').append(cell);
    const v = new ChartView(cell, prefs.panes[i], host);
    views.set(i, v); bells.show(v);
    if (prefs.magnet) v.drawings.toggleMagnet();
    if (hidden) v.drawings.toggleHidden();
    cell.addEventListener('pointerdown', e => {
      hover = v; activate(i);
      if (tool || e.button) return;
      for (const x of list()) x.drawings.dropRuler(); // виміряне зникає від наступного кліку
      if (e.shiftKey && e.target.closest('.chart')) startTool('t_ruler');
    }, true);
    for (const ev of ['pointermove', 'wheel']) cell.addEventListener(ev, () => { hover = v; }, { capture: true, passive: true });
    const a = assets.get(prefs.panes[i].asset) || assets.get(watch.find(id => assets.has(id)));
    if (a) v.open(a).then(() => { if (v === active()) refresh(); });
  }
  replay.check(); activate(prefs.active, true); resub(); paintView();
}
function activate(i, force) {
  if (tool) for (const v of list()) if (v !== views.get(i)) v.drawings.cancel(); // інструмент лишається там, куди клікнули
  if (i === prefs.active && !force) return;
  prefs.active = i; savePrefs();
  for (const [j, v] of views) v.cell.classList.toggle('on', j === i && views.size > 1);
  refresh();
}
// Усе довкола графіка показує активний графік
function refresh() { head(); tfs(); ranges(); showPrice(); markWatch(); derivs(); paintUndo(); paintFavs(); objs.paint(); }
phone.addEventListener('change', applyLayout);
const openId = async id => { await know([id]); const a = assets.get(id); if (!a) return; if (phone.matches) showWatch(false); await open(a); };
const bells = alertsUi({ api, h, notice, num, name, assets, know, lists: () => lists, open: openId, active, list, mark, busy: () => !!tool || replay.picking });
const replay = replayUi({ h, notice, active, stopTool: () => { closeFly(); stopTool(); }, changed: () => { bells.hide(); refresh(); } });

// Перехрестя: той самий час на всіх графіках, ціна лише там, де той самий актив
function onCross(view, c) {
  if (!prefs.sync.cross || views.size < 2 || (c && view !== hover)) return;
  const p = c && view.chart.convertFromPixel([{ x: c.x, y: c.y }], { paneId: c.paneId })[0];
  for (const o of list()) {
    if (o === view) continue;
    let to = null;
    if (p?.timestamp != null && o.chart.getDataList().length) {
      const shift = o.cfg.tf === '1w' ? 4 * 864e5 : 0, t = p.timestamp - (p.timestamp - shift) % o.step, x = o.chart.convertToPixel({ timestamp: t }).x;
      const same = o.asset?.id === view.asset?.id && c.paneId === 'candle_pane';
      if (x >= 0 && x <= width(o)) to = { x, y: same ? o.chart.convertToPixel({ value: p.value }).y : 0, paneId: same ? 'candle_pane' : 'sync' };
    }
    o.chart.executeAction('onCrosshairChange', to); o.setCross(to);
  }
}
const width = v => v.chart.getSize('candle_pane', 'main')?.width || 0;
// Прокрутка й масштаб: лише між графіками з однаковим таймфреймом
let moving = 0;
function onMove(view) {
  if (!prefs.sync.time || view !== hover || moving || views.size < 2) return;
  moving = requestAnimationFrame(() => {
    moving = 0;
    const last = v => v.chart.getDataList().at(-1)?.timestamp, right = v => width(v) - v.chart.convertToPixel({ timestamp: last(v) }).x, space = view.chart.getBarSpace().bar;
    for (const o of list()) {
      if (o === view || o.cfg.tf !== view.cfg.tf || !last(o) || !last(view)) continue;
      if (o.chart.getBarSpace().bar !== space) o.chart.setBarSpace(space);
      const move = right(o) - right(view) - (last(view) - last(o)) / view.step * space;
      if (Math.abs(move) > .5) o.chart.scrollByDistance(move);
    }
  });
}

// ---- живі дані: одне з'єднання на всі графіки ----
let es = null, cid = null, seen = false, subTimer, subs = Promise.resolve(), offline = false;
function connect() {
  es = new EventSource('/api/stream?u=' + me);
  es.addEventListener('gone', () => { localStorage.removeItem('profile'); location.reload(); });
  es.addEventListener('hello', e => {
    cid = JSON.parse(e.data); offline = false; facts(); resub();
    if (seen) {
      for (const v of list()) v.catchUp();
      bells.load().catch(() => {});
      for (const k of new Set(['lists', ...list().filter(v => v.asset).map(v => 'drawings:' + v.asset.id)])) reload(k);
    }
    seen = true;
  });
  es.onerror = () => { cid = null; offline = true; facts(); };
  es.addEventListener('quotes', e => { quotes = JSON.parse(e.data); paintQuotes(); });
  es.addEventListener('bar', e => { const { k, b } = JSON.parse(e.data); for (const v of list()) if (v.key === k) v.onBar(b); });
  es.addEventListener('alerts', e => bells.set(JSON.parse(e.data)));
  es.addEventListener('alert', e => bells.fired(JSON.parse(e.data)));
  es.addEventListener('state', e => reload(JSON.parse(e.data)));
  es.addEventListener('resync', e => { const k = JSON.parse(e.data); for (const v of list()) if (v.key === k) v.catchUp(); });
}
// Розмітку або вотчліст змінили в іншому вікні чи на телефоні
async function reload(key) {
  await saving;
  const value = await api('state?key=' + enc(key)).catch(() => null);
  if (key === 'lists') {
    if (!value || JSON.stringify(value) === JSON.stringify(lists)) return;
    await know(value.flatMap(l => l.items));
    setLists(value); head(); renderWatch();
    return;
  }
  if (key === 'flags') { flags = value || {}; renderWatch(); return; }
  const same = list().filter(v => 'drawings:' + v.asset?.id === key), doc = same[0]?.drawings.doc;
  if (!doc || !value || JSON.stringify(value) === JSON.stringify(doc.items)) return;
  stopTool();
  Object.assign(doc, { items: value, past: [], future: [], broken: false });
  for (const v of same) v.drawings.render();
  paintUndo();
}
async function know(ids) { // дізнатися про активи, яких сторінка ще не бачила
  const fresh = [...new Set(ids)].filter(id => id && !assets.has(id));
  if (fresh.length) for (const a of await api('assets?ids=' + enc(fresh.join(','))).catch(() => [])) assets.set(a.id, a);
}
// Повідомляємо серверу, які графіки відкриті. Запити йдуть по черзі, щоб останній список був останнім і на сервері.
function resub(delay = 30) {
  clearTimeout(subTimer);
  subTimer = setTimeout(() => {
    const id = cid;
    if (!id) return;
    subs = subs.then(() => id === cid && api('subs?cid=' + id, [...new Set(list().map(v => v.key).filter(Boolean))])).catch(() => { if (id === cid) resub(3000); });
  }, delay);
}

// ---- малювання ----
let tool = null, hidden = false;
const eachDrawings = fn => { for (const v of list()) fn(v.drawings); };
// Кнопка зі значком. Підказка з'являється одразу, з клавішею, якщо вона є.
const iconBtn = (icon, tip, onclick, key) => { const b = h('button', { onclick }); b.ariaLabel = tip; b.dataset.tip = tip; if (key) b.dataset.key = key; b.innerHTML = icon; return b; };

// Споріднені інструменти зібрано разом: кнопка вмикає останній використаний і показує решту з назвами
const GROUPS = [
  { id: 'lines', label: tr`Лінії`, title: tr`Лінії`, tools: ['segment', 'rayLine', 'straightLine', 't_arrow', 't_channel', 't_fork'] },
  { id: 'levels', label: tr`Рівні`, title: tr`Рівні`, tools: ['horizontalStraightLine', 'horizontalRayLine', 'verticalStraightLine', 't_cross'] },
  { id: 'fib', label: tr`Фібо`, title: tr`Фібоначчі`, tools: ['t_fib', 't_fibext'] },
  { id: 'rect', label: tr`Фігури`, title: tr`Фігури`, tools: ['t_rect', 't_oval', 't_tri', 't_brush'] },
  { id: 'text', label: tr`Текст`, title: tr`Текст, мітки, хвилі`, tools: ['t_text', 't_tag', 't_up', 't_down', 't_wave', 't_abc'] }, null,
  { id: 'pos', label: tr`Угода`, title: tr`Угода з ризиком`, tools: ['t_long', 't_short'] },
  { id: 'prof', label: tr`Обсяг`, title: tr`Обсяг`, tools: ['t_prof', 't_avwap'] },
  { id: 'ruler', label: tr`Лінійка`, title: tr`Вимір`, tools: ['t_ruler', 't_range'] }, null,
];
const T = Object.fromEntries(TOOLS.map(t => [t.name, t])), keyOf = t => (t.key ? 'Alt+' + t.key.slice(-1).toUpperCase() : '');
const groupOf = n => GROUPS.find(g => g?.tools.includes(n)), face = g => (g.tools.includes(prefs.last[g.id]) ? prefs.last[g.id] : g.tools[0]);
let fly = null; // відкрита група
function paintTool() {
  cursorBtn.classList.toggle('on', !tool);
  for (const g of GROUPS) {
    if (!g) continue;
    const t = T[face(g)];
    if (g.shown !== t.name) { g.shown = t.name; g.btn.innerHTML = t.icon; g.btn.append(h('small', { textContent: g.label })); g.btn.ariaLabel = g.btn.dataset.tip = g.title ? g.title + ': ' + t.title.toLowerCase() : t.title; g.btn.dataset.key = [keyOf(t), t.hint].filter(Boolean).join(tr` або `); }
    g.btn.classList.toggle('on', g.tools.includes(tool));
  }
  for (const b of document.querySelectorAll('#fly [data-tool], #favs [data-tool]')) b.classList.toggle('on', b.dataset.tool === tool);
  $('grid').classList.toggle('drawing', !!tool);
  paintUndo(); paintStrip();
}
function paintUndo() { const d = active()?.drawings.doc; undoBtn.disabled = !tool && !d?.past.length; redoBtn.disabled = !d?.future.length; }
function startTool(n) {
  if (tool === n) { closeFly(); return stopTool(); }
  tool = n;
  const g = groupOf(n);
  if (g.id === 'prof' && cur()?.legs) { tool = null; paintTool(); return notice(tr`У парного графіка немає обсягу, тож цей інструмент тут не працює`); }
  if (prefs.last[g.id] !== n) { prefs.last[g.id] = n; savePrefs(); }
  if (hidden) { hidden = false; paintHide(); }
  eachDrawings(d => d.start(n)); paintTool();
}
const ONCE = ['t_text', 't_ruler', 't_brush']; // текст одразу просить слова, лінійка зникає сама, а пензель і так лишається
function toolDone(view) {
  const n = tool;
  if (!prefs.keep || ONCE.includes(n)) return stopTool();
  setTimeout(() => { if (tool === n && !view.dead) view.drawings.start(n); }, 20); // після того, як бібліотека завершить попередній малюнок
}
function stopTool() { if (tool) { tool = null; eachDrawings(d => { if (d.pending) d.cancel(); }); } paintTool(); }
function closeFly() { fly = null; $('fly').hidden = true; }
function openFly(g) {
  fly = g; hideTip();
  $('fly').replaceChildren(h('h2', { textContent: g.title }), ...g.tools.map(n => {
    const b = h('button', { onclick: () => { if (tool !== n) startTool(n); closeFly(); } });
    b.innerHTML = T[n].icon; b.append(T[n].title, h('kbd', { textContent: keyOf(T[n]) })); b.dataset.tool = n; b.classList.toggle('on', tool === n);
    return h('div', { className: 'line' }, b, favBtn(n));
  }));
  $('fly').hidden = false;
  const r = g.btn.getBoundingClientRect(), box = $('fly').getBoundingClientRect();
  $('fly').style.left = Math.min(r.right + 8, innerWidth - box.width - 8) + 'px';
  $('fly').style.top = Math.max(8, Math.min(r.top - 4, innerHeight - box.height - 8)) + 'px';
}
// ---- вибране: зірочка біля інструмента чи індикатора виносить його на рухому панель ----
function favBtn(n) {
  const b = iconBtn(ICON.star, '', () => { prefs.favs = prefs.favs.includes(n) ? prefs.favs.filter(x => x !== n) : [...prefs.favs, n]; savePrefs(); paint(); paintFavs(); });
  const paint = () => { const on = prefs.favs.includes(n); b.className = 'star' + (on ? ' on' : ''); b.dataset.tip = b.ariaLabel = on ? tr`Прибрати з вибраного` : tr`Додати у вибране`; };
  paint(); return b;
}
let favKey = '', favPos = [.5, .93];
try { const p = JSON.parse(localStorage.favPos); if (p.length === 2 && p.every(x => x >= 0 && x <= 1)) favPos = p; } catch { /* ще не перетягували */ } // місце своє на кожному пристрої
function paintFavs() {
  const bar = $('favs'), tools = prefs.favs.filter(n => T[n]), inds = LIST.filter(i => prefs.favs.includes(i.name)), key = [...tools, '', ...inds.map(i => i.name)].join(), tb = n => { const b = iconBtn(T[n].icon, T[n].title, () => { closeFly(); startTool(n); }, keyOf(T[n])); b.dataset.tool = n; b.classList.toggle('on', tool === n); return b; };
  if (key !== favKey) {
    favKey = key;
    const grip = h('span', { className: 'grip' }); grip.innerHTML = ICON.grip; grip.dataset.tip = tr`Перетягнути панель`; grip.onpointerdown = dragFavs;
    bar.replaceChildren(grip, ...tools.map(tb),
      ...(tools.length && inds.length ? [h('i')] : []),
      ...inds.map(i => { const b = h('button', { textContent: i.short, onclick: () => setInd(active(), i, { on: !active().conf(i).on, hide: false }) }); b.dataset.ind = i.name; b.dataset.tip = i.title; return b; }));
    bar.hidden = !tools.length && !inds.length;
  }
  for (const b of bar.querySelectorAll('[data-ind]')) b.classList.toggle('on', !!active()?.conf(LIST.find(i => i.name === b.dataset.ind)).on);
  placeFavs();
}
// Місце зберігається часткою вільного простору, тож панель лишається на екрані за будь-якого розміру вікна
function placeFavs() { const [x, y] = favPos, b = $('favs').style; b.left = x * 100 + '%'; b.top = y * 100 + '%'; b.transform = `translate(${-x * 100}%, ${-y * 100}%)`; }
function dragFavs(e) {
  e.preventDefault(); hideTip();
  const grip = e.currentTarget, r = $('favs').getBoundingClientRect(), s = $('stage').getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, part = (v, room) => (room > 0 ? Math.max(0, Math.min(1, v / room)) : 0);
  grip.setPointerCapture(e.pointerId);
  grip.onpointermove = m => { favPos = [part(m.clientX - dx - s.left, s.width - r.width), part(m.clientY - dy - s.top, s.height - r.height)]; placeFavs(); };
  grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; localStorage.favPos = JSON.stringify(favPos); };
}
document.addEventListener('pointerdown', e => { if (fly && !e.target.closest('#fly, #tools')) closeFly(); }, true);

const toolBtn = (label, ...rest) => { const b = iconBtn(...rest); b.append(h('small', { textContent: label })); return b; };
const cursorBtn = toolBtn(tr`Курсор`, ICON.cursor, tr`Курсор`, () => { closeFly(); stopTool(); }, 'Esc');
// Група: клік бере останній інструмент, а список відкривається, коли на кнопці затримати курсор. На дотик список відкриває сам клік.
let flyTimer;
const flyLater = (fn, ms) => { clearTimeout(flyTimer); flyTimer = setTimeout(fn, ms); };
for (const g of GROUPS) {
  if (!g) continue;
  g.btn = iconBtn('', '', () => {
    const was = fly === g;
    clearTimeout(flyTimer); closeFly(); g.btn.blur();
    if (g.tools.includes(tool)) return stopTool();
    startTool(face(g));
    if (!hovers.matches && !was) openFly(g);
  });
  g.btn.classList.add('strong', 'group');
  g.btn.onpointerenter = e => { if (e.pointerType === 'mouse') flyLater(() => openFly(g), fly ? 90 : 320); };
  g.btn.onpointerleave = e => { if (e.pointerType === 'mouse') flyLater(closeFly, 280); };
}
$('fly').onpointerenter = () => clearTimeout(flyTimer);
$('fly').onpointerleave = e => { if (e.pointerType === 'mouse') flyLater(closeFly, 280); };
const undoBtn = iconBtn(ICON.undo, tr`Скасувати`, () => undo(), 'Ctrl+Z'), redoBtn = iconBtn(ICON.redo, tr`Повернути`, () => redo(), 'Ctrl+Y');
const magnetBtn = toolBtn(tr`Магніт`, ICON.magnet, tr`Чіплятися до цін, авторівнів і профілю`, () => { prefs.magnet = !prefs.magnet; eachDrawings(d => d.toggleMagnet()); magnetBtn.classList.toggle('on', prefs.magnet); savePrefs(); });
const hideBtn = iconBtn('', '', () => { hidden = !hidden; eachDrawings(d => { if (d.hidden !== hidden) d.toggleHidden(); }); paintHide(); });
function paintHide() { hideBtn.innerHTML = hidden ? ICON.eyeOff : ICON.eye; hideBtn.append(h('small', { textContent: hidden ? tr`Показати` : tr`Сховати` })); hideBtn.dataset.tip = hideBtn.ariaLabel = hidden ? tr`Показати розмітку` : tr`Сховати всю розмітку`; hideBtn.classList.toggle('on', hidden); }
paintHide();
const objBtn = toolBtn(tr`Об’єкти`, ICON.list, tr`Список малюнків на графіку`, () => { closeFly(); objs.toggle(); }, 'Alt+O');
objBtn.classList.add('desk');
const clearBtn = toolBtn(tr`Очистити`, ICON.trash, tr`Прибрати всю розмітку активу`, () => { const d = active().drawings; if (d.items.length) { d.clear(); notice(tr`Розмітку прибрано. Повернути: Ctrl+Z`); } });
T.t_ruler.hint = tr`Shift + клік`;
clearBtn.classList.add('bad');
// Скасувати й повернути стоять біля керування графіком, а на телефоні разом з інструментами
const undoPair = h('div', { className: 'pair' }), undoSep = h('i');
const dockUndo = () => { if (phone.matches) undoPair.append(undoBtn, redoBtn); else $('strip').before(undoSep, undoBtn, redoBtn); };
dockUndo(); phone.addEventListener('change', dockUndo);
$('tools').append(h('div', {}, cursorBtn, h('hr'), ...GROUPS.map(g => (g ? g.btn : h('hr'))), magnetBtn, hideBtn, objBtn, h('div', { className: 'last' }, h('hr'), clearBtn, undoPair)));
const undo = () => { if (tool && tool !== 't_brush') return stopTool(); active().drawings.undo(); paintUndo(); };
const redo = () => { active().drawings.redo(); paintUndo(); };

// ---- підказки ----
let tipTimer;
function hideTip() { clearTimeout(tipTimer); $('tip').hidden = true; }
document.addEventListener('pointerover', e => {
  hideTip();
  const b = e.pointerType !== 'touch' && e.target.closest?.('[data-tip]');
  if (!b || !b.dataset.tip) return;
  tipTimer = setTimeout(() => {
    if (!b.isConnected || (fly && b === fly.btn) || (hovers.matches && b.classList.contains('group') && b.closest('#tools')) || (b.dataset.opts && $('opts').matches(':popover-open'))) return;
    $('tip').replaceChildren(b.dataset.tip, ...(b.dataset.key ? [h('kbd', { textContent: b.dataset.key })] : [])); $('tip').hidden = false;
    const r = b.getBoundingClientRect(), t = $('tip').getBoundingClientRect(), side = b.closest('#tools') && !phone.matches;
    $('tip').style.left = (side ? r.right + 10 : Math.max(6, Math.min(r.left + r.width / 2 - t.width / 2, innerWidth - t.width - 6))) + 'px';
    $('tip').style.top = (side ? r.top + r.height / 2 - t.height / 2 : r.bottom + 8) + 'px';
  }, 180);
});
document.addEventListener('pointerdown', hideTip, true);

const kindOf = d => (d.name === 't_pos' ? 't_' + d.side : d.name), titleOf = d => (d.name === 't_pos' ? (d.side === 'long' ? tr`Лонг` : tr`Шорт`) : T[d.name].title);
// ---- смуга малювання: спершу інструмент у руці, інакше вибраний малюнок ----
const openSettings = settingsUi({ h, title: d => titleOf(d), prefs: () => prefs, save: savePrefs });
const strip = stripUi({ h, iconBtn, title: titleOf, prefs: () => prefs, save: savePrefs, once: ONCE });
const objs = objectsUi({ h, iconBtn, notice, num, active, btn: objBtn, title: d => (d.text && LABELED.includes(d.name) ? `${titleOf(d)} «${d.text}»` : titleOf(d)), tool: d => T[kindOf(d)], groups: GROUPS.filter(Boolean), groupOf: n => groupOf(n === 't_pos' ? 't_long' : n), show: showObject });
// Вибрати малюнок зі списку; якщо його зараз не видно, графік переходить до його часу
async function showObject(view, d) {
  stopTool();
  if (hidden) hideBtn.click();
  if (d.hide) view.drawings.patch([d.id], { hide: false });
  view.drawings.select(d.id);
  const list = view.chart.getDataList(), r = view.chart.getVisibleRange(), t = d.points.map(p => p.timestamp).filter(Boolean), a = Math.min(...t), b = Math.max(...t);
  if (d.name === 'horizontalStraightLine' || !t.length || !list.length || view.replay) return;
  if (b < list[Math.max(0, r.from)].timestamp || a > (list[r.to - 1] || list.at(-1)).timestamp) { await travel(view, view.cfg.tf, () => ({ at: Math.min(Date.now(), (a + b) / 2) })); view.drawings.select(d.id); }
}
function onSelect(view, d) {
  if (!d) { if (panelOwner === view) { panelOwner = null; paintStrip(); } return; }
  if (panelOwner && panelOwner !== view) panelOwner.drawings.select(null);
  panelOwner = view; hideTip(); paintStrip();
}
const actsOf = (view, d) => { const it = view.drawings; return {
  settings: canSet(d) ? () => openSettings(view, d) : null, edit: d.name === 't_pos' && !d.lock ? () => it.edit() : null, alert: d.name.startsWith('horizontal') ? () => bells.add(view.asset, d.points[0].value) : null,
  label: LABELED.includes(d.name) && !d.lock ? () => it.label() : null, clip: () => copyDrawing(view), copy: () => it.duplicate(), lock: () => it.update({ lock: !d.lock }), remove: d.lock ? null : () => it.remove() }; };
function paintStrip() {
  objs.paint();
  if (tool) {
    if (phone.matches) return strip.paint(null);
    const name = tool, set = patch => { host.keepStyle(name, patch); eachDrawings(d => d.restyle(patch)); paintStrip(); };
    return strip.paint({ d: { color: COLORS[0], size: 1, dash: false, ...FIRST[name], ...prefs.styles[name], name }, set, live: patch => eachDrawings(d => d.restyle(patch)), stop: stopTool });
  }
  const view = panelOwner, it = view?.drawings, d = it?.find(it.selected);
  if (!d) return strip.paint(null);
  strip.paint({ d, set: patch => it.update(patch), live: patch => it.preview(patch), acts: actsOf(view, d), priceText: () => d.points[0].value.toFixed(view.asset.precision), setPrice: v => it.setPoints(d, [v]) });
}
// Права кнопка на малюнку: бібліотека каже, на якому саме, а подія браузера, де відкрити меню
let menuFor = null;
let ctrlDown = false; // чи тримали Ctrl, коли натиснули: тоді перетягування лишає копію
addEventListener('pointerdown', e => { menuFor = null; ctrlDown = e.ctrlKey || e.metaKey; }, true);
addEventListener('contextmenu', e => {
  if (!e.target.closest?.('.chart')) return;
  e.preventDefault();
  setTimeout(() => {
    const m = menuFor, d = m?.view.drawings.find(m.id); menuFor = null;
    if (phone.matches) return;
    hideTip();
    if (d) strip.menu(e.clientX, e.clientY, d, actsOf(m.view, d)); else if (!tool) spotMenu(e);
  });
}, true);

// Права кнопка на порожньому місці графіка ціни
function spotMenu(e) {
  const view = list().find(v => v.cell.contains(e.target)), box = view?.cell.querySelector('.chart').getBoundingClientRect(), at = view?.asset && view.pointAt(e.clientX - box.left, e.clientY - box.top);
  if (!at) return;
  const p = view.asset.precision, price = +at.value.toFixed(p), text = num(price, p);
  strip.list(e.clientX, e.clientY, name(view.asset), [
    [ICON.bell, tr`Сповіщення на ` + text, () => bells.add(view.asset, price)],
    [ICON.horizontalStraightLine, tr`Рівень на ` + text, () => view.drawings.add('horizontalStraightLine', [{ timestamp: at.timestamp, value: price }])],
    clip && [ICON.copy, tr`Вставити сюди`, () => pasteDrawing(view, at), 'Ctrl+V'],
    [ICON.toEnd, tr`До останньої свічки`, () => { view.setAuto(true); view.chart.scrollToRealTime(250); }],
    [isFull() ? ICON.unfull : ICON.full, isFull() ? tr`Вийти з повного екрана` : tr`На весь екран`, toggleFull, 'Alt+Enter']]);
}
// ---- копіювання малюнків: Ctrl+C, потім Ctrl+V під курсором, також на іншому графіку ----
let clip = null;
const spot = v => { const c = v.cross; return c && (c.paneId ?? 'candle_pane') === 'candle_pane' ? v.pointAt(c.x, c.y) : null; };
function copyDrawing(view = panelOwner) {
  const d = view?.drawings.copy();
  if (d) { clip = { d, asset: view.asset.id }; notice(tr`Скопійовано. Ctrl+V вставить під курсором`, 2500); }
  return !!d;
}
function pasteDrawing(view = hover || active(), at = spot(view)) {
  if (!clip || !view?.asset) return false;
  if (!at && clip.asset !== view.asset.id) notice(tr`Наведіть курсор на графік і натисніть Ctrl+V ще раз`);
  else view.drawings.paste(clip.d, at);
  return true;
}
// Стрілки вгору і вниз: наступний актив вотчліста
function stepWatch(dir) {
  const rows = [...$('watch').querySelectorAll('.w')], i = scan.on && scan.step() ? -1 : rows.findIndex(r => r.classList.contains('on')), next = rows[i < 0 ? (dir > 0 ? 0 : rows.length - 1) : i + dir];
  if (next) { next.click(); next.scrollIntoView({ block: 'nearest' }); }
  return rows.length > 0;
}
// ---- на весь екран: лишаються тільки графіки ----
const isFull = () => document.documentElement.classList.contains('full');
function toggleFull() {
  const on = document.documentElement.classList.toggle('full');
  if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && isFull()) toggleFull(); });
$('fullBtn').innerHTML = ICON.full; $('unfull').innerHTML = ICON.unfull; $('fullBtn').onclick = $('unfull').onclick = toggleFull;

// ---- позиція з ризиком ----
function editPosition(view, d) {
  const dlg = $('posDlg'), p = view.asset.precision, [e, t, s] = d.points.map(x => +x.value.toFixed(p)), long = d.side === 'long';
  const field = (label, value) => { const i = h('input', { value, inputMode: 'decimal', autocomplete: 'off' }); return { i, row: h('label', {}, label, i) }; };
  const f = { entry: field(tr`Вхід`, e), stop: field(tr`Стоп`, s), target: field(tr`Ціль`, t), deposit: field(tr`Депозит, $`, prefs.risk.deposit), pct: field(tr`Ризик на угоду, %`, prefs.risk.pct), lev: field(tr`Плече`, prefs.risk.lev) };
  const out = h('p'), ok = h('button', { className: 'primary', textContent: tr`Готово` });
  const read = () => Object.fromEntries(Object.entries(f).map(([k, x]) => [k, Number(x.i.value.replace(/\s/g, '').replace(',', '.'))]));
  const check = v => (Object.values(v).some(x => !(x > 0)) ? tr`Усі числа мають бути більші за нуль`
    : long ? (v.stop >= v.entry ? tr`У лонгу стоп має бути нижче входу` : v.target <= v.entry ? tr`У лонгу ціль має бути вище входу` : '')
      : v.stop <= v.entry ? tr`У шорті стоп має бути вище входу` : v.target >= v.entry ? tr`У шорті ціль має бути нижче входу` : '');
  const show = () => {
    const v = read(), err = check(v), r = position(v);
    ok.disabled = !!err; out.className = err ? 'down' : '';
    out.textContent = err || tr`Розмір ${view.asset.legs ? '' : tr`${amount(r.qty)} ${coin(view.asset)} на `}${money(r.value)}. Маржа ${money(r.margin)}${r.over ? tr`, це більше за депозит` : ''}. За стопом мінус ${money(r.risk)}, за ціллю плюс ${money(r.profit)}, R/R ${r.rr.toFixed(2)}.`;
  };
  for (const x of Object.values(f)) x.i.oninput = show;
  ok.onclick = () => {
    const v = read();
    if (check(v)) return;
    prefs.risk = { deposit: v.deposit, pct: v.pct, lev: v.lev }; savePrefs();
    if (v.entry !== e || v.target !== t || v.stop !== s) view.drawings.setPoints(d, [v.entry, v.target, v.stop]);
    eachDrawings(x => x.refreshPositions());
    dlg.close();
  };
  dlg.onkeydown = ev => { if (ev.key === 'Enter' && !ok.disabled && ev.target.tagName === 'INPUT') { ev.preventDefault(); ok.click(); } };
  dlg.replaceChildren(h('h2', { textContent: `${long ? tr`Лонг` : tr`Шорт`} ${name(view.asset)}` }), h('div', { className: 'fields' }, ...Object.values(f).map(x => x.row)), out,
    h('p', { textContent: tr`Депозит, ризик і плече спільні для всіх позицій. Комісії та фандинг не враховано.` }), h('div', { className: 'row' }, h('button', { textContent: tr`Скасувати`, onclick: () => dlg.close() }), ok));
  show(); dlg.showModal(); f.entry.i.select();
}

document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(e.target.tagName) || !active()) return;
  const ctrl = e.ctrlKey || e.metaKey, alt = e.altKey && !ctrl, plain = !ctrl && !e.altKey, digit = /^Digit([1-8])$/.exec(e.code)?.[1];
  const t = alt && TOOLS.find(x => x.key && e.code === 'Key' + x.key.slice(-1).toUpperCase()), d = active().drawings;
  if (t) { closeFly(); startTool(t.name); }
  else if (ctrl && e.code === 'KeyZ') e.shiftKey ? redo() : undo();
  else if (ctrl && e.code === 'KeyY') redo();
  else if (alt && e.code === 'KeyL') levels();
  else if (alt && e.code === 'KeyG') goDate();
  else if (alt && e.code === 'KeyQ') { if ($('watch').hidden) showWatch(true); toggleScan(!scan.on); }
  else if (alt && e.code === 'KeyO') { if (!phone.matches) objs.toggle(); }
  else if (alt && digit <= 4) setLayout(['1', '2v', '2h', '4'][digit - 1]);
  else if (plain && digit && !e.shiftKey) setTf(Object.keys(TFS)[digit - 1]);
  else if (ctrl && e.code === 'KeyC' && copyDrawing()) { /* скопійовано */ }
  else if (ctrl && e.code === 'KeyV' && pasteDrawing()) { /* вставлено */ }
  else if (alt && e.key === 'Enter') toggleFull();
  else if (plain && !e.shiftKey && /^Arrow(Up|Down)$/.test(e.key) && !document.querySelector(':popover-open') && stepWatch(e.key === 'ArrowDown' ? 1 : -1)) { /* інший актив */ }
  else if (e.key === 'Delete' || e.key === 'Backspace') (panelOwner?.drawings || d).remove();
  else if (e.key === 'Escape') { closeFly(); if (tool) stopTool(); else { let any = false; eachDrawings(x => { any = x.cancel() || any; }); if (!any && isFull() && !document.querySelector(':popover-open')) toggleFull(); } }
  else if (plain && (e.code === 'Slash' || e.key === '/')) openSearch();
  else if (plain && /^\p{L}$/u.test(e.key)) openSearch(e.key);
  else return;
  e.preventDefault();
});

// ---- індикатори активного графіка ----
const lacks = (v, i) => (v.suits(i) ? '' : i.perp ? tr`лише ф’ючерси` : tr`немає в пари`); // чому індикатора на цьому активі не видно
function setInd(v, i, patch) {
  v.cfg.inds[i.name] = { ...v.conf(i), ...patch }; v.applyInd(i);
  // Обсяг показуємо в одному місці: вмикаєш один вигляд, другий вимикається; закрита панель не повертається під ціну
  const other = 'on' in patch && LIST.find(x => x.name === { VOL: 'T_VOL', T_VOL: 'VOL' }[i.name]);
  if (other && (patch.on || i.name === 'VOL')) { v.cfg.inds[other.name] = { ...v.conf(other), on: false }; v.applyInd(other); }
  for (const b of $('indsDlg').querySelectorAll('input[data-ind]')) b.checked = v.conf(LIST.find(x => x.name === b.dataset.ind)).on;
  savePrefs(); paintFavs();
  if (patch.on && lacks(v, i)) notice(tr`${i.short}: ${i.perp ? tr`дані є лише у ф’ючерсів` : tr`у парного графіка немає обсягу`}. Індикатор з’явиться, коли відкриєте інший актив`);
}
$('indsBtn').onclick = () => openInds();
// focus: індикатор, параметри якого хочуть змінити
function openInds(focus) {
  const v = active(), set = (i, patch) => setInd(v, i, patch);
  let target = null;
  if (v.cfg.hideLevels) levels();
  $('indsDlg').replaceChildren(...LIST.flatMap(i => {
    const c = v.conf(i), box = h('input', { type: 'checkbox', checked: c.on });
    box.dataset.ind = i.name;
    box.onchange = () => set(i, { on: box.checked, hide: false });
    const inp = i.params.length ? h('input', { value: c.params.join(', '), title: tr`Періоди через кому` }) : null;
    if (inp) {
      if (i.name === focus) target = inp;
      inp.ariaLabel = tr`Параметри ` + i.title;
      inp.onchange = () => {
        const p = inp.value.split(/[,\s]+/).filter(Boolean).map(Number);
        const ok = p.length && p.length <= 5 && p.every((x, j) => x > 0 && x <= 1000 && (Number.isInteger(x) || (i.name === 'T_BOLL' && j === 1))) && (!i.fixed || p.length === i.params.length);
        if (!ok) { inp.value = v.conf(i).params.join(', '); return notice(tr`Параметри мають бути числами, наприклад ` + i.params.join(', ')); }
        set(i, { params: p });
      };
    }
    const note = lacks(v, i) ? h('span', { className: 'dim', textContent: lacks(v, i) }) : null;
    return [...(i.group ? [h('h2', { textContent: i.group })] : []), h('div', { className: 'ind' }, h('label', {}, box, i.title), inp || note || h('span'), favBtn(i.name))];
  }));
  $('indsDlg').showModal();
  if (target) { target.scrollIntoView({ block: 'center' }); target.select(); }
}
function levels() { const off = active().toggleLevels(); savePrefs(); notice(off ? tr`Авторівні, сесії та профіль сховано. Повернути: Alt+L` : '', 3000); }

// ---- розкладка ----
const LNAMES = { 1: tr`Один графік`, '2v': tr`Два поруч`, '2h': tr`Два один над одним`, 4: tr`Чотири` };
for (const k of ['1', '2v', '2h', '4']) { const b = iconBtn(ICON[k], LNAMES[k], () => setLayout(k), 'Alt+' + (['1', '2v', '2h', '4'].indexOf(k) + 1)); b.dataset.k = k; $('layouts').append(b); }
for (const [k, textContent] of [['uk', 'Українська'], ['en', 'English']]) $('langs').append(h('button', { textContent, className: k === LANG ? 'on' : '', onclick: () => { localStorage.lang = k; location.reload(); } }));
for (const [k, text] of [['s', tr`Менші`], ['m', tr`Звичайні`], ['l', tr`Великі`]]) { const b = h('button', { textContent: text, onclick: () => { prefs.size = k; savePrefs(); look(); } }); b.dataset.k = k; $('sizes').append(b); }
for (const [k, text] of Object.entries(THEMES)) {
  const card = h('span'), b = h('button', { onclick: () => { prefs.theme = k; savePrefs(); look(); } }, card, text);
  card.dataset.theme = k; card.style.background = 'var(--bg)';
  for (const [tone, height] of [['down', 1.3], ['up', 1.9], ['up', 1.4], ['accent', .55]]) { const i = h('i'); i.style.cssText = `height:${height}rem;background:var(--${tone})`; card.append(i); }
  b.dataset.k = k; $('themes').append(b);
}
// Новий стиль або розмір: сторінка змінюється через CSS, графіки перемальовуються
function look() {
  useTheme(prefs.theme, uiSize()); regInds(kc); fitHead();
  for (const v of list()) v.restyle();
  paintView(); placeMenu();
}
for (const [k, text] of [['cross', tr`${''}Перехрестя`], // порожня вставка відрізняє цей напис від інструмента з такою самою назвою
   ['time', tr`Прокрутка й масштаб (однаковий таймфрейм)`], ['tf', tr`Таймфрейм`], ['asset', tr`Актив`]]) {
  const box = h('input', { type: 'checkbox' });
  box.dataset.sync = k;
  box.onchange = () => { prefs.sync[k] = box.checked; savePrefs(); if (box.checked && k === 'tf') setTf(active().cfg.tf); if (box.checked && k === 'asset' && cur()) open(cur()); };
  $('syncs').append(h('label', {}, box, text));
}
for (const [k, text] of [['', tr`Лише значки`], ['1', tr`З підписами`]]) { const b = h('button', { textContent: text, onclick: () => { prefs.labels = !!k; savePrefs(); paintView(); } }); b.dataset.k = k; $('rails').append(b); }
for (const [k, text] of [['candle_solid', tr`Свічки`], ['candle_up_stroke', tr`Порожні`], ['ohlc', tr`Бари`], ['area', tr`Лінія`]]) { const b = h('button', { textContent: text, onclick: () => { active().setType(k); savePrefs(); paintView(); } }); b.dataset.k = k; $('types').append(b); }
function paintView() {
  for (const b of $('types').children) b.classList.toggle('on', b.dataset.k === (active()?.cfg.type || 'candle_solid'));
  $('viewBtn').innerHTML = ICON[prefs.layout]; $('viewBtn').append(h('span', { className: 'lb', textContent: tr`Вигляд` }));
  for (const b of $('themes').children) b.classList.toggle('on', b.dataset.k === prefs.theme);
  for (const b of $('sizes').children) b.classList.toggle('on', b.dataset.k === uiSize());
  for (const b of $('layouts').children) b.classList.toggle('on', b.dataset.k === prefs.layout);
  for (const b of $('rails').children) b.classList.toggle('on', !!b.dataset.k === !!prefs.labels);
  $('tools').classList.toggle('labels', !!prefs.labels && !phone.matches);
  for (const b of $('syncs').querySelectorAll('input')) b.checked = prefs.sync[b.dataset.sync];
}
function setLayout(k) { if (phone.matches || k === prefs.layout) return; prefs.layout = k; savePrefs(); applyLayout(); }
const placeMenu = () => { const r = $('viewBtn').getBoundingClientRect(), m = $('viewMenu'); m.style.top = r.bottom + 6 + 'px'; m.style.maxHeight = innerHeight - r.bottom - 14 + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - (m.offsetWidth || 400) - 8)) + 'px'; };
$('viewMenu').addEventListener('toggle', e => { if (e.newState === 'open') placeMenu(); });
// Знімок усіх відкритих графіків з водяним знаком
const fileName = () => { const a = cur(), d = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString(); return `${a ? name(a).replace(/[^\w.-]/g, '-') : 'ChartsView'}_${active().cfg.tf}_${d.slice(0, 10)}_${d.slice(11, 16).replace(':', '-')}.png`; };
function snap() { eachDrawings(d => d.select(null)); return shoot($('grid'), [...views.values()]); }
async function copyShot() {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': snap() })]); notice(tr`Знімок скопійовано, можна вставляти`); } // браузер вимагає почати копіювання одразу після натискання
  catch (e) { notice(tr`Не вдалося скопіювати: ` + e.message + tr`. Спробуйте завантажити файл`); }
}
async function saveShot() {
  try {
    const url = URL.createObjectURL(await snap()), l = h('a', { href: url, download: fileName() });
    const f = phone.matches && new File([await (await fetch(url)).blob()], l.download, { type: 'image/png' });
    if (f && navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] }); // на телефоні зручніше поділитись чи зберегти у фото
    l.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); notice(tr`Знімок збережено: ` + l.download);
  } catch (e) { if (e.name !== 'AbortError') notice(tr`Не вдалося зробити знімок: ` + e.message); }
}
$('shotBtn').innerHTML = ICON.shot;
for (const [icon, text, fn] of [[ICON.copy, tr`Скопіювати знімок`, copyShot], [ICON.save, tr`Завантажити файл`, saveShot]]) {
  const b = h('button', { className: 'pick', onclick: () => { $('shotMenu').hidePopover(); fn(); } }); b.innerHTML = icon; b.append(text); $('shotMenu').append(b);
}
$('shotMenu').addEventListener('toggle', e => { if (e.newState !== 'open') return; const r = $('shotBtn').getBoundingClientRect(), m = $('shotMenu'); m.style.top = r.bottom + 6 + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; });
new ResizeObserver(() => closeFly()).observe($('tools'));
$('indsBtn').innerHTML = ICON.inds; $('indsBtn').append(h('span', { className: 'lb', textContent: tr`Індикатори` }));
$('watchBtn').innerHTML = ICON.list; $('star').innerHTML = ICON.star; $('star').append(h('span', { textContent: tr`У вотчліст` }));

// ---- відкриття активу ----
async function open(a) {
  assets.set(a.id, a);
  await Promise.all((prefs.sync.asset ? list() : [active()]).map(v => v.open(a)));
  savePrefs(); refresh(); resub();
}
function setTf(tf) {
  if (tool) stopTool();
  for (const v of prefs.sync.tf ? list() : [active()]) v.setTf(tf);
  resub(); savePrefs(); tfs();
}
const full = a => `${name(a)} (${a.sourceName})`;
const tick = a => h('b', { className: 'tick' + (a.legs ? ' two' : '') }, h('i', { textContent: coin(a) }), h('span', { textContent: tail(a) })); // дві частини, щоб у тісноті коротшала лише монета
function head() {
  const a = cur();
  if (!a) return;
  const s = $('symbol');
  if (s.dataset.id !== a.id) { s.dataset.id = a.id; s.replaceChildren(mark(a), h('span', {}, tick(a), h('small', { textContent: a.legs ? tr`Парний графік` : a.market === 'perp' ? tr`Ф’ючерс` : tr`Спот` }))); s.insertAdjacentHTML('beforeend', ICON.down); $('mSym').replaceChildren(mark(a), h('span', {}, tick(a), h('small'))); }
  const on = watch.includes(a.id);
  $('star').classList.toggle('on', on);
  $('star').dataset.tip = $('star').ariaLabel = on ? tr`Прибрати зі списку «${curList().name}»` : tr`Додати у список «${curList().name}»`;
}
function showPrice() {
  const a = cur(), p = active()?.price, q = a && quotes[a.id];
  $('last').textContent = p == null || !a ? '' : num(p, a.precision); $('last').classList.toggle('long', $('last').textContent.length > 8);
  $('chg').textContent = q?.change == null || active()?.replay ? '' : pct(q.change); $('chg').className = way(q?.change);
  const m = $('mSym').querySelector('small'); if (m) { m.textContent = $('chg').textContent; m.className = $('chg').className; }
  document.title = p == null || !a ? 'ChartsView' : `${num(p, a.precision)} ${name(a)}`;
  const r = $('facts').querySelector('.range');
  if (r && q?.high > q?.low && p != null) r.style.setProperty('--at', Math.max(0, Math.min(100, (p - q.low) / (q.high - q.low) * 100)) + '%');
}
const TFNAMES = [tr`1 хвилина`, tr`5 хвилин`, tr`15 хвилин`, tr`30 хвилин`, tr`1 година`, tr`4 години`, tr`1 день`, tr`1 тиждень`];
Object.entries(TFS).forEach(([tf, [label]], i) => {
  const b = h('button', { textContent: label, onclick: () => setTf(tf) });
  b.dataset.tf = tf; b.dataset.tip = TFNAMES[i]; b.dataset.key = i + 1; b.className = 'strong'; $('tfs').append(b);
});
const tfs = () => { $('mTf').textContent = TFS[active()?.cfg.tf]?.[0] ?? ''; for (const b of $('tfs').children) b.classList.toggle('on', b.dataset.tf === active()?.cfg.tf); };

// ---- нижня смуга: періоди, перехід до дати, годинник ----
for (const r of RANGES) {
  const b = h('button', { textContent: r.id, onclick: () => showRange(r) });
  b.dataset.id = r.id; b.dataset.tip = r.title; b.onpointerenter = () => tipRange(b, r); $('ranges').append(b);
}
$('dateBtn').innerHTML = ICON.date; $('dateBtn').onclick = () => goDate();
const ranges = () => { for (const b of $('ranges').children) b.classList.toggle('on', b.dataset.id === active()?.range); };
// Перша свічка активу: у молодої монети «1 рік» це лише кілька місяців, і свічки можна взяти дрібніші
const births = new Map();
const born = a => { if (!births.has(a.id)) births.set(a.id, api(`candles?id=${enc(a.id)}&tf=1w`).then(r => r.bars[0]?.[0] ?? 0, () => { births.delete(a.id); return 0; })); return births.get(a.id); };
async function fit(r, v) { const now = Date.now(), from = Math.max(r.from(now), await born(v.asset)); return { from, tf: pickTf(r.tfs, now - from, v.width) }; }
async function tipRange(b, r) { const v = active(); if (v?.asset) b.dataset.tip = rangeTip(r, (await fit(r, v)).tf); }
// Графіки, які мають рухатись разом з активним
const together = v => list().filter(o => o === v || (o.asset && (prefs.sync.tf || (prefs.sync.time && o.cfg.tf === v.cfg.tf))));
async function travel(v, tf, goal) { // goal(view): куди показати
  if (v.replay) replay.stop();
  const all = together(v), slow = setTimeout(() => notice(tr`Завантажую історію…`, 0), 600);
  if (tool) stopTool();
  const jobs = all.map(async o => o.go(tf, await goal(o)));
  resub(); savePrefs(); tfs();
  const done = await jobs[all.indexOf(v)];
  clearTimeout(slow); if ($('notice').textContent === tr`Завантажую історію…`) notice('');
  savePrefs(); tfs();
  return done;
}
async function showRange(r) {
  const v = active();
  if (!v?.asset) return;
  const { tf } = await fit(r, v);
  await travel(v, tf, async o => ({ range: r.id, from: (await fit(r, o)).from }));
}
$('dateDlg').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); if ($('dateIn').reportValidity()) $('dateDlg').close('ok'); } };
function goDate() {
  const v = active(), d = $('dateDlg'), day = t => [t.getFullYear(), t.getMonth() + 1, t.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  if (!v?.asset || d.open) return;
  $('dateIn').max = day(new Date()); $('dateIn').value ||= day(new Date()); $('timeBox').hidden = v.step >= 864e5; d.returnValue = '';
  d.onclose = async () => {
    for (const i of d.querySelectorAll('input')) i.blur(); // інакше клавіші терміналу потрапляли б у закрите вікно
    const date = $('dateIn').value;
    if (d.returnValue !== 'ok' || !date || v.dead) return;
    const now = Date.now(), wide = v.step >= 864e5, at = Math.min(now, wide ? Date.parse(date) : +new Date(`${date}T${$('timeIn').value || '00:00'}`)), old = v.cfg.tf, tf = tfForDate(old, at, now);
    const r = await travel(v, tf, () => ({ at }));
    if (!r) return;
    if (r.first > at) notice(`${r.more ? tr`Вдалося завантажити історію лише з` : tr`Історія ${name(v.asset)} починається`} ${dateText(r.first, 7 * 864e5)}`);
    else if (tf !== old) notice(tr`Так далеко показую ${BARS[tf]}і свічки: ${BARS[old]}их було б забагато`);
  };
  d.showModal(); $('dateIn').focus();
}
const zone = () => { const m = -new Date().getTimezoneOffset(), a = Math.abs(m); return 'UTC' + (m ? (m > 0 ? '+' : '−') + Math.floor(a / 60) + (a % 60 ? ':' + a % 60 : '') : ''); };
(function tickClock() { $('clock').textContent = `${new Date().toLocaleTimeString(LOCALE)} ${zone()}`; setTimeout(tickClock, 1005 - Date.now() % 1000); })();

// ---- вотчліст ----
const curList = () => lists.find(l => l.id === prefs.list) || lists[0];
function setLists(next) { lists = next; watch = curList().items; }
// Зміни йдуть по черзі, щоб дві швидкі не затерли одна одну. change отримує копію списків і повертає false, якщо змінювати нічого.
let watching = Promise.resolve();
const changeLists = change => (watching = watching.then(async () => {
  const next = structuredClone(lists);
  if (change(next) === false) return false;
  try { await api('state?key=lists&cid=' + (cid || ''), next); } catch (e) { notice(tr`Вотчліст не збережено: ` + e.message); return false; }
  setLists(next); head(); renderWatch(); stats();
  return true;
}));
async function toggleWatch(a, add = !watch.includes(a.id)) {
  const { id, name: title } = curList();
  assets.set(a.id, a);
  let at = 0; // де стояв: «Повернути» ставить на те саме місце
  const done = await changeLists(all => {
    const l = all.find(x => x.id === id);
    if (!l || l.items.includes(a.id) === add) return false;
    at = l.items.indexOf(a.id);
    l.items = add ? [...l.items, a.id] : l.items.filter(x => x !== a.id);
  });
  if (!done) return;
  if (add) notice(tr`${full(a)} додано у «${title}»`);
  else notice(tr`${full(a)} прибрано з «${title}»`, 10000, () => changeLists(all => { const l = all.find(x => x.id === id); if (!l || l.items.includes(a.id)) return false; l.items.splice(at, 0, a.id); }));
  if (add) [...$('watch').querySelectorAll('.w')].find(x => x.dataset.id === a.id)?.scrollIntoView({ block: 'nearest' });
}
function pickList(id) { prefs.list = id; savePrefs(); setLists(lists); head(); if (scan.on) toggleScan(false); else renderWatch(); }
async function newList() {
  const title = await ask(tr`Назва нового списку`);
  if (!title) return;
  const id = 'l' + Date.now().toString(36);
  if (await changeLists(all => { all.push({ id, name: title, items: [] }); })) pickList(id);
}
async function renameList(l) {
  const title = await ask(tr`Назва списку`, l.name);
  if (title && title !== l.name) changeLists(all => { const x = all.find(y => y.id === l.id); if (!x) return false; x.name = title; });
}
async function removeList(l) {
  if (l.items.length && !await sure(tr`Видалити список «${l.name}»?`, tr`У ньому ${l.items.length} ${l.items.length === 1 ? tr`актив` : l.items.length < 5 ? tr`активи` : tr`активів`}. Малюнки на графіках залишаться.`, tr`Видалити`)) return;
  changeLists(all => { const i = all.findIndex(x => x.id === l.id); if (i < 0 || all.length < 2) return false; all.splice(i, 1); });
}
function openLists(at) {
  const m = $('listMenu'), act = fn => () => { m.hidePopover(); fn(); };
  m.replaceChildren((b => { b.className = 'pick' + (scan.on ? ' on' : ''); return b; })(withIcon(ICON.scan, tr`Скринер ринку`, act(() => toggleScan(true)))), h('hr'), ...lists.map(l => h('div', { className: 'line' }, h('button', { className: 'pick' + (l === curList() && !scan.on ? ' on' : ''), onclick: act(() => pickList(l.id)) }, h('span', { textContent: l.name }), h('small', { textContent: l.items.length })),
    small(ICON.edit, tr`Перейменувати`, act(() => renameList(l))), lists.length > 1 ? small(ICON.trash, tr`Видалити список`, act(() => removeList(l))) : null)), h('hr'),
  (b => { b.className = 'pick'; return b; })(withIcon(ICON.plus, tr`Новий список`, act(newList))), h('hr'), h('h2', { textContent: tr`Порядок` }),
  ...Object.entries(SORTS).map(([k, textContent]) => h('button', { className: 'pick sort' + (k === prefs.sort ? ' on' : ''), textContent, onclick: act(() => setSort(k)) })));
  m.showPopover();
  const r = at.getBoundingClientRect();
  m.style.top = r.bottom + 6 + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.maxHeight = innerHeight - r.bottom - 14 + 'px';
}
const withIcon = (icon, text, onclick) => { const b = h('button', { onclick }); b.innerHTML = icon; b.append(text); return b; };
const small = (icon, tip, onclick) => { const b = iconBtn(icon, tip, onclick); b.className = 'mini'; return b; };
$('star').onclick = () => cur() && toggleWatch(cur());
const SINCE = tr`Зміна від початку доби, 00:00 UTC`; $('chg').dataset.tip = SINCE;
// Один рядок на актив, колонки як у TradingView
// ---- Flags: colour marks on watchlist rows, one per asset, the same in every list of the profile ----
const FLAGS = ['#f23645', '#ff9800', '#fdd835', '#22ab94', '#3d8bff', '#9c5cf6', '#f06292'];
const flagBox = h('div', { id: 'flagMenu', popover: 'auto' }); document.body.append(flagBox);
function setFlag(a, n) {
  if (n) flags[a.id] = n; else delete flags[a.id];
  renderWatch();
  api('state?key=flags', flags).catch(() => notice(tr`Мітку не збережено: сервер не відповідає`));
}
// Without x and y the menu opens in the middle of the screen: that is how the phone calls it
function openFlags(a, x, y) {
  const now = flags[a.id], pick = n => () => { flagBox.hidePopover(); setFlag(a, n); };
  flagBox.replaceChildren(...FLAGS.map((color, i) => { const b = iconBtn(ICON.flag, tr`Мітка ${i + 1}`, pick(now === i + 1 ? 0 : i + 1)); b.classList.add('flag', 'flagged'); b.classList.toggle('on', now === i + 1); b.style.color = color; return b; }),
    ...(now ? [iconBtn(ICON.cross, tr`Прибрати мітку`, pick(0))] : []));
  flagBox.showPopover();
  const w = flagBox.offsetWidth, tall = flagBox.offsetHeight;
  flagBox.style.left = Math.max(8, Math.min(x ?? (innerWidth - w) / 2, innerWidth - w - 8)) + 'px';
  flagBox.style.top = Math.max(8, Math.min(y ?? (innerHeight - tall) / 2, innerHeight - tall - 8)) + 'px';
}
function flagBtn(a) {
  const n = flags[a.id], f = iconBtn(ICON.flag, tr`Мітка`, e => { e.stopPropagation(); const b = f.getBoundingClientRect(); openFlags(a, b.left, b.bottom + 2); });
  f.title = ' '; f.classList.add('flag'); if (n) { f.classList.add('flagged'); f.style.color = FLAGS[n - 1]; }
  return f;
}
const flagMenuOn = (r, a) => { r.oncontextmenu = e => { e.preventDefault(); if (e.pointerType !== 'touch' && !rowDrag.busy) openFlags(a, e.clientX, e.clientY); }; };
// The top of the right panel: the watchlist and the screener share it
function watchTop() {
  const which = h('button', { className: 'which', onclick: () => openLists(which) }, h('b', { textContent: scan.on ? tr`Скринер` : curList().name })); which.insertAdjacentHTML('beforeend', ICON.down);
  which.dataset.tip = tr`Вибрати або створити список`;
  const s = iconBtn(ICON.scan, scan.on ? tr`Повернутися до вотчліста` : tr`Скринер ринку: що зараз рухається`, () => toggleScan(!scan.on), 'Alt+Q'); s.className = 'scanBtn' + (scan.on ? ' on' : ''); if (scan.on) delete s.dataset.tip; // the tip would cover the filters right below
  return h('div', { className: 'top' }, h('button', { className: 'me', ariaLabel: tr`Профілі`, onclick: () => $('meBtn').click() }, ...profiles.filter(p => p.id === me).map(avatar)), which, s, withIcon(ICON.plus, tr`Додати`, () => openSearch('', true)));
}
const scan = scanUi({ api, h, box: $('watch'), usd, pct, prefs: () => prefs, save: savePrefs, assets, top: watchTop, shown: () => !$('watch').hidden && !document.hidden,
  row(a, cols) {
    const star = starBtn(a), r = h('div', { className: 'w' + (cur()?.id === a.id ? ' on' : ''), tabIndex: 0, title: full(a), onclick: () => { scan.step(); open(a); if (phone.matches) showWatch(false); } },
      h('div', { className: 'name' }, mark(a), tick(a), h('small', { className: 'sub', textContent: a.sourceName })), ...cols.map(className => h('span', { className })), star, flagBtn(a));
    star.addEventListener('click', e => e.stopPropagation()); star.title = ' ';
    r.onkeydown = e => { if (e.key === 'Enter' && e.target === r) r.onclick(); };
    flagMenuOn(r, a); r.dataset.id = a.id; return r;
  } });
function toggleScan(on) { scan.toggle(on, renderWatch); }
function renderWatch() {
  if (scan.on) return scan.render();
  if (rowDrag.busy) return; // домалюємо, коли рядок відпустять
  const all = sorted(watch.map(id => assets.get(id)).filter(Boolean), prefs.sort, quotes, name), names = all.map(name);
  const group = (title, kind) => {
    const list = all.filter(a => a.kind === kind);
    return list.length ? [h('h2', { textContent: title }), ...list.map(a => {
      const x = iconBtn(ICON.trash, tr`Прибрати ` + full(a), e => { e.stopPropagation(); if (e.detail < 2) toggleWatch(a); }); // другий клік подвійного влучив би вже в сусідній рядок
      x.title = ' '; x.classList.add('del');
      const twin = names.indexOf(name(a)) !== names.lastIndexOf(name(a)); // та сама назва з різних бірж: показуємо біржу
      const r = h('div', { className: 'w' + (cur()?.id === a.id ? ' on' : ''), tabIndex: 0, title: full(a), onclick: () => { open(a); if (phone.matches) showWatch(false); } },
        h('div', { className: 'name' }, mark(a), tick(a), twin ? h('small', { className: 'twin', textContent: a.sourceName }) : null, h('small', { className: 'sub', textContent: a.legs ? tr`Парний графік` : (a.market === 'perp' ? tr`Ф’ючерс · ` : tr`Спот · `) + a.sourceName })),
        h('span', { className: 'p' }), h('span', { className: 'd' }), h('span', { className: 'c' }), x, flagBtn(a));
      flagMenuOn(r, a);
      r.onkeydown = e => { if (e.key === 'Enter' && e.target === r) r.onclick(); };
      r.dataset.id = a.id; r.dataset.kind = kind; return r;
    })] : [];
  };
  const groups = [...group(tr`Парні графіки`, 'pair'), ...group(tr`Крипта`, 'crypto'), ...group(tr`Метали, індекси, акції`, 'tradfi')];
  $('watch').replaceChildren(watchTop(),
    ...(groups.length ? [h('div', { className: 'rows' }, h('div', { className: 'cols' }, ...[tr`Інструмент`, tr`Ціна`, tr`Зміна`, '%'].map((textContent, i) => h('span', { textContent, title: i > 1 ? SINCE : '' }))), ...groups)] : [h('p', { className: 'empty', textContent: tr`Список порожній. Натисніть «Додати», щоб вибрати перший актив.` })]));
  paintQuotes();
}
const way = n => (n == null ? '' : n >= 0 ? 'up' : 'down');
const markWatch = () => { for (const r of $('watch').querySelectorAll('.w')) r.classList.toggle('on', r.dataset.id === cur()?.id); };
function paintQuotes() {
  if (!scan.on) for (const r of $('watch').querySelectorAll('.w')) {
    const q = quotes[r.dataset.id], a = assets.get(r.dataset.id);
    if (!q) continue;
    r.querySelector('.p').textContent = num(q.price, a.precision);
    const by = q.price * q.change / (100 + q.change), d = r.querySelector('.d'), c = r.querySelector('.c'); // by: та сама зміна, але в ціні
    d.textContent = q.change == null ? '' : (by < 0 ? '−' : '') + num(Math.abs(by), a.precision); d.className = 'd ' + way(q.change);
    c.textContent = pct(q.change); c.className = 'c ' + way(q.change);
  }
  facts(); showPrice();
  if (prefs.sort && !scan.on && !rowDrag.busy) { // ціни змінили порядок
    const rows = [...$('watch').querySelectorAll('.w')], all = watch.map(id => assets.get(id)), want = ['pair', 'crypto', 'tradfi'].flatMap(k => sorted(all.filter(a => a?.kind === k), prefs.sort, quotes, name)).map(a => a.id);
    if (want.join() !== rows.map(r => r.dataset.id).join()) renderWatch();
  }
}
const rowDrag = dragRows($('watch'), {
  locked: () => { if (scan.on) return true; if (prefs.sort) notice(tr`Зараз порядок списку: ${SORTS[prefs.sort].toLowerCase()}. Щоб перетягувати, виберіть «Мій порядок» у меню списку`); return !!prefs.sort; },
  drop(ids) {
    const { id } = curList();
    if (!ids) return renderWatch();
    changeLists(all => {
      const l = all.find(x => x.id === id), to = l && [...ids.filter(x => l.items.includes(x)), ...l.items.filter(x => !ids.includes(x))];
      if (!to || to.join() === l.items.join()) return false;
      l.items = to;
    }).then(ok => { if (!ok) renderWatch(); });
  },
});
function setSort(by) { prefs.sort = by; savePrefs(); renderWatch(); }
let listTop = 0; // схований список забуває, де його прокрутили
function showWatch(on) {
  const w = $('watch');
  if (!on && !w.hidden) listTop = w.scrollTop;
  w.hidden = !on; $('watchBtn').classList.toggle('on', on);
  if (on) { w.scrollTop = listTop; scan.wake(); }
  if (!phone.matches) { prefs.watchOpen = on; return savePrefs(); }
  if (on) { closeFly(); mobile.leave(); }
  // «Назад» на Android веде до списку. На iPhone цього не робимо: жест від краю заважав би рухати графік
  if (!CSS.supports('-webkit-touch-callout', 'none')) { if (!on && !history.state?.chart) history.pushState({ chart: 1 }, ''); else if (on && history.state?.chart) history.back(); }
}
addEventListener('popstate', () => { if (phone.matches && $('watch').hidden) showWatch(true); });
const mobile = phoneUi(phone, { search: () => openSearch(), inds: () => $('indsBtn').click(), stopTool: () => { closeFly(); stopTool(); }, showList: () => showWatch(true),
  menu: () => { const a = cur(), on = a && watch.includes(a.id); return [
    a && [ICON.star, on ? tr`Прибрати зі списку «${curList().name}»` : tr`Додати у список «${curList().name}»`, () => toggleWatch(a), on],
    a && [ICON.flag, tr`Мітка`, () => setTimeout(() => openFlags(a), 60), !!flags[a.id]],
    [ICON.bell, tr`Сповіщення`, () => bells.open()], [ICON.replay, tr`Повтор історії`, () => replay.start()],
    [ICON.save, tr`Поділитися знімком`, saveShot], [ICON.copy, tr`Скопіювати знімок`, copyShot], [ICON[1], tr`Стиль`, () => $('viewMenu').showPopover()]].filter(Boolean); } });
phone.addEventListener('change', () => { $('watch').hidden = !phone.matches && !prefs.watchOpen; });
$('watchBtn').onclick = () => showWatch($('watch').hidden);

// ---- пошук ----
let searchNo = 0, searchTimer, adding = false; // adding: пошук відкрито кнопкою «Додати»
// «иес» замість «btc»: текст, набраний в українській розкладці, пробуємо прочитати як англійський
const KEYS = Object.fromEntries([...'йцукенгшщзхїфівапролджєячсмитьбю'].map((c, i) => [c, "qwertyuiop[]asdfghjkl;'zxcvbnm,."[i]]));
KEYS['.'] = '/'; // клавіша «/» в українській розкладці дає крапку
const latin = s => (/[а-яіїєґ]/i.test(s) ? [...s.toLowerCase()].map(c => KEYS[c] ?? c).join('') : s.toLowerCase());
function openSearch(text = '', add = false) {
  adding = add;
  $('searchTitle').textContent = add ? tr`Додати у «${curList().name}»` : tr`Відкрити актив`; paintFilters();
  $('q').value = text; $('searchDlg').showModal(); $('q').focus(); runSearch();
}
const filter = { market: '', quote: '' };
function paintFilters() {
  const set = (key, options) => h('div', { className: 'seg' }, ...options.map(([value, text]) => h('button', { textContent: text, className: filter[key] === value ? 'on' : '', onclick: () => { filter[key] = value; paintFilters(); runSearch(); $('q').focus(); } })));
  $('filters').replaceChildren(set('market', [['', tr`Усі`], ['spot', tr`Спот`], ['perp', tr`Ф’ючерси .P`]]), set('quote', [['', tr`Усі`], ['USDT', 'USDT'], ['USDC', 'USDC']]));
}
// Зірочка в рядку пошуку: додає чи прибирає, не закриваючи пошуку
function starBtn(a) {
  const b = iconBtn(ICON.star, '', async () => { b.disabled = true; await toggleWatch(a); b.disabled = false; paint(); });
  const paint = () => { const on = watch.includes(a.id); b.className = 'star' + (on ? ' on' : ''); b.dataset.tip = b.ariaLabel = (on ? tr`Прибрати зі списку «${curList().name}»` : tr`Додати у список «${curList().name}»`); };
  paint(); return b;
}
async function runSearch() {
  const mine = ++searchNo;
  if (!$('results').children.length) $('results').textContent = tr`Завантажую список активів…`;
  try {
    const q = $('q').value;
    const find = text => api(`search?q=${enc(text)}&market=${filter.market}&quote=${filter.quote}`);
    let list = await find(q);
    if (!list.length && latin(q) !== q.toLowerCase()) list = await find(latin(q));
    if (mine !== searchNo) return;
    $('results').replaceChildren(...(list.length ? list.map(a => h('div', { className: 'line' }, h('button', { className: 'r', onclick: () => pick(a) },
      mark(a), tick(a), h('span', { className: 'from', textContent: a.sourceName }), h('span', { className: 'dim', textContent: a.legs ? '' : usd(a.volume) })), starBtn(a))) : [tr`Нічого не знайдено`]));
  } catch (e) { if (mine === searchNo) $('results').textContent = tr`Пошук не спрацював: ` + e.message; }
}
async function pick(a) {
  const add = adding;
  $('searchDlg').close();
  if (phone.matches && !add) showWatch(false);
  if (add && watch.includes(a.id)) notice(tr`${full(a)} уже є у «${curList().name}»`);
  else if (add) await toggleWatch(a, true);
  open(a);
}
$('symbol').onclick = () => openSearch();
$('q').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 150); };
$('q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('results').querySelector('button')?.click(); } };

// ---- порівняння бірж ----
let exNo = 0;
async function exchanges(market, quote) {
  const mine = ++exNo, d = $('exDlg'), base = cur().base, g = { base, quote, market };
  const seg = (options, on, go) => h('div', { className: 'seg' }, ...options.map(([v, text]) => h('button', { textContent: text, className: v === on ? 'on' : '', onclick: () => go(v) })));
  const tabs = h('div', { className: 'tabs' }, seg([['spot', tr`Спот`], ['perp', tr`Ф’ючерси .P`]], market, v => exchanges(v, quote)), seg([...new Set(['USDT', 'USDC', quote])].map(x => [x, x]), quote, v => exchanges(market, v)));
  const show = (...x) => d.replaceChildren(h('h2', { textContent: name(g) + tr` на біржах` }), tabs, ...x);
  show(h('p', { textContent: tr`Порівнюю стакани…` }));
  if (!d.open) d.showModal();
  try {
    const { band, items } = await api(`compare?base=${enc(base)}&market=${market}&quote=${quote}`);
    if (mine !== exNo) return;
    if (!items.length) return show(h('p', { textContent: tr`Такої пари на цих біржах немає.` }));
    const body = h('tbody', {}, ...items.map((a, i) => h('tr', { tabIndex: 0, className: a.id === cur()?.id ? 'on' : '', onclick: () => { d.close(); open(a); }, onkeydown: e => { if (e.key === 'Enter') { d.close(); open(a); } } },
      h('td', {}, h('b', { textContent: a.sourceName }), h('div', { className: a.suspicious ? 'down' : 'dim', textContent: a.suspicious ? tr`ціна інша, можливо інша монета` : i === 0 && a.depth != null ? tr`найліквідніша` : name(a) })),
      h('td', { textContent: usd(a.depth) }), h('td', { textContent: a.spread == null ? '—' : a.spread.toFixed(4) + '%' }), h('td', { textContent: usd(a.volume) }))));
    show(h('table', {}, h('thead', {}, h('tr', {}, ...[tr`Біржа`, tr`Глибина`, tr`Спред`, tr`Обсяг за 24 год`].map(t => h('th', { textContent: t })))), body),
      h('p', { textContent: tr`Глибина: скільки грошей стоїть у стакані в межах ±${band.toFixed(2)}% від ціни. Це знімок на цю мить. Якщо глибина майже однакова, вирішує обсяг за добу.` }));
  } catch (e) { if (mine === exNo) show(h('p', { textContent: tr`Не вдалося порівняти: ` + e.message })); }
}
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d && !d.dataset.must) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });

// ---- показники активу у верхній панелі ----
let info = null, disk = null;
async function derivs() {
  const a = cur();
  if (!a) return;
  if (info?.id !== a.id) info = null;
  if (a.market === 'perp') { const r = await api('derivs?id=' + enc(a.id)).catch(() => null); if (a.id !== cur()?.id) return; if (r) info = { ...r, id: a.id }; }
  facts();
}
async function stats() { disk = await api('stats').catch(() => disk); if (disk) $('disk').textContent = tr`Історія на диску: ${(disk.bytes / 1048576).toFixed(0)} МБ`; }
let factsKey = '';
function facts() {
  $('offline').hidden = !offline;
  const a = cur(), q = a && quotes[a.id];
  if (!a) return;
  const d = info?.id === a.id ? info : null, left = d && Math.max(0, d.next - Date.now());
  const rows = [[tr`Біржа`, a.sourceName], q?.high > q?.low && ['range', num(q.low, a.precision), num(q.high, a.precision)], ...(a.legs || []).map(l => { const x = quotes[l.id]; return x && [name(l), num(x.price, l.precision) + ' ' + pct(x.change), l]; }), q?.volume != null && [tr`Обсяг за 24 год`, usd(q.volume)], d && [tr`Відкритий інтерес`, usd(d.oi)],
    d && [tr`Фандинг через ${Math.floor(left / 36e5)} год ${Math.floor(left % 36e5 / 6e4)} хв`, (d.funding * 100).toFixed(4) + '%']].filter(Boolean);
  const key = a.id + rows.map(r => r[0].split(' ')[0]);
  if (key === factsKey) { // ті самі показники: міняємо лише числа, щоб не збити клік чи наведення
    [...$('facts').children].forEach((e, i) => { const [label, value, high] = rows[i]; if (label === 'range') { const [x, y] = e.querySelectorAll('span'); x.textContent = value; y.textContent = high; } else if (i) { e.firstChild.textContent = label; e.lastChild.textContent = value; } });
    return;
  }
  factsKey = key;
  $('facts').replaceChildren(...rows.map(([label, value, high]) => {
    if (high?.id) { const b = h('button', { className: 'fact', onclick: () => open(high) }, h('small', { textContent: label }), h('span', { textContent: value })); b.dataset.tip = tr`Відкрити ` + label; return b; } // частина парного графіка
    if (label === 'range') return h('div', { className: 'fact range' }, h('small', { textContent: tr`Мін. і макс. за 24 год` }), h('div', {}, h('span', { textContent: value }), h('span', { textContent: high })), h('i'));
    if (label !== tr`Біржа` || a.legs) return h('div', { className: 'fact' }, h('small', { textContent: label }), h('span', { textContent: value }));
    const b = h('button', { className: 'fact', onclick: () => exchanges(a.market, a.quote) }, h('small', { textContent: label }), h('span', { textContent: value }));
    b.dataset.tip = tr`Порівняти біржі`; b.lastChild.insertAdjacentHTML('beforeend', ICON.down); return b;
  }));
  showPrice();
}
setInterval(derivs, 15000); setInterval(stats, 300000);

window.terminal = { views, prefs: () => prefs, start: n => { if (tool !== n) startTool(n); }, get active() { return active(); } }; // для налагодження в консолі

// ---- профілі ----
const avatar = p => { const e = h('span', { className: 'avatar', textContent: p.name[0].toUpperCase() }); e.style.background = p.color; return e; };
async function enter(id) {
  if (id === me) return $('whoDlg').close();
  if (me && prefsTimer) { clearTimeout(prefsTimer); await storePrefs(); }
  await Promise.allSettled([saving, watching]);
  localStorage.profile = id; location.reload();
}
async function editProfiles(body) {
  try { const r = await api('profiles', body); profiles = r.list; paintProfiles(); return r; }
  catch (e) { paintProfiles(e.message); }
}
function paintProfiles(error) {
  const mine = profiles.find(p => p.id === me);
  if (mine) { $('meBtn').replaceChildren(avatar(mine)); $('meBtn').ariaLabel = $('meBtn').dataset.tip = tr`Профіль: ` + mine.name; }
  $('whoDlg').replaceChildren(h('h2', { textContent: mine ? tr`Профілі` : tr`Хто працює?` }), ...profiles.map(p => h('div', { className: 'line' },
    h('button', { className: 'pick' + (p === mine ? ' on' : ''), onclick: () => enter(p.id) }, avatar(p), h('span', { textContent: p.name }), p === mine ? h('small', { textContent: tr`зараз` }) : null),
    ...(mine ? [small(ICON.edit, tr`Перейменувати`, async () => { const title = await ask(tr`Ім’я профілю`, p.name, 24); if (title && title !== p.name) editProfiles({ op: 'rename', id: p.id, name: title }); }),
      profiles.length > 1 ? small(ICON.trash, tr`Видалити профіль`, async () => { if (await sure(tr`Видалити профіль «${p.name}»?`, tr`Усі його вотчлісти, малюнки й налаштування зникнуть назавжди.`, tr`Видалити`)) editProfiles({ op: 'remove', id: p.id }); }) : null] : []))),
  (b => { b.className = 'pick'; return b; })(withIcon(ICON.plus, tr`Новий профіль`, async () => { const title = await ask(tr`Ім’я нового профілю`, '', 24), r = title && await editProfiles({ op: 'add', name: title }); if (r) enter(r.added); })),
  h('p', error ? { className: 'down', textContent: error } : { textContent: tr`У кожного профілю свої вотчлісти, малюнки й налаштування. Цей браузер запам’ятає вибраний.` }));
}
$('meBtn').onclick = async () => { profiles = await api('profiles').catch(() => profiles); paintProfiles(); $('whoDlg').showModal(); };
async function whoAmI(boot) {
  profiles = boot?.profiles || await api('profiles');
  me = profiles.find(p => p.id === localStorage.profile)?.id || (profiles.length === 1 ? profiles[0].id : null);
  paintProfiles();
  if (me) return;
  const d = $('whoDlg');
  d.dataset.must = 1; d.oncancel = e => e.preventDefault(); d.onclose = () => d.showModal();
  d.showModal();
  await new Promise(() => {}); // далі сторінка перезавантажиться вже з вибраним профілем
}

// ---- старт ----
fitHead();
(async () => {
  const boot = await window.boot; // один запит замість чотирьох по черзі; не вдався, то йдемо старим шляхом
  await whoAmI(boot);
  const ready = boot?.me === me && Array.isArray(boot.lists);
  const [w, p] = ready ? [boot.lists, boot.prefs] : await Promise.all([api('state?key=lists'), api('state?key=prefs')]);
  flags = (ready ? boot.flags : await api('state?key=flags').catch(() => null)) || {};
  if (ready) for (const a of boot.assets) assets.set(a.id, a);
  if (p) for (const k of Object.keys(prefs)) if (p[k] != null) prefs[k] = p[k];
  if (p && !p.v) { prefs.sync.time = false; savePrefs(); } // раніше прокрутка одного графіка рухала всі
  if (p && !p.panes) prefs.panes = [{ asset: p.asset, tf: p.tf, inds: p.inds || {} }]; // налаштування попередньої версії
  if (!LAYOUTS[prefs.layout]) prefs.layout = '1';
  setLists(w);
  if (!prefs.panes.length) prefs.panes.push({ asset: watch[0] || null, tf: '1h', inds: {} });
  for (const c of prefs.panes) { if (!TFS[c.tf]) c.tf = '1h'; c.inds ||= {}; }
  if (!prefs.panes[prefs.active]) prefs.active = 0;
  magnetBtn.classList.toggle('on', prefs.magnet);
  if (!THEMES[prefs.theme]) prefs.theme = 'graphite';
  useTheme(prefs.theme, uiSize()); regInds(kc);
  $('watch').hidden = !phone.matches && !prefs.watchOpen; if (history.state?.chart) history.replaceState(null, ''); $('watchBtn').classList.toggle('on', !$('watch').hidden);
  await know([...w.flatMap(l => l.items), ...prefs.panes.map(c => c.asset)]);
  connect(); applyLayout(); renderWatch(); stats(); bells.start().catch(e => console.warn('alerts', e.message));
  if (location.hash.length > 3) { const id = decodeURIComponent(location.hash.slice(1)); history.replaceState(null, '', '/'); openId(id); } // відкрили зі сповіщення
  if (!assets.size) openSearch();
})().catch(e => notice(tr`Не вдалося запустити: ` + e.message, 0));
