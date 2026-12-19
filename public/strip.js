// Смуга малювання: що вибрано (інструмент чи готовий малюнок), його властивості та дії. Стоїть в одному рядку з таймфреймами.
import { ICON } from './icons.js';
import { COLORS, FIBS, FILL, ROWS } from './drawings.js';

const $ = id => document.getElementById(id);
const PLAIN = ['t_pos', 't_long', 't_short', 't_prof', 't_range', 't_ruler']; // без кольору й товщини
const POINTS = { horizontalStraightLine: 1, verticalStraightLine: 1, t_cross: 1, t_tag: 1, t_up: 1, t_down: 1, t_tri: 3, t_text: 1, t_long: 1, t_short: 1, t_avwap: 1, t_channel: 3, t_fork: 3, t_fibext: 3, t_abc: 4, t_wave: 6 };
const NO_DASH = ['t_text', 't_tag', 't_up', 't_down']; // пунктиру немає, а товщина тут означає розмір
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const hint = n => { if (n === 't_brush') return 'Малюйте, не відпускаючи кнопку'; const p = POINTS[n] || 2; return p === 1 ? 'Натисніть на графік' : p === 2 ? 'Натисніть початок, потім кінець' : `Поставте ${p} ${p < 5 ? 'точки' : 'точок'}`; };
const dot = c => { const s = document.createElement('span'); s.style.backgroundColor = c === COLORS.at(-1) ? 'var(--ink)' : c; return s; };

