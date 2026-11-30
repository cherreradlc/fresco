"use client";

import GuiaPagina from "@/components/GuiaPagina";
import { useEffect, useState } from "react";
import { Boton, Campo, Encabezado, FILA, Filtros, INPUT, Modal, Pill, TD, TDN, TH, THN, TOTAL, Tabla, aFechaInput, deFechaInput, fechaTabla } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { csv, descargar, fechaCL } from "@/lib/finanzas";
import { gananciaPedido } from "@/lib/inventario";
import { deudaPedido, numeroVenta, pesos, totalPedido, type Pedido } from "@/lib/tipos";
import FormVenta from "./FormVenta";

/** Todas las ventas, con filtros, totales y ganancia por venta. Un clic abre la venta para corregirla. */
export default function Ventas() {
  const { datos, inv } = useDatos();
  const hace30 = new Date();
  hace30.setDate(hace30.getDate() - 30);
  const en7 = new Date();
  en7.setDate(en7.getDate() + 7);
  const [desde, setDesde] = useState(aFechaInput(hace30.toISOString()));
  const [hasta, setHasta] = useState(aFechaInput(en7.toISOString()));
  const [clienteId, setClienteId] = useState("");
  const [estado, setEstado] = useState<"todas" | "ruta" | "deuda">("todas");
  const [busca, setBusca] = useState("");
  const [abierta, setAbierta] = useState<Pedido | "nueva" | null>(null);

  // "+ Nueva venta" desde el inicio llega con ?nueva=1
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("nueva")) {
      const t = setTimeout(() => setAbierta("nueva"), 0);
      window.history.replaceState(null, "", "/panel/ventas");
      return () => clearTimeout(t);
    }
  }, []);

  const cliente = (id: string) => datos.clientes.find((c) => c.id === id);
  const d0 = new Date(deFechaInput(desde, 0));
  const d1 = new Date(deFechaInput(hasta, 23));
  const lista = datos.pedidos
    .filter((p) => {
      const f = new Date(p.fecha);
      if (f < d0 || f > d1) return false;
      if (clienteId && p.clienteId !== clienteId) return false;
      if (estado === "ruta" && p.entregado) return false;
      if (estado === "deuda" && deudaPedido(p) <= 0) return false;
      if (busca && !`${p.id} ${cliente(p.clienteId)?.nombre}`.toLowerCase().includes(busca.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  const suma = (f: (p: Pedido) => number) => lista.reduce((s, p) => s + f(p), 0);
  const detalle = (p: Pedido) =>
    p.lineas.map((l) => {
      const pr = datos.productos.find((x) => x.id === l.productoId);
      return `${l.cantidad} ${pr?.unidad ?? ""} ${pr?.nombre.split(" ")[0].toLowerCase() ?? ""} a ${pesos(l.precio)}`;
    }).join(" · ");

  function exportar() {
    descargar(
      `ventas-${desde}-a-${hasta}.csv`,
      csv([
        ["N°", "Fecha", "Cliente", "Detalle", "Total", "Costo", "Ganancia", "Pagado", "Saldo", "Entregada", "Repartidor"],
        ...lista.map((p) => [
          numeroVenta(p), fechaCL(p.fecha), cliente(p.clienteId)?.nombre, detalle(p), totalPedido(p), inv.costoPedido.get(p.id) ?? 0,
          gananciaPedido(inv, p), p.pagado, deudaPedido(p), p.entregado ? "Sí" : "No", datos.usuarios.find((u) => u.id === p.repartidorId)?.nombre ?? "",
        ]),
      ]),
    );
  }

  return (
    <>
      <GuiaPagina pagina="ventas" />
      <Encabezado ruta="Ventas › Ventas" titulo="Ventas">
        <Boton onClick={exportar}>⬇ Exportar a Excel</Boton>
        <Boton tipo="primario" onClick={() => setAbierta("nueva")}>+ Nueva venta</Boton>
      </Encabezado>

      <Filtros>
        <Campo etiqueta="Desde"><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={INPUT} /></Campo>
        <Campo etiqueta="Hasta"><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={INPUT} /></Campo>
        <Campo etiqueta="Cliente">
          <select value={clienteId} onChange={(e) => setClienteId(e.target.value)} className={INPUT}>
            <option value="">Todos</option>
            {datos.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Estado">
          <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)} className={INPUT}>
            <option value="todas">Todas</option>
            <option value="ruta">Por entregar</option>
            <option value="deuda">Con saldo</option>
          </select>
        </Campo>
        <Campo etiqueta="Buscar" className="min-w-40 flex-1"><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="N° o cliente" className={INPUT} /></Campo>
      </Filtros>

      <Tabla vacia={lista.length === 0 && "No hay ventas con estos filtros."}>
        <thead>
          <tr>
            <th className={TH}>N°</th><th className={TH}>Fecha</th><th className={TH}>Cliente</th><th className={TH}>Detalle</th>
            <th className={THN}>Total</th><th className={THN}>Costo</th><th className={THN}>Ganancia</th><th className={THN}>Saldo</th><th className={TH}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p) => {
            const g = gananciaPedido(inv, p);
            return (
              <tr key={p.id} className={FILA} onClick={() => setAbierta(p)}>
                <td className={TD + " font-medium text-palta"}>{numeroVenta(p)}</td>
                <td className={TD + " cifra whitespace-nowrap"}>{fechaTabla(p.fecha)}</td>
                <td className={TD + " whitespace-nowrap"}>{cliente(p.clienteId)?.nombre ?? "—"}</td>
                <td className={TD + " max-w-72 truncate text-tinta-suave"} title={detalle(p)}>{detalle(p)}</td>
                <td className={TDN}>{pesos(totalPedido(p))}</td>
                <td className={TDN + " text-tinta-suave"}>{pesos(inv.costoPedido.get(p.id) ?? 0)}</td>
                <td className={TDN + (g < 0 ? " text-deuda" : " text-palta")}>{pesos(g)}</td>
                <td className={TDN + (deudaPedido(p) > 0 ? " font-semibold text-deuda" : "")}>{deudaPedido(p) > 0 ? pesos(deudaPedido(p)) : "—"}</td>
                <td className={TD + " whitespace-nowrap"}>{p.entregado ? <Pill tono="ok">Entregada</Pill> : <Pill tono="yema">Por entregar</Pill>}</td>
              </tr>
            );
          })}
        </tbody>
        {lista.length > 0 && (
          <tfoot>
            <tr className={TOTAL}>
              <td className={TD} colSpan={4}>{lista.length} ventas</td>
              <td className={TDN}>{pesos(suma(totalPedido))}</td>
              <td className={TDN}>{pesos(suma((p) => inv.costoPedido.get(p.id) ?? 0))}</td>
              <td className={TDN}>{pesos(suma((p) => gananciaPedido(inv, p)))}</td>
              <td className={TDN}>{pesos(suma(deudaPedido))}</td>
              <td className={TD} />
            </tr>
          </tfoot>
        )}
      </Tabla>

      <Modal titulo={abierta === "nueva" ? "Nueva venta" : `Venta ${abierta ? numeroVenta(abierta) : ""}`} abierto={!!abierta} onCerrar={() => setAbierta(null)} ancho="max-w-3xl">
        {abierta && <FormVenta key={abierta === "nueva" ? "nueva" : abierta.id} pedido={abierta === "nueva" ? undefined : abierta} onListo={() => setAbierta(null)} />}
      </Modal>
    </>
  );
}
