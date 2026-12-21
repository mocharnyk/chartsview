import { tr } from './i18n.js';
// Market screener. It takes the place of the watchlist, so rows, arrow keys and the phone layout work the same way.
import { num } from './view.js';

const EVERY = 10000, CALM = 15000; // refresh period; how long the order stays put after an arrow key
export const SCAN = { kind: 'crypto', period: '24h', sort: 'up', source: '', min: 5e6, minNew: 0 }; // new contracts trade little, so they have their own volume limit
const fund = n => (n == null ? '—' : (n < 0 ? '−' : '') + Math.abs(n * 100).toFixed(3) + '%');
const way = n => (n == null ? '' : n >= 0 ? 'up' : 'down');

// t: { api, h, box, usd, pct, prefs, save, assets, row(a, cells), top(), shown() }
export function scanUi(t) {
  const { h, box } = t;
  let on = false, data = null, error = '', asked = 0, timer, calm = 0, over = false, back = 0, stepped = false;
  const conf = () => (t.prefs().scan = { ...SCAN, ...t.prefs().scan });
  const minKey = () => (conf().kind === 'fresh' ? 'minNew' : 'min');
  const age = at => { const d = Math.floor((Date.now() - at) / 864e5); return d < 1 ? tr`сьогодні` : tr`${d} дн`; };

  async function load(reset) {
    clearTimeout(timer);
    if (!on) return;
    const mine = ++asked, c = conf();
    if (reset) { data = null; error = ''; stepped = false; render(); box.scrollTop = 0; }
    if (t.shown() || reset) try {
      const next = await t.api(`market?kind=${c.kind}&period=${c.period}&sort=${c.sort}&source=${c.source}&min=${c[minKey()]}`);
      if (mine !== asked || !on) return;
      for (const r of next.rows) if (!t.assets.has(r.a.id)) t.assets.set(r.a.id, r.a);
      const still = data && (over || Date.now() < calm);
      error = '';
      if (still) { const fresh = new Map(next.rows.map(r => [r.a.id, r])); data = { ...next, rows: data.rows.map(r => fresh.get(r.a.id) || r) }; } else data = next; // rows must not jump under the pointer
      paint();
    } catch (e) { if (mine !== asked) return; error = e.message; if (!data) table(); }
    timer = setTimeout(load, EVERY);
  }
  const set = patch => { Object.assign(conf(), patch); t.save(); load(true); };

  function cells(r, el) {
    const put = (cls, text, extra = '') => { const e = el.querySelector('.' + cls); e.textContent = text; e.className = cls + ' ' + extra; };
    put('p', num(r.price, r.a.precision)); put('c', t.pct(r.change), way(r.change)); put('d', t.usd(r.volume >= 1e7 && r.volume < 1e9 ? Math.round(r.volume / 1e6) * 1e6 : r.volume).replace('.0', ''));
    put('f', conf().kind === 'fresh' ? age(r.listed) : fund(r.funding), conf().kind !== 'fresh' && r.funding < 0 ? 'down' : '');
  }
  // Same rows in the same order: only the numbers change
  function paint() {
    const rows = [...box.querySelectorAll('.w')];
    if (!data || rows.length !== data.rows.length || rows.some((e, i) => e.dataset.id !== data.rows[i].a.id)) return table();
    data.rows.forEach((r, i) => cells(r, rows[i]));
  }
  const PERIOD = { '5m': tr`5хв`, '15m': tr`15хв`, '1h': tr`1г`, '24h': tr`24г` };
  // New prices rebuild only the table, so an open dropdown or a click on a filter is never lost
  function table() {
    const c = conf(), top = box.scrollTop, fresh = c.kind === 'fresh';
    const col = (text, now, next, tip) => h('button', { textContent: text + (now === 1 ? ' ↓' : now === 2 ? ' ↑' : ''), className: now ? 'on' : '', title: tip || '', onclick: () => set({ sort: next }) });
    const head = h('div', { className: 'cols' }, h('span', { textContent: tr`Інструмент` }), h('span', { textContent: tr`Ціна` }),
      col(PERIOD[c.period], c.sort === 'up' ? 1 : c.sort === 'down' ? 2 : 0, c.sort === 'up' ? 'down' : 'up'),
      col(tr`Обсяг`, c.sort === 'vol' ? 1 : 0, 'vol', tr`Обсяг за 24 год`),
      fresh ? col(tr`Вік`, c.sort === 'fresh' ? 1 : 0, 'fresh') : col(tr`Фандинг`, c.sort === 'fundUp' ? 1 : c.sort === 'fundDown' ? 2 : 0, c.sort === 'fundUp' ? 'fundDown' : 'fundUp'));
    const say = text => h('p', { className: 'empty', textContent: text });
    const body = !data ? [say(error || tr`Завантажую ринок…`)] : data.wait ? [say(tr`Сервер ще збирає ціни. Зміна за цей період з’явиться приблизно через ${data.wait} хв.`)]
      : !data.rows.length ? [say(tr`За цими умовами нічого немає. Спробуйте менший обсяг.`)]
        : [h('div', { className: 'rows' }, head, ...data.rows.map(r => { const e = t.row(r.a, ['p', 'c', 'd', 'f']); cells(r, e); return e; })),
          data.total > data.rows.length ? h('p', { className: 'more', textContent: tr`Показано ${data.rows.length} з ${data.total}` }) : null];
    while (box.children.length > 2) box.lastChild.remove();
    box.append(...body.filter(Boolean)); box.scrollTop = top;
  }
  function render() {
    const c = conf(), top = box.scrollTop, fresh = c.kind === 'fresh';
    const seg = (key, options) => h('div', { className: 'seg' }, ...options.map(([v, textContent]) => h('button', { textContent, className: c[key] === v ? 'on' : '', onclick: () => set(key !== 'kind' ? { [key]: v } : { kind: v, ...(v === 'fresh' ? { sort: 'fresh' } : c.sort === 'fresh' ? { sort: 'up' } : {}) }) })));
    const pick = (key, label, options) => { const s = h('select', { ariaLabel: label, onchange: () => set({ [key]: key.startsWith('min') ? +s.value : s.value }) }, ...options.map(([value, textContent]) => h('option', { value, textContent, selected: String(c[key]) === String(value) }))); return s; };
    box.replaceChildren(t.top(), h('div', { className: 'scanSet' },
      seg('kind', [['crypto', tr`Крипта`], ['tradfi', tr`Акції, метали`], ['fresh', tr`Нові`]]),
      seg('period', Object.entries(PERIOD)),
      h('div', { className: 'picks' },
        pick('sort', tr`Порядок`, [['up', tr`Найбільше зростання`], ['down', tr`Найбільше падіння`], ['vol', tr`Обсяг за 24 год`], ['fundUp', tr`Найвищий фандинг`], ['fundDown', tr`Найнижчий фандинг`], ...(fresh ? [['fresh', tr`Найновіші`]] : [])]),
        pick('source', tr`Біржа`, [['', tr`Усі біржі`], ['binance', 'Binance'], ['bybit', 'Bybit'], ['okx', 'OKX']]),
        pick(minKey(), tr`Обсяг за 24 год`, [[0, tr`Усі обсяги`], [1e6, '> $1M'], [5e6, '> $5M'], [2e7, '> $20M'], [1e8, '> $100M']]))));
    table(); box.scrollTop = top;
  }
  box.addEventListener('pointerover', e => { over = e.pointerType === 'mouse' && !!e.target.closest('.w'); });
  box.addEventListener('pointerleave', () => { over = false; });
  document.addEventListener('visibilitychange', () => { if (on && !document.hidden) load(); });

  return {
    get on() { return on; },
    render,
    // leave: what draws the watchlist again
    toggle(to, leave) {
      if (to === on) return;
      on = to; box.classList.toggle('scan', on); over = false;
      if (on) { back = box.scrollTop; load(true); } else { clearTimeout(timer); asked++; data = null; leave(); box.scrollTop = back; }
    },
    wake: () => { if (on) load(); }, // the panel was hidden and is open again
    step() { calm = Date.now() + CALM; const first = !stepped; stepped = true; return first; }, // true: begin from the top of the table
  };
}
