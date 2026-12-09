// 巨企鵝大鬧城市 — offline cache.
// The game page is fetched fresh whenever there is a connection (so a new version shows up on the next open)
// and falls back to the saved copy when offline, or when the network has not answered within 3 s (slow phone
// connection: show the saved copy now, let the fetch finish in the background and refresh the cache). Libraries, fonts and icons are served from the cache first.
const CACHE = 'gpc-v4';
const CORE = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/shaders/CopyShader.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/shaders/LuminosityHighPassShader.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/EffectComposer.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/RenderPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/ShaderPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/UnrealBloomPass.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(
    // one file failing to download must not stop the app from installing; it is cached on first use instead
    [...CORE, ...LIBS].map(u => c.add(u).catch(() => {}))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isPage = req => req.mode === 'navigate' || (new URL(req.url).origin === location.origin && /\/(index\.html)?$/.test(new URL(req.url).pathname));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (isPage(req)) {
    const saved = () => caches.match('./index.html');
    let written = Promise.resolve();
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); written = caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {}); }
      return res;
    });
    // keep the worker alive until the network answer (even a late one) has been written to the cache
    e.waitUntil(net.then(() => written, () => {}));
    let timer;
    const slow = new Promise(r => { timer = setTimeout(r, 3000); })
      .then(saved).then(hit => hit || net);   // no saved copy: keep waiting for the network
    e.respondWith(Promise.race([net.catch(saved), slow]).then(r => { clearTimeout(timer); return r; }));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
