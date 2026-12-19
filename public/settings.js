import { tr } from './i18n.js';
// Вікно налаштувань малюнка: стиль, особливе для його типу й точні ціни точок.
// Зміни видно на графіку одразу, а зберігаються одним кроком історії кнопкою «Готово».
import { ICON } from './icons.js';
import { COLORS, FIBS, FILL, ROWS, LABELED } from './drawings.js';

const EXT = { segment: ['extL', 'extR'], t_rect: ['extR'], t_fib: ['extL', 'extR'], t_fibext: ['extR'] };
const NO_STYLE = ['t_pos', 't_prof', 't_range', 't_ruler'], NO_DASH = ['t_text', 't_tag', 't_up', 't_down', 't_brush'];
const NO_POINTS = ['t_brush', 't_avwap', 't_prof', 't_range', 't_pos', 'verticalStraightLine'];
// У позиції своє вікно з цінами й ризиком, а у виміру налаштовувати нічого
export const canSet = d => !d.lock && !['t_pos', 't_range', 't_ruler'].includes(d.name);
const parse = s => Number(String(s).replace(/\s/g, '').replace(',', '.'));

// t: { h, title(d), prefs() -> { colors }, save() }
export function settingsUi(t) {
  const { h } = t, dlg = document.getElementById('drawDlg');
  return function open(view, d) {
    if (!canSet(d)) return;
    const it = view.drawings, n = d.name, fib = n in FIBS, flat = n.startsWith('horizontal'), draft = {};
    it.select(d.id);
    const cur = k => (k in draft ? draft[k] : d[k]);
    // redraw: чи перемалювати саме вікно; поки людина друкує в полі, його не чіпаємо
    const put = (patch, redraw = true) => { error = ''; Object.assign(draft, patch); it.preview(draft); if (redraw) paint(); };
    const prices = !NO_POINTS.includes(n) && d.points.length <= 6 && d.points.every(p => p.value !== undefined) ? (flat ? d.points.slice(0, 1) : d.points).map(p => p.value.toFixed(view.asset.precision)) : null;
    let saved = false, error = '';

    const row = (label, ...kids) => h('div', { className: 'set' }, h('span', { textContent: label }), h('div', {}, ...kids));
    const check = (label, on, fn) => { const i = h('input', { type: 'checkbox', checked: !!on }); i.onchange = () => fn(i.checked); return h('label', { className: 'chk' }, i, label); };
    const tint = c => (fib ? { color: c, mono: true } : { color: c }); // у Фібоначчі вибраний колір робить усі рівні одноколірними
    const swatch = c => {
      const dot = h('span'), b = h('button', { type: 'button', className: 'sw' + (cur('color') === c && (!fib || cur('mono')) ? ' on' : ''), onclick: () => put(tint(c)) }, dot);
      dot.style.backgroundColor = c === COLORS.at(-1) ? 'var(--ink)' : c; b.ariaLabel = tr`Колір ` + c;
      return b;
    };
    function save() {
      const values = prices?.map(parse);
      if (values?.some(v => !(v > 0))) { error = tr`Ціна має бути числом, більшим за нуль`; return paint(); }
      saved = true;
      it.apply(d.id, draft, values && d.points.map((p, j) => values[flat ? 0 : j]));
      dlg.close();
    }
    function paint() {
      const out = [h('h2', { textContent: t.title(d) })];
      if (!NO_STYLE.includes(n)) {
        const own = t.prefs().colors, pick = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(cur('color')) ? cur('color') : COLORS[0], ariaLabel: tr`Свій колір` }), add = h('label', { className: 'add' }, pick);
        add.insertAdjacentHTML('beforeend', ICON.plus); add.dataset.tip = tr`Свій колір`;
        pick.oninput = () => put(tint(pick.value), false);
        pick.onchange = () => { if (![...COLORS, ...own].includes(pick.value) && own.length < 12) { t.prefs().colors = [...own, pick.value]; t.save(); } paint(); };
        out.push(row(tr`Колір`, h('div', { className: 'sws' }, ...COLORS.map(swatch), ...own.map(swatch), add)));
        out.push(row(NO_DASH.includes(n) && n !== 't_brush' ? tr`Розмір` : tr`Товщина`, h('div', { className: 'seg' }, ...[1, 2, 3].map(s => h('button', { type: 'button', textContent: s, className: cur('size') === s ? 'on' : '', onclick: () => put({ size: s }) }))),
          NO_DASH.includes(n) ? null : check(tr`Пунктир`, cur('dash'), v => put({ dash: v }, false))));
      }
      if ([...LABELED, 't_text'].includes(n)) {
        const text = n === 't_text', i = h('input', { id: 'drawText', value: cur('text') || '', maxLength: text ? 200 : 60, autocomplete: 'off', placeholder: text ? tr`Текст` : tr`Без підпису` });
        i.oninput = () => put({ text: i.value.trim() }, false);
        out.push(row(text ? tr`Текст` : tr`Підпис`, i, text ? check(tr`Тло під текстом`, cur('bg'), v => put({ bg: v }, false)) : null));
      }
      if (EXT[n]) out.push(row(tr`Продовжити`, ...EXT[n].map(k => check(k === 'extL' ? tr`вліво` : tr`вправо`, cur(k), v => put({ [k]: v }, false)))));
      if (n in FILL) {
        const now = cur('fill') ?? FILL[n], o = h('output', { textContent: now + '%' }), i = h('input', { type: 'range', min: 0, max: 60, step: 1, value: now, ariaLabel: tr`Заливка` });
        i.oninput = () => { o.textContent = i.value + '%'; put({ fill: +i.value }, false); };
        out.push(row(tr`Заливка`, i, o));
      }
      if (fib) {
        const all = FIBS[n], fixed = all.map(x => x[0]), on = cur('levels') || all.filter(x => x[2] !== false).map(x => x[0]);
        const set = list => put({ levels: [...new Set(list)].sort((a, b) => a - b) });
        const inp = h('input', { placeholder: tr`Свій рівень, наприклад 0.65`, inputMode: 'decimal', autocomplete: 'off', ariaLabel: tr`Свій рівень` });
        const add = () => {
          const v = +parse(inp.value).toFixed(3);
          if (inp.value.trim() === '' || !(v >= -5 && v <= 20)) error = tr`Рівень має бути числом від −5 до 20`;
          else if (on.length >= 16 && !on.includes(v)) error = tr`Не більше 16 рівнів`;
          else { error = ''; return set([...on, v]); }
          paint();
        };
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
        out.push(row(tr`Рівні`, h('div', { className: 'lvls' }, ...fixed.map((k, j) => {
          const i = h('input', { type: 'checkbox', checked: on.includes(k) }), s = h('b', { textContent: k });
          i.onchange = () => { const next = i.checked ? [...on, k] : on.filter(x => x !== k); if (next.length) set(next); else i.checked = true; };
          s.style.color = `var(--${all[j][1]})`;
          return h('label', {}, i, s);
        }), ...on.filter(k => !fixed.includes(k)).map(k => {
          const x = h('button', { type: 'button', className: 'mini', onclick: () => { if (on.length > 1) set(on.filter(v => v !== k)); } });
          x.innerHTML = ICON.cross; x.ariaLabel = x.dataset.tip = tr`Прибрати рівень ` + k;
          return h('label', { className: 'mine' }, x, h('b', { textContent: k }));
        })), h('div', { className: 'addLvl' }, inp, h('button', { type: 'button', textContent: tr`Додати`, onclick: add }))));
        out.push(row(tr`Вигляд`, check(tr`Кожен рівень своїм кольором`, !cur('mono'), v => put({ mono: !v })), check(tr`Ціни біля рівнів`, !cur('noPrice'), v => put({ noPrice: !v }, false))));
      }
      if (n === 't_prof') out.push(row(tr`Рядків`, h('div', { className: 'seg' }, ...ROWS.map(r => h('button', { type: 'button', textContent: r, className: (cur('rows') || 48) === r ? 'on' : '', onclick: () => put({ rows: r }) })))));
      if (prices) out.push(row(prices.length > 1 ? tr`Ціни точок` : tr`Ціна`, h('div', { className: 'pts' }, ...prices.map((v, j) => {
        const i = h('input', { value: v, inputMode: 'decimal', autocomplete: 'off', ariaLabel: tr`Ціна точки ` + (j + 1) });
        i.oninput = () => { prices[j] = i.value; };
        return i;
      })), n === 't_fib' ? h('button', { type: 'button', textContent: tr`Перевернути`, onclick: () => { prices.reverse(); paint(); } }) : null));
      out.push(error ? h('p', { className: 'down', textContent: error }) : null, h('div', { className: 'row' }, h('button', { type: 'button', textContent: tr`Скасувати`, onclick: () => dlg.close() }), h('button', { type: 'button', className: 'primary', textContent: tr`Готово`, onclick: save })));
      const top = dlg.scrollTop;
      dlg.replaceChildren(...out.filter(Boolean)); dlg.scrollTop = top;
    }
    dlg.onkeydown = e => { if (e.key === 'Enter' && !e.defaultPrevented && e.target.tagName === 'INPUT' && !['checkbox', 'range', 'color'].includes(e.target.type)) { e.preventDefault(); save(); } };
    dlg.onclose = () => { if (!saved && it.find(d.id)) it.refresh(d); }; // скасували: малюнок повертається, яким був
    paint(); dlg.showModal();
    if (n === 't_text') dlg.querySelector('#drawText')?.select();
  };
}
