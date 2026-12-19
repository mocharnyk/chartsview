// Сповіщення про ціну. Стежимо за хвилинними свічками на сервері, тому термінал може бути закритий.
import { randomUUID } from 'node:crypto';
import { asset } from './catalog.js';
import { candles, getState, setState } from './store.js';
import { profiles } from './users.js';
import { cleanSub, newKeys, push } from './push.js';

const MIN = 6e4, LIMIT = { alerts: 100, log: 30, devices: 12 };
const bad = m => Object.assign(new Error(m), { status: 400 });
const get = (u, key) => getState(u, key) || [];
const title = a => (a.legs ? a.legs.map(title).join('/') : (a.mult > 1 ? a.mult : '') + a.base + a.quote + (a.market === 'perp' ? '.P' : ''));
const num = (n, p) => n.toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p }).replace(/,/g, ' ');

// Чи дійшла ціна до рівня. Тінь свічки рахуємо лише тоді, коли свічка почалася вже після створення сповіщення,
// а в парного графіка не рахуємо зовсім: його максимум і мінімум приблизні.
export function crossed(al, [t, , high, low, close], rough = false) {
  if (t + MIN <= al.at) return false;
  const wick = !rough && t >= al.at;
  return al.dir === 'up' ? (wick ? high : close) >= al.price : (wick ? low : close) <= al.price;
}

let host = { listen: () => () => {}, tell: () => {}, contact: '' };
const watching = new Map(); // актив -> відписка від живих свічок
const keys = () => { let k = getState('', 'vapid'); if (!k) setState('', 'vapid', k = newKeys()); return k; };
const view = u => ({ list: get(u, 'alerts'), log: get(u, 'alertLog'), devices: get(u, 'push').map(d => d.endpoint), key: keys().pub });

async function send(u, message) {
  const all = get(u, 'push'), done = await Promise.all(all.map(d => push(d, message, keys(), host.contact)));
  const gone = new Set(all.filter((d, i) => done[i] === 'gone').map(d => d.endpoint));
  if (gone.size) setState(u, 'push', get(u, 'push').filter(d => !gone.has(d.endpoint)));
  return done.filter(x => x === 'ok').length;
}
function check(a, bars) {
  for (const { id: u } of profiles()) {
    const list = get(u, 'alerts'), hit = list.filter(al => al.asset === a.id && bars.some(b => crossed(al, b, !!a.legs)));
    if (!hit.length) continue;
    const ids = new Set(hit.map(x => x.id)), at = Date.now();
    setState(u, 'alerts', list.filter(x => !ids.has(x.id)));
    setState(u, 'alertLog', [...hit.map(x => ({ ...x, fired: at })), ...get(u, 'alertLog')].slice(0, LIMIT.log));
    for (const al of hit) {
      const m = { title: `${title(a)} ${al.dir === 'up' ? '↑' : '↓'} ${num(al.price, a.precision)}`, body: [al.note, `Ціна ${al.dir === 'up' ? 'піднялась' : 'опустилась'} до рівня`, a.sourceName].filter(Boolean).join(' · '), asset: a.id, id: al.id };
      host.tell(u, 'alert', m);
      send(u, m);
    }
    host.tell(u, 'alerts', view(u));
  }
  sync();
}
// Розрив зв'язку чи перезапуск: переглядаємо хвилини, які пропустили
async function catchUp(id, since) {
  try {
    const a = await asset(id), n = Math.min(1000, Math.ceil((Date.now() - since) / MIN) + 2);
    check(a, (await candles(a, '1m', undefined, n)).bars);
  } catch (e) { console.warn('alerts', id, e.message); }
}
let seen = getState('', 'alertsSeen') || Date.now();
function sync() {
  const want = new Set(profiles().flatMap(p => get(p.id, 'alerts')).map(x => x.asset));
  for (const [id, stop] of watching) if (!want.has(id)) { watching.delete(id); stop(); }
  for (const id of want) {
    if (watching.has(id)) continue;
    let off = false, stop = () => {};
    watching.set(id, () => { off = true; stop(); });
    asset(id).then(a => { if (!off) stop = host.listen(a, '1m', b => { if (off) return; if (b) check(a, [b]); else catchUp(id, seen); }); },
      e => { console.warn('alerts', id, e.message); watching.delete(id); }); // наступна хвилина спробує знову
    catchUp(id, seen);
  }
}
export function startAlerts(h) {
  host = h; sync();
  setInterval(() => { sync(); seen = Date.now() - MIN; setState('', 'alertsSeen', seen); }, MIN).unref();
}

async function level(a, price) {
  price = Number(price);
  if (!(price > 0 && price < 1e12)) throw bad('Вкажіть ціну числом');
  const last = (await candles(a, '1m', undefined, 1)).bars.at(-1)?.[4];
  if (!last) throw bad('Біржа не віддала поточну ціну, спробуйте ще раз');
  price = +price.toFixed(a.precision);
  if (!price || price === +last.toFixed(a.precision)) throw bad('Ціна вже на цьому рівні');
  return { price, dir: price > last ? 'up' : 'down', at: Date.now() };
}
export const alerts = {
  view,
  async change(u, body) {
    const op = body?.op, id = String(body?.id || '');
    if (op === 'add') {
      const a = await asset(String(body.asset || '')), l = await level(a, body.price);
      if (get(u, 'alerts').length >= LIMIT.alerts) throw bad(`Сповіщень може бути не більше ${LIMIT.alerts}`);
      if (get(u, 'alerts').some(x => x.asset === a.id && x.price === l.price)) throw bad('На цій ціні сповіщення вже є');
      setState(u, 'alerts', [...get(u, 'alerts'), { id: randomUUID().slice(0, 8), asset: a.id, note: String(body.note || '').trim().slice(0, 80), ...l }]);
    } else if (op === 'move') {
      const x = get(u, 'alerts').find(y => y.id === id);
      if (!x) throw bad('Цього сповіщення вже немає');
      const l = await level(await asset(x.asset), body.price);
      setState(u, 'alerts', get(u, 'alerts').map(y => (y.id === id ? { ...y, ...l } : y)));
    } else if (op === 'remove') setState(u, 'alerts', get(u, 'alerts').filter(x => x.id !== id));
    else if (op === 'clear') setState(u, 'alertLog', []);
    else if (op === 'device') {
      const s = cleanSub(body.sub);
      if (!s) throw bad('Цей браузер не підтримується');
      for (const p of profiles()) { const all = get(p.id, 'push'), rest = all.filter(d => d.endpoint !== s.endpoint); if (rest.length < all.length) setState(p.id, 'push', rest); } // пристрій належить одному профілю
      setState(u, 'push', [...get(u, 'push'), s].slice(-LIMIT.devices));
    } else if (op === 'forget') setState(u, 'push', get(u, 'push').filter(d => d.endpoint !== body.endpoint));
    else if (op === 'test') { if (!await send(u, { title: 'ChartsView', body: 'Сповіщення працюють', id: 'test' })) throw bad('Не вдалося надіслати. Увімкніть сповіщення на пристрої ще раз'); }
    else throw bad('Невірна дія');
    sync();
    host.tell(u, 'alerts', view(u));
    return view(u);
  },
};
