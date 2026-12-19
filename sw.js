const CACHE_NAME = 'whatt-chatt-v2';
const ASSETS_TO_CACHE = ['./', './index.html', './manifest.json', './logo.jpg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;
  if (url.includes('firebaseio.com') || url.includes('googleapis.com') || url.includes('firebasestorage.app') || url.includes('gstatic.com') || url.includes('openrelay.metered.ca')) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'whatt-chatt-sync') event.waitUntil(Promise.resolve());
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'whatt-chatt-refresh') {
    event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(['./manifest.json', './logo.jpg']).catch(() => {})));
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { notification: { title: 'whatt chatt', body: event.data ? event.data.text() : 'رسالة جديدة' } }; }
  const notif = payload.notification || {};
  const data = payload.data || {};
  event.waitUntil(
    self.registration.showNotification(notif.title || data.title || 'whatt chatt', {
      body: notif.body || data.body || 'لديك رسالة جديدة',
      icon: notif.icon || './logo.jpg',
      badge: './logo.jpg',
      dir: 'rtl',
      lang: 'ar',
      tag: data.chatId || 'whatt-chatt-msg',
      renotify: true,
      data: { url: data.url || './' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) { client.navigate(targetUrl).catch(() => {}); return client.focus(); }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