// t: { h, iconBtn, title(d), prefs() -> { colors, keep }, save(), once: інструменти, які не лишаються ввімкненими }
export function stripUi(t) {
  const { h, iconBtn } = t, box = $('panel'), pop = $('opts');
  let now = null, kind = '', was = ''; // now: { d, set, live, acts }: що показано; kind: яке віконце властивостей відкрито
  const btn = (icon, tip, fn, on, label) => { const b = iconBtn(icon, tip, fn); if (label) b.append(label); b.classList.toggle('on', !!on); return b; };

  // ---- віконце під кнопкою: колір із заливкою або рівні Фібоначчі ----
  const tint = (c, d) => (d.name in FIBS ? { color: c, mono: true } : { color: c }); // у Фібоначчі вибраний колір робить усі рівні одноколірними
  const swatch = (c, d) => { const b = btn('', 'Колір', () => now.set(tint(c, d)), d.color === c && (!(d.name in FIBS) || d.mono)); b.classList.add('sw'); b.replaceChildren(dot(c)); return b; };
  // Новий власний колір: під час вибору видно на малюнку, а зберігається, коли вікно кольору закрили
  function adder(d) {
    const i = h('input', { type: 'color', value: d.color, ariaLabel: 'Додати свій колір' }), l = h('label', { className: 'add' }, i);
    l.insertAdjacentHTML('beforeend', ICON.plus); l.dataset.tip = 'Додати свій колір';
    i.oninput = () => now.live(tint(i.value, d));
    i.onchange = () => { const p = t.prefs(); if (![...COLORS, ...p.colors].includes(i.value)) { p.colors = [...p.colors, i.value]; t.save(); } now.set(tint(i.value, d)); };
    return l;
  }
  const fillOf = d => d.fill ?? FILL[d.name];
  const CONTENT = {
    color: d => [h('div', { className: 'sws' }, ...COLORS.map(c => swatch(c, d))), h('h2', { textContent: 'Мої кольори' }),
      h('div', { className: 'sws' }, ...t.prefs().colors.map(c => swatch(c, d)), ...(t.prefs().colors.length < 12 ? [adder(d)] : [])),
      ...(t.prefs().colors.includes(d.color) ? [h('button', { className: 'drop', textContent: 'Прибрати цей колір з моїх', onclick: () => { t.prefs().colors = t.prefs().colors.filter(c => c !== d.color); t.save(); fillPop(); } })] : []),
      ...(d.name in FILL ? [h('label', {}, 'Заливка', (() => {
        const out = h('output', { textContent: fillOf(d) + '%' }), i = h('input', { type: 'range', min: 0, max: 60, step: 1, value: fillOf(d) });
        i.oninput = () => { out.textContent = i.value + '%'; now.live({ fill: +i.value }); }; i.onchange = () => now.set({ fill: +i.value });
        return h('span', {}, i, out);
      })())] : [])],
    levels: d => {
      const all = FIBS[d.name], on = d.levels || all.filter(x => x[2] !== false).map(x => x[0]);
      return [h('h2', { textContent: 'Показувати рівні' }), h('div', { className: 'lvls' }, ...all.map(([k, tone]) => {
        const i = h('input', { type: 'checkbox', checked: on.includes(k) });
        i.onchange = () => { const fixed = all.map(x => x[0]), next = [...fixed.filter(x => (x === k ? i.checked : on.includes(x))), ...on.filter(x => !fixed.includes(x))].sort((a, b) => a - b); if (next.length) now.set({ levels: next }); else i.checked = true; };
        const s = h('b', { textContent: k }); s.style.color = `var(--${tone})`;
        return h('label', {}, i, s);
      }))];
    },
    rows: d => [h('h2', { textContent: 'Рядків у профілі' }), h('div', { className: 'seg' }, ...ROWS.map(n => h('button', { textContent: n, className: (d.rows || 48) === n ? 'on' : '', onclick: () => now.set({ rows: n }) })))],
  };
  function opener(k, b) {
    b.dataset.opts = k; b.onpointerdown = () => { was = kind; };
    b.onclick = () => { if (was === k) { was = ''; return; } kind = k; fillPop(); pop.showPopover(); place(); };
    return b;
  }
  const fillPop = () => pop.replaceChildren(...CONTENT[kind](now.d));
  function place() {
    const at = box.querySelector(`[data-opts="${kind}"]`)?.getBoundingClientRect(), p = pop.getBoundingClientRect();
    if (!at) return;
    pop.style.left = Math.max(8, Math.min(at.left, innerWidth - p.width - 8)) + 'px';
    pop.style.top = (at.bottom + 8 + p.height > innerHeight ? at.top - p.height - 8 : at.bottom + 8) + 'px';
  }
  pop.addEventListener('toggle', e => { if (e.newState === 'closed') kind = ''; });

  // ---- смуга ----
  function price(d) {
    const i = h('input', { className: 'prc', inputMode: 'decimal', autocomplete: 'off', value: now.priceText(), ariaLabel: 'Ціна рівня' }); i.dataset.tip = 'Ціна рівня';
    const put = () => { const v = Number(i.value.replace(/\s/g, '').replace(',', '.')); if (v > 0 && i.value !== now.priceText()) now.setPrice(v); else i.value = now.priceText(); };
    i.onchange = put; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = now.priceText(); i.blur(); } };
    i.disabled = !!d.lock;
    return i;
  }
  function props(d) {
    const out = [], n = d.name;
    if (!PLAIN.includes(n)) {
      const c = opener('color', btn('', n in FILL ? 'Колір і заливка' : 'Колір')); c.classList.add('sw'); c.replaceChildren(dot(d.color)); out.push(c);
      out.push(...[1, 2, 3].map(s => btn(svg(`<path d="M4 12h16" stroke-width="${s * 1.7}"/>`), (n === 't_text' ? 'Розмір тексту ' : NO_DASH.includes(n) ? 'Розмір ' : 'Товщина ') + s, () => now.set({ size: s }), d.size === s)));
      if (!NO_DASH.includes(n)) out.push(btn(ICON.dash, 'Пунктир', () => now.set({ dash: !d.dash }), d.dash));
    }
    if (n === 'segment') out.push(btn(svg('<path d="M20 12H4M9 7l-5 5 5 5"/>'), 'Продовжити вліво', () => now.set({ extL: !d.extL }), d.extL), btn(svg('<path d="M4 12h16M15 7l5 5-5 5"/>'), 'Продовжити вправо', () => now.set({ extR: !d.extR }), d.extR));
    if (n === 't_rect') out.push(btn(svg('<path d="M4 12h16M15 7l5 5-5 5"/>'), 'Продовжити вправо: зона', () => now.set({ extR: !d.extR }), d.extR));
    if (n in FIBS) out.push(opener('levels', btn(ICON.gear, 'Які рівні показувати', null, false, 'Рівні')));
    if (n === 't_prof') out.push(opener('rows', btn(ICON.gear, 'Скільки рядків у профілі', null, false, 'Рядки')));
    return out;
  }
  function paint(next) {
    const key = x => x && (x.d.id || x.d.name);
    if (kind && key(next) !== key(now)) pop.hidePopover();
    now = next; box.hidden = !next;
    if (!next) return;
    const { d, acts } = next, gap = () => h('i'), p = d.lock ? [] : props(d);
    box.className = acts ? 'picked' : 'making';
    const name = h('div', { className: 'who' }, h('small', { textContent: acts ? (d.lock ? 'Вибрано, закріплено' : 'Вибрано') : 'Малюю' }), h('b', { textContent: t.title(d) }));
    if (!acts) return box.replaceChildren(name, h('span', { className: 'hint', textContent: hint(d.name) }), ...p, gap(),
      ...(t.once.includes(d.name) ? [] : [btn(ICON.repeat, t.prefs().keep ? 'Малювати кілька поспіль: увімкнено' : 'Малювати кілька поспіль', () => { t.prefs().keep = !t.prefs().keep; t.save(); paint(now); }, t.prefs().keep)]),
      (b => { b.dataset.key = 'Esc'; return b; })(btn(ICON.cross, 'Завершити', next.stop)));
    box.replaceChildren(name, ...p,
      ...(acts.label ? [btn(ICON.t_text, d.text ? 'Змінити підпис' : 'Підпис на лінії', acts.label, !!d.text)] : []),
      ...(acts.edit ? [btn(ICON.edit, d.name === 't_text' ? 'Змінити текст' : 'Вхід, стоп, ціль, депозит', acts.edit, false, d.name === 't_text' ? 'Змінити' : 'Ціни й ризик')] : []),
      ...(acts.alert ? [price(d), btn(ICON.bell, 'Сповістити, коли ціна дійде до лінії', acts.alert)] : []), gap(),
      ...(acts.settings ? [btn(ICON.gear, 'Усі налаштування малюнка', acts.settings)] : []),
      btn(ICON.copy, 'Дублювати', acts.copy), btn(d.lock ? ICON.lock : ICON.open, d.lock ? 'Відкріпити' : 'Закріпити на місці', acts.lock, d.lock),
      ...(acts.remove ? [(b => { b.classList.add('bad'); b.dataset.key = 'Del'; return b; })(btn(ICON.trash, 'Видалити', acts.remove))] : []));
    if (kind) { if (CONTENT[kind] && box.querySelector(`[data-opts="${kind}"]`)) { if (!pop.querySelector('input[type=range]:active')) fillPop(); } else pop.hidePopover(); }
  }

  // ---- меню правої кнопки: на малюнку й на порожньому місці графіка ----
  // rows: [значок, текст, дія, клавіші, небезпечна]
  function list(x, y, title, rows) {
    const m = $('drawMenu');
    m.replaceChildren(h('h2', { textContent: title }), ...rows.filter(Boolean).map(([icon, text, fn, key, bad]) => {
      const b = h('button', { className: 'pick' + (bad ? ' bad' : ''), onclick: () => { m.hidePopover(); fn(); } });
      b.innerHTML = icon; b.append(text, h('kbd', { textContent: key || '' }));
      return b;
    }));
    m.showPopover();
    m.style.left = Math.min(x + 2, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = Math.min(y + 2, innerHeight - m.offsetHeight - 8) + 'px';
  }
  const menu = (x, y, d, acts) => list(x, y, t.title(d), [
    acts.settings && [ICON.gear, 'Налаштування…', acts.settings, 'подвійний клік'],
    acts.label && [ICON.t_text, d.text ? 'Змінити підпис' : 'Додати підпис', acts.label],
    acts.edit && [ICON.edit, d.name === 't_text' ? 'Змінити текст' : 'Ціни й ризик', acts.edit],
    acts.alert && [ICON.bell, 'Сповістити на цій ціні', acts.alert],
    [ICON.copy, 'Копіювати', acts.clip, 'Ctrl+C'], [ICON.copy, 'Дублювати поруч', acts.copy],
    [d.lock ? ICON.lock : ICON.open, d.lock ? 'Відкріпити' : 'Закріпити', acts.lock],
    acts.remove && [ICON.trash, 'Видалити', acts.remove, 'Del', true]]);
  return { paint, menu, list };
}
