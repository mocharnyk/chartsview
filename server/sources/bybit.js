import { getJson, decimals, QUOTES, normBase, pages } from '../util.js';
import { Hub } from '../ws.js';

const API = 'https://api.bybit.com/v5/market';
const cat = m => (m === 'spot' ? 'spot' : 'linear');
const IV = { '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '4h': '240', '1d': 'D', '1w': 'W' };
const get = async p => {
  const d = await getJson(API + p);
  if (d.retCode !== 0) throw new Error('Bybit: ' + d.retMsg);
  return d.result;
};
const hub = m => new Hub({
  url: 'wss://stream.bybit.com/v5/public/' + cat(m),
  ping: { op: 'ping' },
  sub: t => ({ op: 'subscribe', args: [t] }),
  unsub: t => ({ op: 'unsubscribe', args: [t] }),
  parse: m => {
    if (!m.topic) return;
    const k = m.data.at(-1);
    return { topic: m.topic, bar: [k.start, +k.open, +k.high, +k.low, +k.close, +k.volume] };
  },
});
const hubs = { spot: hub('spot'), perp: hub('perp') };

export default {
  id: 'bybit', name: 'Bybit', markets: ['spot', 'perp'], pageSize: 1000,
  async instruments(market) {
    const all = [];
    let cursor = '';
    do {
      const r = await get(`/instruments-info?category=${cat(market)}&limit=1000&cursor=${encodeURIComponent(cursor)}`);
      all.push(...r.list);
      cursor = r.nextPageCursor || '';
    } while (cursor && market === 'perp');
    return all
      .filter(s => s.status === 'Trading' && QUOTES.includes(s.quoteCoin) && (market === 'spot' || s.contractType === 'LinearPerpetual'))
      .map(s => ({ raw: s.symbol, ...normBase(s.baseCoin), quote: s.quoteCoin, precision: decimals(s.priceFilter.tickSize), kind: 'crypto', listed: +s.launchTime || undefined }));
  },
  async candles(a, tf, { end, limit }) {
    const r = await get(`/kline?category=${cat(a.market)}&symbol=${encodeURIComponent(a.raw)}&interval=${IV[tf]}&limit=${limit}${end ? `&end=${end}` : ''}`);
    return r.list.map(k => [+k[0], +k[1], +k[2], +k[3], +k[4], +k[5]]).reverse();
  },
  async tickers(market) {
    const r = await get(`/tickers?category=${cat(market)}`);
    return new Map(r.list.map(t => [t.symbol, { price: +t.lastPrice, change: +t.price24hPcnt * 100, volume: +t.turnover24h, high: +t.highPrice24h, low: +t.lowPrice24h, ...(t.fundingRate ? { funding: +t.fundingRate } : {}) }]));
  },
  async book(a) {
    const limit = a.market === 'spot' ? 200 : 500;
    const r = await get(`/orderbook?category=${cat(a.market)}&symbol=${encodeURIComponent(a.raw)}&limit=${limit}`);
    const f = x => x.map(([p, q]) => [+p, +q]);
    return { bids: f(r.b), asks: f(r.a), limit };
  },
  async derivs(a) {
    const t = (await get(`/tickers?category=linear&symbol=${encodeURIComponent(a.raw)}`)).list[0];
    // openInterest у Bybit рахує обидві сторони, інші біржі одну
    return { funding: +t.fundingRate, next: +t.nextFundingTime, oi: +(t.singleOpenInterestValue || t.openInterestValue) };
  },
  async history(a, kind, tf) {
    const q = `category=linear&symbol=${encodeURIComponent(a.raw)}&limit=200`;
    if (kind === 'funding') return pages(3, async end => (await get(`/funding/history?${q}${end ? `&endTime=${end - 1}` : ''}`)).list.map(x => [+x.fundingRateTimestamp, +x.fundingRate]).reverse());
    const period = { '1m': '5min', '5m': '5min', '15m': '15min', '30m': '30min', '1w': '1d' }[tf] || tf;
    return pages(5, async end => (await get(`/open-interest?${q}&intervalTime=${period}${end ? `&endTime=${end - 1}` : ''}`)).list.map(x => [+x.timestamp, +(x.singleOpenInterest || x.openInterest / 2)]).reverse());
  },
  stream: (a, tf, cb) => hubs[a.market].add(`kline.${IV[tf]}.${a.raw}`, cb),
};
