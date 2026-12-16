// Guarda la app en el teléfono para que abra sin conexión.
// Con señal siempre busca la versión más nueva de la página; sin señal usa la guardada.

const CACHE = 'pedidos-materiales-v8';
const ARCHIVOS = ['./', './index.html', './manifest.json', './icono-renueva-192.png', './icono-renueva-512.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' evita copiar una versión vieja que el navegador tenga en memoria
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== 'pedidos-cred').map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

function conTiempo(promesa, ms) {
  return new Promise((ok, mal) => {
    const t = setTimeout(() => mal(new Error('tiempo')), ms);
    promesa.then((r) => { clearTimeout(t); ok(r); }, (err) => { clearTimeout(t); mal(err); });
  });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Google no se toca

  const esPagina = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');

  if (esPagina) {
    // Página: primero internet (máx. 5 s), si no hay señal la guardada
    e.respondWith(
      caches.open(CACHE).then((cache) =>
        conTiempo(fetch(e.request, { cache: 'no-cache' }), 5000)
          .then((resp) => {
            if (resp && resp.ok) cache.put('./index.html', resp.clone());
            return resp;
          })
          .catch(() => cache.match('./index.html'))
      )
    );
    return;
  }

  // Íconos y demás: lo guardado, y se actualiza en segundo plano
  e.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(e.request, { ignoreSearch: true }).then((guardado) => {
        const red = fetch(e.request)
          .then((resp) => {
            if (resp && resp.ok) cache.put(e.request, resp.clone());
            return resp;
          })
          .catch(() => guardado);
        return guardado || red;
      })
    )
  );
});

// ---- Notificaciones: llega un "toque" sin texto; se pide el texto al servidor con el PIN del técnico ----
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let titulo = 'Pedidos Renueva';
    let cuerpo = 'Tenés novedades en tus pedidos.';
    try {
      const r = await caches.open('pedidos-cred').then((c) => c.match('./__cred'));
      if (r) {
        const c = await r.json();
        const resp = await fetch(c.api, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ clave: c.clave, action: 'ultimoAviso', tecnico: c.tecnico, pin: c.pin })
        });
        const j = await resp.json();
        if (j.ok && j.titulo) { titulo = j.titulo; cuerpo = j.cuerpo || ''; }
      }
    } catch (err) { /* sin datos: se muestra el aviso genérico */ }
    await self.registration.showNotification(titulo, {
      body: cuerpo,
      icon: 'icono-renueva-192.png',
      badge: 'icono-renueva-192.png',
      tag: 'pedidos-renueva',
      renotify: true
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL('./#mis', self.registration.scope).href;
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of ventanas) {
      if (v.url.startsWith(self.registration.scope)) {
        await v.focus();
        try { await v.navigate(url); } catch (err) {}
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
