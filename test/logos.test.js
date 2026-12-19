import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coinName, kind, allowed, logoStore } from '../server/logos.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const reply = (body, status = 200) => ({ ok: status === 200, status, headers: new Map([['content-length', String(body.length ?? 0)]]), json: async () => body, arrayBuffer: async () => body });
// Підставна мережа: два списки Binance, значки OKX і кілька картинок. down: які джерела зараз не відповідають
function net(down = []) {
  const calls = [];
  const main = [
    { assetCode: 'BTC', logoUrl: 'https://bin.bnbstatic.com/a/btc.png' },
    { assetCode: 'SVG', logoUrl: 'https://bin.bnbstatic.com/a/x.svg' },
    { assetCode: 'BIG', logoUrl: 'https://bin.bnbstatic.com/a/big.png' },
    { assetCode: 'EVIL', logoUrl: 'https://evil.example/a.png' },
    { assetCode: '../x', logoUrl: 'https://bin.bnbstatic.com/a/btc.png' },
  ];
  const alpha = [
    { symbol: 'CAT', iconUrl: 'https://bin.bnbstatic.com/a/cat.png' },
    { symbol: 'TWIN', iconUrl: 'https://bin.bnbstatic.com/a/one.png' }, { symbol: 'TWIN', iconUrl: 'https://bin.bnbstatic.com/a/two.png' },
    { symbol: 'BAD', iconUrl: 'https://evil.example/b.png' },
  ];
  const get = async url => {
    calls.push(url);
    if (url.includes('get-all-asset')) return down.includes('main') ? reply({}, 500) : reply({ data: main });
    if (url.includes('alpha')) return down.includes('alpha') ? reply({}, 500) : reply({ data: alpha });
    if (url.startsWith('https://static.okx.com/')) { if (down.includes('okx')) throw new Error('мережа'); return url.endsWith('/vvv.png') ? reply(PNG) : reply(Buffer.alloc(0), 404); }
    if (/(btc|cat|one|two)\.png$/.test(url)) return reply(PNG);
    if (url.endsWith('x.svg')) return reply(SVG);
    if (url.endsWith('big.png')) return reply(Buffer.concat([PNG, Buffer.alloc(400_000)]));
    throw new Error('несподіваний запит ' + url);
  };
  return { get, calls };
}
const dir = () => mkdtempSync(join(tmpdir(), 'logos-'));

test('назва монети, тип картинки, дозволені вузли', () => {
  assert.equal(coinName('BTC'), 'BTC');
  for (const bad of ['', 'btc', '../x', 'A/B', 'A'.repeat(16), null]) assert.equal(coinName(bad), null);
  assert.equal(kind(PNG), 'png');
  assert.equal(kind(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])), 'jpeg');
  assert.equal(kind(SVG), null);
  assert.equal(allowed('https://bin.bnbstatic.com/a.png'), true);
  assert.equal(allowed('https://static.okx.com/a.png'), true);
  for (const bad of ['http://bin.bnbstatic.com/a.png', 'https://bin.bnbstatic.com.evil.example/a.png', 'https://evil.example/a.png', 'file:///etc/passwd', '']) assert.equal(allowed(bad), false);
});
test('логотип завантажується один раз і далі береться з диска', async () => {
  const d = dir(), { get, calls } = net(), logo = logoStore(d, get);
  const [a, b] = await Promise.all([logo('BTC'), logo('BTC')]);
  assert.equal(a.type, 'image/png'); assert.deepEqual(b.data, PNG);
  assert.equal(calls.length, 2); // список і одна картинка
  assert.deepEqual(readdirSync(d), ['c-BTC']);
  assert.equal((await logoStore(d, async () => { throw new Error('мережі немає'); })('BTC')).type, 'image/png');
});
test('немає в списку Binance: значок OKX, далі Binance Alpha, але лише з унікальною назвою', async () => {
  const d = dir(), { get, calls } = net(), logo = logoStore(d, get);
  assert.equal((await logo('VVV')).type, 'image/png');
  assert.equal(calls.some(u => u.includes('alpha')), false); // знайшли на OKX, до Alpha не дійшли
  assert.equal((await logo('CAT')).type, 'image/png');
  assert.deepEqual(await logo('TWIN'), { none: true });
  assert.deepEqual(readdirSync(d).sort(), ['c-CAT', 'c-VVV']);
});
test('чужий вузол, не картинка, завелика чи невідома монета: логотипа немає і на диск нічого не лягає', async () => {
  const d = dir(), { get, calls } = net(), logo = logoStore(d, get);
  for (const c of ['EVIL', 'BAD', 'SVG', 'BIG', 'NOPE', '../x', 'btc']) assert.deepEqual(await logo(c), { none: true }, c);
  assert.equal(calls.some(u => u.includes('evil.example')), false);
  assert.deepEqual(readdirSync(d), []);
  const n = calls.length; await logo('SVG'); assert.equal(calls.length, n); // удруге не питаємо
});
test('джерело недоступне: «пізніше», а не «немає»; інші джерела все одно працюють', async () => {
  assert.deepEqual(await logoStore(dir(), net(['main']).get)('BTC'), { later: true });
  assert.equal((await logoStore(dir(), net(['main']).get)('VVV')).type, 'image/png');
  assert.deepEqual(await logoStore(dir(), net(['okx']).get)('NOPE'), { later: true });
  assert.equal((await logoStore(dir(), net(['okx']).get)('CAT')).type, 'image/png');
  assert.deepEqual(await logoStore(dir(), net(['alpha']).get)('CAT'), { later: true });
});
