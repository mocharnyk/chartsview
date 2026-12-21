// Двоколірні значки. Класи: d і a заливка кольором стилю (a напівпрозора), l лінія кольором стилю, u зелений, v червоний.
export const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const dot = (x, y, r = 2.4) => `<circle class="d" cx="${x}" cy="${y}" r="${r}"/>`;
const draw = {
  segment: `<path d="M6 18 18 6"/>${dot(5, 19)}${dot(19, 5)}`,
  rayLine: `<path d="M6 18 21 3"/>${dot(5, 19)}${dot(12, 12)}`,
  straightLine: `<path d="M3 21 21 3"/>${dot(9, 15)}${dot(15, 9)}`,
  t_arrow: `<path d="M6 18 19 5M11 5h8v8"/>${dot(5, 19)}`,
  t_fork: `<path d="M5 19 20 4"/><path class="l" d="M8 9.5 13.5 4M14.5 16 20 10.5"/>${dot(5, 19)}${dot(8, 9.5, 1.9)}${dot(14.5, 16, 1.9)}`,
  t_oval: '<ellipse class="a" cx="12" cy="12" rx="9" ry="6.5"/><ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
  t_brush: '<path d="M20 3.5c-4 2-8 6-9.5 9l2.5 2.5c3-1.5 6-6 7-11.5z"/><path class="a" d="M9.5 14c-3 0-3 2.5-3.5 4-.3 1-1.5 1.8-3 2 3 1.5 9 .8 9-3.5z"/><path d="M9.5 14c-3 0-3 2.5-3.5 4-.3 1-1.5 1.8-3 2 3 1.5 9 .8 9-3.5z"/>',
  t_fibext: `<path class="l" d="M12 4h9M12 9h9M12 14h9M12 19h9"/><path d="M3 19 7 7l3 7"/>`,
  t_avwap: `<path d="M3 8l3 5 3-8 3 10 3-6 3 4 3-7" opacity=".55"/><path class="l" d="M4 18c5-1 11-2.5 17-6" stroke-width="2.4"/>${dot(4, 18)}`,
  t_wave: `<path d="M2.5 19 6.5 11l3 4.5L15 4l3 7 3.5-6"/>${dot(6.5, 11, 1.8)}${dot(15, 4, 1.8)}`,
  t_abc: `<path d="M3 5l6 11 5-7 6 11"/>${dot(9, 16, 1.9)}${dot(14, 9, 1.9)}`,
  t_range: '<rect class="a" x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 6.5v11M9.5 9 12 6.5 14.5 9M6.5 12h11M15 9.5l2.5 2.5-2.5 2.5"/>',
  t_channel: '<path class="a" d="M3 15 15 3l6 6L9 21z"/><path d="M3 15 15 3M9 21 21 9"/>',
  horizontalStraightLine: `<path d="M2.5 12h19"/>${dot(12, 12, 2.8)}`,
  horizontalRayLine: `<path d="M6 12h15.5"/>${dot(4.8, 12, 2.8)}`,
  verticalStraightLine: `<path d="M12 2.5v19"/>${dot(12, 12, 2.8)}`,
  t_cross: `<path d="M2.5 12h19M12 2.5v19"/>${dot(12, 12, 2.8)}`,
  t_tri: '<path class="a" d="M12 4.5 20.5 19h-17z"/><path d="M12 4.5 20.5 19h-17z"/>',
  t_tag: `<path class="a" d="M9.5 4.5h11v9h-11L6 9z"/><path d="M9.5 4.5h11v9h-11L6 9z"/><path class="l" d="M4.5 19.5 8 15"/>${dot(4.2, 19.8, 1.9)}`,
  t_up: '<path class="u" d="M12 3.5 19.5 12H15v8.5H9V12H4.5z"/>',
  t_down: '<path class="v" d="M12 20.5 4.5 12H9V3.5h6V12h4.5z"/>',
  t_fib: '<path d="M3.5 4.5h17M3.5 19.5h17"/><path class="l" d="M3.5 10h17M3.5 14.2h17"/>',
  t_rect: '<rect class="a" x="3.5" y="5.5" width="17" height="13" rx="1.5"/><rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/>',
  t_text: '<path d="M5 7.5V5h14v2.5M12 5v14"/><path class="l" d="M9 19h6"/>',
  t_long: '<rect class="u" x="4" y="3.5" width="16" height="10" rx="1.5"/><rect class="v" x="4" y="15.5" width="16" height="5" rx="1.5"/>',
  t_short: '<rect class="v" x="4" y="3.5" width="16" height="5" rx="1.5"/><rect class="u" x="4" y="10.5" width="16" height="10" rx="1.5"/>',
  t_prof: '<path d="M4.5 3v18"/><path class="l" d="M8 6h5M8 10h11M8 14h8M8 18h4" stroke-width="2.6"/>',
  t_ruler: '<path class="a" d="M3 16.5 16.5 3 21 7.5 7.5 21z"/><path d="M3 16.5 16.5 3 21 7.5 7.5 21zM7 12.5l2 2M10.2 9.3l1.5 1.5M13.3 6.2l2 2"/>',
};
const ui = {
  cursor: '<path class="a" d="M6 3.5 19 11l-5.8 1.6L10 18.5z"/><path d="M6 3.5 19 11l-5.8 1.6L10 18.5z"/>',
  magnet: '<path d="M5 8.5V13a7 7 0 0 0 14 0V8.5h-4.5V13a2.5 2.5 0 0 1-5 0V8.5z"/><path class="d" d="M4.2 3.5h6v3.2h-6zM13.8 3.5h6v3.2h-6z"/>',
  eye: `<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/>${dot(12, 12, 2.8)}`,
  eyeOff: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" opacity=".5"/><path class="l" d="M5 20 19 4"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path class="l" d="M10.5 11v5M13.5 11v5"/>',
  undo: '<path d="M8.5 5.5 4 10l4.5 4.5M4 10h10.5a5 5 0 0 1 0 10H12"/>', redo: '<path d="M15.5 5.5 20 10l-4.5 4.5M20 10H9.5a5 5 0 0 0 0 10H12"/>',
  copy: '<rect class="a" x="8.5" y="8.5" width="12" height="12" rx="2"/><rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  lock: '<rect class="a" x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="9.5" rx="2"/>',
  open: '<path d="M8 11V8a4 4 0 0 1 7.7-1.5"/><rect x="5" y="11" width="14" height="9.5" rx="2"/>',
  dash: '<path d="M3 12h4M10 12h4M17 12h4" stroke-width="2.4"/>', edit: '<path d="M4.5 19.5l1-4.5L16 4.5 19.5 8 9 18.5z"/>',
  scan: '<path d="M4 19V13M9.3 19V9M14.6 19v-5"/><path class="l" d="M20 19V5"/><path d="m17 7.5 3-3 3 3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', plus: '<path d="M12 5v14M5 12h14"/>', down: '<path d="m7 10 5 5 5-5"/>', cross: '<path d="m7 7 10 10M17 7 7 17"/>',
  bell: '<path class="a" d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path class="l" d="M10 21h4"/>',
  replay: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/><path class="d" d="M10.3 8.8v6.4l5-3.2z"/>',
  play: '<path class="d" d="M8 5.5v13l10.5-6.5z"/>', pause: '<path d="M9 6v12M15 6v12" stroke-width="3"/>',
  step: '<path class="d" d="M6 6v12l8.5-6z"/><path d="M17.5 6v12" stroke-width="2.4"/>', stepBack: '<path class="d" d="M18 6v12l-8.5-6z"/><path d="M6.5 6v12" stroke-width="2.4"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></g>',
  pen: '<path d="M4 20l1-4.2L16.4 4.4a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z"/><path class="l" d="m14.2 6.6 3.2 3.2"/>',
  shot: `<path class="a" d="M3.5 8h4l1.6-2.8h5.8L16.5 8h4v11.5h-17z"/><path d="M3.5 8h4l1.6-2.8h5.8L16.5 8h4v11.5h-17z"/><circle class="l" cx="12" cy="13.3" r="3.3"/>`, save: '<path d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5"/><path class="l" d="M4.5 19.5h15"/>',
  date: `<rect class="a" x="3.5" y="5" width="17" height="15.5" rx="2"/><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 2.8V7M16 2.8V7"/>${dot(12, 15, 2)}`,
  inds: `<path d="M3 17.5 8.5 11l4 3.5L21 5"/><path class="l" d="M3 21h18"/>`,
  toEnd: '<path d="m6 7 5 5-5 5M13 7l5 5-5 5"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  unfull: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  repeat: '<path d="M4 18 10 9M14 15l6-9"/><g class="d"><circle cx="4" cy="18" r="2"/><circle cx="10" cy="9" r="2"/><circle cx="14" cy="15" r="2"/><circle cx="20" cy="6" r="2"/></g>',
  list: `${dot(5, 6, 1.7)}${dot(5, 12, 1.7)}${dot(5, 18, 1.7)}<path d="M10 6h10.5M10 12h10.5M10 18h10.5"/>`,
  gear: '<path d="M3.5 7.5h8M17 7.5h3.5M3.5 16.5H7M12.5 16.5h8"/><circle class="l" cx="14.2" cy="7.5" r="2.6"/><circle class="l" cx="9.8" cy="16.5" r="2.6"/>',
  grip: '<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  flag: '<path d="M6.5 21V4"/><path class="f" d="M6.5 4.5h11l-2.6 4 2.6 4h-11z"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  1: '<rect class="a" x="3.5" y="4.5" width="17" height="15" rx="2"/><rect x="3.5" y="4.5" width="17" height="15" rx="2"/>',
  '2v': '<path class="a" d="M3.5 4.5H12v15H3.5z"/><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15"/>',
  '2h': '<path class="a" d="M3.5 4.5h17V12h-17z"/><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 12h17"/>',
  4: '<path class="a" d="M3.5 4.5H12V12H3.5z"/><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15M3.5 12h17"/>',
};
export const ICON = Object.fromEntries(Object.entries({ ...draw, ...ui }).map(([k, d]) => [k, svg(d)]));

