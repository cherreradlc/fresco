"use client";

import Link from "next/link";
import { useState } from "react";
import { useAviso } from "@/components/Avisos";
import Guia from "@/components/Guia";
import { Cargando, Etiqueta, Icono, Pantalla, Tarjeta, Titulo } from "@/components/ui";
import { comprobante, inicioDelDia, mismoDia, whatsapp } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { GUIA_REPARTIDOR } from "@/lib/guias";
import { cantidad, deudaPedido, pesos, totalPedido, type MetodoPago, type Pedido } from "@/lib/tipos";
import MapaRuta, { leerRuta, type RutaGuardada } from "./MapaRuta";

/**
 * La ruta del repartidor: lo que hay que entregar hoy (y lo atrasado), una
 * parada por cliente aunque tenga varios pedidos. Al entregar dice cómo le
 * pagaron; si se equivoca, "Deshacer". No ve costos ni ganancias, y no borra nada.
 */

/** una parada: todos los pedidos de un mismo cliente que hay que entregar */
type Parada = { clienteId: string; pedidos: Pedido[]; atrasado: boolean };

function agrupar(pedidos: Pedido[]): Parada[] {
  const porCliente = new Map<string, Parada>();
  const hoy = inicioDelDia();
  for (const p of pedidos) {
    const x = porCliente.get(p.clienteId) ?? { clienteId: p.clienteId, pedidos: [], atrasado: false };
    x.pedidos.push(p);
    if (new Date(p.fecha) < hoy) x.atrasado = true;
    porCliente.set(p.clienteId, x);
  }
  return [...porCliente.values()];
}

const total = (ps: Pedido[]) => ps.reduce((s, p) => s + totalPedido(p), 0);
const deuda = (ps: Pedido[]) => ps.reduce((s, p) => s + deudaPedido(p), 0);

