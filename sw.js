/* ФизЛокал v1.8 — Service Worker: свежая оболочка из сети, устойчивая установка, офлайн-фолбэк */
const CACHE_NAME = 'fizlokal-shell-v1.9.0';
const PRECACHE = [
  './', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './js/physics-engine.js', './js/ocr.js', './js/local-ai.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './vendor/tesseract/tesseract.min.js', './vendor/tesseract/worker.min.js',
  './vendor/tesseract/tesseract-core-relaxedsimd-lstm.wasm.js', './vendor/tesseract/tesseract-core-relaxedsimd.wasm.js',
  './vendor/tesseract/tesseract-core-simd-lstm.wasm.js', './vendor/tesseract/tesseract-core-lstm.wasm.js',
  './vendor/tesseract/tesseract-core-simd.wasm.js', './vendor/tesseract/tesseract-core.wasm.js',
  './vendor/tesseract/rus.traineddata.gz', './vendor/tesseract/eng.traineddata.gz',
  './vendor/llm/wllama.js', './vendor/llm/wllama.wasm', './vendor/llm/wllama-compat.wasm'
];
const SHELL_PATHS = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest', './js/physics-engine.js', './js/ocr.js', './js/local-ai.js']
  .map(function (p) { return new URL(p, self.location).pathname; });

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      /* Каждый файл кэшируем отдельно: сбой одного не срывает установку нового Service Worker. */
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(url).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key.indexOf('fizlokal-shell-') === 0 && key !== CACHE_NAME;
      }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* Оболочка (включая версионированные app.js?v=… и styles.css?v=…) всегда берётся из сети. */
  const isShell = request.mode === 'navigate' || SHELL_PATHS.indexOf(url.pathname) !== -1;
  if (isShell) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then(function (response) {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); }).catch(function () {});
          }
          return response;
        })
        .catch(function () {
          return caches.match(request, { ignoreSearch: true }).then(function (cached) {
            return cached || caches.match(new URL('./index.html', self.location).href) || caches.match('./index.html');
          });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); }).catch(function () {});
        }
        return response;
      });
    })
  );
});
