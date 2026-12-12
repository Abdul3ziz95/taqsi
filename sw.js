const V = "taqsi-v7";
const SHELL = ["./", "./index.html", "./manifest.webmanifest",
 "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];
const GOOGLE = /weather\.googleapis\.com|maps\.gstatic\.com/;
const FONT = /fonts\.googleapis\.com|fonts\.gstatic\.com/;
const GEO = /nominatim\.openstreetmap\.org|api\.bigdatacloud\.net|api\.open-meteo\.com/;
const TTL = 30 * 60000;

self.addEventListener("install", e => {
 e.waitUntil(caches.open(V)
  .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
  .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
 e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k))))
  .then(() => self.clients.claim()));
});

async function ttlCache(req, c){
 const hit = await c.match(req);
 if(hit){
  const at = +(hit.headers.get("x-sw-at") || 0);
  if(Date.now() - at < TTL) return hit;
 }
 try{
  const res = await fetch(req);
  if(res.ok){
   const h = new Headers(res.headers);
   h.set("x-sw-at", String(Date.now()));
   const body = await res.clone().blob();
   c.put(req, new Response(body, {status:res.status, statusText:res.statusText, headers:h}));
  }
  return res;
 }catch(err){
  if(hit) return hit;
  throw err;
 }
}

self.addEventListener("fetch", e => {
 const req = e.request;
 if(req.method !== "GET") return;
 const url = new URL(req.url);

 if(req.mode === "navigate"){
  e.respondWith(fetch(req).catch(() =>
   caches.match(req).then(r => r || caches.match("./index.html"))));
  return;
 }

 if(GOOGLE.test(url.hostname)){
  e.respondWith(caches.open(V).then(c => ttlCache(req, c)));
  return;
 }

 if(FONT.test(url.hostname) || url.origin === location.origin){
  e.respondWith(caches.match(req).then(cached => {
   const net = fetch(req).then(res => {
    if(res.ok){ const cl = res.clone(); caches.open(V).then(c => c.put(req, cl)); }
    return res;
   }).catch(() => cached);
   return cached || net;
  }));
  return;
 }

 if(GEO.test(url.hostname)){
  e.respondWith(fetch(req).then(res => {
   if(res.ok){ const cl = res.clone(); caches.open(V).then(c => c.put(req, cl)); }
   return res;
  }).catch(() => caches.match(req).then(r => r ||
   new Response('{"error":"offline"}',
    {status:503, headers:{"Content-Type":"application/json"}}))));
 }
});
