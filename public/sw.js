/* Service worker do MarmorePro: deixa o sistema abrir e funcionar sem internet.
 * Os dados já ficam no navegador (IndexedDB); aqui guardamos só os arquivos do aplicativo.
 *
 * - Páginas (navegação): rede primeiro, com 4 s de limite; sem rede, usa a última cópia do index.html.
 * - /assets/* (arquivos com hash no nome): cache primeiro, porque o conteúdo nunca muda com o mesmo nome.
 * - Fontes do Google: usa a cópia guardada e atualiza em segundo plano.
 * - Qualquer outra coisa (POST etc.): não mexe.
 * Ao trocar a lógica deste arquivo, aumente VERSION para limpar os caches antigos. */
const VERSION = 'v1';
const SHELL = `marmorepro-shell-${VERSION}`;
const ASSETS = `marmorepro-assets-${VERSION}`;
const SHELL_URLS = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const MAX_ASSETS = 120;
const NAV_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(SHELL_URLS);
      // O build gera /precache.json com todos os arquivos de /assets (inclusive os carregados sob demanda, como o gerador de PDF).
      try {
        const res = await fetch('/precache.json', { cache: 'no-store' });
        if (res.ok) {
          const urls = await res.json();
          const assets = await caches.open(ASSETS);
          await Promise.all(urls.map((u) => assets.add(u).catch(() => undefined)));
        }
      } catch {
        /* sem lista: os arquivos serão guardados conforme forem usados */
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL, ASSETS];
      for (const name of await caches.keys()) {
        if (name.startsWith('marmorepro-') && !keep.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })()
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await cache.delete(keys[i]);
}

async function networkFirstPage(request) {
  const shell = await caches.open(SHELL);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NAV_TIMEOUT_MS))
    ]);
    if (res && res.ok) shell.put('/', res.clone());
    return res;
  } catch {
    // Todas as rotas do sistema são a mesma página (SPA): serve a última cópia guardada.
    return (await shell.match('/')) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok) {
    cache.put(request, res.clone());
    trim(cache);
  }
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  const rede = fetch(request)
    .then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || rede;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    if (FONT_HOSTS.includes(url.hostname)) event.respondWith(staleWhileRevalidate(request));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (SHELL_URLS.includes(url.pathname)) {
    event.respondWith(cacheFirst(request));
  }
});
