"use client";

import { useEffect, useState } from "react";
import Mapa, { type Marca } from "@/components/Mapa";
import { useDatos } from "@/lib/datos";
import { calcularRuta, esperar, miUbicacion, ubicar, type Punto } from "@/lib/geo";
import { diaClave, type Pedido } from "@/lib/tipos";

/**
 * El mapa de la ruta del repartidor, dentro de la app. Calcula en qué orden
 * conviene entregar (saliendo de la bodega o de donde está) y dibuja el
 * recorrido por las calles. El orden queda guardado para el día: la lista de
 * entregas lo sigue, y cada entrega hecha se pone gris en el mapa.
 */
export type RutaGuardada = {
  /** pedidos en el orden de entrega */
  ids: string[];
  linea: [number, number][];
  km: number;
  minutos: number | null;
  fuente: "calles" | "aprox";
  inicio: Punto;
  desde: "bodega" | "yo";
};

export const claveRuta = (usuarioId: string) => `fresco:ruta:${usuarioId}:${diaClave(new Date())}`;

export function leerRuta(usuarioId: string): RutaGuardada | null {
  try {
    return JSON.parse(localStorage.getItem(claveRuta(usuarioId)) ?? "null");
  } catch {
    return null;
  }
}

export default function MapaRuta({
  pendientes,
  entregados,
  ruta,
  onRuta,
  onToque,
}: {
  /** ya ordenados como se van a mostrar */
  pendientes: Pedido[];
  entregados: Pedido[];
  ruta: RutaGuardada | null;
  onRuta: (r: RutaGuardada) => void;
  onToque: (pedidoId: string) => void;
}) {
  const { datos, usuario, ubicarCliente } = useDatos();
  const [estado, setEstado] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [yo, setYo] = useState<Punto | null>(null);
  const [abierto, setAbierto] = useState(true);
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id);
  const lugar = (p: Pedido) => {
    const c = cliente(p.clienteId);
    return c?.lat != null && c?.lng != null ? { lat: c.lat, lng: c.lng } : null;
  };

  /*
   * La ubicación del teléfono. Los navegadores solo la entregan en páginas
   * seguras (https) y después de que la persona dice que sí; aquí se ve en
   * qué estado está y hay un botón para activarla.
   */
  const [permiso, setPermiso] = useState<Permiso>(() =>
    !window.isSecureContext ? "insegura" : !("geolocation" in navigator) ? "no-hay" : "pedir",
  );

  // si ya la había permitido antes, se activa sola; si la bloqueó, se avisa
  useEffect(() => {
    if (permiso !== "pedir" || !navigator.permissions?.query) return;
    let estadoPermiso: PermissionStatus | null = null;
    const leer = () => estadoPermiso && setPermiso(estadoPermiso.state === "granted" ? "activa" : estadoPermiso.state === "denied" ? "bloqueada" : "pedir");
    navigator.permissions
      .query({ name: "geolocation" })
      .then((s) => {
        estadoPermiso = s;
        leer();
        s.addEventListener("change", leer);
      })
      .catch(() => {});
    return () => estadoPermiso?.removeEventListener("change", leer);
  }, [permiso]);

  // mi posición en el mapa mientras está abierto y activada
  useEffect(() => {
    if (!abierto || permiso !== "activa") return;
    const id = navigator.geolocation.watchPosition(
      (p) => setYo({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => e.code === e.PERMISSION_DENIED && setPermiso("bloqueada"),
      { enableHighAccuracy: true, maximumAge: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [abierto, permiso]);

  /** pide el permiso (el navegador muestra su pregunta) */
  function activarUbicacion() {
    setEstado("Pidiendo tu ubicación… acepta en el aviso del navegador.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setYo({ lat: p.coords.latitude, lng: p.coords.longitude });
        setPermiso("activa");
        setEstado("");
      },
      (e) => {
        setPermiso(e.code === e.PERMISSION_DENIED ? "bloqueada" : "pedir");
        setEstado(e.code === e.PERMISSION_DENIED ? "" : "No se pudo obtener tu ubicación. Revisa que el GPS (ubicación) del teléfono esté encendido y vuelve a intentar.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function calcular(desde: "bodega" | "yo") {
    if (!usuario || trabajando) return;
    setTrabajando(true);
    try {
      // 1. dónde queda cada cliente (lo que falta se busca y se guarda)
      const faltan = [...new Set(pendientes.filter((p) => !lugar(p)).map((p) => p.clienteId))];
      const encontrados = new Map<string, Punto>();
      for (const [k, id] of faltan.entries()) {
        const c = cliente(id);
        if (!c?.direccion) continue;
        setEstado(`Buscando direcciones… ${k + 1} de ${faltan.length}`);
        try {
          const p = await ubicar(c.direccion);
          if (p) {
            encontrados.set(id, p);
            ubicarCliente(id, p.lat, p.lng);
          }
        } catch {}
        if (k < faltan.length - 1) await esperar(1100);
      }
      const conLugar = pendientes
        .map((p) => ({ p, punto: lugar(p) ?? encontrados.get(p.clienteId) ?? null }))
        .filter((x): x is { p: Pedido; punto: Punto } => !!x.punto);
      if (!conLugar.length) throw new Error("No encontré en el mapa ninguna dirección de hoy. Pide que revisen las direcciones.");

      // 2. desde dónde se sale
      let inicio: Punto | null = null;
      if (desde === "yo") {
        setEstado("Viendo dónde estás…");
        inicio = await miUbicacion().catch((e: Error) => {
          if (permiso !== "insegura") setPermiso("bloqueada");
          throw e;
        });
        setPermiso("activa");
      } else inicio = datos.bodega ?? null;
      if (!inicio) {
        setEstado("Viendo dónde estás…");
        inicio = await miUbicacion().catch(() => conLugar[0].punto);
        desde = "yo";
      }

      // 3. el orden y el recorrido
      setEstado("Calculando el mejor orden…");
      const r = await calcularRuta(inicio, conLugar.map((x) => x.punto));
      const ids = [...r.orden.map((i) => conLugar[i].p.id), ...pendientes.filter((p) => !conLugar.some((x) => x.p.id === p.id)).map((p) => p.id)];
      const nueva: RutaGuardada = { ids, linea: r.linea, km: r.km, minutos: r.minutos, fuente: r.fuente, inicio, desde };
      try {
        localStorage.setItem(claveRuta(usuario.id), JSON.stringify(nueva));
      } catch {}
      onRuta(nueva);
      setEstado(r.fuente === "aprox" ? "Sin conexión al servicio de calles: el orden se calculó por cercanía y el mapa une los puntos en línea recta." : "");
    } catch (e) {
      setEstado((e as Error).message);
    } finally {
      setTrabajando(false);
    }
  }

  const sinLugar = pendientes.filter((p) => !lugar(p));
  const marcas: Marca[] = [
    ...(ruta ? [{ id: "inicio", lat: ruta.inicio.lat, lng: ruta.inicio.lng, etiqueta: ruta.desde === "bodega" ? "B" : "▶", tono: "inicio" as const, titulo: ruta.desde === "bodega" ? "Bodega (salida)" : "Desde aquí" }] : []),
    ...entregados.flatMap((p) => {
      const l = lugar(p);
      return l ? [{ id: p.id, ...l, etiqueta: "✓", tono: "hecho" as const, titulo: `${cliente(p.clienteId)?.nombre} · entregado` }] : [];
    }),
    ...pendientes.flatMap((p, i) => {
      const l = lugar(p);
      return l ? [{ id: p.id, ...l, etiqueta: String(i + 1), tono: i === 0 ? ("siguiente" as const) : ("pendiente" as const), titulo: `${i + 1}. ${cliente(p.clienteId)?.nombre}` }] : [];
    }),
    ...(yo ? [{ id: "yo", ...yo, etiqueta: "", tono: "yo" as const, titulo: "Tú estás aquí" }] : []),
  ];

  return (
    <section data-guia="mapa" className="mt-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-[18px] font-semibold">Mapa de la ruta</h2>
        <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} className="text-[14px] font-medium text-palta">
          {abierto ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      {abierto && (
        <>
          <Mapa marcas={marcas} linea={ruta?.linea} alto={320} onToque={(id) => id !== "inicio" && id !== "yo" && onToque(id)} />
          <Ubicacion permiso={permiso} onActivar={activarUbicacion} />
          {ruta && pendientes.length > 0 && (
            <p className="cifra mt-2 text-[13.5px] text-tinta-suave">
              {ruta.km.toFixed(1).replace(".", ",")} km{ruta.minutos ? ` · unos ${ruta.minutos} min manejando` : ""} · siguiente: <strong className="text-tinta">{cliente(pendientes[0].clienteId)?.nombre}</strong>
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={trabajando || !pendientes.length} onClick={() => calcular("bodega")}
              className="toque h-12 rounded-[14px] bg-palta text-[14.5px] font-semibold text-crema disabled:opacity-50">
              {ruta ? "Reordenar desde bodega" : "Ordenar mi ruta"}
            </button>
            <button type="button" disabled={trabajando || !pendientes.length || permiso === "insegura" || permiso === "no-hay" || permiso === "bloqueada"} onClick={() => calcular("yo")}
              className="toque h-12 rounded-[14px] border border-linea bg-white text-[14.5px] font-semibold disabled:opacity-50">
              Desde donde estoy
            </button>
          </div>
          {estado && <p className="mt-2 text-[13.5px] text-tinta-suave" role="status">{estado}</p>}
          {sinLugar.length > 0 && !trabajando && (
            <p className="mt-2 text-[13.5px] text-[#8a5c00]">
              Sin ubicar en el mapa: {sinLugar.map((p) => cliente(p.clienteId)?.nombre).join(", ")}. {ruta ? "Quedan al final de la lista." : "Se buscan al ordenar la ruta."}
            </p>
          )}
        </>
      )}
    </section>
  );
}

type Permiso = "activa" | "pedir" | "bloqueada" | "insegura" | "no-hay";

/** El estado de la ubicación del teléfono, con el botón para activarla y qué hacer si está bloqueada. */
function Ubicacion({ permiso, onActivar }: { permiso: Permiso; onActivar: () => void }) {
  if (permiso === "activa")
    return (
      <p className="mt-2 flex items-center gap-2 text-[13.5px] font-medium text-palta" role="status">
        <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2c7be5] opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-3 w-3 rounded-full bg-[#2c7be5]" /></span>
        Tu ubicación está activa: eres el punto azul.
      </p>
    );
  if (permiso === "pedir")
    return (
      <button type="button" onClick={onActivar} className="toque mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#2c7be5] text-[15px] font-semibold text-white">
        📍 Activar mi ubicación
      </button>
    );
  return (
    <div className="mt-2 rounded-[14px] bg-yema-clara px-4 py-3 text-[13.5px] leading-relaxed text-[#6b4700]" role="status">
      {permiso === "bloqueada" ? (
        <>
          <strong>La ubicación está bloqueada para Fresco.</strong> Para activarla:
          <ol className="mt-1 list-decimal pl-5">
            <li>Revisa que la ubicación (GPS) del teléfono esté encendida.</li>
            <li>Toca el ícono a la izquierda de la dirección de la página (🔒 o ⓘ) › <strong>Permisos</strong> › <strong>Ubicación</strong> › <strong>Permitir</strong>.</li>
            <li>En iPhone: Ajustes › Safari › Ubicación › <strong>Preguntar</strong> o <strong>Permitir</strong>.</li>
            <li>Vuelve aquí y recarga la página.</li>
          </ol>
        </>
      ) : permiso === "insegura" ? (
        <>Este link de prueba no es seguro (empieza con http), y los teléfonos solo comparten la ubicación en links seguros (https). En la app publicada funciona sola.</>
      ) : (
        <>Este navegador no entrega la ubicación. Prueba con Chrome o Safari actualizados.</>
      )}
    </div>
  );
}
