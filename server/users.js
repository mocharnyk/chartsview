// Профілі: у кожного свої вотчлісти, розмітка й налаштування. Пароля поки немає, профіль лише розділяє дані.
import { randomUUID } from 'node:crypto';
import { getState, setState, dropState } from './store.js';

const bad = (m, status = 400) => Object.assign(new Error(m), { status });
const DEFAULT = ['BTC', 'ETH', 'SOL', 'XAU', 'XAG', 'SPY', 'QQQ', 'NVDA', 'TSLA'].map(b => `binance:perp:${b}USDT`);
const COLORS = ['#5b8def', '#e07a4f', '#3fa77d', '#b06fd8', '#c99a1e', '#d8578a', '#3b9fb5', '#7d8794'];
const LIMIT = { profiles: 10, lists: 30, assets: 200 };

export const profiles = () => getState('', 'profiles') || [];
const save = list => setState('', 'profiles', list);
const text = (v, max) => { const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''; if (!s || s.length > max) throw bad(`Назва має бути від 1 до ${max} символів`); return s; };
export function user(id) {
  if (!profiles().some(p => p.id === id)) throw bad('Такого профілю вже немає. Оновіть сторінку', 404);
  return id;
}

export function addProfile(name) {
  const list = profiles();
  name = text(name, 24);
  if (list.length >= LIMIT.profiles) throw bad(`Профілів може бути не більше ${LIMIT.profiles}`);
  if (list.some(p => p.name.toLowerCase() === name.toLowerCase())) throw bad('Профіль із такою назвою вже є');
  const p = { id: 'p' + randomUUID().slice(0, 8), name, color: COLORS.find(c => !list.some(x => x.color === c)) || COLORS[0] };
  setState(p.id, 'lists', [{ id: 'main', name: 'Основний', items: DEFAULT }]);
  save([...list, p]);
  return p;
}
export function renameProfile(id, name) {
  name = text(name, 24);
  user(id);
  if (profiles().some(p => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) throw bad('Профіль із такою назвою вже є');
  save(profiles().map(p => (p.id === id ? { ...p, name } : p)));
}
export function removeProfile(id) {
  user(id);
  if (profiles().length < 2) throw bad('Останній профіль видалити не можна');
  save(profiles().filter(p => p.id !== id));
  dropState(id);
}

// Вотчлісти приходять зі сторінки, тому перевіряємо все й беремо лише відомі поля
export async function cleanLists(body, old, asset) {
  if (!Array.isArray(body) || !body.length || body.length > LIMIT.lists) throw bad(`Вотчлістів може бути від 1 до ${LIMIT.lists}`);
  const lists = body.map(l => {
    if (typeof l?.id !== 'string' || !/^[\w-]{1,40}$/.test(l.id) || !Array.isArray(l.items)) throw bad('Невірний вотчліст');
    return { id: l.id, name: text(l.name, 30), items: [...new Set(l.items.map(String))] };
  });
  if (new Set(lists.map(l => l.id)).size !== lists.length) throw bad('Невірний вотчліст');
  const all = new Set(lists.flatMap(l => l.items)), known = new Set(old.flatMap(l => l.items));
  if (all.size > LIMIT.assets) throw bad(`Разом у вотчлістах може бути не більше ${LIMIT.assets} активів`);
  for (const id of all) if (!known.has(id)) await asset(id);
  return lists;
}

// Watchlist flags also come from the page: asset id -> colour number
export function cleanFlags(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Невірний запит');
  return Object.fromEntries(Object.entries(body).filter(([id, n]) => id.length <= 120 && Number.isInteger(n) && n >= 1 && n <= 9).slice(0, 500));
}

// Перехід зі старої версії: там був один користувач і один вотчліст без назви
if (!profiles().length) save([{ id: 'local', name: 'Мій профіль', color: COLORS[0] }]);
for (const { id } of profiles()) {
  if (!getState(id, 'lists')) setState(id, 'lists', [{ id: 'main', name: 'Основний', items: getState(id, 'watchlist') || DEFAULT }]);
  dropState(id, 'watchlist');
}
