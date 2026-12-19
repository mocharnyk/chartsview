// Мова інтерфейсу. Написи в коді українські й позначені tr`…`: український текст є ключем, англійський лежить в en.js.
// Мова зберігається на пристрої (localStorage.lang), після зміни сторінка перезавантажується.
import EN from './en.js';

const store = typeof localStorage === 'undefined' ? null : localStorage;
export const LANG = store?.lang === 'en' ? 'en' : 'uk';
export const LOCALE = LANG === 'en' ? 'en-GB' : 'uk'; // для дат і годинника

const fill = (s, vals) => s.replace(/\{(\d+)\}/g, (m, i) => (i in vals ? vals[i] : m));
// Спершу шукаємо текст як є, потім без пробілів на краях: їх повертаємо на місце
function find(key) {
  if (key in EN) return EN[key];
  const m = /^(\s*)([^]*?)(\s*)$/.exec(key);
  return m[2] in EN ? m[1] + EN[m[2]] + m[3] : null;
}
const keys = new WeakMap();
export function tr(strings, ...vals) {
  if (LANG !== 'en') return strings.reduce((a, s, i) => a + vals[i - 1] + s);
  let key = keys.get(strings);
  if (key === undefined) keys.set(strings, key = strings.reduce((a, s, i) => `${a}{${i - 1}}${s}`));
  return fill(find(key) ?? key, vals);
}
// Готовий текст, наприклад помилка сервера: шукаємо цілим, потім із числами як {0}, {1}
export function text(s) {
  if (LANG !== 'en' || typeof s !== 'string' || !/[А-Яа-яІіЇїЄєҐґ]/.test(s)) return s;
  const whole = find(s);
  if (whole != null) return whole;
  const nums = [], found = find(s.replace(/\d+(?:[.,]\d+)?/g, n => `{${nums.push(n) - 1}}`));
  return found == null ? s : fill(found, nums);
}
// Українська має три форми множини, англійська дві
export const plural = (n, one, few, many) => (LANG === 'en' ? tr([n === 1 ? one : many]) : n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 11 || n % 100 > 14) ? few : many);

// Написи, що стоять просто в index.html
const ATTRS = ['data-tip', 'aria-label', 'placeholder', 'title'];
export function page(root) {
  if (LANG !== 'en') return;
  const walk = root.ownerDocument.createTreeWalker(root, 4); // лише текст
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = text(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
  for (const e of root.querySelectorAll(ATTRS.map(a => `[${a}]`).join(','))) for (const a of ATTRS) { const v = e.getAttribute(a); if (v) { const t = text(v); if (t !== v) e.setAttribute(a, t); } }
}
const html = typeof document === 'undefined' ? null : document.documentElement;
if (html?.classList) { if (document.body?.querySelectorAll) page(document.body); html.lang = LANG; html.classList.remove('wait'); } // у тестах сторінки немає
