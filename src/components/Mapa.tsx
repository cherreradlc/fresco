"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type * as ML from "maplibre-gl";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Un mapa dentro de la app, pintado con los colores de Fresco (crema, verde
 * palta y amarillo yema). Es un mapa vectorial (MapLibre + OpenFreeMap,
 * ambos gratis), así que puede girar y cambiar de colores.
 *
 * Dos formas de mirar (como en las apps de navegación):
 * - "completa": se ve toda la ruta, con el norte arriba;
 * - "seguir": el mapa se acerca, se inclina un poco y gira con la persona:
 *   hacia donde va queda siempre arriba. Si mueve el mapa con el dedo pasa a
 *   "libre" (avisa con onModo) hasta que vuelva a pedir que la siga.
 *
 * Solo funciona en el navegador, así que se carga después de abrir la página.
 */
export type Marca = {
  id: string;
  lat: number;
  lng: number;
  /** lo que va dentro del círculo: el número de la parada, o un ícono */
  etiqueta: string;
  tono: "pendiente" | "hecho" | "inicio" | "siguiente";
  titulo: string;
  arrastrable?: boolean;
};

export type Yo = { lat: number; lng: number; /** hacia dónde va, en grados (0 = norte) */ rumbo: number | null };
export type Modo = "completa" | "seguir" | "libre";

const ESTILO = "https://tiles.openfreemap.org/styles/positron";

const COLORES: Record<Marca["tono"], string> = {
  siguiente: "background:#f4b52a;color:#22301a;width:34px;height:34px;font-size:15px",
  pendiente: "background:#3f6b22;color:#fbf7ee",
  hecho: "background:#c9cfc2;color:#5c6852",
  inicio: "background:#22301a;color:#fbf7ee",
};

// la flecha azul de navegación (con un halo que respira, salvo con "reducir movimiento")
const FLECHA = `
<span class="fresco-yo-halo"></span>
<svg class="fresco-yo-flecha" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
  <circle cx="20" cy="20" r="15" fill="#2c7be5" stroke="#fff" stroke-width="3"/>
  <path d="M20 9 L27.5 27 L20 23 L12.5 27 Z" fill="#fff"/>
</svg>`;

/** Los colores de la app sobre el mapa base: cada capa según lo que dibuja. */
function pintar(m: ML.Map) {
  const set = (id: string, prop: string, valor: string | number) => {
    try {
      m.setPaintProperty(id, prop as Parameters<ML.Map["setPaintProperty"]>[1], valor);
    } catch {}
  };
  for (const capa of m.getStyle().layers) {
    const id = capa.id;
    if (capa.type === "background") set(id, "background-color", "#f6f1e4");
    else if (capa.type === "fill") {
      if (/water/.test(id)) set(id, "fill-color", "#c9e2e3");
      else if (/park|wood|grass/.test(id)) set(id, "fill-color", "#dcebc4");
      else if (/building/.test(id)) {
        set(id, "fill-color", "#eadfc8");
        set(id, "fill-outline-color", "#dccfb2");
      } else if (/residential/.test(id)) set(id, "fill-color", "#f1e9d8");
      else if (/aeroway|pier/.test(id)) set(id, "fill-color", "#ece4d1");
    } else if (capa.type === "line") {
      if (/waterway/.test(id)) set(id, "line-color", "#b3d5d7");
      else if (/motorway.*casing/.test(id)) set(id, "line-color", "#d99a1e");
      else if (/motorway/.test(id)) set(id, "line-color", "#f4b52a");
      else if (/major_casing/.test(id)) set(id, "line-color", "#e6c886");
      else if (/major/.test(id)) set(id, "line-color", "#fdecc0");
      else if (/minor|path|pier/.test(id)) set(id, "line-color", "#ffffff");
      else if (/railway/.test(id)) set(id, "line-color", "#c7bea9");
      else if (/boundary/.test(id)) set(id, "line-color", "#b9b09a");
      else if (/aeroway/.test(id)) set(id, "line-color", "#e4dbc6");
    } else if (capa.type === "symbol") {
      set(id, "text-color", /water/.test(id) ? "#4f7f83" : /label_(city|town|state|country)/.test(id) ? "#22301a" : "#4a5640");
      set(id, "text-halo-color", "#fbf7ee");
      set(id, "text-halo-width", 1.4);
    }
  }
}

