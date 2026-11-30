/**
 * Direcciones y rutas.
 *
 * - Ubicar una dirección: OpenStreetMap (Nominatim), gratis. Lo encontrado se
 *   guarda en el cliente para no volver a buscarlo, y aquí en el dispositivo
 *   por si no hay permiso para guardarlo.
 * - Ordenar la ruta y dibujarla por las calles: OSRM, también gratis. Si no
 *   responde (o no hay señal), el orden se calcula en el teléfono por cercanía
 *   y el mapa une los puntos en línea recta.
 */

export type Punto = { lat: number; lng: number };

const CACHE = "fresco:geo:v1";

function leerCache(): Record<string, Punto | null> {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? "{}");
  } catch {
    return {};
  }
}

/** busca una dirección en Chile; null si no se encontró */
export async function ubicar(direccion: string): Promise<Punto | null> {
  const clave = direccion.trim().toLowerCase();
  if (!clave) return null;
  const cache = leerCache();
  if (clave in cache) return cache[clave];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=cl&accept-language=es&q=${encodeURIComponent(direccion)}`;
  const r = await fetch(url, { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("No se pudo buscar la dirección");
  const j = (await r.json()) as { lat: string; lon: string }[];
  const p = j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon) } : null;
  try {
    localStorage.setItem(CACHE, JSON.stringify({ ...cache, [clave]: p }));
  } catch {}
  return p;
}

/** Nominatim pide no más de una búsqueda por segundo */
export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** distancia en km en línea recta */
export function km(a: Punto, b: Punto) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export type Ruta = {
  /** índices de `paradas` en el orden en que conviene ir */
  orden: number[];
  /** la línea a dibujar (lat, lng) */
  linea: [number, number][];
  km: number;
  minutos: number | null;
  /** "calles" si vino de OSRM; "aprox" si se calculó en el teléfono */
  fuente: "calles" | "aprox";
};

/** Orden por cercanía y luego se destraban los cruces (2-opt). Sin internet. */
function ordenLocal(inicio: Punto, paradas: Punto[]) {
  const pendientes = paradas.map((_, i) => i);
  const orden: number[] = [];
  let aqui = inicio;
  while (pendientes.length) {
    let mejor = 0;
    for (let k = 1; k < pendientes.length; k++) if (km(aqui, paradas[pendientes[k]]) < km(aqui, paradas[pendientes[mejor]])) mejor = k;
    const [i] = pendientes.splice(mejor, 1);
    orden.push(i);
    aqui = paradas[i];
  }
  const pt = (k: number) => (k < 0 ? inicio : paradas[orden[k]]);
  let mejoro = true;
  while (mejoro) {
    mejoro = false;
    for (let a = 0; a < orden.length - 1; a++) {
      for (let b = a + 1; b < orden.length; b++) {
        const antes = km(pt(a - 1), pt(a)) + (b + 1 < orden.length ? km(pt(b), pt(b + 1)) : 0);
        const despues = km(pt(a - 1), pt(b)) + (b + 1 < orden.length ? km(pt(a), pt(b + 1)) : 0);
        if (despues + 1e-9 < antes) {
          orden.splice(a, b - a + 1, ...orden.slice(a, b + 1).reverse());
          mejoro = true;
        }
      }
    }
  }
  return orden;
}

const OSRM = "https://router.project-osrm.org";
const coords = (ps: Punto[]) => ps.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(";");

/** El mejor orden para pasar por todas las paradas saliendo de `inicio`, y su recorrido. */
export async function calcularRuta(inicio: Punto, paradas: Punto[]): Promise<Ruta> {
  if (!paradas.length) return { orden: [], linea: [], km: 0, minutos: 0, fuente: "aprox" };
  let orden: number[] | null = null;
  try {
    // trip: resuelve el orden por las calles reales (ida y vuelta a la bodega)
    const t = await fetch(`${OSRM}/trip/v1/driving/${coords([inicio, ...paradas])}?source=first&roundtrip=true&overview=false`, { signal: AbortSignal.timeout(8000) });
    const j = (await t.json()) as { code: string; waypoints: { waypoint_index: number }[] };
    if (j.code === "Ok") {
      orden = j.waypoints
        .map((w, i) => ({ i: i - 1, pos: w.waypoint_index }))
        .filter((x) => x.i >= 0)
        .sort((a, b) => a.pos - b.pos)
        .map((x) => x.i);
    }
  } catch {}
  if (!orden) orden = ordenLocal(inicio, paradas);

  // el recorrido en ese orden, sin la vuelta
  const enOrden = [inicio, ...orden.map((i) => paradas[i])];
  try {
    const r = await fetch(`${OSRM}/route/v1/driving/${coords(enOrden)}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(8000) });
    const j = (await r.json()) as { code: string; routes: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
    if (j.code === "Ok" && j.routes[0]) {
      const ruta = j.routes[0];
      return { orden, linea: ruta.geometry.coordinates.map(([lng, lat]) => [lat, lng]), km: ruta.distance / 1000, minutos: Math.round(ruta.duration / 60), fuente: "calles" };
    }
  } catch {}
  const total = enOrden.slice(1).reduce((s, p, k) => s + km(enOrden[k], p), 0);
  return { orden, linea: enOrden.map((p) => [p.lat, p.lng]), km: total, minutos: null, fuente: "aprox" };
}

/** la posición del teléfono, si da permiso */
export function miUbicacion(): Promise<Punto> {
  return new Promise((ok, mal) => {
    if (!("geolocation" in navigator)) return mal(new Error("Este teléfono no entrega su ubicación"));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => mal(new Error("No diste permiso para ver tu ubicación")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/** hacia dónde se va de a a b, en grados (0 = norte, 90 = este) */
export function rumboEntre(a: Punto, b: Punto) {
  const f1 = (a.lat * Math.PI) / 180;
  const f2 = (b.lat * Math.PI) / 180;
  const dl = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** "350 m", "1,2 km" */
export const distancia = (kms: number) => (kms < 1 ? `${Math.max(10, Math.round((kms * 1000) / 10) * 10)} m` : `${kms.toFixed(1).replace(".", ",")} km`);
