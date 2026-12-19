import { tr } from './i18n.js';
// Знімок графіків: полотно кожного вікна, підписи зі сторінки поверх нього і водяний знак
import { C } from './theme.js';

const LOGO = new Image(); LOGO.src = '/icon-m-192.png';
const frame = () => new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 300); }); // у схованій вкладці кадрів немає
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// Підписи намальовано елементами сторінки: повторюємо їхній текст, колір і місце. Кнопки на знімку не потрібні
function labels(g, box, x0, y0) {
  const end = box.getBoundingClientRect().bottom, walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement, text = n.data.trim();
    if (!text || e.closest('button, .la')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect(), s = getComputedStyle(e);
    if (!r.width || r.bottom > end + 1) continue;
    g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    g.globalAlpha = e.closest('.off') ? .5 : 1;
    const at = [text, r.left - x0, r.top + r.height / 2 - y0];
    g.strokeStyle = C.bg; g.lineWidth = 3; g.strokeText(...at);
    g.fillStyle = s.color; g.fillText(...at);
  }
  g.globalAlpha = 1;
}
function watermark(g, x, y, small) {
  const s = small ? 22 : 30;
  g.globalAlpha = .9; g.drawImage(LOGO, x, y - s, s, s);
  g.globalAlpha = .75; g.fillStyle = C.ink; g.textBaseline = 'middle'; g.font = `600 ${small ? 13 : 17}px ${C.family}`;
  g.fillText('ChartsView', x + s + 8, y - s / 2 + 1);
  g.globalAlpha = 1;
}

// grid: елемент з усіма вікнами, views: відкриті графіки -> Blob (png)
export async function shoot(grid, views) {
  await Promise.all([frame(), LOGO.decode()]);
  const { left, top, width, height } = grid.getBoundingClientRect(), k = Math.max(1, devicePixelRatio || 1);
  const canvas = document.createElement('canvas'); canvas.width = Math.round(width * k); canvas.height = Math.round(height * k);
  const g = canvas.getContext('2d'); g.scale(k, k); g.fillStyle = C.line; g.fillRect(0, 0, width, height);
  let mark = null;
  for (const v of views) {
    const b = v.cell.getBoundingClientRect(), x = b.left - left, y = b.top - top;
    const img = await picture(v.chart.getConvertPictureUrl(true, 'png', C.bg));
    g.save(); g.beginPath(); g.rect(x, y, b.width, b.height); g.clip();
    g.drawImage(img, x, y, b.width, b.height);
    for (const box of v.cell.querySelectorAll('.legend')) if (!box.hidden) labels(g, box, left, top);
    g.restore();
    const p = v.chart.getSize('candle_pane', 'main'), at = { x: x + 14, y: y + (p?.height ?? b.height) - 14, small: b.width < 460 };
    if (!mark || at.y > mark.y + 2 || (Math.abs(at.y - mark.y) <= 2 && at.x < mark.x)) mark = at; // одна емблема, у нижньому лівому вікні
  }
  if (mark) watermark(g, mark.x, mark.y, mark.small);
  return new Promise((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error(tr`порожній знімок`))), 'image/png'));
}