export default function Mapa({
  marcas,
  linea,
  yo,
  modo = "completa",
  onModo,
  alto = 300,
  onToque,
  onMover,
  className = "",
  children,
}: {
  marcas: Marca[];
  linea?: [number, number][];
  yo?: Yo | null;
  modo?: Modo;
  onModo?: (m: Modo) => void;
  alto?: number;
  onToque?: (id: string) => void;
  onMover?: (id: string, lat: number, lng: number) => void;
  className?: string;
  /** botones o avisos encima del mapa */
  children?: ReactNode;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<ML.Map | null>(null);
  const ml = useRef<typeof ML | null>(null);
  const puntos = useRef<ML.Marker[]>([]);
  const flecha = useRef<ML.Marker | null>(null);
  const [cargado, setCargado] = useState(false);
  const [falla, setFalla] = useState(false);
  // si tarda mucho (señal débil) o no hay internet, se explica en vez de quedar en blanco
  const [lento, setLento] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLento(true), 8000);
    return () => clearTimeout(t);
  }, []);
  // lo más reciente, sin volver a dibujar el mapa por ello
  const ultimo = useRef({ onToque, onMover, onModo, modo, yo, marcas, linea });
  useEffect(() => {
    ultimo.current = { onToque, onMover, onModo, modo, yo, marcas, linea };
  });

  // crear el mapa una sola vez
  useEffect(() => {
    let vivo = true;
    import("maplibre-gl").then((mod) => {
      if (!vivo || !caja.current || mapa.current) return;
      ml.current = mod;
      mod.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      let m: ML.Map;
      try {
        m = new mod.Map({ container: caja.current, style: ESTILO, center: [-71.26, -29.92], zoom: 11.5, attributionControl: { compact: true }, maxPitch: 60 });
      } catch {
        setFalla(true); // sin WebGL
        return;
      }
      m.addControl(new mod.NavigationControl({ showCompass: true, visualizePitch: true }), "top-left");
      // si mueve el mapa con el dedo mientras lo sigue, deja de seguirlo
      m.on("dragstart", () => ultimo.current.modo === "seguir" && ultimo.current.onModo?.("libre"));
      m.on("load", () => {
        if (!vivo) return;
        pintar(m);
        // los créditos del mapa quedan como el botón ⓘ (se abren al tocarlo)
        setTimeout(() => caja.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"), 50);
        m.addSource("ruta", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "ruta-borde", type: "line", source: "ruta", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } });
        m.addLayer({ id: "ruta", type: "line", source: "ruta", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#3f6b22", "line-width": 5 } });
        setCargado(true);
      });
      mapa.current = m;
    });
    return () => {
      vivo = false;
      mapa.current?.remove();
      mapa.current = null;
      flecha.current = null;
      puntos.current = [];
    };
  }, []);

  // dibujar paradas y recorrido cada vez que cambian
  const firma = JSON.stringify([marcas, linea?.length, linea?.[0], linea?.at(-1)]);
  useEffect(() => {
    const m = mapa.current;
    const mod = ml.current;
    if (!cargado || !m || !mod) return;
    (m.getSource("ruta") as ML.GeoJSONSource | undefined)?.setData(
      linea && linea.length > 1
        ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: linea.map(([lat, lng]) => [lng, lat]) } }
        : { type: "FeatureCollection", features: [] },
    );
    puntos.current.forEach((p) => p.remove());
    puntos.current = marcas.map((x) => {
      const el = document.createElement("button");
      el.type = "button";
      el.title = x.titulo;
      el.setAttribute("aria-label", x.titulo);
      el.className = "fresco-punto";
      el.style.cssText = `display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:999px;border:2.5px solid #fff;font:700 13px/1 system-ui,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.35);cursor:pointer;padding:0;${COLORES[x.tono]}`;
      el.textContent = x.etiqueta;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        ultimo.current.onToque?.(x.id);
      });
      const mk = new mod.Marker({ element: el, draggable: !!x.arrastrable }).setLngLat([x.lng, x.lat]).addTo(m);
      if (x.tono === "siguiente") el.style.zIndex = "2";
      if (x.tono === "hecho") el.style.zIndex = "0";
      mk.on("dragend", () => {
        const p = mk.getLngLat();
        ultimo.current.onMover?.(x.id, p.lat, p.lng);
      });
      return mk;
    });
    if (ultimo.current.modo === "completa") encuadrar(m, mod, ultimo.current, false);
  }, [cargado, firma]); // eslint-disable-line react-hooks/exhaustive-deps

  // la flecha: se desliza a la nueva posición, apunta hacia donde va, y el mapa la sigue girando con ella
  const yoLat = yo?.lat;
  const yoLng = yo?.lng;
  const rumbo = yo?.rumbo ?? null;
  useEffect(() => {
    const m = mapa.current;
    const mod = ml.current;
    if (!cargado || !m || !mod || yoLat == null || yoLng == null) return;
    if (!flecha.current) {
      const el = document.createElement("div");
      el.className = "fresco-yo";
      el.innerHTML = FLECHA;
      // alineada con el mapa: si el mapa gira, la flecha gira con él
      flecha.current = new mod.Marker({ element: el, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat([yoLng, yoLat]).addTo(m);
    }
    const f = flecha.current;
    f.setRotation(rumbo ?? 0);
    f.getElement().querySelector("path")?.setAttribute("opacity", rumbo == null ? "0" : "1");
    // deslizar en ~0,8 s (de golpe con "reducir movimiento" o si saltó lejos)
    const desde = f.getLngLat();
    let cuadro = 0;
    if (sinMovimiento() || desde.distanceTo(new mod.LngLat(yoLng, yoLat)) > 500) f.setLngLat([yoLng, yoLat]);
    else {
      const t0 = performance.now();
      const paso = (t: number) => {
        const k = Math.min(1, (t - t0) / 800);
        f.setLngLat([desde.lng + (yoLng - desde.lng) * k, desde.lat + (yoLat - desde.lat) * k]);
        if (k < 1) cuadro = requestAnimationFrame(paso);
      };
      cuadro = requestAnimationFrame(paso);
    }
    if (ultimo.current.modo === "seguir") seguir(m, { lat: yoLat, lng: yoLng, rumbo });
    return () => cancelAnimationFrame(cuadro);
  }, [cargado, yoLat, yoLng, rumbo]);

  // cambiar de vista; y si el mapa cambia de alto, hay que avisarle
  useEffect(() => {
    const m = mapa.current;
    const mod = ml.current;
    if (!cargado || !m || !mod) return;
    const t = setTimeout(() => {
      m.resize();
      const y = ultimo.current.yo;
      if (modo === "completa") encuadrar(m, mod, ultimo.current, !sinMovimiento());
      else if (modo === "seguir" && y) seguir(m, y);
    }, 320); // después de que el mapa termina de crecer o achicarse
    return () => clearTimeout(t);
  }, [cargado, modo, alto]);

  return (
    <div className={`relative isolate overflow-hidden rounded-[18px] border border-linea bg-[#f6f1e4] transition-[height] duration-300 motion-reduce:transition-none ${className}`} style={{ height: alto }}>
      <div ref={caja} className="z-0 h-full w-full" role="region" aria-label="Mapa" data-ruta={linea?.length ?? 0} />
      {!cargado && <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[14px] text-tinta-suave">{falla
            ? "Este teléfono no puede mostrar el mapa."
            : typeof navigator !== "undefined" && !navigator.onLine
              ? "Sin señal: el mapa aparece cuando vuelva la conexión. La lista de abajo funciona igual."
              : lento
                ? "El mapa está tardando (¿señal débil?). La lista de abajo funciona igual."
                : "Cargando mapa…"}</p>}
      {children}
    </div>
  );
}

