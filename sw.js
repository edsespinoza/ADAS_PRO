/* ═══════════════════════════════════════════════════════════
   ADAS PRO — Service Worker v1.3.5
   Stale-while-revalidate static · Network-only API · Offline PDFs
   ═══════════════════════════════════════════════════════════ */

const CACHE_VERSION = 'v1.3.11';
const CACHE_PREFIX = 'adaspro';

const APP_SHELL_CACHE = `${CACHE_PREFIX}-shell-${CACHE_VERSION}`;
const STATIC_CACHE    = `${CACHE_PREFIX}-static-${CACHE_VERSION}`;
const PDF_CACHE       = `${CACHE_PREFIX}-pdfs-${CACHE_VERSION}`;
const FONT_CACHE      = `${CACHE_PREFIX}-fonts-${CACHE_VERSION}`;
const OFFLINE_CACHE   = `${CACHE_PREFIX}-offline-${CACHE_VERSION}`;

const ALL_CACHES = [
  APP_SHELL_CACHE, STATIC_CACHE, PDF_CACHE,
  FONT_CACHE, OFFLINE_CACHE
];

// Shell mínimo público. Assets versionados são cacheados sob demanda via SWR.
const APP_SHELL = [
  '/',
  '/login.html',
  '/manifest.json'
];

const SUPABASE_URL = 'https://zqydyyticvtmirjzskly.supabase.co';

// Páginas HTML públicas que podem ser cacheadas para fallback offline.
// Rotas autenticadas/admin nunca são armazenadas nem servidas do cache.
const PUBLIC_HTML_PATHS = new Set([
  '/',
  '/index.html',
  '/login',
  '/login.html',
  '/reset-password',
  '/reset-password.html',
  '/mfa-verify',
  '/mfa-verify.html',
  '/verificar',
  '/verificar.html',
  '/lgpd',
  '/lgpd.html',
  '/certifications',
  '/certifications.html',
  '/api-docs',
  '/api-docs.html',
  '/404.html'
]);

function isProtectedNavigationPath(pathname) {
  return /^(\/admin|\/superadmin|\/membros|\/email-config)(\/|\.html$|$)/.test(pathname);
}

function canCachePublicHtml(pathname) {
  return PUBLIC_HTML_PATHS.has(pathname);
}

/* ─── Install: pre-cache app shell ─── */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(APP_SHELL_CACHE)
      .then(c => c.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

/* ─── Activate: purge old versions ─── */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => CACHE_PREFIX.split('-')[0] === k.split('-')[0] && !ALL_CACHES.includes(k))
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

/* ─── Fetch: smart routing ─── */
self.addEventListener('fetch', e => {
  const { request } = e;
  const url = new URL(request.url);

  /* Skip non-GET and cross-origin (except Supabase) — POST/PUT/DELETE never cached */
  if (request.method !== 'GET') {
    if (url.origin === SUPABASE_URL) {
      e.respondWith(fetch(request));
    }
    return;
  }

  /* PDFs → stale-while-revalidate with dedicated cache */
  if (url.pathname.endsWith('.pdf')) {
    e.respondWith(staleWhileRevalidate(request, PDF_CACHE));
    return;
  }

  /* Google Fonts → dedicated cache */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }

  /* Supabase API calls → network-only (no stale API cache; fail explicitly offline) */
  if (url.origin === SUPABASE_URL) {
    e.respondWith(networkOnly(request));
    return;
  }

  /* Static assets (CSS/JS/images) → stale-while-revalidate (always fetch fresh, serve cache instantly) */
  if (/\.(css|js|png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|eot)$/i.test(url.pathname)) {
    e.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
    return;
  }

  /* HTML navigation → network-first with offline fallback */
  if (request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html')) {
    e.respondWith(networkFirstWithFallback(request, url));
    return;
  }

  /* Everything else → network-first */
  e.respondWith(networkFirst(request));
});

/* ─── Cache strategies ─── */

function cacheFirst(request, cacheName) {
  return caches.open(cacheName).then(c => c.match(request)).then(cached => {
    if (cached) return cached;
    return fetch(request).then(resp => {
      if (resp.ok) {
        const clone = resp.clone();
        caches.open(cacheName).then(c => c.put(request, clone));
      }
      return resp;
    }).catch(() => new Response('Offline', { status: 503 }));
  });
}

