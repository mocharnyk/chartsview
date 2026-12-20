import { tr, LOCALE } from './i18n.js';
// Сповіщення про ціну на сторінці: лінії на графіку, дзвіночок біля перехрестя, вікно зі списком і дозвіл для пристрою
import { ICON } from './icons.js';
import { C } from './theme.js';

const $ = id => document.getElementById(id);
export function registerAlert(kc) {
  const flat = { backgroundColor: 'transparent', paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 };
  kc.registerOverlay({
    name: 't_alert', totalStep: 2, needDefaultPointFigure: false, needDefaultXAxisFigure: false, needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay: o, coordinates: [a], bounding }) => (a ? [
      { type: 'line', attrs: { coordinates: [{ x: 0, y: a.y }, { x: bounding.width, y: a.y }] }, styles: { color: C.gold, size: 1, style: 'dashed', dashedValue: [2, 4] } },
      { type: 'text', ignoreEvent: true, attrs: { x: bounding.width - 6, y: a.y - 2, text: o.extendData.text, align: 'right', baseline: 'bottom' }, styles: { ...flat, color: C.gold, size: C.size - 1, family: C.family } }] : []),
    createYAxisFigures: ({ overlay: o, coordinates: [a] }) => (a ? [{ type: 'text', attrs: { x: 0, y: a.y, text: o.extendData.label(o.points[0].value), align: 'left', baseline: 'middle' },
      styles: { color: '#17181a', size: C.size - 1, family: C.family, backgroundColor: C.gold, borderRadius: 4, paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2 } }] : []),
  });
}

