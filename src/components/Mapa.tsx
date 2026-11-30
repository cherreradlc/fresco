"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Un mapa dentro de la app (OpenStreetMap con Leaflet): puntos numerados, el
 * recorrido dibujado, la flecha de "tú estás aquí" y, si se pide, un punto
 * que se puede arrastrar para corregir dónde queda un cliente.
 *
 * Dos formas de mirar (como en las apps de navegación):
 * - "completa": se ve toda la ruta;
 * - "seguir": el mapa se acerca y va siguiendo la flecha mientras se mueve.
 *   Si la persona mueve el mapa con el dedo pasa a "libre" (avisa con onModo)
 *   hasta que vuelva a pedir que la siga.
 *
 * Leaflet solo funciona en el navegador, así que se carga después de abrir la página.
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

const COLORES: Record<Marca["tono"], string> = {
  siguiente: "background:#f4b52a;color:#22301a;border-color:#fff;width:34px;height:34px;font-size:15px",
  pendiente: "background:#3f6b22;color:#fbf7ee;border-color:#fff",
  hecho: "background:#c9cfc2;color:#5c6852;border-color:#fff",
  inicio: "background:#22301a;color:#fbf7ee;border-color:#fff",
};

// la flecha azul de navegación (con un halo que respira, salvo con "reducir movimiento")
const FLECHA = `
<div class="fresco-yo">
  <span class="fresco-yo-halo"></span>
  <svg class="fresco-yo-flecha" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
    <circle cx="20" cy="20" r="15" fill="#2c7be5" stroke="#fff" stroke-width="3"/>
    <path d="M20 9 L27.5 27 L20 23 L12.5 27 Z" fill="#fff"/>
  </svg>
</div>`;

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
  const mapa = useRef<Leaflet.Map | null>(null);
  const capa = useRef<Leaflet.LayerGroup | null>(null);
  const flecha = useRef<Leaflet.Marker | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const [cargado, setCargado] = useState(false);
  // lo más reciente, sin volver a dibujar el mapa por ello
  const ultimo = useRef({ onToque, onMover, onModo, modo, yo, marcas, linea });
  useEffect(() => {
    ultimo.current = { onToque, onMover, onModo, modo, yo, marcas, linea };
  });

  // crear el mapa una sola vez
  useEffect(() => {
    let vivo = true;
    import("leaflet").then((mod) => {
      if (!vivo || !caja.current || mapa.current) return;
      L.current = mod;
      const m = mod.map(caja.current, { zoomControl: true, attributionControl: true }).setView([-29.92, -71.26], 12);
      mod.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      capa.current = mod.layerGroup().addTo(m);
      // si mueve el mapa con el dedo mientras lo sigue, deja de seguirlo
      m.on("dragstart", () => ultimo.current.modo === "seguir" && ultimo.current.onModo?.("libre"));
      mapa.current = m;
      setCargado(true);
    });
    return () => {
      vivo = false;
      mapa.current?.stop();
      mapa.current?.remove();
      mapa.current = null;
      flecha.current = null;
    };
  }, []);

  // dibujar paradas y recorrido cada vez que cambian
  const firma = JSON.stringify([marcas, linea?.length, linea?.[0], linea?.at(-1)]);
  useEffect(() => {
    const m = mapa.current;
    const Lf = L.current;
    if (!cargado || !m || !Lf || !capa.current) return;
    capa.current.clearLayers();
    if (linea && linea.length > 1) {
      Lf.polyline(linea, { color: "#ffffff", weight: 8, opacity: 0.9 }).addTo(capa.current);
      Lf.polyline(linea, { color: "#3f6b22", weight: 4.5, opacity: 0.95 }).addTo(capa.current);
    }
    for (const x of marcas) {
      // el círculo mide lo mismo que su caja, así se puede tocar entero
      const lado = x.tono === "siguiente" ? 34 : 28;
      const icono = Lf.divIcon({
        className: "",
        html: `<div style="box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:999px;border:2.5px solid;font:700 13px/1 system-ui,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.35);${COLORES[x.tono]}">${x.etiqueta}</div>`,
        iconSize: [lado, lado],
        iconAnchor: [lado / 2, lado / 2],
      });
      const mk = Lf.marker([x.lat, x.lng], { icon: icono, draggable: !!x.arrastrable, title: x.titulo, zIndexOffset: x.tono === "siguiente" ? 1000 : x.tono === "hecho" ? -100 : 0, keyboard: true })
        .bindTooltip(x.titulo, { direction: "top", offset: [0, -16] })
        .addTo(capa.current);
      mk.on("click", () => ultimo.current.onToque?.(x.id));
      mk.on("dragend", () => {
        const p = mk.getLatLng();
        ultimo.current.onMover?.(x.id, p.lat, p.lng);
      });
    }
    if (ultimo.current.modo === "completa") encuadrar(m, Lf, ultimo.current);
  }, [cargado, firma]); // eslint-disable-line react-hooks/exhaustive-deps

  // la flecha: se desliza a la nueva posición y gira hacia donde va
  const yoLat = yo?.lat;
  const yoLng = yo?.lng;
  const rumbo = yo?.rumbo ?? null;
  useEffect(() => {
    const m = mapa.current;
    const Lf = L.current;
    if (!cargado || !m || !Lf || yoLat == null || yoLng == null) return;
    const destino = Lf.latLng(yoLat, yoLng);
    if (!flecha.current) {
      flecha.current = Lf.marker(destino, { icon: Lf.divIcon({ className: "", html: FLECHA, iconSize: [40, 40], iconAnchor: [20, 20] }), interactive: false, zIndexOffset: 2000, keyboard: false }).addTo(m);
    }
    const f = flecha.current;
    const svg = f.getElement()?.querySelector<SVGElement>(".fresco-yo-flecha");
    if (svg) {
      // sin rumbo (detenido) se ve solo el círculo
      svg.style.transform = rumbo == null ? "" : `rotate(${rumbo}deg)`;
      svg.querySelector("path")?.setAttribute("opacity", rumbo == null ? "0" : "1");
    }
    // deslizar en ~0,8 s (de golpe con "reducir movimiento" o si saltó lejos)
    const desde = f.getLatLng();
    let cuadro = 0;
    if (sinMovimiento() || desde.distanceTo(destino) > 500) f.setLatLng(destino);
    else {
      const t0 = performance.now();
      const paso = (t: number) => {
        const k = Math.min(1, (t - t0) / 800);
        f.setLatLng([desde.lat + (destino.lat - desde.lat) * k, desde.lng + (destino.lng - desde.lng) * k]);
        if (k < 1) cuadro = requestAnimationFrame(paso);
      };
      cuadro = requestAnimationFrame(paso);
    }
    if (ultimo.current.modo === "seguir") m.panTo(destino, { animate: !sinMovimiento(), duration: 0.8 });
    return () => cancelAnimationFrame(cuadro);
  }, [cargado, yoLat, yoLng, rumbo]);

  // cambiar de vista; y si el mapa cambia de alto, Leaflet tiene que saberlo
  useEffect(() => {
    const m = mapa.current;
    const Lf = L.current;
    if (!cargado || !m || !Lf) return;
    const t = setTimeout(() => {
      m.invalidateSize({ animate: false });
      const y = ultimo.current.yo;
      if (modo === "completa") encuadrar(m, Lf, ultimo.current);
      else if (modo === "seguir" && y) m.setView([y.lat, y.lng], Math.max(m.getZoom(), 17), { animate: !sinMovimiento() });
    }, 320); // después de que el mapa termina de crecer o achicarse
    return () => clearTimeout(t);
  }, [cargado, modo, alto]);

  return (
    <div className={`relative isolate overflow-hidden rounded-[18px] border border-linea bg-cascara transition-[height] duration-300 motion-reduce:transition-none ${className}`} style={{ height: alto }}>
      <div ref={caja} className="absolute inset-0 z-0" role="region" aria-label="Mapa" />
      {!cargado && <p className="absolute inset-0 flex items-center justify-center text-[14px] text-tinta-suave">Cargando mapa…</p>}
      {children}
    </div>
  );
}

const sinMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** ver toda la ruta (sin animación: si se cambia de pantalla a mitad de un zoom, Leaflet falla) */
function encuadrar(m: Leaflet.Map, Lf: typeof Leaflet, d: { marcas: Marca[]; linea?: [number, number][]; yo?: Yo | null }) {
  const puntos: [number, number][] = [...d.marcas.map((x) => [x.lat, x.lng] as [number, number]), ...(d.linea ?? []), ...(d.yo ? [[d.yo.lat, d.yo.lng] as [number, number]] : [])];
  if (puntos.length === 1) m.setView(puntos[0], 16, { animate: false });
  else if (puntos.length > 1) m.fitBounds(Lf.latLngBounds(puntos), { padding: [28, 28], maxZoom: 16, animate: false });
}
