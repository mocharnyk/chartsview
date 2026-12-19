import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import EN from '../public/en.js';
import { tr, plural, text } from '../public/i18n.js';

const CYR = /[А-Яа-яІіЇїЄєҐґ]/, has = k => k in EN || k.trim() in EN;
// Кінець шаблону, що починається в src[i] === '`'; parts: його текст без вставок
function template(src, i, parts = []) {
  let j = i + 1, from = j;
  while (src[j] !== '`') {
    if (src[j] === '\\') j += 2;
    else if (src[j] === '$' && src[j + 1] === '{') { parts.push(src.slice(from, j)); j = code(src, j + 2) + 1; from = j; }
    else j++;
  }
  parts.push(src.slice(from, j));
  return j;
}
// Кінець вставки ${…}: позиція її закривної дужки
function code(src, i) {
  for (let depth = 0; ; i++) {
    const c = src[i];
    if (c === '`') i = template(src, i);
    else if (c === "'" || c === '"') { for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; }
    else if (c === '{') depth++;
    else if (c === '}' && depth-- === 0) return i;
  }
}
function keysOf(src) {
  const out = [];
  for (const m of src.matchAll(/(?<![\w$.])tr`/g)) {
    const parts = []; template(src, m.index + 2, parts);
    out.push(Function('return `' + parts.map((p, i) => (i ? `{${i - 1}}` : '') + p).join('') + '`')());
  }
  return out;
}

test('кожен напис із коду сторінки має англійський переклад', () => {
  const missing = new Set();
  for (const f of readdirSync('public').filter(f => f.endsWith('.js') && f !== 'en.js'))
    for (const k of keysOf(readFileSync('public/' + f, 'utf8'))) if (CYR.test(k) && !has(k)) missing.add(`${f}: ${k}`);
  assert.deepEqual([...missing], []);
});

test('кожен напис з index.html має англійський переклад', () => {
  const html = readFileSync('public/index.html', 'utf8').replace(/<script[^]*?<\/script>/g, ''), missing = new Set();
  for (const m of html.matchAll(/>([^<>]+)</g)) if (CYR.test(m[1]) && !has(m[1].trim())) missing.add(m[1].trim());
  for (const m of html.matchAll(/\s(?:data-tip|aria-label|placeholder|title)="([^"]*)"/g)) if (CYR.test(m[1]) && !has(m[1])) missing.add(m[1]);
  assert.deepEqual([...missing], []);
});

test('у перекладі ті самі вставки, що й в оригіналі', () => {
  const marks = s => (s.match(/\{\d+\}/g) || []).sort().join();
  for (const [k, v] of Object.entries(EN)) assert.equal(marks(v), marks(k), k);
});

test('без вибраної мови текст лишається українським', () => {
  const n = 3;
  assert.equal(tr`Поставте ${n} точки`, 'Поставте 3 точки');
  assert.equal(text('Невірний запит'), 'Невірний запит');
  assert.deepEqual([1, 3, 5, 11, 21, 22].map(x => plural(x, 'свічка', 'свічки', 'свічок')), ['свічка', 'свічки', 'свічок', 'свічок', 'свічка', 'свічки']);
});
