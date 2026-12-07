const scope = self.registration.scope;
const cachePrefix = `zaina-app-shell:${new URL(scope).pathname}:`;
const cacheName = `${cachePrefix}v15`;
const indexUrl = new URL('index.html', scope).href;
const shellUrls = new Set([
    indexUrl,
    ...[
        'style.css',
        'storage.js',
        'pos.js',
        'customers.js',
        'inventory_hr.js',
        'reports_settings.js',
        'import_summary.js',
        'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
        'manifest.json',
        'icon-192.png?v=2',
        'icon-512.png?v=2',
        'icon-512.png?v=3'
    ].map(path => new URL(path, scope).href)
]);

self.addEventListener('install', event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...shellUrls])));
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        const oldCaches = keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName);
        await Promise.all(oldCaches.map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);
    const isAppNavigation = event.request.mode === 'navigate' &&
        (url.origin + url.pathname === scope || url.origin + url.pathname === indexUrl);
    const fallbackUrl = isAppNavigation ? indexUrl : url.href;

    // Only the fixed app shell is cached. Cloud requests go directly to the network.
    if (!shellUrls.has(fallbackUrl)) return;

    event.respondWith(fetch(event.request).catch(async error => {
        const cache = await caches.open(cacheName);
        const cached = await cache.match(fallbackUrl);
        if (cached) return cached;
        throw error;
    }));
});
