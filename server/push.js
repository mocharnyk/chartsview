// Web Push без сторонніх бібліотек: підпис VAPID (RFC 8292) і шифрування повідомлення (RFC 8291)
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64 = x => Buffer.from(x).toString('base64url'), raw = s => Buffer.from(s, 'base64url');
// Надсилаємо лише службам браузерів: адреса підписки приходить зі сторінки
const HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.services\.mozilla\.com)$/;

export function cleanSub(s) {
  let u;
  try { u = new URL(s?.endpoint); } catch { return null; }
  const { p256dh, auth } = s.keys || {};
  if (u.protocol !== 'https:' || u.port || !HOSTS.test(u.hostname) || typeof p256dh !== 'string' || typeof auth !== 'string' || raw(p256dh).length !== 65 || raw(auth).length !== 16) return null;
  return { endpoint: u.href, keys: { p256dh, auth } };
}
export function newKeys() {
  const e = createECDH('prime256v1'); e.generateKeys();
  return { pub: b64(e.getPublicKey()), priv: b64(e.getPrivateKey()) };
}
export function encrypt(text, { p256dh, auth }, { priv, salt = randomBytes(16) } = {}) {
  const e = createECDH('prime256v1');
  if (priv) e.setPrivateKey(raw(priv)); else e.generateKeys();
  const ua = raw(p256dh), mine = e.getPublicKey(), kdf = (key, s, info, n) => Buffer.from(hkdfSync('sha256', key, s, info, n));
  const ikm = kdf(e.computeSecret(ua), raw(auth), Buffer.concat([Buffer.from('WebPush: info\0'), ua, mine]), 32);
  const c = createCipheriv('aes-128-gcm', kdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), kdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  return Buffer.concat([salt, Buffer.from([0, 0, 16, 0, mine.length]), mine, body]);
}
export function token(endpoint, keys, contact, now = Date.now()) {
  const pub = raw(keys.pub), key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: keys.priv, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
  const head = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub: contact }].map(x => b64(JSON.stringify(x))).join('.');
  return head + '.' + b64(sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }));
}
// -> 'ok' | 'gone' (пристрій відписався) | 'fail'
export async function push(sub, message, keys, contact) {
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000), body: encrypt(JSON.stringify(message), sub.keys),
      headers: { ttl: '86400', urgency: 'high', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', authorization: `vapid t=${token(sub.endpoint, keys, contact)}, k=${keys.pub}` } });
    if (r.ok) return 'ok';
    console.warn('push', new URL(sub.endpoint).hostname, r.status, (await r.text()).slice(0, 120));
    return r.status === 404 || r.status === 410 ? 'gone' : 'fail';
  } catch (e) { console.warn('push', e.message); return 'fail'; }
}