const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** ir con la persona: cerca, un poco inclinado, y hacia donde va arriba (con espacio adelante, como Waze) */
function seguir(m: ML.Map, y: Yo) {
  m.easeTo({
    center: [y.lng, y.lat],
    bearing: y.rumbo ?? m.getBearing(),
    zoom: Math.max(m.getZoom(), 17),
    pitch: 45,
    padding: { top: 0, bottom: Math.round(m.getContainer().clientHeight * 0.35), left: 0, right: 0 },
    duration: sinMovimiento() ? 0 : 900,
    essential: true,
  });
}

/** ver toda la ruta, con el norte arriba */
function encuadrar(m: ML.Map, mod: typeof ML, d: { marcas: Marca[]; linea?: [number, number][]; yo?: Yo | null }, animar: boolean) {
  const pts: [number, number][] = [...d.marcas.map((x) => [x.lng, x.lat] as [number, number]), ...(d.linea ?? []).map(([lat, lng]) => [lng, lat] as [number, number]), ...(d.yo ? [[d.yo.lng, d.yo.lat] as [number, number]] : [])];
  const quieto = { duration: animar ? 700 : 0, bearing: 0, pitch: 0, padding: { top: 56, bottom: 36, left: 36, right: 36 } };
  if (pts.length === 1) m.easeTo({ ...quieto, center: pts[0], zoom: 16 });
  else if (pts.length > 1) {
    const b = new mod.LngLatBounds(pts[0], pts[0]);
    pts.forEach((p) => b.extend(p));
    m.fitBounds(b, { ...quieto, maxZoom: 16 });
  }
}
