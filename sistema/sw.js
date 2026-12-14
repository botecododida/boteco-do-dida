/* Sistema Boteco do Dida: guarda o app no aparelho.
   - Arquivos do app: busca na rede primeiro, com prazo de 3 s. Com sinal fraco abre com a cópia
     guardada, e a versão nova fica guardada para a próxima abertura. Sem internet, abre na hora.
   - Fontes do Google: cópia guardada primeiro.
   - Dados (Supabase) nunca passam por aqui: quem cuida deles é o ponte.js.
   O nome do cache começa com "sistema-boteco-" para não se misturar com o app de escala, que
   fica no mesmo endereço e apaga os próprios caches antigos ("boteco-dida-..."). */
var CACHE = "sistema-boteco-v1";
var PRAZO = 3000;
var ASSETS = ["./", "./index.html", "./config.js", "./ponte.js", "./manifest.json",
  "./vendor/supabase-2.120.0.js", "./vendor/qrcode-1.4.4.js",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
  "./icon-maskable-192.png", "./icon-maskable-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (n) { return n.indexOf("sistema-boteco-") === 0 && n !== CACHE; })
        .map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isFont(url) { return url.indexOf("fonts.googleapis.com") > -1 || url.indexOf("fonts.gstatic.com") > -1; }

function fetchAndKeep(req) {
  return fetch(req).then(function (res) {
    if (res && (res.ok || res.type === "opaque")) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = req.url;
  if (isFont(url)) {
    e.respondWith(caches.match(req).then(function (hit) { return hit || fetchAndKeep(req); }));
    return;
  }
  if (new URL(url).origin !== self.location.origin) return;
  if (url.indexOf(self.registration.scope) !== 0) return;
  e.respondWith(new Promise(function (resolve) {
    var done = false;
    function give(r) { if (!done && r) { done = true; resolve(r); } }
    var net = fetchAndKeep(req).then(function (r) { give(r); return r; }, function () { return null; });
    setTimeout(function () {
      caches.match(req, {ignoreSearch: true}).then(function (hit) { give(hit); });
    }, PRAZO);
    net.then(function (r) {
      if (r) return;
      caches.match(req, {ignoreSearch: true}).then(function (hit) {
        if (hit) return give(hit);
        if (req.mode === "navigate") return caches.match("./index.html").then(function (h) { give(h || Response.error()); });
        give(Response.error());
      });
    });
  }));
});
