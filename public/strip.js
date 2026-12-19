import { tr } from './i18n.js';
// Смуга малювання: що вибрано (інструмент чи готовий малюнок), його властивості та дії. Стоїть в одному рядку з таймфреймами.
import { ICON } from './icons.js';
import { COLORS, FIBS, FILL, ROWS } from './drawings.js';

const $ = id => document.getElementById(id);
const PLAIN = ['t_pos', 't_long', 't_short', 't_prof', 't_range', 't_ruler']; // без кольору й товщини
const POINTS = { horizontalStraightLine: 1, verticalStraightLine: 1, t_cross: 1, t_tag: 1, t_up: 1, t_down: 1, t_tri: 3, t_text: 1, t_long: 1, t_short: 1, t_avwap: 1, t_channel: 3, t_fork: 3, t_fibext: 3, t_abc: 4, t_wave: 6 };
const NO_DASH = ['t_text', 't_tag', 't_up', 't_down']; // пунктиру немає, а товщина тут означає розмір
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const hint = n => { if (n === 't_brush') return tr`Малюйте, не відпускаючи кнопку`; const p = POINTS[n] || 2; return p === 1 ? tr`Натисніть на графік` : p === 2 ? tr`Натисніть початок, потім кінець` : tr`Поставте ${p} ${p < 5 ? tr`точки` : tr`точок`}`; };
const dot = c => { const s = document.createElement('span'); s.style.backgroundColor = c === COLORS.at(-1) ? 'var(--ink)' : c; return s; };