export default function Ruta() {
  const { datos, listo, usuario, entregar, reponer, guardarAjuste } = useDatos();
  const avisar = useAviso();
  const [abierto, setAbierto] = useState<string | null>(null);
  const [parte, setParte] = useState<string | null>(null);
  const [merma, setMerma] = useState(false);
  // el orden de entrega calculado en el mapa (queda guardado para el día)
  const [ruta, setRuta] = useState<RutaGuardada | null>(() => (usuario ? leerRuta(usuario.id) : null));
  const [resaltado, setResaltado] = useState<string | null>(null);

  if (!listo || !usuario) return <Pantalla titulo="Mi ruta"><Cargando /></Pantalla>;

  const mios = (p: Pedido) => !p.repartidorId || p.repartidorId === usuario.id || usuario.rol === "admin";
  const inicioHoy = inicioDelDia();
  // hoy, y lo que quedó sin entregar de días anteriores
  const deHoy = datos.pedidos.filter((p) => mios(p) && (mismoDia(p.fecha) || (!p.entregado && new Date(p.fecha) < inicioHoy)));
  // en el orden de la ruta, si ya se calculó; lo que no está en ella va al final
  const posicion = (par: Parada) => Math.min(...par.pedidos.map((p) => { const k = ruta?.ids.indexOf(p.id) ?? -1; return k < 0 ? 999 : k; }));
  const pendientes = agrupar(deHoy.filter((p) => !p.entregado)).sort((a, b) => (ruta ? posicion(a) - posicion(b) : Number(b.atrasado) - Number(a.atrasado)) || posicion(a) - posicion(b));
  const listas = agrupar(deHoy.filter((p) => p.entregado));
  const manana = new Date();
  manana.setDate(manana.getDate() + 1);
  const deManana = agrupar(datos.pedidos.filter((p) => mismoDia(p.fecha, manana) && mios(p)));
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id);
  const producto = (id: string) => datos.productos.find((x) => x.id === id);
  const atrasados = pendientes.filter((x) => x.atrasado).length;

  // carga del día: cuánto subir a la camioneta
  const carga = datos.productos
    .map((pr) => ({ pr, n: pendientes.reduce((s, par) => s + par.pedidos.reduce((t, p) => t + p.lineas.filter((l) => l.productoId === pr.id).reduce((x, l) => x + l.cantidad, 0), 0), 0) }))
    .filter((x) => x.n > 0);

  function cerrar(par: Parada, monto: number, metodo: MetodoPago) {
    const antes = par.pedidos.map((p) => ({ ...p }));
    const nombre = cliente(par.clienteId)?.nombre ?? "";
    entregar(par.pedidos.map((p) => p.id), monto, metodo);
    setAbierto(null);
    setParte(null);
    const queda = deuda(par.pedidos) - monto;
    avisar(`✓ Entregado a ${nombre}${monto > 0 ? ` · cobraste ${pesos(monto)}` : ""}${queda > 0 ? ` · debe ${pesos(queda)}` : ""}`, {
      // un toque equivocado se arregla aquí mismo
      accion: { texto: "Deshacer", hacer: () => { reponer("pedidos", antes, `Deshizo la entrega a ${nombre}`); avisar("Listo, quedó como antes."); } },
    });
  }

  // tocar un punto del mapa lleva a esa parada en la lista
  function irA(pedidoId: string) {
    const p = datos.pedidos.find((x) => x.id === pedidoId);
    const el = p && document.getElementById(`parada-${p.clienteId}`);
    if (!el || !p) return;
    el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setResaltado(p.clienteId);
    setTimeout(() => setResaltado(null), 1800);
  }

  const lineas = (ps: Pedido[]) => {
    const suma = new Map<string, number>();
    for (const p of ps) for (const l of p.lineas) suma.set(l.productoId, (suma.get(l.productoId) ?? 0) + l.cantidad);
    return [...suma.entries()].map(([id, n]) => ({ pr: producto(id), n }));
  };

  return (
    <Pantalla titulo={`Hola, ${usuario.nombre.split(" ")[0]}`}>
      <p className="-mt-1 text-[15px] text-tinta-suave">
        {new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })} · {pendientes.length} {pendientes.length === 1 ? "parada" : "paradas"} por hacer
      </p>
      <Guia id={`repartidor-${usuario.id}`} pasos={GUIA_REPARTIDOR} auto={usuario.rol === "repartidor"} />

      {atrasados > 0 && (
        <p className="mt-3 rounded-[14px] bg-deuda-clara px-4 py-3 text-[14.5px] font-medium text-deuda" role="status">
          ⏰ {atrasados === 1 ? "Hay 1 entrega atrasada" : `Hay ${atrasados} entregas atrasadas`} de días anteriores. Están marcadas en la lista.
        </p>
      )}

      {carga.length > 0 && (
        <Tarjeta fondo="bg-brote" className="entrar mt-3 py-3" guia="carga">
          <p className="text-[13px] font-medium text-palta">Carga para hoy</p>
          <p className="cifra mt-0.5 text-[16px] font-semibold">
            {carga.map(({ pr, n }) => (
              <span key={pr.id} className="mr-3 inline-block whitespace-nowrap"><span aria-hidden="true">{pr.emoji} </span>{cantidad(n, pr.unidad)}<span className="sr-only"> de {pr.nombre}</span></span>
            ))}
          </p>
        </Tarjeta>
      )}

      {deHoy.length > 0 && (
        <MapaRuta pendientes={pendientes.map((x) => x.pedidos[0])} entregados={listas.map((x) => x.pedidos[0])} ruta={ruta} onRuta={setRuta} onToque={irA} />
      )}

      <Titulo>Por entregar</Titulo>
      {pendientes.length === 0 && (
        <Tarjeta className="text-center">
          <p className="text-[16px] font-semibold">{deHoy.length ? "¡Ruta terminada! 🎉" : "Hoy no tienes entregas."}</p>
          {deHoy.length > 0 && (
            <Link href="/reparto/resumen" className="toque mt-3 flex h-12 items-center justify-center rounded-[14px] bg-tinta text-[15px] font-semibold text-crema">
              Ver mi día y entregar la caja →
            </Link>
          )}
        </Tarjeta>
      )}
      <ol className="flex flex-col gap-3">
        {pendientes.map((par, i) => {
          const c = cliente(par.clienteId);
          if (!c) return null;
          const debe = deuda(par.pedidos);
          const notas = [c.nota, ...par.pedidos.map((p) => p.nota)].filter(Boolean);
          const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.direccion)}`;
          const abiertoAqui = abierto === par.clienteId;
          return (
            <li key={par.clienteId} id={`parada-${par.clienteId}`} className="entrar scroll-mt-24" data-guia={i === 0 ? "pedido" : undefined}>
              <Tarjeta className={resaltado === par.clienteId ? "ring-3 ring-yema" : par.atrasado ? "border-deuda/40" : ""}>
                <div className="flex items-start gap-3">
                  <span className={`cifra flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold ${i === 0 ? "bg-yema text-tinta" : "bg-tinta text-crema"}`}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] leading-snug font-semibold">{c.nombre}</p>
                    <a href={mapa} target="_blank" rel="noopener noreferrer" className="block truncate text-[14px] text-palta underline decoration-palta/30 underline-offset-2">
                      <span aria-hidden="true">📍 </span>{c.direccion}
                    </a>
                    {par.atrasado && <p className="mt-1 text-[13.5px] font-semibold text-deuda">⏰ Atrasado: era para el {new Date(par.pedidos[0].fecha).toLocaleDateString("es-CL", { weekday: "long", day: "numeric" })}</p>}
                    {notas.length > 0 && <p className="mt-1 text-[13.5px] font-medium text-[#8a5c00]"><span aria-hidden="true">⚠️ </span>{notas.join(" · ")}</p>}
                  </div>
                </div>

                <p className="cifra mt-3 text-[15px]">
                  {lineas(par.pedidos).map(({ pr, n }, k) => (
                    <span key={k} className="mr-3 inline-block whitespace-nowrap"><span aria-hidden="true">{pr?.emoji} </span>{cantidad(n, pr?.unidad ?? "")}<span className="sr-only"> de {pr?.nombre}</span></span>
                  ))}
                  {par.pedidos.length > 1 && <span className="block text-[13px] text-tinta-suave">{par.pedidos.length} pedidos de este cliente, se entregan juntos</span>}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="cifra font-display text-[22px] font-semibold">{pesos(total(par.pedidos))}</span>
                  {debe <= 0 ? <Etiqueta tono="ok">✓ Ya pagó</Etiqueta> : <Etiqueta tono="deuda">Cobrar {pesos(debe)}</Etiqueta>}
                </div>

                <div className="mt-3 grid grid-cols-[48px_48px_1fr] gap-2">
                  <span data-guia={i === 0 ? "contacto" : undefined} className="col-span-2 grid grid-cols-subgrid">
                    <a href={`tel:+${c.telefono}`} aria-label={`Llamar a ${c.nombre}`} className="toque flex h-12 items-center justify-center rounded-[14px] bg-cascara"><Icono nombre="telefono" size={20} /></a>
                    <a href={whatsapp(c.telefono, `Hola ${c.nombre.split(" ")[0]}, te escribimos de Fresco: vamos en camino con tu pedido 🥑🥚`)} target="_blank" rel="noopener noreferrer" aria-label={`Escribir a ${c.nombre} por WhatsApp`} className="toque flex h-12 items-center justify-center rounded-[14px] bg-[#25d366] text-white"><Icono nombre="whatsapp" size={20} /></a>
                  </span>
                  <button type="button" data-guia={i === 0 ? "entregar" : undefined} aria-expanded={abiertoAqui} onClick={() => { setAbierto(abiertoAqui ? null : par.clienteId); setParte(null); }}
                    className="toque flex h-12 items-center justify-center gap-1.5 rounded-[14px] bg-palta text-[15px] font-semibold text-crema">
                    <Icono nombre="check" size={20} /> Entregar
                  </button>
                </div>

                {abiertoAqui && (
                  <div className="entrar mt-3 border-t border-linea pt-3">
                    {debe <= 0 ? (
                      <button type="button" onClick={() => cerrar(par, 0, "efectivo")} className="toque h-12 w-full rounded-[14px] bg-tinta text-[15px] font-semibold text-crema">Confirmar entrega</button>
                    ) : parte === null ? (
                      <>
                        <p className="mb-2 text-[14.5px] font-medium">¿Cómo pagó los {pesos(debe)}?</p>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => cerrar(par, debe, "efectivo")} className="toque h-12 rounded-[14px] bg-palta text-[15px] font-semibold text-crema"><span aria-hidden="true">💵 </span>Efectivo</button>
                          <button type="button" onClick={() => cerrar(par, debe, "transferencia")} className="toque h-12 rounded-[14px] bg-tinta text-[15px] font-semibold text-crema"><span aria-hidden="true">📲 </span>Transferencia</button>
                          <button type="button" onClick={() => setParte("")} className="toque h-12 rounded-[14px] border-2 border-tinta/15 bg-white text-[15px] font-semibold">Pagó una parte</button>
                          <button type="button" onClick={() => cerrar(par, 0, "efectivo")} className="toque h-12 rounded-[14px] bg-deuda-clara text-[15px] font-semibold text-deuda">No pagó (fiado)</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <label className="block text-[14.5px] font-medium" htmlFor={`parte-${par.clienteId}`}>¿Cuánto pagó? (debe {pesos(debe)})</label>
                        <span className="mt-2 flex h-13 items-center gap-1 rounded-[14px] border-2 border-palta bg-white px-4">
                          <span className="text-[18px] text-tinta-suave">$</span>
                          <input id={`parte-${par.clienteId}`} autoFocus inputMode="numeric" value={parte} onChange={(e) => setParte(e.target.value.replace(/\D/g, ""))}
                            className="cifra w-full min-w-0 bg-transparent py-3 text-[20px] outline-none" />
                        </span>
                        {Number(parte) >= debe && <p className="mt-1.5 text-[13.5px] text-[#8a5c00]">Eso es todo lo que debía: usa Efectivo o Transferencia.</p>}
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {(["efectivo", "transferencia"] as const).map((m) => (
                            <button key={m} type="button" disabled={!(Number(parte) > 0) || Number(parte) >= debe} onClick={() => cerrar(par, Number(parte), m)}
                              className={`toque h-12 rounded-[14px] text-[15px] font-semibold text-crema disabled:opacity-40 ${m === "efectivo" ? "bg-palta" : "bg-tinta"}`}>
                              <span aria-hidden="true">{m === "efectivo" ? "💵 " : "📲 "}</span>{m === "efectivo" ? "Efectivo" : "Transferencia"}
                            </button>
                          ))}
                        </div>
                        <button type="button" onClick={() => setParte(null)} className="mt-2 w-full py-2 text-[14px] font-medium text-tinta-suave">← Volver</button>
                      </>
                    )}
                  </div>
                )}
              </Tarjeta>
            </li>
          );
        })}
      </ol>

      {listas.length > 0 && (
        <>
          <Titulo>Entregados hoy</Titulo>
          <ul className="flex flex-col gap-1.5">
            {listas.map((par) => (
              <li key={par.clienteId} className="flex items-center justify-between gap-2 rounded-[14px] bg-white/70 py-2 pr-2 pl-4 text-[14.5px]">
                <span className="min-w-0 flex-1 truncate"><span aria-hidden="true">✓ </span>{cliente(par.clienteId)?.nombre}</span>
                {deuda(par.pedidos) > 0 ? <Etiqueta tono="deuda">debe {pesos(deuda(par.pedidos))}</Etiqueta> : <Etiqueta tono="ok">pagado</Etiqueta>}
                {/* la nota de venta, para que el cliente tenga su comprobante */}
                <a href={comprobante(datos, par.pedidos)} target="_blank" rel="noopener noreferrer" aria-label={`Enviar nota de venta a ${cliente(par.clienteId)?.nombre}`}
                  className="toque flex h-11 shrink-0 items-center gap-1 rounded-full bg-[#25d366] px-3.5 text-[13.5px] font-semibold text-white">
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
          <p className="text-[14.5px] text-tinta-suave">
            {deManana.map((par) => `${cliente(par.clienteId)?.nombre}${par.pedidos.length > 1 ? ` (${par.pedidos.length} pedidos)` : ""}`).join(" · ")}
          </p>
        </>
      )}

      {/* algo se rompió o se pasó: queda anotado y los administradores lo ven */}
      <button type="button" data-guia="merma" aria-expanded={merma} onClick={() => setMerma((v) => !v)}
        className="toque mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-tinta/20 text-[15px] font-medium text-tinta-suave">
        <span aria-hidden="true">🥚</span> Anotar algo que se rompió o se pasó
      </button>
      {merma && (
        <FormMerma
          productos={datos.productos.map((p) => ({ id: p.id, nombre: p.nombre, unidad: p.unidad }))}
          onGuardar={(productoId, n, motivo) => {
            guardarAjuste({ fecha: new Date().toISOString(), productoId, cantidad: -n, motivo });
            setMerma(false);
            avisar("✓ Anotado. Los administradores lo ven en el historial.");
          }}
        />
      )}
    </Pantalla>
  );
}

function FormMerma({ productos, onGuardar }: { productos: { id: string; nombre: string; unidad: string }[]; onGuardar: (id: string, n: number, motivo: string) => void }) {
  const [id, setId] = useState(productos[0]?.id ?? "");
  const [n, setN] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const campo = "w-full rounded-[14px] border border-linea bg-white px-4 py-3 text-[16px] outline-none focus:border-palta";
  const unidad = productos.find((p) => p.id === id)?.unidad;
  return (
    <form
      className="entrar mt-3 flex flex-col gap-3 rounded-[18px] border border-linea bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const x = Number(n.replace(",", "."));
        if (!(x > 0)) return setError("Escribe cuánto se perdió.");
        onGuardar(id, x, motivo.trim() || "Merma");
      }}
    >
      <label className="flex flex-col gap-1 text-[14px] font-medium">
        Producto
        <select value={id} onChange={(e) => setId(e.target.value)} className={campo}>
          {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[14px] font-medium">
        Cuánto ({unidad})
        <input inputMode="decimal" value={n} onChange={(e) => setN(e.target.value)} className={campo} />
      </label>
      <label className="flex flex-col gap-1 text-[14px] font-medium">
        Qué pasó
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: huevos rotos, paltas pasadas" className={campo} />
      </label>
      {error && <p className="text-[14px] font-medium text-deuda" role="alert">{error}</p>}
      <button type="submit" className="toque h-12 rounded-[14px] bg-tinta text-[15px] font-semibold text-crema">Anotar</button>
    </form>
  );
}
