"use client";

import { useState } from "react";
import GuiaPagina from "@/components/GuiaPagina";
import { Caja, Encabezado, INPUT, Kpi, Pill, TD, TDN, TH, THN, TOTAL, Tabla, aFechaInput, deFechaInput } from "@/components/panel";
import { useAviso } from "@/components/Avisos";
import { Icono } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { resumenDia, textoResumen } from "@/lib/resumen";
import { cantidad, deudaPedido, numeroVenta, pesos, totalPedido } from "@/lib/tipos";

/**
 * El cierre del día para los administradores: lo entregado y lo que no, lo
 * cobrado por método, lo que quedó fiado, la caja de cada repartidor, las
 * compras, gastos y mermas, y lo que viene mañana.
 */
export default function ResumenDia() {
  const { datos, inv, recibirRendicion } = useDatos();
  const avisar = useAviso();
  const [fecha, setFecha] = useState(() => aFechaInput(new Date().toISOString()));
  const dia = new Date(deFechaInput(fecha, 12));
  const r = resumenDia(datos, inv, dia);
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id)?.nombre ?? "—";
  const wa = `https://wa.me/?text=${encodeURIComponent(textoResumen(r, dia))}`;

  return (
    <>
      <Encabezado ruta="Inicio › Resumen del día" titulo="Resumen del día">
        <input type="date" aria-label="Día" value={fecha} max={aFechaInput(new Date().toISOString())} onChange={(e) => e.target.value && setFecha(e.target.value)} className={INPUT.replace("w-full", "w-40")} />
        <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#25d366] px-3.5 text-[13.5px] font-semibold text-white">
          <Icono nombre="whatsapp" size={16} /> Enviar
        </a>
      </Encabezado>
      <GuiaPagina pagina="dia" />

      <div data-guia="kpis" className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Kpi etiqueta="Entregas" valor={`${r.entregados.length} de ${r.pedidos.length}`} detalle={r.pendientes.length ? `${r.pendientes.length} sin entregar` : "todas entregadas"} tono={r.pendientes.length ? "yema" : "ok"} />
        <Kpi etiqueta="Entregado" valor={pesos(r.vendido)} detalle={`de ${pesos(r.pedidos.reduce((s, p) => s + totalPedido(p), 0))} anotado`} tono="ok" />
        <Kpi etiqueta="Cobrado" valor={pesos(r.cobrado)} detalle={`💵 ${pesos(r.efectivo)} · 📲 ${pesos(r.transferencia)}`} tono="ok" />
        <Kpi etiqueta="Quedó fiado" valor={pesos(r.fiado)} tono={r.fiado ? "deuda" : undefined} />
        <Kpi etiqueta="Ganancia del día" valor={pesos(r.ganancia - r.totalGastos)} detalle="ventas − costo − gastos" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div data-guia="entregas">
          <h2 className="mb-2 text-[14px] font-semibold">Ventas del día</h2>
          <Tabla vacia={r.pedidos.length === 0 && "No hubo ventas para este día."}>
            <thead><tr><th className={TH}>N°</th><th className={TH}>Cliente</th><th className={THN}>Total</th><th className={THN}>Pagó</th><th className={THN}>Debe</th><th className={TH}>Estado</th></tr></thead>
            <tbody>
              {r.pedidos.map((p) => (
                <tr key={p.id}>
                  <td className={TD + " text-palta"}>{numeroVenta(p)}</td>
                  <td className={TD + " whitespace-nowrap"}>{cliente(p.clienteId)}</td>
                  <td className={TDN}>{pesos(totalPedido(p))}</td>
                  <td className={TDN}>{p.pagado ? pesos(p.pagado) : "—"}</td>
                  <td className={TDN + (deudaPedido(p) ? " text-deuda" : "")}>{deudaPedido(p) ? pesos(deudaPedido(p)) : "—"}</td>
                  <td className={TD}>{p.entregado ? <Pill tono="ok">Entregada</Pill> : <Pill tono="yema">Sin entregar</Pill>}</td>
                </tr>
              ))}
            </tbody>
            {r.pedidos.length > 0 && (
              <tfoot><tr className={TOTAL}><td className={TD} colSpan={2}>{r.pedidos.length} ventas</td><td className={TDN}>{pesos(r.pedidos.reduce((s, p) => s + totalPedido(p), 0))}</td><td className={TDN}>{pesos(r.pedidos.reduce((s, p) => s + p.pagado, 0))}</td><td className={TDN}>{pesos(r.pedidos.reduce((s, p) => s + deudaPedido(p), 0))}</td><td className={TD} /></tr></tfoot>
            )}
          </Tabla>
        </div>

        <div className="flex flex-col gap-4">
          <div data-guia="caja-repartidores">
            <Caja titulo="Caja de cada uno" sinPadding>
              {r.porPersona.length === 0 ? (
                <p className="px-4 py-4 text-[13.5px] text-tinta-suave">Nadie cobró este día.</p>
              ) : (
                <table className="w-full text-[13.5px]">
                  <thead><tr><th className={TH}>Persona</th><th className={THN}>Efectivo</th><th className={THN}>Gastos</th><th className={THN}>Debe entregar</th></tr></thead>
                  <tbody>
                    {r.porPersona.map((x) => (
                      <tr key={x.usuario.id}>
                        <td className={TD}>{x.usuario.nombre.split(" ")[0]}<span className="block text-[12px] text-tinta-suave">{x.total ? `${x.entregas} de ${x.total} entregas` : "—"}{x.transferencia ? ` · 📲 ${pesos(x.transferencia)}` : ""}</span></td>
                        <td className={TDN}>{pesos(x.efectivo)}</td>
                        <td className={TDN}>{x.gastos ? pesos(x.gastos) : "—"}</td>
                        <td className={TDN + " font-semibold"}>
                          {pesos(x.entregar)}
                          {/* lo que avisó que entregó: el administrador confirma que lo recibió */}
                          {x.rendiciones.map((r) =>
                            r.recibida ? (
                              <span key={r.id} className="mt-1 block text-[12px] font-normal text-palta">✓ Recibido {pesos(r.monto)}</span>
                            ) : (
                              <button key={r.id} type="button" onClick={() => { recibirRendicion(r.id); avisar(`✓ Recibiste ${pesos(r.monto)} de ${x.usuario.nombre.split(" ")[0]}`); }}
                                className="mt-1 block w-full rounded-md bg-yema px-2 py-1 text-[12.5px] font-semibold text-tinta">
                                Recibí {pesos(r.monto)}
                              </button>
                            ),
                          )}
                          {x.porRendir > 0 && x.rendido > 0 && <span className="mt-1 block text-[12px] font-normal text-deuda">Faltan {pesos(x.porRendir)}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Caja>
          </div>

          <Caja titulo="Lo que salió">
            {r.productos.length === 0 ? <p className="text-[13.5px] text-tinta-suave">Sin entregas.</p> : (
              <ul className="cifra flex flex-col gap-1 text-[14px]">
                {r.productos.map((x) => <li key={x.producto.id} className="flex justify-between"><span>{x.producto.emoji} {x.producto.nombre}</span><span>{cantidad(x.cantidad, x.producto.unidad)} · {pesos(x.monto)}</span></li>)}
              </ul>
            )}
          </Caja>

          <Caja titulo="Compras, gastos y mermas">
            {r.compras.length + r.gastos.length + r.mermas.length === 0 ? <p className="text-[13.5px] text-tinta-suave">Nada anotado.</p> : (
              <ul className="cifra flex flex-col gap-1 text-[14px]">
                {r.compras.map((c) => { const p = datos.productos.find((x) => x.id === c.productoId); return <li key={c.id} className="flex justify-between gap-2"><span>🛒 {cantidad(c.cantidad, p?.unidad ?? "")} {p?.nombre.split(" ")[0].toLowerCase()} · {c.proveedor}</span><span>{pesos(c.cantidad * c.costoUnitario)}</span></li>; })}
                {r.gastos.map((g) => <li key={g.id} className="flex justify-between gap-2"><span>⛽ {g.categoria}</span><span>{pesos(g.monto)}</span></li>)}
                {r.mermas.map((a) => { const p = datos.productos.find((x) => x.id === a.productoId); return <li key={a.id} className="flex justify-between gap-2 text-deuda"><span>{p?.emoji} {a.motivo}</span><span>−{cantidad(-a.cantidad, p?.unidad ?? "")}</span></li>; })}
              </ul>
            )}
          </Caja>

          <div data-guia="manana">
            <Caja titulo="Mañana">
              {r.deManana.length === 0 ? <p className="text-[13.5px] text-tinta-suave">Todavía no hay pedidos para mañana.</p> : (
                <>
                  <p className="text-[14px]"><strong>{r.deManana.length} entregas</strong>: {r.deManana.map((p) => cliente(p.clienteId)).join(", ")}</p>
                  <p className="cifra mt-1 text-[14px] text-tinta-suave">Carga: {r.cargaManana.map((x) => `${x.producto.emoji} ${cantidad(x.n, x.producto.unidad)}`).join("  ")}</p>
                </>
              )}
            </Caja>
          </div>
        </div>
      </div>
    </>
  );
}
