import { tr } from './i18n.js';
// Повтор історії: графік зупиняється на вибраній свічці й далі йде по одній, ніби наживо
import { ICON } from './icons.js';
import { dateText } from './scale.js';

const $ = id => document.getElementById(id), SPEEDS = [[1, 1000], [2, 500], [5, 200], [20, 50]];
// t: { h, notice, active, stopTool, changed() }
export function replayUi(t) {
  const { h } = t, box = $('replay');
  let v = null, state = '', speed = 0, timer = 0, moving = false, wait = 0; // state: '' | 'pick' | 'on'
  const btn = (icon, tip, fn, key) => { const b = h('button', { onclick: fn, ariaLabel: tip }); b.dataset.tip = tip; if (key) b.dataset.key = key; b.innerHTML = icon; return b; };
  const back = btn(ICON.stepBack, tr`На свічку назад`, () => go(-1), '←'), play = btn(ICON.play, tr`Пуск або пауза`, () => toggle(), tr`Пробіл`), next = btn(ICON.step, tr`Наступна свічка`, () => go(1), '→');
  const rate = h('button', { className: 'rate', onclick: () => { speed = (speed + 1) % SPEEDS.length; paint(); } }), when = h('span'), quit = btn(ICON.cross, tr`Вийти з повтору`, () => stop());
  rate.dataset.tip = tr`Швидкість`;

  function paint() {
    $('replayBtn').classList.toggle('on', !!state); box.hidden = !state;
    if (state === 'pick') box.replaceChildren(h('span', { textContent: tr`Натисніть на свічку, з якої почати` }), quit);
    if (state !== 'on') return;
    if (box.firstChild !== back) box.replaceChildren(back, play, next, rate, when, quit);
    const name = timer ? 'pause' : 'play';
    if (play.dataset.icon !== name) { play.dataset.icon = name; play.innerHTML = ICON[name]; }
    rate.textContent = '×' + SPEEDS[speed][0]; const last = v.chart.getDataList().at(-1); if (last) when.textContent = dateText(last.timestamp, v.step);
  }
  function pause() { clearTimeout(timer); timer = 0; }
  function end() { pause(); state = ''; v = null; box.hidden = true; $('grid').classList.remove('aim'); $('replayBtn').classList.remove('on'); }
  const gone = () => { if (!v?.dead) return false; end(); return true; }; // графік закрили, змінивши розкладку
  async function go(by) {
    if (state !== 'on' || gone()) return false;
    if (moving) { wait = by; return false; } // натиснули ще раз, поки свічка вантажиться
    moving = true;
    if (by < 0) pause();
    let ok = false;
    try {
      ok = by < 0 ? v.replayBack() : await v.replayNext();
      if (!ok && by > 0 && state === 'on') { pause(); t.notice(tr`Далі свічок ще немає: це вже теперішній час`); }
    } catch (e) { pause(); t.notice(tr`Не вдалося завантажити свічки: ` + e.message); }
    moving = false;
    if (state === 'on') paint();
    if (wait) { const more = wait; wait = 0; if (!timer) go(more); }
    return ok;
  }
  function toggle() {
    if (state !== 'on') return;
    if (timer) pause(); else timer = setTimeout(tick, 0);
    paint();
  }
  async function tick() { const ok = await go(1); if (ok && timer) timer = setTimeout(tick, SPEEDS[speed][1]); }
  function stop() { const old = v; end(); if (old && !old.dead && old.replay) { old.stopReplay(); t.changed(); } }
  function start() {
    if (state) return stop();
    v = t.active();
    if (!v?.asset) { v = null; return; }
    t.stopTool(); state = 'pick'; $('grid').classList.add('aim'); paint();
  }

  // Вибір свічки: дотик без протягування, щоб графік можна було спершу прокрутити
  let down = null;
  $('grid').addEventListener('pointerdown', e => { down = state === 'pick' && e.target.closest('.chart') ? { x: e.clientX, y: e.clientY } : null; }, true);
  $('grid').addEventListener('pointerup', e => {
    if (!down || state !== 'pick' || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const chosen = t.active(), at = chosen.barAt(e.clientX - chosen.cell.getBoundingClientRect().left);
    if (at == null) return;
    v = chosen; state = 'on'; $('grid').classList.remove('aim'); v.startReplay(at + v.step); t.changed(); paint();
  }, true);
  addEventListener('keydown', e => {
    if (!state || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (state === 'pick') { if (e.key !== 'Escape') return; stop(); }
    else if (e.code === 'ArrowRight') go(1); else if (e.code === 'ArrowLeft') go(-1); else if (e.code === 'Space') toggle(); else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  $('replayBtn').innerHTML = ICON.replay; $('replayBtn').onclick = start;
  return { start, stop, get picking() { return state === 'pick'; }, check: gone, paint: () => { if (state === 'on' && !gone()) paint(); } };
}