// t: { h, iconBtn, title(d), prefs() -> { colors, keep }, save(), once: інструменти, які не лишаються ввімкненими }
export function stripUi(t) {
  const { h, iconBtn } = t, box = $('panel'), pop = $('opts');
  let now = null, kind = '', was = ''; // now: { d, set, live, acts }: що показано; kind: яке віконце властивостей відкрито
  const btn = (icon, tip, fn, on, label) => { const b = iconBtn(icon, tip, fn); if (label) b.append(label); b.classList.toggle('on', !!on); return b; };

  // ---- віконце під кнопкою: колір із заливкою або рівні Фібоначчі ----
  const tint = (c, d) => (d.name in FIBS ? { color: c, mono: true } : { color: c }); // у Фібоначчі вибраний колір робить усі рівні одноколірними
  const swatch = (c, d) => { const b = btn('', tr`Колір`, () => now.set(tint(c, d)), d.color === c && (!(d.name in FIBS) || d.mono)); b.classList.add('sw'); b.replaceChildren(dot(c)); return b; };
  // Новий власний колір: під час вибору видно на малюнку, а зберігається, коли вікно кольору закрили
  function adder(d) {
    const i = h('input', { type: 'color', value: d.color, ariaLabel: tr`Додати свій колір` }), l = h('label', { className: 'add' }, i);
    l.insertAdjacentHTML('beforeend', ICON.plus); l.dataset.tip = tr`Додати свій колір`;
    i.oninput = () => now.live(tint(i.value, d));
    i.onchange = () => { const p = t.prefs(); if (![...COLORS, ...p.colors].includes(i.value)) { p.colors = [...p.colors, i.value]; t.save(); } now.set(tint(i.value, d)); };
    return l;
  }
  const fillOf = d => d.fill ?? FILL[d.name];
  const CONTENT = {
    color: d => [h('div', { className: 'sws' }, ...COLORS.map(c => swatch(c, d))), h('h2', { textContent: tr`Мої кольори` }),
      h('div', { className: 'sws' }, ...t.prefs().colors.map(c => swatch(c, d)), ...(t.prefs().colors.length < 12 ? [adder(d)] : [])),
      ...(t.prefs().colors.includes(d.color) ? [h('button', { className: 'drop', textContent: tr`Прибрати цей колір з моїх`, onclick: () => { t.prefs().colors = t.prefs().colors.filter(c => c !== d.color); t.save(); fillPop(); } })] : []),
      ...(d.name in FILL ? [h('label', {}, tr`Заливка`, (() => {
        const out = h('output', { textContent: fillOf(d) + '%' }), i = h('input', { type: 'range', min: 0, max: 60, step: 1, value: fillOf(d) });
        i.oninput = () => { out.textContent = i.value + '%'; now.live({ fill: +i.value }); }; i.onchange = () => now.set({ fill: +i.value });
        return h('span', {}, i, out);
      })())] : [])],
    levels: d => {
      const all = FIBS[d.name], on = d.levels || all.filter(x => x[2] !== false).map(x => x[0]);
      return [h('h2', { textContent: tr`Показувати рівні` }), h('div', { className: 'lvls' }, ...all.map(([k, tone]) => {
        const i = h('input', { type: 'checkbox', checked: on.includes(k) });
        i.onchange = () => { const fixed = all.map(x => x[0]), next = [...fixed.filter(x => (x === k ? i.checked : on.includes(x))), ...on.filter(x => !fixed.includes(x))].sort((a, b) => a - b); if (next.length) now.set({ levels: next }); else i.checked = true; };
        const s = h('b', { textContent: k }); s.style.color = `var(--${tone})`;
        return h('label', {}, i, s);
      }))];
    },
    rows: d => [h('h2', { textContent: tr`Рядків у профілі` }), h('div', { className: 'seg' }, ...ROWS.map(n => h('button', { textContent: n, className: (d.rows || 48) === n ? 'on' : '', onclick: () => now.set({ rows: n }) })))],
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
    const i = h('input', { className: 'prc', inputMode: 'decimal', autocomplete: 'off', value: now.priceText(), ariaLabel: tr`Ціна рівня` }); i.dataset.tip = tr`Ціна рівня`;
    const put = () => { const v = Number(i.value.replace(/\s/g, '').replace(',', '.')); if (v > 0 && i.value !== now.priceText()) now.setPrice(v); else i.value = now.priceText(); };
    i.onchange = put; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = now.priceText(); i.blur(); } };
    i.disabled = !!d.lock;
    return i;
  }
  function props(d) {
    const out = [], n = d.name;
    if (!PLAIN.includes(n)) {
      const c = opener('color', btn('', n in FILL ? tr`Колір і заливка` : tr`Колір`)); c.classList.add('sw'); c.replaceChildren(dot(d.color)); out.push(c);
      out.push(...[1, 2, 3].map(s => btn(svg(`<path d="M4 12h16" stroke-width="${s * 1.7}"/>`), (n === 't_text' ? tr`Розмір тексту ` : NO_DASH.includes(n) ? tr`Розмір ` : tr`Товщина `) + s, () => now.set({ size: s }), d.size === s)));
      if (!NO_DASH.includes(n)) out.push(btn(ICON.dash, tr`Пунктир`, () => now.set({ dash: !d.dash }), d.dash));
    }
    if (n === 'segment') out.push(btn(svg('<path d="M20 12H4M9 7l-5 5 5 5"/>'), tr`Продовжити вліво`, () => now.set({ extL: !d.extL }), d.extL), btn(svg('<path d="M4 12h16M15 7l5 5-5 5"/>'), tr`Продовжити вправо`, () => now.set({ extR: !d.extR }), d.extR));
    if (n === 't_rect') out.push(btn(svg('<path d="M4 12h16M15 7l5 5-5 5"/>'), tr`Продовжити вправо: зона`, () => now.set({ extR: !d.extR }), d.extR));
    if (n in FIBS) out.push(opener('levels', btn(ICON.gear, tr`Які рівні показувати`, null, false, tr`Рівні`)));
    if (n === 't_prof') out.push(opener('rows', btn(ICON.gear, tr`Скільки рядків у профілі`, null, false, tr`Рядки`)));
    return out;
  }
  function paint(next) {
    const key = x => x && (x.d.id || x.d.name);
    if (kind && key(next) !== key(now)) pop.hidePopover();
    now = next; box.hidden = !next;
    if (!next) return;
    const { d, acts } = next, gap = () => h('i'), p = d.lock ? [] : props(d);
    box.className = acts ? 'picked' : 'making';
    const name = h('div', { className: 'who' }, h('small', { textContent: acts ? (d.lock ? tr`Вибрано, закріплено` : tr`Вибрано`) : tr`Малюю` }), h('b', { textContent: t.title(d) }));
    if (!acts) return box.replaceChildren(name, h('span', { className: 'hint', textContent: hint(d.name) }), ...p, gap(),
      ...(t.once.includes(d.name) ? [] : [btn(ICON.repeat, t.prefs().keep ? tr`Малювати кілька поспіль: увімкнено` : tr`Малювати кілька поспіль`, () => { t.prefs().keep = !t.prefs().keep; t.save(); paint(now); }, t.prefs().keep)]),
      (b => { b.dataset.key = 'Esc'; return b; })(btn(ICON.cross, tr`Завершити`, next.stop)));
    box.replaceChildren(name, ...p,
      ...(acts.label ? [btn(ICON.t_text, d.text ? tr`Змінити підпис` : tr`Підпис на лінії`, acts.label, !!d.text)] : []),
      ...(acts.edit ? [btn(ICON.edit, d.name === 't_text' ? tr`Змінити текст` : tr`Вхід, стоп, ціль, депозит`, acts.edit, false, d.name === 't_text' ? tr`Змінити` : tr`Ціни й ризик`)] : []),
      ...(acts.alert ? [price(d), btn(ICON.bell, tr`Сповістити, коли ціна дійде до лінії`, acts.alert)] : []), gap(),
      ...(acts.settings ? [btn(ICON.gear, tr`Усі налаштування малюнка`, acts.settings)] : []),
      btn(ICON.copy, tr`Дублювати`, acts.copy), btn(d.lock ? ICON.lock : ICON.open, d.lock ? tr`Відкріпити` : tr`Закріпити на місці`, acts.lock, d.lock),
      ...(acts.remove ? [(b => { b.classList.add('bad'); b.dataset.key = 'Del'; return b; })(btn(ICON.trash, tr`Видалити`, acts.remove))] : []));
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
    acts.settings && [ICON.gear, tr`Налаштування…`, acts.settings, tr`подвійний клік`],
    acts.label && [ICON.t_text, d.text ? tr`Змінити підпис` : tr`Додати підпис`, acts.label],
    acts.edit && [ICON.edit, d.name === 't_text' ? tr`Змінити текст` : tr`Ціни й ризик`, acts.edit],
    acts.alert && [ICON.bell, tr`Сповістити на цій ціні`, acts.alert],
    [ICON.copy, tr`Копіювати`, acts.clip, 'Ctrl+C'], [ICON.copy, tr`Дублювати поруч`, acts.copy],
    [d.lock ? ICON.lock : ICON.open, d.lock ? tr`Відкріпити` : tr`Закріпити`, acts.lock],
    acts.remove && [ICON.trash, tr`Видалити`, acts.remove, 'Del', true]]);
  return { paint, menu, list };
}
