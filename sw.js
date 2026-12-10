// Service worker de pmq: fa que la web es pugui instal·lar com a app i rep les notificacions push
// (supabase/functions/push). No desa res a la memòria cau: la web sempre es carrega de la xarxa.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
// Un gestor de fetch buit: alguns navegadors el demanen per oferir "Instal·lar l'app".
self.addEventListener('fetch', () => {});

// Safari (iOS i Mac) retira el permís si una push no mostra cap notificació: allà sempre se'n mostra.
const apple = /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'pmq', body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    // Amb l'app oberta i a la vista, ja surt l'avís de dins de la web (amb so): no cal repetir-lo.
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!apple && !d.test && wins.some((w) => w.visibilityState === 'visible' && w.focused)) return;
    await self.registration.showNotification(d.title || 'pmq', {
      body: d.body || '',
      tag: d.tag || undefined,
      renotify: !!d.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: d.url || '/clients/' },
    });
  })());
});

// En tocar la notificació: obre (o porta al davant) l'app a la pàgina que toca.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/clients/', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((x) => new URL(x.url).origin === self.location.origin);
    if (w) {
      await w.focus();
      if (w.navigate) return w.navigate(url).catch(() => self.clients.openWindow(url));
      return;
    }
    return self.clients.openWindow(url);
  })());
});

// Si el navegador renova la subscripció pel seu compte, la web la tornarà a desar quan s'obri (clients/push.js).
