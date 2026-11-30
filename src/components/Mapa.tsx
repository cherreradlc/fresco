"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef, useState } from "react";

/**
 * Un mapa dentro de la app (OpenStreetMap con Leaflet): puntos numerados, el
 * recorrido dibujado y, si se pide, un punto que se puede arrastrar para
 * corregir dónde queda un cliente. Leaflet solo funciona en el navegador, así
 * que se carga después de abrir la página.
 */
export type Marca = {
  id: string;
  lat: number;
  lng: number;
  /** lo que va dentro del círculo: el número de la parada, o un ícono */
  etiqueta: string;
  tono: "pendiente" | "hecho" | "inicio" | "yo" | "siguiente";
  titulo: string;
  arrastrable?: boolean;
};

const COLORES: Record<Marca["tono"], string> = {
  siguiente: "background:#f4b52a;color:#22301a;border-color:#fff;width:34px;height:34px;font-size:15px",
  pendiente: "background:#3f6b22;color:#fbf7ee;border-color:#fff",
  hecho: "background:#c9cfc2;color:#5c6852;border-color:#fff",
  inicio: "background:#22301a;color:#fbf7ee;border-color:#fff",
  yo: "background:#2c7be5;color:#fff;border-color:#fff;width:18px;height:18px;font-size:0",
};

export default function Mapa({
  marcas,
  linea,
  alto = 300,
  onToque,
  onMover,
  className = "",
}: {
  marcas: Marca[];
  linea?: [number, number][];
  alto?: number;
  onToque?: (id: string) => void;
  onMover?: (id: string, lat: number, lng: number) => void;
  className?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<Leaflet.Map | null>(null);
  const capa = useRef<Leaflet.LayerGroup | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const [cargado, setCargado] = useState(false);
  // las funciones más recientes, sin volver a dibujar el mapa por ellas
  const avisos = useRef({ onToque, onMover });
  useEffect(() => {
    avisos.current = { onToque, onMover };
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
      mapa.current = m;
      setCargado(true);
    });
    return () => {
      vivo = false;
      mapa.current?.stop();
      mapa.current?.remove();
      mapa.current = null;
    };
  }, []);

  // dibujar puntos y recorrido cada vez que cambian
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
      const lado = x.tono === "siguiente" ? 34 : x.tono === "yo" ? 18 : 28;
      const icono = Lf.divIcon({
        className: "",
        html: `<div style="box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:999px;border:2.5px solid;font:700 13px/1 system-ui,sans-serif;box-shadow:0 3px 10px rgba(0,0,0,.35);${COLORES[x.tono]}">${x.etiqueta}</div>`,
        iconSize: [lado, lado],
        iconAnchor: [lado / 2, lado / 2],
      });
      const mk = Lf.marker([x.lat, x.lng], { icon: icono, draggable: !!x.arrastrable, title: x.titulo, zIndexOffset: x.tono === "siguiente" ? 1000 : x.tono === "hecho" ? -100 : 0, keyboard: true })
        .bindTooltip(x.titulo, { direction: "top", offset: [0, -16] })
        .addTo(capa.current);
      mk.on("click", () => avisos.current.onToque?.(x.id));
      mk.on("dragend", () => {
        const p = mk.getLatLng();
        avisos.current.onMover?.(x.id, p.lat, p.lng);
      });
    }
    const puntos: [number, number][] = [...marcas.map((x) => [x.lat, x.lng] as [number, number]), ...(linea ?? [])];
    // sin animación: si se cambia de pantalla a mitad de un zoom, Leaflet falla al terminarlo
    if (puntos.length === 1) m.setView(puntos[0], 16, { animate: false });
    else if (puntos.length > 1) m.fitBounds(Lf.latLngBounds(puntos), { padding: [28, 28], maxZoom: 16, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargado, firma]);

  return (
    <div className={`relative isolate overflow-hidden rounded-[18px] border border-linea bg-cascara ${className}`} style={{ height: alto }}>
      <div ref={caja} className="absolute inset-0 z-0" role="region" aria-label="Mapa" />
      {!cargado && <p className="absolute inset-0 flex items-center justify-center text-[14px] text-tinta-suave">Cargando mapa…</p>}
    </div>
  );
}
