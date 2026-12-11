/* Pizzica Master V7 - service worker (PWA / TWA Play Store)
   Strategie: network-first pour les fichiers du jeu (toujours a jour),
   fallback cache si hors ligne. Les gros medias passent en cache-first. */

const CACHE_NAME = 'pizzica-v43-1';

const CORE_ASSETS = [
    './',
    'index.html',
    'style.css?v=3700',
    'looks.js?v=3700',
    'game.js?v=3700',
    'manifest.webmanifest',
    // V24: i passi della matrice di base (e le loro varianti) al tempo del livello 1, piu' il whirl
    'm16c@96.webp', 'm22c@96.webp', 'm21c@96.webp', 'm24c@96.webp', 'm23c@96.webp',
    'w10c@96.webp', 'w16c@96.webp', 'w15c@96.webp', 'w18c@96.webp', 'w17c@96.webp', 'm9b.webp', 'w4b.webp', 'm9e.webp', 'w4e.webp',
    'spect0.webp', 'spect1.webp', 'spect2.webp', 'spect3.webp', 'spect4.webp', 'spect5.webp',
    'tile-antico.jpg',
    'pizz2.jpg',
    'icon-192.png',
    'icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            // V22: la precache scavalca la cache HTTP del browser (altrimenti restava il vecchio CSS/JS)
            .then((cache) => cache.addAll(CORE_ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;

    const isMedia = /\.(mp3|mp4)(\?.*)?$/i.test(req.url);

    if (isMedia) {
        // Cache-first pour les gros medias. Les elements <audio>/<video>
        // envoient quasi toujours un header Range: on cle le cache par URL
        // et on recupere/stocke le fichier COMPLET (une reponse 200 complete
        // est acceptee par les elements media meme pour une requete Range).
        event.respondWith(
            caches.match(req.url).then((cached) => {
                if (cached) return cached;
                return fetch(req.url).then((resp) => {
                    if (resp.ok && resp.status === 200) {
                        const copy = resp.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(req.url, copy)).catch(() => {});
                    }
                    return resp;
                });
            })
        );
        return;
    }

    // Network-first pour le reste — V22: la richiesta di rete SCAVALCA la cache HTTP del
    // browser (altrimenti html/css/js restavano vecchi per minuti)
    const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache' }) : fetch(req, { cache: 'no-cache' });
    event.respondWith(
        fresh
            .then((resp) => {
                if (resp.ok && resp.status === 200) {
                    const copy = resp.clone();
                    caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
                }
                return resp;
            })
            .catch(() => caches.match(req).then((c) => c || caches.match('index.html')))
    );
});
