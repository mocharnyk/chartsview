import { tr } from './i18n.js';
// Порядок вотчліста: готові сортування й перетягування рядків мишею, а на телефоні після затримки пальця
export const SORTS = { '': tr`Мій порядок`, up: tr`Найбільше зростання`, down: tr`Найбільше падіння`, vol: tr`Обсяг за 24 год`, name: tr`Назва` };
// Активи у вибраному порядку. Без даних ідуть у кінець
export function sorted(list, by, quotes, name) {
  if (!by || !SORTS[by]) return list;
  if (by === 'name') return [...list].sort((a, b) => name(a).localeCompare(name(b)));
  const val = a => { const q = quotes[a.id], x = by === 'vol' ? q?.volume : q?.change; return x == null ? -Infinity : by === 'down' ? -x : x; };
  return [...list].sort((a, b) => val(b) - val(a) || 0);
}

export function dragRows(box, { locked, drop }) {
  let d = null; // { row, x, y, from, touch, on, timer }
  const rows = () => [...box.querySelectorAll('.w')];
  function begin() {
    if (locked()) { d = null; return; }
    d.on = true; d.row.classList.add('drag'); box.classList.add('dragging'); navigator.vibrate?.(12); roll();
  }
  // Рядок рухається лише серед своїх: крипта серед крипти, акції серед акцій
  function place(y) {
    const peers = rows().filter(r => r !== d.row && r.dataset.kind === d.row.dataset.kind), next = peers.find(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
    if (next) { if (next.previousElementSibling !== d.row) next.before(d.row); } else if (peers.length && peers.at(-1).nextElementSibling !== d.row) peers.at(-1).after(d.row);
  }
  // Біля краю список їде сам
  function roll() {
    if (!d?.on) return;
    const b = box.getBoundingClientRect(), top = b.top + 70, low = b.bottom - 40, by = d.y < top ? d.y - top : d.y > low ? d.y - low : 0;
    if (by) { box.scrollTop += Math.max(-14, Math.min(14, by / 3)); place(d.y); }
    requestAnimationFrame(roll);
  }
  function end(save) {
    if (!d) return;
    const { row, on, timer } = d; d = null; clearTimeout(timer);
    if (!on) return;
    row.classList.remove('drag'); box.classList.remove('dragging');
    const stop = e => { e.stopPropagation(); e.preventDefault(); };
    box.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => box.removeEventListener('click', stop, true), 60); // відпускання не має відкривати актив
    drop(save ? rows().map(r => r.dataset.id) : null);
  }
  box.addEventListener('pointerdown', e => {
    const row = e.target.closest('.w');
    if (!row || e.button || !e.isPrimary || e.target.closest('button')) return;
    d = { row, x: e.clientX, y: e.clientY, from: e.clientY, touch: e.pointerType !== 'mouse' };
    if (d.touch) d.timer = setTimeout(() => d && begin(), 380);
  });
  addEventListener('pointermove', e => {
    if (!d || !e.isPrimary) return;
    const far = Math.hypot(e.clientX - d.x, e.clientY - d.from);
    d.y = e.clientY;
    if (!d.on) { if (d.touch) { if (far > 8) end(false); } else if (far > 5) begin(); }
    if (d?.on) place(d.y);
  });
  addEventListener('pointerup', () => end(true)); addEventListener('pointercancel', () => end(false));
  box.addEventListener('touchmove', e => { if (d?.on) e.preventDefault(); }, { passive: false });
  box.addEventListener('contextmenu', e => { if (d?.touch) e.preventDefault(); });
  return { get busy() { return !!d?.on; } };
}
