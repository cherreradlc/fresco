"use client";

import Link from "next/link";
import Guia from "@/components/Guia";
import PrimerosPasos from "./PrimerosPasos";
import { GUIA_ADMIN } from "@/lib/guias";
import { Caja, Encabezado, Kpi, Pill, TD, TDN, TH, THN, Tabla, fechaTabla } from "@/components/panel";
import { deudores, diasDesde, finDelDia, inicioDelDia, inicioDelMes, mismoDia, totalDeuda } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { resultado } from "@/lib/finanzas";
import { cantidad, deudaPedido, pesos, totalPedido } from "@/lib/tipos";

/** El escritorio: cifras del día y del mes, lo que hay que entregar y lo que necesita atención. */
export default function Inicio() {
  const { datos, inv, usuario } = useDatos();
  const hoy = resultado(datos, inv, inicioDelDia(), finDelDia());
  const mes = resultado(datos, inv, inicioDelMes(), finDelDia());
  const valorInventario = datos.productos.reduce((s, p) => s + Math.max(0, p.stock) * p.costo, 0);
  const hoy0 = inicioDelDia();
  const entregas = datos.pedidos.filter((p) => mismoDia(p.fecha) || (!p.entregado && new Date(p.fecha) < hoy0));
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id);
  const nombre = (id?: string) => datos.usuarios.find((u) => u.id === id)?.nombre.split(" ")[0] ?? "—";

  // ventas de los últimos 14 días, para el gráfico
  const dias = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 13 + i);
    const monto = datos.pedidos.filter((p) => p.entregado && mismoDia(p.fecha, d)).reduce((s, p) => s + totalPedido(p), 0);
    return { d, monto };
  });
  const max = Math.max(1, ...dias.map((x) => x.monto));

  // lo que necesita atención
  const alertas = [
    ...datos.productos.filter((p) => p.disponible && p.stock <= p.alerta && datos.compras.some((c) => c.productoId === p.id)).map((p) => ({ texto: `Queda poco: ${p.nombre} (${cantidad(p.stock, p.unidad)})`, href: "/panel/compras", tono: "yema" as const })),
    ...deudores(datos)
      .filter((x) => diasDesde(x.desde) > (x.cliente.plazo ?? 7))
      .map((x) => ({ texto: `${x.cliente.nombre} pasó su plazo: debe ${pesos(x.monto)} hace ${diasDesde(x.desde)} días`, href: "/panel/cobranza", tono: "deuda" as const })),
    ...datos.rendiciones.filter((r) => !r.recibida).map((r) => ({ texto: `${datos.usuarios.find((u) => u.id === r.usuarioId)?.nombre.split(" ")[0]} entregó ${pesos(r.monto)} de caja: confirma que lo recibiste`, href: "/panel/dia", tono: "yema" as const, etiqueta: "Caja" })),
    ...(() => {
      const atrasadas = datos.pedidos.filter((p) => !p.entregado && new Date(p.fecha) < inicioDelDia());
      return atrasadas.length ? [{ texto: `${atrasadas.length} ${atrasadas.length === 1 ? "pedido atrasado" : "pedidos atrasados"} sin entregar de días anteriores`, href: "/panel/ventas?estado=atrasadas", tono: "deuda" as const, etiqueta: "Entrega" }] : [];
    })(),
    ...datos.compras.filter((c) => !c.pagada).map((c) => ({ texto: `Compra por pagar a ${c.proveedor}: ${pesos(c.cantidad * c.costoUnitario)}`, href: "/panel/compras", tono: "info" as const })),
  ];

  return (
    <>
      <Encabezado ruta="Inicio" titulo={`Hola, ${usuario?.nombre.split(" ")[0]}`}>
        <span data-guia="acciones" className="flex flex-wrap gap-2">
        <Link href="/panel/dia" className={`inline-flex h-9 items-center rounded-md px-3.5 text-[13.5px] font-medium ${new Date().getHours() >= 17 ? "bg-tinta text-white" : "border border-[#d5d9cf] bg-white hover:bg-[#f4f5f1]"}`}>Resumen del día</Link>
        <Link href="/panel/ventas?nueva=1" className="inline-flex h-9 items-center rounded-md bg-palta px-3.5 text-[13.5px] font-medium text-white hover:bg-palta-oscura">+ Nuevo pedido</Link>
        <Link href="/panel/compras?nueva=1" className="inline-flex h-9 items-center rounded-md border border-[#d5d9cf] bg-white px-3.5 text-[13.5px] font-medium hover:bg-[#f4f5f1]">+ Ingresar compra</Link>
        </span>
      </Encabezado>
      {usuario && <Guia id={`admin-${usuario.id}`} pasos={GUIA_ADMIN} auto />}
      <PrimerosPasos />

      <div data-guia="kpis" className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Kpi etiqueta="Entregado hoy" valor={pesos(hoy.ventas)} detalle={`${hoy.pedidos} entregados · ${hoy.porEntregar} por entregar (${pesos(hoy.anotado - hoy.ventas)})`} tono="ok" />
        <Kpi etiqueta="Entregado este mes" valor={pesos(mes.ventas)} detalle={`${mes.pedidos} pedidos entregados`} tono="ok" />
        <Kpi etiqueta="Ganancia del mes" valor={pesos(mes.final)} detalle={`después de costos y gastos · ${Math.round(mes.margen * 100)}%`} />
        <Kpi etiqueta="Por cobrar" valor={pesos(totalDeuda(datos))} detalle={`${deudores(datos).length} clientes`} tono="deuda" />
        <Kpi etiqueta="Inventario a costo" valor={pesos(valorInventario)} detalle="lo que hay en bodega" tono="yema" />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Caja titulo="Entregado en los últimos 14 días">
          <div className="flex h-44 items-end gap-1.5" role="img" aria-label="Gráfico de ventas diarias">
            {dias.map(({ d, monto }) => (
              <div key={d.toISOString()} className="group flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="cifra text-[10.5px] text-tinta-suave opacity-0 group-hover:opacity-100">{monto ? Math.round(monto / 1000) + "k" : ""}</span>
                <div className={`w-full rounded-t ${mismoDia(d.toISOString()) ? "bg-yema" : "bg-palta/80"}`} style={{ height: `${Math.max(2, (monto / max) * 100)}%` }} />
                <span className="text-[10.5px] text-tinta-suave">{d.getDate()}</span>
              </div>
            ))}
          </div>
        </Caja>

        <div data-guia="atencion">
        <Caja titulo="Necesita atención" className="h-full">
          {alertas.length === 0 ? (
            <p className="text-[14px] text-tinta-suave">Todo en orden ✓</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {alertas.slice(0, 6).map((a, i) => (
                <li key={i}>
                  <Link href={a.href} className="flex items-start gap-2 text-[13.5px] hover:underline">
                    <Pill tono={a.tono}>{"etiqueta" in a && a.etiqueta ? String(a.etiqueta) : a.tono === "yema" ? "Stock" : a.tono === "deuda" ? "Cobro" : "Pago"}</Pill>
                    <span>{a.texto}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Caja>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="mb-2 text-[14px] font-semibold">Entregas de hoy</h2>
          <Tabla vacia={entregas.length === 0 && "No hay entregas para hoy."}>
            <thead>
              <tr><th className={TH}>Cliente</th><th className={TH}>Detalle</th><th className={THN}>Total</th><th className={TH}>Repartidor</th><th className={TH}>Estado</th></tr>
            </thead>
            <tbody>
              {entregas.map((p) => (
                <tr key={p.id}>
                  <td className={TD}>{cliente(p.clienteId)?.nombre}</td>
                  <td className={TD + " text-tinta-suave"}>{p.lineas.map((l) => `${l.cantidad} ${datos.productos.find((x) => x.id === l.productoId)?.emoji ?? ""}`).join("  ")}</td>
                  <td className={TDN}>{pesos(totalPedido(p))}</td>
                  <td className={TD}>{nombre(p.repartidorId)}</td>
                  <td className={TD}>
                    {p.entregado ? <Pill tono="ok">Entregado</Pill> : new Date(p.fecha) < hoy0 ? <Pill tono="deuda">Atrasado</Pill> : <Pill tono="yema">En ruta</Pill>}{" "}
                    {deudaPedido(p) > 0 && <Pill tono="deuda">Debe</Pill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </div>

        <Caja titulo="Últimos cambios" accion={<Link href="/panel/historial" className="text-[12.5px] font-medium text-palta">Ver todo</Link>}>
          <ul className="flex flex-col gap-2.5">
            {datos.historial.slice(0, 6).map((r) => (
              <li key={r.id} className="text-[13px] leading-snug">
                <span className="font-semibold">{nombre(r.usuarioId)}</span> <span className="text-tinta-suave">· {fechaTabla(r.fecha)}</span>
                <br />
                {r.texto}
              </li>
            ))}
          </ul>
        </Caja>
      </div>
    </>
  );
}
