// Guarda la app en el teléfono para que abra sin conexión.
// Con señal siempre busca la versión más nueva de la página; sin señal usa la guardada.
const CACHE = 'pedidos-materiales-v5';
const ARCHIVOS = ['./', './index.html', './manifest.json', './icono-renueva-192.png', './icono-renueva-512.png'];

self.addEventListener('install', (e) => {
  // cache: 'reload' evita copiar una versión vieja que el navegador tenga en memoria
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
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