// Кружечок активу: відомим свій колір і знак, решті колір за назвою
const BRAND = {
  BTC: ['#f7931a', '₿'], ETH: ['#627eea', 'Ξ'], SOL: ['#8a4fe8', 'S'], BNB: ['#d9a30f', 'B'], XRP: ['#4a5a68', 'X'], DOGE: ['#b59a3a', 'Ð'], ADA: ['#2a5bd7', '₳'], TRX: ['#d8232f', 'T'], TON: ['#1e93d6', 'T'], LTC: ['#5a7fb5', 'Ł'],
  XAU: ['#c99a1e', 'Au'], XAG: ['#8d979f', 'Ag'], SPY: ['#b5302a', '500'], US500: ['#b5302a', '500'], CL: ['#59626d', 'WTI'], BZ: ['#59626d', 'BR'], QQQ: ['#1f7fb8', '100'], NVDA: ['#6fa800', 'NV'], TSLA: ['#d4202c', 'T'], AAPL: ['#6e6e73', 'A'], MSFT: ['#2f7ad1', 'M'], GOOGL: ['#3f7fe8', 'G'], AMZN: ['#e08a12', 'a'], META: ['#1a6fe8', 'M'],
};
// Справжній логотип лягає поверх кружечка, щойно завантажиться. Немає логотипа: лишаються літери.
const logos = new Map(); // монета -> true (є), false (немає)
export function badge(base, logo = true) {
  let n = 0;
  for (const c of base) n = (n * 31 + c.charCodeAt(0)) % 360;
  const [color, text] = BRAND[base] || [`hsl(${n} 48% 46%)`, base.slice(0, 2)];
  const e = document.createElement('span');
  e.className = 'badge'; e.style.background = color; e.textContent = text; e.dataset.len = text.length; e.ariaHidden = 'true';
  if (logo && logos.get(base) !== false && /^[A-Z0-9]{1,15}$/.test(base)) {
    const i = new Image();
    i.alt = ''; i.decoding = 'sync'; i.draggable = false;
    if (logos.get(base)) e.classList.add('pic'); // уже бачили: без миготіння літер
    i.onload = () => { logos.set(base, true); e.classList.add('pic'); };
    i.onerror = () => { logos.set(base, false); e.classList.remove('pic'); i.remove(); };
    i.src = '/logo/' + base + '?v=2'; e.append(i); // v: щоб браузер не тримав стару відповідь «немає»
  }
  return e;
}
// Значок активу: у парного графіка два кружечки внапуск
export function mark(a) {
  if (!a.legs) return badge(a.base, a.kind !== 'tradfi'); // в акцій, металів та індексів свої значки
  const e = document.createElement('span');
  e.className = 'badges'; e.append(...a.legs.map(l => badge(l.base, l.kind !== 'tradfi')));
  return e;
}
