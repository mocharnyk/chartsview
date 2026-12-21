# ChartsView

A self-hosted charting terminal for crypto, metals, indices and stocks, with data from Binance, Bybit and OKX. Spot and perpetual futures, several charts on one screen, drawing tools, indicators, price alerts and history replay. The interface is available in English and Ukrainian.

Requires Node.js 24 or newer. The only dependency is [klinecharts](https://github.com/klinecharts/KLineChart).

## Quick start

Double-click `start.cmd` on Windows, or run:

```
npm install
npm start
```

Then open http://localhost:8787

Without any settings the terminal answers only to this computer.

## Features

- **Symbols** are named as in TradingView: `BTCUSDT` is spot, `BTCUSDT.P` is a perpetual future. Search works the same way.
- **Pair charts**: type two assets separated by `/` in the search, for example `BTCUSDT/ETHUSDT` or `eth/btc`. The price of the first is divided by the price of the second. A pair has no volume, funding or open interest, so those indicators are not shown on it. If a pair is in a watchlist, the server keeps the history of both assets.
- **Watchlists and profiles**: several named watchlists per profile. Each profile has its own watchlists, drawings and settings; candles on the server are shared. Profiles separate data but do not protect it.
- **Flags**: mark watchlist rows with one of seven colours. Click the flag at the left of a row or right-click the row; on a phone use “More” → “Flag” on the chart. A flag belongs to the asset, so it shows in every list of the profile.
- **Market screener**: all perpetual futures of the three exchanges in the right panel (`Alt+Q`): change over 5 minutes, 15 minutes, 1 hour or 24 hours, volume, funding, and contracts listed in the last 30 days. Filter by exchange and volume, click a row or use the arrow keys to look through the charts. A coin traded on several exchanges is shown once, with its most traded contract.
- **Layouts**: one, two or four charts, with optional sync of crosshair, scroll and zoom, timeframe and asset. Chart type: candles, hollow candles, bars or line.
- **Drawing tools**: trend lines, rays, levels, channels, pitchfork, Fibonacci retracement and extension, shapes, brush, text, price labels and marks, Elliott waves, long and short positions with risk, ruler, range volume profile, anchored VWAP.
- **Drawing settings**: double-click a drawing, pick “Settings…” in its right-click menu or press the gear in the strip. Colour, width, dash, label, extension, fill and exact point prices. Fibonacci also has levels (including custom values), one colour for all levels, prices next to levels and “Flip”. Changes are visible at once; “Done” saves them as a single undo step.
- **Indicators**: MA, EMA, Bollinger Bands, VWAP, volume, RSI, MACD, funding and open interest, plus daily, weekly and monthly levels, sessions and a volume profile of the visible range. An indicator can be hidden, configured or removed right on the chart.
- **Price alerts**: the server watches one-minute candles, so the terminal can be closed. Alerts are delivered with Web Push.
- **Round-level alerts**: the server alerts you by itself whenever a chosen coin passes a round price, such as BTC 47 000 or ETH 1 600. BTC and ETH are watched by default; other coins are added or removed in the alerts window. The step is a round number of about 2% of the price, or about 5% for big levels only. A level fires once; the next alert needs a full step, so a price hovering around a level stays silent. A sharp move of many coins arrives as one message.
- **Replay**: step through history candle by candle.
- **Snapshots**: copy, share or download an image of the charts with a watermark.
- **Themes**: Graphite, Light graphite, Ocean and Day.
- **Coin logos**: the server downloads them itself and serves them from its own disk, so the browser only talks to your server.
- **Phone layout**: a watchlist and a clean chart with drawers.

## Keys

`1`–`8` timeframes, any letter opens the search, `Alt+1`…`Alt+4` layout, `Alt+L` hide levels, `Alt+G` go to date, `Alt+O` chart objects, `Alt+Q` market screener, `Alt+Enter` full screen, `Alt` plus a letter picks a tool (the letter is shown in the button tooltip), `Shift` + click on the chart starts a ruler measurement, `Ctrl+C` / `Ctrl+V` copy a drawing to the cursor, dragging with `Ctrl` leaves a copy, the up and down arrows browse the watchlist.

## Your own server

1. Copy the project and run `npm install`.
2. Start `node server/index.js` with the variables `PORT` (for example 8787), `PUBLIC_HOST` (your domain) and `ACCESS_KEY` (a long random string). The terminal listens on `127.0.0.1` only.
3. Put any web server with HTTPS in front of it that passes requests to that port. For Caddy this is enough:

```
charts.example.com {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}
```

4. Open `https://your-domain/enter/your-key` once on each of your devices.

A device that has opened `https://domain/enter/key` once then simply uses the domain; everyone else gets “Not found”. Without `ACCESS_KEY` the site is open to everyone (`server/gate.js`).

`DATA_DIR` sets where the database lives, which is handy together with `PORT` for running a test copy on a separate database.

`data/terminal.db` holds all history, profiles, watchlists and drawings. For a backup, stop the terminal and copy the `data` folder.

## Apps

- **Chrome or Edge**: install it from the address bar. The description is in `public/app.webmanifest`.
- **iPhone**: add it to the Home Screen from Safari. Alerts arrive only when ChartsView is opened from that icon.
- **Windows**: `windows/ChartsView.cs` shows the terminal through WebView2, lives in the system tray and shows alerts. Before building, create `windows/site.txt` with the address of your terminal on the first line, for example `https://charts.example.com`. Build with `powershell -ExecutionPolicy Bypass -File windows/build.ps1`.

## Language

English or Ukrainian, switched in the “View” menu. The choice is stored on the device; a new device starts in the language of its browser.

Interface strings in the code are Ukrainian and marked with `` tr`…` `` (`public/i18n.js`); their English counterparts live in `public/en.js`. The test `test/i18n.test.js` fails when a new string has no translation. Notification texts sent by the server and the window of the Windows app are Ukrainian only for now.

## How it is built

- `server/sources/`: one module per exchange. A new source (Hyperliquid, a DEX) is added as another such module plus a line in `server/catalog.js`.
- `server/store.js`: candles are kept only for assets that are in watchlists. One-minute candles for 90 days, hourly and daily for all time. After an asset leaves the watchlists its candles stay for 7 more days.
- `server/pair.js`: pair charts. Candles of two assets are divided; weekly candles are built from daily ones, as in TradingView.
- `server/day.js`: price change since the close of the previous UTC day, as in TradingView. The low, high and volume in the header are the exchange's 24-hour figures.
- `server/users.js`: profiles.
- `server/profile.js`: volume profile from candles of a smaller timeframe.
- `server/alerts.js`, `server/push.js`, `public/alerts.js`, `public/sw.js`: price alerts. After a restart the server looks through the minutes it missed. Web Push keys are stored in the database (`vapid`).
- `server/market.js`, `public/scan.js`: the market screener. Exchanges report only the 24-hour change, so the server samples all prices once a minute and keeps the last hour in memory; the samples are saved over a restart.
- `server/logos.js`: coin logos. The server looks for a logo in the Binance asset list, then among OKX icons, then in the Binance Alpha list (only coins with a unique name), downloads the image and keeps it in `data/logos`. Only PNG, JPEG and WebP from the hosts of these exchanges are accepted. Bybit does not let automated requests reach its lists, so it is not among the sources. Stocks, metals and indices, and coins without a logo, get a circle with letters.
- `server/gate.js`: the entry key and the domain check.
- `public/app.js`: the page. `view.js`: one chart. `levels.js`: maths for auto levels, sessions, funding and positions. `indicators.js` and `drawings.js`: indicators and drawing. `legend.js`: labels on the chart with indicator buttons.
- `public/strip.js`: the drawing strip next to the timeframes. It shows the tool in hand or the selected drawing with its properties. Colour, width, fill, Fibonacci levels and the number of profile rows are remembered per tool (`prefs.styles`).
- `public/settings.js`: the drawing settings dialog. `public/objects.js`: the list of drawings on the active chart.
- `public/ranges.js`: timeframes and periods of the bottom bar. `public/scale.js`: time labels and the logarithmic scale.
- `public/phone.js`: the phone layout.
- `public/shot.js`: snapshots. `public/replay.js`: replay. `public/order.js`: watchlist order.
- `public/style.css`: the look. Themes are described at the very top of the file; a new theme is one more such block plus a line in `public/theme.js`. Icons and coin circles: `public/icons.js`.

Fast start: the page gets profiles, lists, settings and assets in a single `/api/boot` request, asks for the candles of the open charts right away, and the browser downloads all modules together (`modulepreload`, added by the server). Files have an ETag, so unchanged ones come back as 304. `/api/stats` does not count candles: on a large database that used to stall the server for seconds.

Drawings and watchlists appear at once in every open window of the same profile. Layout, timeframes and indicators are saved from the window where they were changed last.

## Tests

```
npm test
```

## License

MIT, see `LICENSE`. The klinecharts library and the WebView2 files in `windows/lib` have their own licenses.
