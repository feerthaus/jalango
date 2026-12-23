/*
 * JalanGo service worker: makes the app installable and keeps the app shell
 * available when the connection drops. It never caches API, map, auth or
 * report data — those must always be live.
 */
const VERSION = 'jalango-v3';
// The DuitNow QR is kept so the outage page can show it when the hosting is down
const QR = '/brand/duitnow-jalango.png';
const SHELL = ['/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', QR];

/**
 * Shown instead of the host's own error page when the server answers 5xx
 * (e.g. the hosting is paused or down): a JalanGo page in Malay and English
 * that retries by itself, with the "Sokong JalanGo" DuitNow QR (JalanGo is
 * self-funded). Inline, so it works when nothing else loads.
 */
const OUTAGE_HTML = `<!doctype html>
<html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>JalanGo · Sebentar lagi</title>
<style>
:root{--bg:#f5f7fb;--card:#fff;--ink:#0f1626;--muted:#566683;--jade:#14c493}
@media (prefers-color-scheme:dark){:root{--bg:#0b1220;--card:#16213a;--ink:#f5f7fb;--muted:#a9b6cb}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:16px}
main{max-width:420px;width:100%;background:var(--card);border-radius:24px;padding:28px 24px;box-shadow:0 10px 30px rgba(0,0,0,.12);text-align:center}
img{width:64px;height:64px;border-radius:16px}h1{font-size:22px;margin:14px 0 6px}p{margin:6px 0;color:var(--muted)}
.en{margin-top:14px;padding-top:12px;border-top:1px solid rgba(127,127,127,.25);font-size:14px}
button{margin-top:18px;width:100%;border:0;border-radius:16px;padding:14px;background:var(--jade);color:#0b1220;font-weight:800;font-size:16px}
small{display:block;margin-top:10px;color:var(--muted)}
.give{margin-top:18px;padding-top:14px;border-top:1px solid rgba(127,127,127,.25)}
.give h2{font-size:17px;margin:0 0 4px}.qr{display:block;width:180px;height:180px;margin:10px auto 4px;border-radius:12px;background:#fff;padding:8px}
.fine{font-size:12px}a.save{display:inline-block;margin-top:6px;color:var(--ink);font-weight:700}
</style></head><body><main>
<img src="/icons/icon-192.png" alt="JalanGo">
<h1>JalanGo sedang dipulihkan</h1>
<p>Perkhidmatan terganggu sebentar. Kami sedang membaikinya, sila cuba lagi dalam beberapa minit.</p>
<p>Jika anda sedang memandu, ikut papan tanda jalan dan berhenti di tempat selamat sebelum menggunakan telefon.</p>
<p class="en">JalanGo is being restored. The service is briefly unavailable; please try again in a few minutes.</p>
<button onclick="location.reload()">Cuba lagi · Try again</button>
<small id="t">Cuba semula automatik dalam 60 saat · Retrying in 60 s</small>
<div class="give">
<h2>Sokong JalanGo · Support JalanGo</h2>
<p>JalanGo dibiayai sendiri, percuma dan tanpa iklan. Jika anda mahu membantu JalanGo terus beroperasi, imbas DuitNow QR ini dari app bank atau e-wallet anda.</p>
<p class="en">JalanGo is self-funded, free and ad-free. To help keep it running, scan this DuitNow QR from your bank or e-wallet app.</p>
<img class="qr" src="/brand/duitnow-jalango.png" alt="DuitNow QR CIRCUIT TREE LABS SERVICES" onerror="this.parentNode.removeChild(this)">
<p class="fine">Penerima · Recipient: CIRCUIT TREE LABS SERVICES</p>
<a class="save" href="/brand/duitnow-jalango.png" download="duitnow-jalango.png">Simpan QR · Save QR</a>
<p class="fine">Sumbangan sukarela, bukan derma amal. A voluntary contribution, not a charity donation.</p>
</div>
</main><script>var n=60,t=document.getElementById('t');setInterval(function(){n--;if(n<=0)location.reload();else t.textContent='Cuba semula automatik dalam '+n+' saat · Retrying in '+n+' s'},1000)</script></body></html>`;

const outage = () =>
  new Response(OUTAGE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '60' } });

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Mapbox, Supabase, tiles: always network
  if (url.pathname.startsWith('/api/')) return; // live data: always network

  // Page loads: network first, fall back to the cached shell when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Only the app page is the offline shell (not /robots.txt, /sitemap.xml or an error page)
          if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put('/', copy));
          }
          // Hosting paused or down (5xx): our own page instead of the host's
          if (res.status >= 500) return outage();
          return res;
        })
        .catch(() => caches.match('/').then((hit) => hit || outage())),
    );
    return;
  }

  // The DuitNow QR: live when the site is up, the kept copy when it is down
  if (url.pathname === QR) {
    event.respondWith(
      fetch(req)
        .then((res) => (res.ok ? res : caches.match(QR).then((hit) => hit || res)))
        .catch(() => caches.match(QR).then((hit) => hit || Response.error())),
    );
    return;
  }

  // Hashed build assets and icons never change: cache first
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
