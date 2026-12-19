import test from 'node:test';
import assert from 'node:assert/strict';
import { gate } from '../server/gate.js';
const req = (url, headers) => ({ url, headers }), site = { host: 'a.example', key: 'Secret-1' };

test('на своєму комп\'ютері: лише localhost і лише своя сторінка', () => {
  assert.deepEqual(gate(req('/', { host: 'localhost:8787' })), {});
  assert.equal(gate(req('/', { host: 'evil.example' })).deny, 403);
  assert.equal(gate(req('/', { host: 'localhost:8787', origin: 'http://evil.example' })).deny, 403);
});
test('за доменом: чужий не бачить нічого, посилання запам\'ятовує пристрій', () => {
  assert.equal(gate(req('/', { host: 'a.example' }), site).deny, 404);
  assert.deepEqual(gate(req('/icon-192.png', { host: 'a.example' }), site), {});
  assert.equal(gate(req('/', { host: 'localhost:8787' }), site).deny, 403);
  assert.equal(gate(req('/enter/secret-1', { host: 'a.example' }), site).deny, 404);
  assert.match(gate(req('/enter/Secret-1', { host: 'a.example' }), site).cookie, /^key=Secret-1;.*HttpOnly; Secure/);
  assert.deepEqual(gate(req('/api/state', { host: 'a.example', cookie: 'x=1; key=Secret-1', origin: 'https://a.example' }), site), {});
  assert.equal(gate(req('/', { host: 'a.example', cookie: 'key=Secret-2' }), site).deny, 404);
  assert.equal(gate(req('/', { host: 'a.example', cookie: 'key=Secret-1', origin: 'https://evil.example' }), site).deny, 403);
});
test('без ключа сайт відкритий усім, але лише за своєю адресою', () => {
  assert.deepEqual(gate(req('/', { host: 'a.example' }), { host: 'a.example' }), {});
});
