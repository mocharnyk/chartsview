import { getJson, decimals, QUOTES, normBase, pages } from '../util.js';
import { Hub } from '../ws.js';

const SPOT = 'https://data-api.binance.vision/api/v3', PERP = 'https://fapi.binance.com/fapi/v1';
const root = m => (m === 'spot' ? SPOT : PERP);
const hub = url => new Hub({
  url,
  sub: t => ({ method: 'SUBSCRIBE', params: [t], id: 1 }),
  unsub: t => ({ method: 'UNSUBSCRIBE', params: [t], id: 2 }),
  parse: m => m.e === 'kline' && { topic: `${m.s.toLowerCase()}@kline_${m.k.i}`, bar: [m.k.t, +m.k.o, +m.k.h, +m.k.l, +m.k.c, +m.k.v] },
});
const hubs = { spot: hub('wss://data-stream.binance.vision/ws'), perp: hub('wss://fstream.binance.com/market/ws') };

export default {
  id: 'binance', name: 'Binance', markets: ['spot', 'perp'], pageSize: 1000,
  async instruments(market) {
    const d = await getJson(root(market) + '/exchangeInfo' + (market === 'spot' ? '?symbolStatus=TRADING&showPermissionSets=false' : ''));
    return d.symbols
      .filter(s => s.status === 'TRADING' && QUOTES.includes(s.quoteAsset) && (market === 'spot' || /PERPETUAL$/.test(s.contractType)))
      .map(s => ({
        raw: s.symbol, ...normBase(s.baseAsset), quote: s.quoteAsset,
        precision: decimals(s.filters.find(f => f.filterType === 'PRICE_FILTER').tickSize),
        kind: s.contractType === 'TRADIFI_PERPETUAL' ? 'tradfi' : 'crypto', listed: s.onboardDate,
      }));
  },
  async candles(a, tf, { end, limit }) {
    const d = await getJson(`${root(a.market)}/klines?symbol=${encodeURIComponent(a.raw)}&interval=${tf}&limit=${limit}${end ? `&endTime=${end}` : ''}`);
    return d.map(k => [k[0], +k[1], +k[2], +k[3], +k[4], +k[5]]);
  },
  async tickers(market, raws) {
    const q = market === 'spot' && raws?.length && raws.length <= 100 ? '?symbols=' + encodeURIComponent(JSON.stringify(raws)) : '';
    const d = await getJson(root(market) + '/ticker/24hr' + q);
    return new Map(d.map(t => [t.symbol, { price: +t.lastPrice, change: +t.priceChangePercent, volume: +t.quoteVolume, high: +t.highPrice, low: +t.lowPrice }]));
  },
  fundings: async () => new Map((await getJson(PERP + '/premiumIndex')).map(x => [x.symbol, +x.lastFundingRate])),
  async book(a) {
    const limit = a.market === 'spot' ? 5000 : 1000;
    const d = await getJson(`${root(a.market)}/depth?symbol=${encodeURIComponent(a.raw)}&limit=${limit}`);
    const f = x => x.map(([p, q]) => [+p, +q]);
    return { bids: f(d.bids), asks: f(d.asks), limit };
  },
  async derivs(a) {
    const s = encodeURIComponent(a.raw);
    const [p, o] = await Promise.all([getJson(`${PERP}/premiumIndex?symbol=${s}`), getJson(`${PERP}/openInterest?symbol=${s}`)]);
    return { funding: +p.lastFundingRate, next: p.nextFundingTime, oi: +o.openInterest * +p.markPrice };
  },
  async history(a, kind, tf) {
    const s = encodeURIComponent(a.raw);
    if (kind === 'funding') return (await getJson(`${PERP}/fundingRate?symbol=${s}&limit=1000`)).map(x => [x.fundingTime, +x.fundingRate]);
    const period = { '1m': '5m', '1w': '1d' }[tf] || tf; // біржа віддає лише останні 30 днів
    return pages(3, async end => (await getJson(`https://fapi.binance.com/futures/data/openInterestHist?symbol=${s}&period=${period}&limit=500${end ? `&endTime=${end - 1}` : ''}`)).map(x => [x.timestamp, +x.sumOpenInterest]));
  },
  stream: (a, tf, cb) => hubs[a.market].add(`${a.raw.toLowerCase()}@kline_${tf}`, cb),
};
