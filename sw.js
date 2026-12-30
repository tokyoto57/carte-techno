// Hors ligne : l'appli et les données viennent du réseau d'abord (toujours à jour), du cache sinon.
// Les tuiles de la carte viennent du cache d'abord, avec un plafond.
const VERSION = 'carte-techno-12';
const TUILES = 'carte-techno-tuiles', MAX_TUILES = 600;
const COQUE = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'lib/styles.js', 'lib/agenda.js', 'lib/recherche.js', 'lib/maplibre-gl.js', 'lib/maplibre-gl.css', 'lib/departements.json', 'lib/pays.json',
  'lib/polices/barlow-latin-400-normal.woff2', 'lib/polices/barlow-latin-500-normal.woff2', 'lib/polices/barlow-latin-600-normal.woff2',
  'lib/polices/barlow-condensed-latin-600-normal.woff2', 'lib/polices/barlow-condensed-latin-700-normal.woff2', 'lib/polices/big-shoulders-stencil-latin-wght-normal.woff2',
  'data/soirees.json', 'data/boites.json', 'data/etat.json', 'data/comptes-insta.json', 'data/villes.json', 'data/villes-voisins.json', 'icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(COQUE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(l => Promise.all(l.filter(k => k.startsWith('carte-techno') && k !== VERSION && k !== TUILES).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

async function tuile(req) {
  const c = await caches.open(TUILES), hit = await c.match(req);
  if (hit) return hit;
  const rep = await fetch(req);
  if (rep.ok) {
    await c.put(req, rep.clone());
    const cles = await c.keys();
    if (cles.length > MAX_TUILES) await Promise.all(cles.slice(0, cles.length - MAX_TUILES).map(k => c.delete(k)));
  }
  return rep;
}
// PokéLoupe partage la même adresse github.io et vide les caches des autres à chaque mise à jour : on remet le nôtre si besoin.
const repare = () => caches.has(VERSION).then(ok => ok || caches.open(VERSION).then(c => c.addAll(COQUE))).catch(() => {});

async function reseauDabord(req) {
  const c = await caches.open(VERSION);
  try {
    const rep = await fetch(req, { cache: 'no-cache' });
    if (rep.ok) c.put(req, rep.clone());
    return rep;
  } catch {
    return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && await c.match('index.html')) || Response.error();
  }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'tiles.openfreemap.org') return e.respondWith(tuile(e.request));
  if (e.request.mode === 'navigate') e.waitUntil(repare());
  if (u.origin === location.origin) e.respondWith(reseauDabord(e.request));
});
