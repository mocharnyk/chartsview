// Телефон: два екрани (вотчліст і чистий графік), а решта керування у шторках знизу.
// Готові елементи сторінки переїжджають у шторки й повертаються назад, якщо екран став широким.
import { ICON } from './icons.js';
const $ = id => document.getElementById(id);

// act: { search, inds, stopTool, showList, menu } -> paint(): оновити нижню смужку
export function phoneUi(phone, act) {
  const homes = new Map(), main = document.querySelector('main');
  const sheets = { tfs: 'tfSheet', ranges: 'rangeBox', dateBtn: 'rangeBox', facts: 'factBox', offline: 'stage', panel: 'stage' };
  for (const id of Object.keys(sheets)) { const c = document.createComment(id); $(id).before(c); homes.set(id, c); }
  const draw = on => { main.classList.toggle('draw', on); $('mDraw').classList.toggle('on', on); $('mDraw').ariaPressed = on; if (!on) act.stopTool(); };
  const dock = () => {
    for (const [id, box] of Object.entries(sheets)) if (phone.matches) (id === 'tfs' ? $('tfHead') : $(box))[id === 'tfs' ? 'after' : 'append']($(id)); else homes.get(id).after($(id));
    for (const s of document.querySelectorAll('.sheet')) if (s.matches(':popover-open')) s.hidePopover();
    draw(false);
  };
  $('mBack').innerHTML = ICON.down; $('mDraw').innerHTML = ICON.pen; $('mInds').innerHTML = ICON.inds; $('mMore').innerHTML = ICON.more;
  $('mBack').onclick = () => act.showList();
  $('mSym').onclick = () => act.search(); $('mInds').onclick = () => act.inds();
  $('mDraw').onclick = () => draw(!main.classList.contains('draw'));
  $('mTf').onclick = () => $('tfSheet').showPopover();
  $('mMore').onclick = () => {
    $('moreList').replaceChildren(...act.menu().map(([icon, text, fn, on]) => {
      const b = document.createElement('button'); b.className = 'pick' + (on ? ' lit' : ''); b.innerHTML = icon; b.append(text); b.onclick = fn; return b;
    }));
    $('moreSheet').showPopover();
  };
  // Вибрали щось у шторці: вона своє зробила
  for (const id of ['tfSheet', 'moreSheet']) $(id).addEventListener('click', e => { if (e.target.closest('button') || e.target === $(id).firstElementChild) $(id).hidePopover(); });
  dock(); phone.addEventListener('change', dock);
  return { leave: () => draw(false) };
}
