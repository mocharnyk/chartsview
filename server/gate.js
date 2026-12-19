// Кого пускати. Без PUBLIC_HOST термінал відповідає лише цьому комп'ютеру.
// З PUBLIC_HOST відповідає лише за цією адресою, а якщо задано ACCESS_KEY, то тим, хто хоч раз відкрив посилання https://адреса/enter/ключ
import { createHash, timingSafeEqual } from 'node:crypto';

const hash = s => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));

// -> { deny: код } | { cookie: запам'ятати пристрій і перейти на головну } | {}
export function gate({ url, headers }, { host = '', key = '' } = {}) {
  const local = !host, at = headers.host || '';
  if (local ? !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(at) : at.toLowerCase() !== host) return { deny: 403 };
  if (headers.origin && headers.origin !== (local ? 'http://' : 'https://') + at) return { deny: 403 };
  if (local || !key) return {};
  if (/^\/icon[\w-]*\.(png|svg)(\?m)?$/.test(url)) return {}; // іконки система бере без cookie
  const enter = /^\/enter\/([\w-]+)$/.exec(url)?.[1];
  if (enter && same(enter, key)) return { cookie: `key=${key}; Path=/; Max-Age=34560000; HttpOnly; Secure; SameSite=Lax` };
  const mine = /(?:^|;\s*)key=([\w-]+)/.exec(headers.cookie || '')?.[1];
  return mine && same(mine, key) ? {} : { deny: 404 };
}
