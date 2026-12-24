const CACHE = 'ru-zh-cards-v2.17.1-library';
const ASSETS = [
  './', './index.html', './home.html', './brand.html', './modules.html', './words.html', './grammar.html', './translations.html', './book.html', './changelog.html', './download.html', './unit.html', './plan.html', './sources.html', './texts.html',
  './icons.css', './railway.css', './brand.css', './emblem.css', './theme.css', './railway.js', './brand.js', './data/fonts/literata-cyrillic.woff2', './data/fonts/literata-latin.woff2', './tokens.css', './design.css', './styles.css', './cards.css', './mobile.css', './desktop.css', './unit.css', './plan.css', './sources.css', './texts.css', './changelog.css',
  './sidebar.css', './module-switch.css', './global-search.css', './version-update.css', './study-v3.css', './app-v3.css',
  './app.js', './check-update.js', './app-rail.js', './unit.js', './plan.js', './sources.js', './texts.js', './global-search.js', './study-ui.js', './page-bar.js', './keys-help.js', './tts.js', './version-update.js', './words-page.js', './grammar-page.js', './translations-page.js',
  './pwa.js', './pwa-install.js', './manifest.webmanifest', './favicon.svg', './favicon.ico',
  './icons/icon-maskable.png', './icons/scenes/compartment.webp', './icons/scenes/moscow.webp', './icons/scenes/neva.webp', './icons/scenes/birches.webp', './icons/scenes/train.webp', './icons/scenes/train-run.webp', './icons/scenes/track.webp', './icons/scenes/line-0.webp', './icons/scenes/line-1.webp', './icons/scenes/line-2.webp', './icons/scenes/line-3.webp', './icons/scenes/line-4.webp', './icons/scenes/line-5.webp',
  './icons/icon-192.png', './icons/icon-512.png',
  './data/versions.js', './data/deploy.js', './changelog-ends.js', './data/deck.js', './data/lesson1.js', './data/lesson2.js', './data/lesson3.js',
  './data/lesson5.js', './data/lesson6.js', './data/lesson7.js', './data/lesson8.js', './data/lesson9.js', './data/lesson10.js',
  './data/b2lesson1.js', './data/b2lesson2.js', './data/b2lesson3.js', './data/b2lesson4.js', './data/b2lesson5.js', './data/b2lesson6.js', './data/b2lesson7.js', './data/b2lesson8.js', './data/b2lesson9.js', './data/b2lesson10.js', './data/b2lesson11.js', './data/b2lesson12.js', './data/decks-source.js', './data/sources.js', './data/lemmas.js',
  './data/extra-texts.js', './data/korpus-search.js', './data/text-search.js', './data/texts-b1-data.js', './data/texts-b2-data.js', './data/text-search-b1.js', './data/text-search-b2.js', './data/words-data.js', './data/words-b1-data.js', './data/words-b2-data.js', './data/words-b1-forms.js', './data/words-b2-forms.js', './data/word-forms.js', './data/grammar-data.js', './data/grammar-b2-data.js', './data/grammar-b1-data.js', './data/translations-b3-data.js', './data/phrase-sources.js'
];

const VERSION = CACHE.match(/v([\d.]+)/)[1];

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(function (cache) { 
    /* 绕过浏览器自己的缓存（GitHub Pages 给了 10 分钟），否则会把旧文件存进新版 */
    return cache.addAll(ASSETS.map(function (url) { return new Request(url, { cache: 'reload' }); }));
  }));
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  var legacy = false;
  event.waitUntil(caches.keys().then(function (keys) {
    legacy = keys.some(function (key) { return /-v2\.(\d|1[01])\.|-v2\.12\.[0-3]-/.test(key); });
    return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }).then(function () {
    /* 2.12.3 及更早的缓存可能混着新旧文件，换好后把开着的页面刷新一次 */
    if (!legacy) return;
    return self.clients.matchAll({ type: 'window' }).then(function (list) {
      list.forEach(function (client) { client.navigate(client.url).catch(function () {}); });
    });
  }));
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (event.request.mode === 'navigate') {
    var navFetch;
    try { navFetch = fetch(event.request, { cache: 'no-cache' }); } catch (e) { navFetch = fetch(event.request); }
    event.respondWith(navFetch.then(function (response) {
      var copy = response.clone();
      caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      return response;
    }).catch(function () {
      return fetch(event.request).catch(function () {
        return caches.match(event.request, { ignoreSearch: true }).then(function (hit) { return hit || caches.match('./index.html'); });
      });
    }));
    return;
  }
  /* 页面要的版本和本缓存一致才忽略 ?v=；不一致（页面已更新、缓存还没换）就走网络，断网时再退回旧文件 */
  var wanted = url.searchParams.get('v');
  var same = wanted !== null && wanted.split('-')[0] === VERSION;
  event.respondWith(caches.match(event.request, { ignoreSearch: same }).then(function (hit) {
    if (hit) return hit;
    return fetch(event.request).then(function (response) {
      if (response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function (error) {
      return caches.match(event.request, { ignoreSearch: true }).then(function (old) { if (old) return old; throw error; });
    });
  }));
});