function staleWhileRevalidate(request, cacheName) {
  return caches.open(cacheName).then(c => {
    return c.match(request).then(cached => {
      const fetchPromise = fetch(request).then(resp => {
        if (resp.ok) c.put(request, resp.clone());
        return resp;
      }).catch(() => cached);

      return cached || fetchPromise;
    });
  });
}

function networkOnly(request) {
  return fetch(request).catch(() =>
    new Response(JSON.stringify({ ok: false, error: 'offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    })
  );
}

function networkFirstWithFallback(request, url) {
  const pathname = url ? url.pathname : new URL(request.url).pathname;

  // Rotas autenticadas: nunca cachear nem servir conteúdo sensível do cache.
  if (isProtectedNavigationPath(pathname)) {
    return fetch(request).catch(() =>
      new Response('Offline', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
      })
    );
  }

  return fetch(request).then(resp => {
    if (resp.ok && canCachePublicHtml(pathname)) {
      const clone = resp.clone();
      caches.open(STATIC_CACHE).then(c => c.put(request, clone));
    }
    return resp;
  }).catch(() => {
    if (!canCachePublicHtml(pathname)) {
      return new Response('Offline', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
      });
    }
    return caches.open(STATIC_CACHE).then(c => c.match(request)).then(cached =>
      cached || caches.open(APP_SHELL_CACHE).then(c2 => c2.match('/login.html'))
    );
  });
}

/* ─── Background Sync ─── */
self.addEventListener('sync', e => {
  if (e.tag === 'adaspro-sync') {
    e.waitUntil(replayPendingActions());
  }
});

const SYNC_ALLOWED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SYNC_ALLOWED_PATH_PREFIXES = ['/rest/v1/', '/functions/v1/', '/auth/v1/', '/storage/v1/', '/api/'];
const SYNC_ALLOWED_HEADERS = new Set(['content-type', 'authorization', 'apikey', 'x-client-info', 'prefer']);

function isAllowedSyncAction(action) {
  if (!action || typeof action !== 'object') return false;
  if (typeof action.url !== 'string' || !action.url) return false;
  let parsed;
  try { parsed = new URL(action.url, self.location.origin); } catch (_) { return false; }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  const allowedOrigins = new Set([self.location.origin, new URL(SUPABASE_URL).origin]);
  if (!allowedOrigins.has(parsed.origin)) return false;
  const method = String(action.method || 'POST').toUpperCase();
  if (!SYNC_ALLOWED_METHODS.has(method)) return false;
  if (!SYNC_ALLOWED_PATH_PREFIXES.some(p => parsed.pathname.startsWith(p))) return false;
  return true;
}

function sanitizeSyncHeaders(headers) {
  const out = { 'Content-Type': 'application/json' };
  if (!headers || typeof headers !== 'object') return out;
  for (const [k, v] of Object.entries(headers)) {
    const key = String(k).toLowerCase();
    if (SYNC_ALLOWED_HEADERS.has(key) && typeof v === 'string' && v.length < 8192) {
      out[key === 'content-type' ? 'Content-Type' : k] = v;
    }
  }
  return out;
}

async function replayPendingActions() {
  try {
    const db = await openDB();
    const tx = db.transaction('pending', 'readonly');
    const store = tx.objectStore('pending');
    const all = await getAllFromStore(store);
    for (const action of all) {
      try {
        if (!isAllowedSyncAction(action)) {
          if (action && action.id != null) {
            const delTx = db.transaction('pending', 'readwrite');
            delTx.objectStore('pending').delete(action.id);
          }
          continue;
        }
        const resp = await fetch(action.url, {
          method: String(action.method || 'POST').toUpperCase(),
          headers: sanitizeSyncHeaders(action.headers),
          body: JSON.stringify(action.body)
        });
        if (resp.ok) {
          const delTx = db.transaction('pending', 'readwrite');
          delTx.objectStore('pending').delete(action.id);
        }
      } catch (_) { /* will retry next sync */ }
    }
  } catch (_) { /* IndexedDB unavailable */ }
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('adaspro-pending', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('pending', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getAllFromStore(store) {
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* ─── Message: skip waiting ─── */
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') {
    self.skipWaiting();
  }
});
