import { tr } from './i18n.js';
// Кольори стилів живуть у style.css. Графік малюється на полотні й CSS не бачить, тож бере їх звідси.
export const THEMES = { graphite: tr`Графіт`, slate: tr`Світлий графіт`, ocean: tr`Океан`, day: tr`День` };
export const C = { size: 12, family: 'system-ui, "Segoe UI", sans-serif' };
const KEYS = ['bg', 'panel', 'grid', 'line', 'ink', 'dim', 'tag', 'tagInk', 'up', 'down', 'gold', 'blue', 'violet', 'teal', 'orange'];

export function useTheme(name, size) {
  const e = document.documentElement;
  e.dataset.theme = name; e.dataset.size = size;
  try { localStorage.look = name + ' ' + size; } catch { /* без сховища сторінка просто блимне стандартним стилем */ }
  const s = getComputedStyle(e);
  for (const k of KEYS) C[k] = s.getPropertyValue('--' + k).trim();
  C.size = { s: 11, m: 12, l: 13 }[size];
  document.querySelector('meta[name=theme-color]').content = C.bg;
}
// Білі малюнки на світлому тлі стають чорними
export const ink = c => (c === '#d9dee6' ? C.ink : c);
