import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'alerts-'));
const { crossed, roundStep, roundHit } = await import('../server/alerts.js');
const { cleanSub, encrypt, newKeys, token } = await import('../server/push.js');
const M = 6e4, up = { dir: 'up', price: 100, at: 10 * M + 5 };

test('тінь до створення сповіщення не рахується, після створення рахується', () => {
  assert.equal(crossed(up, [9 * M, 90, 120, 80, 110]), false);
  assert.equal(crossed(up, [10 * M, 90, 120, 80, 95]), false);
  assert.equal(crossed(up, [10 * M, 90, 120, 80, 100]), true);
  assert.equal(crossed(up, [11 * M, 90, 100, 80, 95]), true);
  assert.equal(crossed({ ...up, dir: 'down' }, [11 * M, 110, 120, 99, 115]), true);
  assert.equal(crossed({ ...up, dir: 'down' }, [11 * M, 110, 120, 101, 115]), false);
});
test('у парного графіка береться лише закриття', () => {
  assert.equal(crossed(up, [11 * M, 90, 120, 80, 95], true), false);
  assert.equal(crossed(up, [11 * M, 90, 120, 80, 101], true), true);
});
test('шифрування: приклад з RFC 8291', () => {
  const out = encrypt('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    { priv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url') });
  assert.equal(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('пристрій розшифровує повідомлення, підпис сходиться', () => {
  const ua = createECDH('prime256v1'); ua.generateKeys();
  const auth = randomBytes(16), msg = encrypt('Ціна ↑', { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') });
  const salt = msg.subarray(0, 16), as = msg.subarray(21, 86), body = msg.subarray(86), kdf = (k, s, i, n) => Buffer.from(hkdfSync('sha256', k, s, i, n));
  const ikm = kdf(ua.computeSecret(as), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), as]), 32);
  const d = createDecipheriv('aes-128-gcm', kdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), kdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(body.subarray(-16));
  assert.equal(Buffer.concat([d.update(body.subarray(0, -16)), d.final()]).toString(), 'Ціна ↑\x02');
  const k = newKeys(), pub = Buffer.from(k.pub, 'base64url'), t = token('https://web.push.apple.com/x', k, 'https://a.example'), [h, p, s] = t.split('.');
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(h + '.' + p), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://web.push.apple.com');
});
test('підписка: лише служби браузерів', () => {
  const keys = { p256dh: newKeys().pub, auth: randomBytes(16).toString('base64url') };
  assert.ok(cleanSub({ endpoint: 'https://web.push.apple.com/abc', keys }));
  assert.ok(cleanSub({ endpoint: 'https://wns2-par02p.notify.windows.com/w/?token=1', keys }));
  for (const endpoint of ['http://web.push.apple.com/a', 'https://127.0.0.1/a', 'https://evil.example/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.example/', 'щось']) assert.equal(cleanSub({ endpoint, keys }), null);
  assert.equal(cleanSub({ endpoint: 'https://fcm.googleapis.com/x', keys: {} }), null);
});

test('round levels: the step is a round number of at least 2% of the price, 5% for big levels', () => {
  assert.deepEqual([47000, 1557, 60, 0.79, 3662, 0.0000123].map(p => roundStep(p)), [1000, 50, 2, 0.02, 100, 0.0000005]);
  assert.deepEqual([47000, 1557, 60].map(p => roundStep(p, true)), [5000, 100, 5]);
});
test('round levels: a level fires once, the next alert needs a full step', () => {
  assert.equal(roundHit(46950, 47010), 47000); // the first level above the price where watching began
  assert.equal(roundHit(47000, 47400), null); // hovering around the level stays silent
  assert.equal(roundHit(47000, 46600), null);
  assert.equal(roundHit(47000, 45990), 46000);
  assert.equal(roundHit(47000, 49200), 49000); // several levels in one move: the farthest one
  assert.equal(roundHit(1557, 1601), 1600);
  assert.equal(roundHit(1600, 1549.9), 1550);
  assert.equal(roundHit(0.79, 0.8004), 0.8);
  assert.equal(roundHit(47000, 47000), null);
});
