"use client";

import Link from "next/link";
import { useState } from "react";
import Guia from "@/components/Guia";
import { GUIA_REPARTIDOR } from "@/lib/guias";
import MapaRuta, { leerRuta, type RutaGuardada } from "./MapaRuta";
import { Cargando, Etiqueta, Icono, Pantalla, Tarjeta, Titulo } from "@/components/ui";
import { comprobante, mismoDia, whatsapp } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { cantidad, deudaPedido, pesos, totalPedido, type MetodoPago, type Pedido } from "@/lib/tipos";

/**
 * La ruta del repartidor: lo que hay que entregar hoy, con la dirección para
 * abrir en el mapa, llamar o escribir. Al entregar dice cómo le pagaron y
 * eso queda en su caja. No ve costos ni ganancias, y no borra nada.
 */
export default function Ruta() {
  const { datos, listo, usuario, marcarEntregado, registrarPago, guardarAjuste } = useDatos();
  const [abierto, setAbierto] = useState<string | null>(null);
  const [parte, setParte] = useState("");
  const [merma, setMerma] = useState(false);
  // el orden de entrega calculado en el mapa (queda guardado para el día)
  const [ruta, setRuta] = useState<RutaGuardada | null>(() => (usuario ? leerRuta(usuario.id) : null));
  const [resaltado, setResaltado] = useState<string | null>(null);

  if (!listo || !usuario) return <Pantalla titulo="Mi ruta"><Cargando /></Pantalla>;

  const mios = (p: Pedido) => !p.repartidorId || p.repartidorId === usuario.id || usuario.rol === "admin";
  const hoy = datos.pedidos.filter((p) => mismoDia(p.fecha) && mios(p));
  // en el orden de la ruta, si ya se calculó; lo que no está en ella va al final
  const posicion = (id: string) => {
    const k = ruta?.ids.indexOf(id) ?? -1;
    return k < 0 ? 999 : k;
  };
  const pendientes = hoy.filter((p) => !p.entregado).sort((a, b) => posicion(a.id) - posicion(b.id));
  const listos = hoy.filter((p) => p.entregado);
  const manana = new Date();
  manana.setDate(manana.getDate() + 1);
  const deManana = datos.pedidos.filter((p) => mismoDia(p.fecha, manana) && mios(p));
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id);
  const producto = (id: string) => datos.productos.find((x) => x.id === id);

  // carga del día: cuánto subir a la camioneta
  const carga = datos.productos
    .map((pr) => ({ pr, n: pendientes.reduce((s, p) => s + p.lineas.filter((l) => l.productoId === pr.id).reduce((x, l) => x + l.cantidad, 0), 0) }))
    .filter((x) => x.n > 0);

  function entregar(p: Pedido, pago: "nada" | MetodoPago | "parte") {
    const debe = deudaPedido(p);
    if (pago === "efectivo" || pago === "transferencia") {
      if (debe > 0) registrarPago(p.id, debe, pago);
    } else if (pago === "parte") {
      const n = Number(parte.replace(/\D/g, ""));
      if (!(n > 0)) return;
      registrarPago(p.id, Math.min(n, debe), "efectivo");
    }
    marcarEntregado(p.id, true);
    setAbierto(null);
    setParte("");
  }

  const nombre = usuario.nombre.split(" ")[0];

  // tocar un punto del mapa lleva a esa entrega en la lista
  function irA(id: string) {
    const el = document.getElementById(`pedido-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setResaltado(id);
    setTimeout(() => setResaltado(null), 1800);
  }

  return (
    <Pantalla titulo={`Hola, ${nombre}`}>
      <p className="-mt-1 text-[15px] text-tinta-suave">
        {new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })} · {pendientes.length} por entregar
      </p>

      <Guia id={`repartidor-${usuario.id}`} pasos={GUIA_REPARTIDOR} auto={usuario.rol === "repartidor"} />
      {carga.length > 0 && (
        <Tarjeta fondo="bg-brote" className="entrar mt-4" guia="carga">
          <p className="text-[13.5px] font-medium text-palta">Carga para hoy</p>
          <p className="cifra mt-1 text-[17px] font-semibold">
            {carga.map(({ pr, n }) => `${pr.emoji} ${cantidad(n, pr.unidad)}`).join("   ")}
          </p>
        </Tarjeta>
      )}

      {hoy.length > 0 && <MapaRuta pendientes={pendientes} entregados={listos} ruta={ruta} onRuta={setRuta} onToque={irA} />}

      {/* al final del día (o con la ruta terminada) el resumen queda a mano */}
      {(pendientes.length === 0 && hoy.length > 0) || new Date().getHours() >= 17 ? (
        <Link href="/reparto/resumen" data-guia="resumen" className="toque entrar mt-3 flex items-center justify-between rounded-[18px] bg-tinta px-4 py-3.5 text-crema">
          <span>
            <span className="block text-[16px] font-semibold">Resumen del día</span>
            <span className="block text-[13.5px] opacity-80">Entregas, cobros y el efectivo para entregar</span>
          </span>
          <span className="text-[20px]" aria-hidden="true">→</span>
        </Link>
      ) : (
        <Link href="/reparto/resumen" data-guia="resumen" className="mt-3 block text-right text-[14px] font-medium text-palta">Ver resumen del día →</Link>
      )}

      <Titulo>Por entregar</Titulo>
      {pendientes.length === 0 && <Tarjeta><p className="text-center text-[15px] text-tinta-suave">Ruta terminada 🎉</p></Tarjeta>}
      <ol className="flex flex-col gap-3">
        {pendientes.map((p, i) => {
          const c = cliente(p.clienteId);
          if (!c) return null;
          const debe = deudaPedido(p);
          const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.direccion)}`;
          return (
            <li key={p.id} id={`pedido-${p.id}`} className="entrar scroll-mt-24" data-guia={i === 0 ? "pedido" : undefined}>
              <Tarjeta className={resaltado === p.id ? "ring-3 ring-yema" : ""}>
                <div className="flex items-start gap-3">
                  <span className="cifra flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tinta text-[14px] font-semibold text-crema">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-semibold">{c.nombre}</p>
                    <a href={mapa} target="_blank" rel="noopener noreferrer" className="block truncate text-[14px] text-palta underline decoration-palta/30 underline-offset-2">
                      📍 {c.direccion}
                    </a>
                    {(c.nota || p.nota) && <p className="mt-1 text-[13.5px] font-medium text-[#8a5c00]">⚠️ {[c.nota, p.nota].filter(Boolean).join(" · ")}</p>}
                  </div>
                </div>

                <p className="cifra mt-3 text-[15px]">
                  {p.lineas.map((l) => `${producto(l.productoId)?.emoji ?? ""} ${cantidad(l.cantidad, producto(l.productoId)?.unidad ?? "")}`).join("  ·  ")}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="cifra font-display text-[22px] font-semibold">{pesos(totalPedido(p))}</span>
                  {debe <= 0 ? <Etiqueta tono="ok">✓ Ya pagó</Etiqueta> : <Etiqueta tono="deuda">Cobrar {pesos(debe)}</Etiqueta>}
                </div>

                <div className="mt-3 grid grid-cols-[48px_48px_1fr] gap-2">
                  <span data-guia={i === 0 ? "contacto" : undefined} className="col-span-2 grid grid-cols-subgrid">
                  <a href={`tel:+${c.telefono}`} aria-label={`Llamar a ${c.nombre}`} className="toque flex h-12 items-center justify-center rounded-[14px] bg-cascara"><Icono nombre="telefono" size={20} /></a>
                  <a href={whatsapp(c.telefono, `Hola ${c.nombre.split(" ")[0]}, voy en camino con tu pedido 🥑🥚`)} target="_blank" rel="noopener noreferrer" aria-label={`Escribir a ${c.nombre}`} className="toque flex h-12 items-center justify-center rounded-[14px] bg-[#25d366] text-white"><Icono nombre="whatsapp" size={20} /></a>
                  </span>
                  <button type="button" data-guia={i === 0 ? "entregar" : undefined} onClick={() => setAbierto(abierto === p.id ? null : p.id)} className="toque flex h-12 items-center justify-center gap-1.5 rounded-[14px] bg-palta text-[15px] font-semibold text-crema">
                    <Icono nombre="check" size={20} /> Entregar
                  </button>
                </div>

                {abierto === p.id && (
                  <div className="entrar mt-3 border-t border-linea pt-3">
                    {debe <= 0 ? (
                      <button type="button" onClick={() => entregar(p, "nada")} className="toque h-12 w-full rounded-[14px] bg-tinta text-[15px] font-semibold text-crema">Confirmar entrega</button>
                    ) : (
                      <>
                        <p className="mb-2 text-[14px] font-medium">¿Cómo pagó los {pesos(debe)}?</p>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => entregar(p, "efectivo")} className="toque h-12 rounded-[14px] bg-palta text-[14.5px] font-semibold text-crema">💵 Efectivo</button>
                          <button type="button" onClick={() => entregar(p, "transferencia")} className="toque h-12 rounded-[14px] bg-tinta text-[14.5px] font-semibold text-crema">📲 Transferencia</button>
                          <button type="button" onClick={() => entregar(p, "nada")} className="toque h-12 rounded-[14px] bg-deuda text-[14.5px] font-semibold text-white">Quedó fiado</button>
                          <span className="flex h-12 items-center gap-1 rounded-[14px] border border-linea bg-white pl-3 focus-within:border-palta">
                            <span className="text-tinta-suave">$</span>
                            <input inputMode="numeric" value={parte} onChange={(e) => setParte(e.target.value)} placeholder="Una parte" aria-label="Pagó una parte, en efectivo"
                              className="cifra w-full min-w-0 bg-transparent text-[15px] outline-none" />
                            <button type="button" onClick={() => entregar(p, "parte")} disabled={!parte} className="toque h-full shrink-0 rounded-r-[13px] bg-yema px-3 text-[13.5px] font-semibold disabled:opacity-40">OK</button>
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </Tarjeta>
            </li>
          );
        })}
      </ol>

      {listos.length > 0 && (
        <>
          <Titulo>Entregados hoy</Titulo>
          <ul className="flex flex-col gap-1.5">
            {listos.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-[14px] bg-white/60 py-2 pr-2 pl-4 text-[14.5px]">
                <span className="min-w-0 flex-1 truncate">✓ {cliente(p.clienteId)?.nombre}</span>
                {deudaPedido(p) > 0 ? <Etiqueta tono="deuda">debe {pesos(deudaPedido(p))}</Etiqueta> : <Etiqueta tono="ok">pagado</Etiqueta>}
                {/* la nota de venta, para que el cliente tenga su comprobante */}
                <a href={comprobante(datos, p)} target="_blank" rel="noopener noreferrer" className="toque flex h-10 shrink-0 items-center gap-1 rounded-full bg-[#25d366] px-3 text-[13px] font-semibold text-white">
                  <Icono nombre="whatsapp" size={16} /> Nota
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      {deManana.length > 0 && (
        <>
          <Titulo>Mañana</Titulo>
          <p className="text-[14.5px] text-tinta-suave">{deManana.map((p) => cliente(p.clienteId)?.nombre).join(", ")}</p>
        </>
      )}

      {/* algo se rompió o se pasó: queda anotado y los administradores lo ven */}
      <button type="button" data-guia="merma" onClick={() => setMerma((v) => !v)} className="mt-8 w-full text-center text-[14px] font-medium text-tinta-suave underline underline-offset-4">
        ¿Se rompió o se pasó algo?
      </button>
      {merma && (
        <FormMerma
          productos={datos.productos.map((p) => ({ id: p.id, nombre: p.nombre, unidad: p.unidad }))}
          onGuardar={(productoId, n, motivo) => {
            guardarAjuste({ fecha: new Date().toISOString(), productoId, cantidad: -n, motivo });
            setMerma(false);
          }}
        />
      )}
    </Pantalla>
  );
}

function FormMerma({ productos, onGuardar }: { productos: { id: string; nombre: string; unidad: string }[]; onGuardar: (id: string, n: number, motivo: string) => void }) {
  const [id, setId] = useState(productos[0]?.id ?? "");
  const [n, setN] = useState("");
  const [motivo, setMotivo] = useState("Huevos rotos");
  const campo = "w-full rounded-[14px] border border-linea bg-white px-4 py-3 text-[16px] outline-none focus:border-palta";
  return (
    <form
      className="entrar mt-3 flex flex-col gap-2.5 rounded-[18px] border border-linea bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const x = Number(n.replace(",", "."));
        if (x > 0) onGuardar(id, x, motivo.trim() || "Merma");
      }}
    >
      <select value={id} onChange={(e) => setId(e.target.value)} className={campo} aria-label="Producto">
        {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
      </select>
      <input inputMode="decimal" value={n} onChange={(e) => setN(e.target.value)} placeholder={`Cantidad (${productos.find((p) => p.id === id)?.unidad})`} className={campo} aria-label="Cantidad" />
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Qué pasó" className={campo} aria-label="Qué pasó" />
      <button type="submit" className="toque h-12 rounded-[14px] bg-tinta text-[15px] font-semibold text-crema">Anotar</button>
    </form>
  );
}
