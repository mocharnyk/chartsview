import { tr, LOCALE } from './i18n.js';
// Список малюнків активного графіка: знайти, сховати, закріпити чи видалити окремий малюнок або цілу групу.
import { ICON } from './icons.js';

// t: { h, iconBtn, btn (кнопка, що відкриває список), groups, groupOf(name), tool(name), title(d), num, active(), show(view, d), notice }
export function objectsUi(t) {
  const { h, iconBtn } = t, box = document.getElementById('objs');
  let last = '';
  const small = (icon, tip, fn, on) => { const b = iconBtn(icon, tip, fn); b.className = 'mini' + (on ? ' lit' : ''); return b; };
  const value = (d, p) => {
    const v = d.points.map(x => x.value).filter(x => x !== undefined), n = x => t.num(x, p);
    if (d.name === 't_text') return d.text || '';
    if (d.name === 'verticalStraightLine' || d.name === 't_prof') return new Date(d.points[0].timestamp).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
    return !v.length ? '' : v.length === 1 || d.name.startsWith('horizontal') || d.name === 't_pos' ? n(v[0]) : `${n(Math.min(...v))} – ${n(Math.max(...v))}`;
  };
  function paint(force) {
    if (box.hidden) return;
    const v = t.active(), it = v?.drawings, items = it?.items || [], key = JSON.stringify([v?.id, v?.asset?.id, it?.selected, items.map(d => ({ ...d, points: d.name === 't_brush' ? 0 : d.points }))]);
    if (key === last && force !== true) return; // список перемальовується лише тоді, коли справді змінився
    last = key;
    const top = box.querySelector('.objList')?.scrollTop || 0, list = h('div', { className: 'objList' });
    for (const g of t.groups) {
      const mine = items.filter(d => t.groupOf(d.name) === g).reverse(), ids = mine.map(d => d.id);
      if (!mine.length) continue;
      const off = mine.every(d => d.hide), free = mine.filter(d => !d.lock);
      list.append(h('div', { className: 'objHead' }, h('h2', { textContent: `${g.label} · ${mine.length}` }),
        small(off ? ICON.eyeOff : ICON.eye, off ? tr`Показати групу` : tr`Сховати групу`, () => it.patch(ids, { hide: !off }), off),
        small(ICON.trash, tr`Видалити групу`, () => { if (!free.length) return t.notice(tr`Усе в цій групі закріплено`); it.drop(free.map(d => d.id)); t.notice(tr`Видалено: ${free.length}${free.length < mine.length ? tr`. Закріплені лишилися` : ''}`, 10000, () => it.undo()); })));
      for (const d of mine) {
        const pick = h('button', { className: 'objPick', onclick: () => t.show(v, d) });
        pick.innerHTML = t.tool(d).icon;
        pick.append(h('span', { textContent: t.title(d) }), h('small', { textContent: value(d, v.asset.precision) }));
        list.append(h('div', { className: 'obj' + (it.selected === d.id ? ' on' : '') + (d.hide ? ' off' : '') }, pick,
          small(d.hide ? ICON.eyeOff : ICON.eye, d.hide ? tr`Показати` : tr`Сховати`, () => it.patch([d.id], { hide: !d.hide }), d.hide),
          small(d.lock ? ICON.lock : ICON.open, d.lock ? tr`Відкріпити` : tr`Закріпити`, () => it.patch([d.id], { lock: !d.lock }), d.lock),
          d.lock ? h('span', { className: 'mini' }) : small(ICON.trash, tr`Видалити`, () => { it.drop([d.id]); t.notice(tr`${t.title(d)}: видалено`, 10000, () => it.undo()); })));
      }
    }
    if (!items.length) list.append(h('p', { className: 'dim', textContent: tr`На цьому активі ще немає малюнків` }));
    box.replaceChildren(h('div', { className: 'objTop' }, h('b', { textContent: tr`Об’єкти графіка` }), small(ICON.cross, tr`Закрити`, () => toggle(false))), list);
    list.scrollTop = top;
  }
  function toggle(on = box.hidden) { box.hidden = !on; t.btn.classList.toggle('on', on); paint(true); }
  return { paint, toggle };
}
