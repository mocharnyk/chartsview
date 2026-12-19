// Отримує сповіщення про ціну, навіть коли термінал закритий. Сторінку не кешує.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const m = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(m.title || 'ChartsView', { body: m.body || '', icon: '/icon-m-192.png', tag: m.id, data: { asset: m.asset } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const asset = e.notification.data?.asset;
  e.waitUntil((async () => {
    const w = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (!w) return self.clients.openWindow('/' + (asset ? '#' + encodeURIComponent(asset) : ''));
    await w.focus().catch(() => {});
    if (asset) w.postMessage({ open: asset });
  })());
});
