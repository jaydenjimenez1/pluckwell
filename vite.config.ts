import { readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

/** Writes a service worker that stores every built file, so the app opens with no connection. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = ['./', ...Object.keys(bundle), ...readdirSync('public')].filter((f) => f !== 'sw.js' && !f.startsWith('.D'));
      const hash = createHash('sha256').update(`${Date.now()}${files.join()}`).digest('hex').slice(0, 10);
      const source = `const CACHE = 'pluckwell-${hash}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pluckwell-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === 'navigate' ? './' : request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true, ignoreVary: true })).then((hit) => hit || fetch(request)));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Relative paths let the same build work at any GitHub Pages address.
export default defineConfig({ base: './', plugins: [offline()], build: { target: 'es2021' } });
