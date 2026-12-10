// Dois Corações: notificações do celular (AVI-001 g). Mostra o aviso que o servidor manda, mesmo com
// o aparelho bloqueado ou o sistema fechado, e abre a tela certa ao tocar. Não guarda páginas.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// AVI-003: com o celular bloqueado o som é o do aparelho; cada tipo de aviso vibra de um jeito.
const VIBRACAO = {
  pedido: [200, 100, 200],
  conta: [80, 60, 80, 60, 320],
  garcom: [400, 150, 400, 150, 400],
  pronto: [160],
};

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { texto: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Dois Corações', {
      body: d.texto || '',
      tag: d.tag,
      renotify: Boolean(d.tag),
      requireInteraction: Boolean(d.fixo),
      icon: '/icone-192.png',
      badge: '/icone-192.png',
      vibrate: VIBRACAO[d.som] || VIBRACAO.pedido,
      data: { url: d.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const j of janelas) {
        if (new URL(j.url).origin === self.location.origin) {
          await j.focus();
          if ('navigate' in j) await j.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