// t: { api, h, notice, num, name, assets, know, open(id), active, list, mark, busy() }
export function alertsUi(t) {
  const { h, num, name } = t;
  let data = { list: [], log: [], devices: [], key: '', rounds: { ids: [], big: false } }, mine = null; // mine: адреса підписки цього пристрою
  const can = isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !window.chrome?.webview;
  const enabled = () => can && Notification.permission === 'granted' && !!mine && data.devices.includes(mine);
  const change = body => t.api('alerts', body).then(set);
  const tryTo = fn => fn().catch(e => { t.notice(e.message); });

  async function set(next) {
    data = next;
    await t.know([...[...data.list, ...data.log].map(x => x.asset), ...(data.rounds?.ids || [])]);
    for (const v of t.list()) v.setAlerts(data.list);
    $('bellBtn').classList.toggle('some', data.list.length > 0); $('bellBtn').lastChild.textContent = data.list.length || '';
    if ($('alertDlg').open) paint();
  }
  const load = () => t.api('alerts').then(set);
  async function add(a, price, note = '') {
    const p = +Number(price).toFixed(a.precision);
    await change({ op: 'add', asset: a.id, price: p, note });
    t.notice(tr`Сповіщу, коли ${name(a)} дійде до ${num(p, a.precision)}`);
    if (can && !enabled() && !localStorage.pushAsked) { localStorage.pushAsked = 1; if (!$('alertDlg').open) open(); } // один раз нагадуємо про дозвіл
  }

  // ---- дозвіл для цього пристрою ----
  async function enable() {
    if (await Notification.requestPermission() !== 'granted') throw new Error(tr`Сповіщення заборонено в налаштуваннях браузера чи системи. Дозвольте їх там і спробуйте ще раз`);
    await navigator.serviceWorker.register('/sw.js');
    const reg = await navigator.serviceWorker.ready, key = Uint8Array.from(atob(data.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    if (sub && !data.devices.includes(sub.endpoint)) { await sub.unsubscribe(); sub = null; } // підписка могла лишитись від іншого ключа
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    mine = sub.endpoint;
    await change({ op: 'device', sub: sub.toJSON() });
    await change({ op: 'test' });
  }
  async function disable() {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (mine) await change({ op: 'forget', endpoint: mine });
    await sub?.unsubscribe(); mine = null;
  }
  async function start() {
    if (can && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker.register('/sw.js').catch(() => null);
      mine = (await reg?.pushManager.getSubscription())?.endpoint || null;
    }
    await load();
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data?.open) t.open(e.data.open); });
  const shell = window.chrome?.webview; // окремий застосунок для Windows: сам показує сповіщення системи
  shell?.addEventListener('message', e => { if (e.data?.open) t.open(e.data.open); if (e.data?.beep) beep(); });

  // ---- вікно ----
  const action = (text, fn, className = '') => { const b = h('button', { textContent: text, className }); b.onclick = async () => { b.disabled = true; await tryTo(fn); b.disabled = false; if ($('alertDlg').open) paint(); }; return b; };
  function row(x, fired) {
    const a = t.assets.get(x.asset);
    if (!a) return null;
    const when = fired && new Date(x.fired).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const b = h('button', { className: 'pick', onclick: () => { $('alertDlg').close(); t.open(a.id); } }, t.mark(a),
      h('span', {}, h('b', { textContent: name(a) }), h('small', { textContent: [when, x.round ? tr`Круглий рівень` : x.note].filter(Boolean).join(' · ') || a.sourceName })),
      h('span', { className: x.dir === 'up' ? 'up' : 'down', textContent: (x.dir === 'up' ? '↑ ' : '↓ ') + num(x.price, a.precision) }));
    if (fired) return h('div', { className: 'line' }, b);
    const del = h('button', { className: 'mini', ariaLabel: tr`Прибрати сповіщення`, onclick: () => tryTo(() => change({ op: 'remove', id: x.id })) }); del.innerHTML = ICON.trash;
    return h('div', { className: 'line' }, b, del);
  }
  function device() {
    if (shell) return h('p', { textContent: tr`На цей комп’ютер сповіщення приходять, поки ChartsView запущений. Хрестик вікна його не вимикає, а ховає до годинника.` });
    if (!can) return h('p', { textContent: /iPhone|iPad/.test(navigator.userAgent) ? tr`Щоб сповіщення приходили на iPhone, відкрийте ChartsView з іконки на головному екрані.` : tr`Цей браузер не вміє отримувати сповіщення закритим. Поки термінал відкритий, їх видно й чути тут.` });
    return enabled() ? h('div', { className: 'dev' }, h('span', { textContent: tr`На цей пристрій сповіщення приходять` }), action(tr`Перевірити`, () => change({ op: 'test' })), action(tr`Вимкнути`, disable))
      : h('div', { className: 'dev' }, h('span', { textContent: tr`На цей пристрій сповіщення ще не приходять` }), action(tr`Увімкнути`, enable, 'primary'));
  }
  // Round levels: the server alerts by itself for the chosen coins, BTC and ETH unless changed
  function rounds() {
    const r = data.rounds, cur = t.active()?.asset, coin = a => (a.mult > 1 ? a.mult : '') + a.base, mine = r.ids.map(id => t.assets.get(id)).filter(Boolean);
    const save = (ids, big = r.big) => tryTo(() => change({ op: 'rounds', ids, big }));
    const chips = mine.map(a => { const del = h('button', { className: 'mini', ariaLabel: tr`Прибрати ${name(a)}`, onclick: () => save(r.ids.filter(x => x !== a.id)) }); del.innerHTML = ICON.cross; return h('span', { className: 'chip' }, t.mark(a), name(a), del); });
    const add = cur && !cur.legs && !mine.some(a => coin(a) === coin(cur)) ? h('button', { className: 'chip', textContent: '+ ' + name(cur), ariaLabel: tr`Додати ${name(cur)}`, onclick: () => save([...r.ids, cur.id]) }) : null;
    const size = h('select', { onchange: () => save(r.ids, size.value === 'big'), disabled: !mine.length }, h('option', { value: '', textContent: tr`Усі, крок ≈2%` }), h('option', { value: 'big', textContent: tr`Великі, крок ≈5%`, selected: r.big }));
    return [h('h3', { textContent: tr`Круглі рівні` }), h('p', { textContent: tr`Сервер сам сповістить, коли монета пройде круглу ціну, наприклад BTC 47000 чи ETH 1600. Щоб додати іншу монету, відкрийте її графік.` }),
      h('div', { className: 'coins' }, ...chips, add), h('label', { className: 'rounds' }, tr`Рівні`, size)];
  }
  let price, note, forId = '';
  function paint() {
    const v = t.active(), a = v?.asset, d = $('alertDlg');
    if (a && forId !== a.id) {
      forId = a.id;
      price = h('input', { inputMode: 'decimal', autocomplete: 'off', value: v.price == null || v.replay ? '' : v.price.toFixed(a.precision) });
      note = h('input', { maxLength: 80, autocomplete: 'off', placeholder: tr`необов’язково` });
      for (const i of [price, note]) i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); d.querySelector('.put').click(); } };
    }
    const here = data.list.filter(x => x.asset === a?.id), rest = data.list.filter(x => x.asset !== a?.id);
    const close = h('button', { className: 'mini', ariaLabel: tr`Закрити`, onclick: () => d.close() }); close.innerHTML = ICON.cross;
    d.replaceChildren(h('h2', {}, tr`Сповіщення`, close), device(),
      ...(a ? [h('div', { className: 'new' }, h('label', {}, tr`Ціна ${name(a)}`, price), h('label', {}, tr`Нотатка`, note),
        action(tr`Поставити`, async () => { await add(a, price.value.replace(/\s/g, '').replace(',', '.'), note.value); note.value = ''; }, 'primary put'))] : []),
      ...(data.list.length ? [h('h3', { textContent: tr`Чекають` }), ...[...here, ...rest].map(x => row(x)).filter(Boolean)]
        : [h('p', { textContent: tr`Сповіщень ще немає. Найшвидше так: наведіть курсор на потрібну ціну (на телефоні затримайте палець) і натисніть дзвіночок праворуч.` })]),
      ...rounds(),
      ...(data.log.length ? [h('h3', {}, tr`Спрацювали`, h('button', { className: 'link', textContent: tr`Очистити`, onclick: () => tryTo(() => change({ op: 'clear' })) })), ...data.log.map(x => row(x, true)).filter(Boolean)] : []));
  }
  function open() { forId = ''; paint(); $('alertDlg').showModal(); document.activeElement?.blur(); }

  // ---- спрацювало, поки термінал відкритий ----
  let audio;
  addEventListener('pointerdown', () => { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume().catch(() => {}); }, { capture: true, passive: true });
  function beep() {
    if (audio?.state !== 'running') return;
    for (const [f, at] of [[880, 0], [1175, .16]]) {
      const o = audio.createOscillator(), g = audio.createGain(), s = audio.currentTime + at;
      o.frequency.value = f; g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.2, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + .3);
      o.connect(g).connect(audio.destination); o.start(s); o.stop(s + .32);
    }
  }
  function fired(m) { t.notice(`${m.title}. ${m.body}`, 20000); if (shell) shell.postMessage({ alert: m }); else beep(); }

  // ---- дзвіночок біля перехрестя: одне натискання ставить сповіщення на цій ціні ----
  const bell = h('button', { className: 'bell', hidden: true, ariaLabel: tr`Сповістити на цій ціні` }); bell.innerHTML = ICON.bell;
  let spot = null;
  bell.onclick = () => { const s = spot; bell.hidden = true; if (s) tryTo(() => add(s.a, s.price)); };
  bell.onmouseleave = () => { bell.hidden = true; };
  function cross(v, c) {
    if (!c || c.paneId !== 'candle_pane' || !v.asset || v.replay || t.busy()) { if (!bell.matches(':hover') || t.busy()) bell.hidden = true; return; }
    const at = v.chart.convertFromPixel([{ y: c.y }], { paneId: 'candle_pane' })[0]?.value, size = v.chart.getSize('candle_pane', 'main');
    if (!(at > 0) || !size) return;
    spot = { a: v.asset, price: at };
    if (bell.parentNode !== v.cell) v.cell.append(bell);
    bell.style.left = size.width - 4 + 'px'; bell.style.top = Math.max(16, Math.min(size.height - 16, c.y)) + 'px'; bell.hidden = false;
  }

  $('bellBtn').innerHTML = ICON.bell; $('bellBtn').append(h('span', { className: 'cnt' })); $('bellBtn').onclick = open;
  return { start, load, set, add: (a, p) => tryTo(() => add(a, p)), move: (id, p) => tryTo(() => change({ op: 'move', id, price: p })).then(load), open, fired, cross, hide: () => { bell.hidden = true; }, show: v => v.setAlerts(data.list) };
}
