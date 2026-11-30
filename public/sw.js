/*
 * Para abrir la app sin señal (en la camioneta, en un subterráneo).
 * Las páginas se piden primero a internet y, si no hay, salen de la copia
 * guardada. Los archivos de la app (que nunca cambian de nombre) salen de la
 * copia directo. Los datos no pasan por aquí: Firestore los guarda aparte.
 */
const CACHE = "fresco-v3";
const PAGINAS = ["/", "/ingresar", "/reparto", "/reparto/caja", "/pedidos/nuevo", "/cobrar", "/panel", "/panel/ventas", "/panel/clientes", "/panel/compras"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.allSettled(PAGINAS.map((p) => c.add(p))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // las precargas internas de Next (_rsc) pasan directo: sin señal, Next abre la página completa y esa sí sale de la copia
  if (url.searchParams.has("_rsc") || req.headers.get("RSC")) return;

  // archivos de la app: tienen el contenido en el nombre, la copia sirve siempre
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req)
            .then((res) => {
              if (res.ok) {
                const copia = res.clone();
                caches.open(CACHE).then((c) => c.put(req, copia));
              }
              return res;
            })
            .catch(() => Response.error()),
      ).catch(() => fetch(req)),
    );
    return;
  }

  // todo lo demás: internet primero, la copia si no hay señal
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(async () => {
        const hit = (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }));
        if (hit) return hit;
        if (req.mode === "navigate") return (await caches.match(url.pathname.startsWith("/panel") ? "/panel" : "/reparto")) || Response.error();
        return Response.error();
      }),
  );
});
