import { getJson, decimals, QUOTES, normBase, pages } from '../util.js';
import { Hub } from '../ws.js';

const API = 'https://www.okx.com/api/v5';
const type = m => (m === 'spot' ? 'SPOT' : 'SWAP');
// utc: інакше OKX починає день о 16:00 UTC і денні свічки не збігаються з іншими біржами
const BAR = { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1d': '1Dutc', '1w': '1Wutc' };
const ctVal = new Map();
const get = async p => {
  const d = await getJson(API + p);
  if (d.code !== '0') throw new Error('OKX: ' + d.msg);
  return d.data;
};
// Обсяг у монетах: для ф'ючерсів поле 6 (поле 5 там у контрактах), для споту поле 5
const row = (k, market) => [+k[0], +k[1], +k[2], +k[3], +k[4], +(market === 'spot' ? k[5] : k[6])];
const arg = t => { const [channel, instId] = t.split('|'); return { channel, instId }; };
const hub = new Hub({
  url: 'wss://ws.okx.com:443/ws/v5/business',
  ping: 'ping',
  sub: t => ({ op: 'subscribe', args: [arg(t)] }),
  unsub: t => ({ op: 'unsubscribe', args: [arg(t)] }),
  parse: m => m.data && { topic: `${m.arg.channel}|${m.arg.instId}`, bar: row(m.data[0], /-SWAP$/.test(m.arg.instId) ? 'perp' : 'spot') },
});

export default {
  id: 'okx', name: 'OKX', markets: ['spot', 'perp'], pageSize: 300,
  async instruments(market) {
    const d = await get(`/public/instruments?instType=${type(market)}`);
    return d.filter(s => s.state === 'live' && (market === 'spot' || s.ctType === 'linear')).map(s => {
      const [b, quote] = s.instId.split('-');
      if (market === 'perp') ctVal.set(s.instId, +s.ctVal * (+s.ctMult || 1));
      return { raw: s.instId, ...normBase(b), quote, precision: decimals(s.tickSz), kind: market === 'perp' && +s.instCategory > 1 ? 'tradfi' : 'crypto', listed: +s.listTime || undefined }; // 1 крипта, 3 акції та індекси, 4 товари
    }).filter(s => QUOTES.includes(s.quote));
  },
  async candles(a, tf, { end, limit }) {
    const q = `?instId=${encodeURIComponent(a.raw)}&bar=${BAR[tf]}&limit=${Math.min(limit, 300)}`;
    const d = await get(end ? `/market/history-candles${q}&after=${end + 1}` : `/market/candles${q}`);
    return d.map(k => row(k, a.market)).reverse();
  },
  async tickers(market) {
    const d = await get(`/market/tickers?instType=${type(market)}`);
    return new Map(d.map(t => [t.instId, {
      price: +t.last,
      change: +t.open24h ? (t.last / t.open24h - 1) * 100 : 0,
      volume: market === 'spot' ? +t.volCcy24h : t.volCcy24h * t.last, high: +t.high24h, low: +t.low24h,
    }]));
  },
  fundings: async () => new Map((await get('/public/funding-rate?instId=ANY')).map(x => [x.instId, +x.fundingRate])),
  async book(a) {
    const limit = 5000, mul = a.market === 'spot' ? 1 : ctVal.get(a.raw) || 1;
    const [b] = await get(`/market/books-full?instId=${encodeURIComponent(a.raw)}&sz=${limit}`);
    const f = x => x.map(([p, q]) => [+p, q * mul]);
    return { bids: f(b.bids), asks: f(b.asks), limit };
  },
  async derivs(a) {
    const s = encodeURIComponent(a.raw);
    const [[f], [o]] = await Promise.all([get(`/public/funding-rate?instId=${s}`), get(`/public/open-interest?instType=SWAP&instId=${s}`)]);
    return { funding: +f.fundingRate, next: +f.fundingTime, oi: +o.oiUsd };
  },
  async history(a, kind, tf) {
    const s = encodeURIComponent(a.raw);
    if (kind === 'funding') return pages(3, async end => (await get(`/public/funding-rate-history?instId=${s}&limit=100${end ? `&after=${end}` : ''}`)).map(x => [+x.fundingTime, +x.fundingRate]).reverse());
    const period = { '1m': '5m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H' }[tf] || '1Dutc';
    // Binance і Bybit підписують значення моментом виміру, а OKX початком періоду, хоч саме значення взяте на його кінець.
    // Зводимо до моменту виміру, інакше графік відставав би на одну свічку.
    const len = { '5m': 3e5, '15m': 9e5, '30m': 18e5, '1H': 36e5, '4H': 144e5, '1Dutc': 864e5 }[period], now = Date.now();
    return (await pages(7, async end => (await get(`/rubik/stat/contracts/open-interest-history?instId=${s}&period=${period}&limit=100${end ? `&end=${end}` : ''}`)).map(x => [+x[0], +x[2]]).reverse()))
      .map(([t, v]) => [Math.min(t + len, now), v]);
  },
  stream: (a, tf, cb) => hub.add(`candle${BAR[tf]}|${a.raw}`, cb),
};
