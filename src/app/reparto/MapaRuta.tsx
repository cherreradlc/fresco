"use client";

import { useEffect, useRef, useState } from "react";
import Mapa, { type Marca, type Modo, type Yo } from "@/components/Mapa";
import { useDatos } from "@/lib/datos";
import { calcularRuta, distancia, esperar, km, miUbicacion, rumboEntre, ubicar, type Punto } from "@/lib/geo";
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
  // desde dónde sale: lo último que eligió hoy, o la bodega si hay
  const [salida, setSalida] = useState<"bodega" | "yo">(ruta?.desde ?? (datos.bodega ? "bodega" : "yo"));
  const [estado, setEstado] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [yo, setYo] = useState<Yo | null>(null);
  // "completa" se ve toda la ruta; "seguir" el mapa se acerca y va con la flecha (como en Waze)
  const [modo, setModo] = useState<Modo>("completa");
  const previo = useRef<Yo | null>(null);

  /** una posición nueva: hacia dónde va sale del GPS o, si no lo da, de cómo se movió */
  function moverYo(c: GeolocationCoordinates) {
    const ahora = { lat: c.latitude, lng: c.longitude };
    const antes = previo.current;
    let rumbo = antes?.rumbo ?? null;
    if (c.heading != null && !Number.isNaN(c.heading) && (c.speed ?? 0) > 0.7) rumbo = c.heading;
    else if (antes && km(antes, ahora) > 0.008) rumbo = rumboEntre(antes, ahora);
    // se guarda la posición de referencia solo cuando hubo movimiento real
    const nuevo = { ...ahora, rumbo };
    if (!antes || km(antes, ahora) > 0.008) previo.current = nuevo;
    setYo(nuevo);
  }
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
      (p) => moverYo(p.coords),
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
        moverYo(p.coords);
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
    ...(ruta
      ? [{ id: "inicio", lat: ruta.inicio.lat, lng: ruta.inicio.lng, etiqueta: ruta.desde === "bodega" ? "B" : "▶", tono: "inicio" as const, titulo: ruta.desde === "bodega" ? "Bodega (salida)" : "Desde aquí" }]
      : datos.bodega
        ? [{ id: "inicio", lat: datos.bodega.lat, lng: datos.bodega.lng, etiqueta: "B", tono: "inicio" as const, titulo: `Bodega: ${datos.bodega.direccion}` }]
        : []),
    ...entregados.flatMap((p) => {
      const l = lugar(p);
      return l ? [{ id: p.id, ...l, etiqueta: "✓", tono: "hecho" as const, titulo: `${cliente(p.clienteId)?.nombre} · entregado` }] : [];
    }),
    ...pendientes.flatMap((p, i) => {
      const l = lugar(p);
      return l ? [{ id: p.id, ...l, etiqueta: String(i + 1), tono: i === 0 ? ("siguiente" as const) : ("pendiente" as const), titulo: `${i + 1}. ${cliente(p.clienteId)?.nombre}` }] : [];
    }),
  ];

  return (
    <section data-guia="mapa" className="mt-4 scroll-mt-20">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-[18px] font-semibold">Mapa de la ruta</h2>
        <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} className="text-[14px] font-medium text-palta">
          {abierto ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      {abierto && (
        <>
          <Mapa marcas={marcas} linea={ruta?.linea} yo={yo} modo={modo} onModo={setModo} alto={modo === "completa" ? 230 : 480} onToque={(id) => id !== "inicio" && onToque(id)}>
            {/* las dos vistas */}
            <div className="absolute top-2.5 right-2.5 z-[500] flex overflow-hidden rounded-full border border-black/10 bg-white text-[13px] font-semibold shadow-[0_4px_14px_-4px_rgb(0_0_0/0.35)]" role="group" aria-label="Vista del mapa">
              <button type="button" aria-pressed={modo === "completa"} onClick={() => setModo("completa")} className={`px-3 py-2 ${modo === "completa" ? "bg-tinta text-crema" : "text-tinta"}`}>
                Ruta completa
              </button>
              <button
                type="button"
                aria-pressed={modo !== "completa"}
                onClick={() => {
                  if (permiso !== "activa") activarUbicacion();
                  setModo("seguir");
                  // el mapa queda arriba y a la vista, como pantalla de navegación
                  document.querySelector('[data-guia="mapa"]')?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                }}
                className={`px-3 py-2 ${modo !== "completa" ? "bg-[#2c7be5] text-white" : "text-tinta"}`}
              >
                🧭 Seguirme
              </button>
            </div>
            {/* movió el mapa con el dedo: volver a centrarse */}
            {modo === "libre" && (
              <button type="button" onClick={() => setModo("seguir")} className="absolute right-2.5 bottom-[106px] z-[500] rounded-full bg-[#2c7be5] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_6px_16px_-4px_rgb(0_0_0/0.4)]">
                ◎ Centrar
              </button>
            )}
            {/* la próxima entrega, abajo, como en una app de navegación */}
            {modo !== "completa" && pendientes[0] && <Proxima pedido={pendientes[0]} yo={yo} lugar={lugar(pendientes[0])} nombre={cliente(pendientes[0].clienteId)?.nombre ?? ""} direccion={cliente(pendientes[0].clienteId)?.direccion ?? ""} onEntregar={() => { setModo("completa"); onToque(pendientes[0].id); }} />}
          </Mapa>
          <Ubicacion permiso={permiso} onActivar={activarUbicacion} />
          {/* desde dónde sale la ruta: la bodega (la pone el administrador) o donde está el repartidor ahora */}
          <fieldset className="mt-3">
            <legend className="mb-1.5 text-[14px] font-medium">¿Desde dónde sales?</legend>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={salida === "bodega"} disabled={!datos.bodega} onClick={() => setSalida("bodega")}
                className={`toque flex min-h-14 flex-col items-start justify-center rounded-[14px] px-3.5 py-2 text-left disabled:opacity-50 ${salida === "bodega" ? "bg-tinta text-crema" : "border border-linea bg-white"}`}>
                <span className="text-[14.5px] font-semibold"><span aria-hidden="true">🏠 </span>Bodega</span>
                <span className={`w-full truncate text-[12px] ${salida === "bodega" ? "opacity-80" : "text-tinta-suave"}`}>{datos.bodega?.direccion ?? "Sin dirección todavía"}</span>
              </button>
              <button type="button" aria-pressed={salida === "yo"} disabled={permiso === "insegura" || permiso === "no-hay" || permiso === "bloqueada"} onClick={() => setSalida("yo")}
                className={`toque flex min-h-14 flex-col items-start justify-center rounded-[14px] px-3.5 py-2 text-left disabled:opacity-50 ${salida === "yo" ? "bg-[#2c7be5] text-white" : "border border-linea bg-white"}`}>
                <span className="text-[14.5px] font-semibold"><span aria-hidden="true">📍 </span>Donde estoy</span>
                <span className={`text-[12px] ${salida === "yo" ? "opacity-85" : "text-tinta-suave"}`}>Mi ubicación actual</span>
              </button>
            </div>
            {!datos.bodega && (
              <p className="mt-1.5 text-[13px] text-tinta-suave">
                {usuario?.rol === "admin" ? "Pon la dirección de la bodega en Panel › Punto de partida." : "Un administrador todavía no pone la dirección de la bodega."}
              </p>
            )}
          </fieldset>
          {ruta && pendientes.length > 0 && (
            <p className="cifra mt-2 text-[13.5px] text-tinta-suave">
              {ruta.km.toFixed(1).replace(".", ",")} km{ruta.minutos ? ` · unos ${ruta.minutos} min manejando` : ""} · desde {ruta.desde === "bodega" ? "la bodega" : "tu ubicación"} · siguiente: <strong className="text-tinta">{cliente(pendientes[0].clienteId)?.nombre}</strong>
            </p>
          )}
          <button type="button" disabled={trabajando || !pendientes.length} onClick={() => calcular(salida)}
            className="toque mt-2 h-12 w-full rounded-[14px] bg-palta text-[15px] font-semibold text-crema disabled:opacity-50">
            {ruta ? "Volver a ordenar mi ruta" : "Ordenar mi ruta"}
          </button>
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

/** La barra de abajo en modo navegación: a quién se va, a qué distancia, y entregar al llegar. */
function Proxima({ yo, lugar, nombre, direccion, onEntregar }: { pedido: Pedido; yo: Yo | null; lugar: Punto | null; nombre: string; direccion: string; onEntregar: () => void }) {
  const d = yo && lugar ? km(yo, lugar) : null;
  const llego = d != null && d < 0.08;
  return (
    <div className={`absolute inset-x-2.5 bottom-7 z-[500] flex items-center gap-3 rounded-[16px] px-4 py-3 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.45)] ${llego ? "bg-palta text-crema" : "bg-tinta text-crema"}`} aria-live="polite">
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] opacity-75">{llego ? "Llegaste" : "Siguiente entrega"}</span>
        <span className="block truncate text-[16px] font-semibold">{nombre}</span>
        <span className="block truncate text-[12.5px] opacity-75">{direccion}</span>
      </span>
      {llego ? (
        <button type="button" onClick={onEntregar} className="toque shrink-0 rounded-full bg-yema px-4 py-2.5 text-[14px] font-semibold text-tinta">Entregar</button>
      ) : (
        <span className="cifra shrink-0 text-right font-display text-[22px] leading-none font-semibold">{d != null ? distancia(d) : "—"}</span>
      )}
    </div>
  );
}

