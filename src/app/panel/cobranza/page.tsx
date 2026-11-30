"use client";

import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Campo, Encabezado, INPUT, Kpi, Modal, PieForm, Pill, TD, TDN, TH, THN, TOTAL, Tabla, fechaTabla, numero } from "@/components/panel";
import { Icono } from "@/components/ui";
import { deudores, diasDesde, whatsapp, type Deudor } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { csv, descargar } from "@/lib/finanzas";
import { pesos, type MetodoPago } from "@/lib/tipos";

/** Cuentas por cobrar ordenadas por antigüedad (0–7, 8–15, 16–30 y más de 30 días). */
export default function Cobranza() {
  const { datos } = useDatos();
  const [pagando, setPagando] = useState<Deudor | null>(null);
  const lista = deudores(datos);

  // la deuda de cada cliente repartida por antigüedad de cada venta
  const tramos = (clienteId: string) => {
    const t = [0, 0, 0, 0];
    for (const p of datos.pedidos.filter((x) => x.clienteId === clienteId && x.entregado)) {
      const debe = p.lineas.reduce((s, l) => s + l.cantidad * l.precio, 0) - p.pagado;
      if (debe <= 0) continue;
      const d = diasDesde(p.fecha);
      t[d <= 7 ? 0 : d <= 15 ? 1 : d <= 30 ? 2 : 3] += debe;
    }
    return t;
  };
  const totales = lista.reduce((acc, x) => tramos(x.cliente.id).map((v, i) => acc[i] + v), [0, 0, 0, 0]);
  const total = totales.reduce((a, b) => a + b, 0);
  const vencidos = lista.filter((x) => diasDesde(x.desde) > (x.cliente.plazo ?? 7));

  return (
    <>
      <GuiaPagina pagina="cobranza" />
      <Encabezado ruta="Ventas › Cobranza" titulo="Cobranza">
        <Boton onClick={() => descargar("por-cobrar.csv", csv([["Cliente", "0-7 días", "8-15 días", "16-30 días", "+30 días", "Total"], ...lista.map((x) => [x.cliente.nombre, ...tramos(x.cliente.id), x.monto])]))}>⬇ Exportar a Excel</Boton>
      </Encabezado>
      <div data-guia="kpis" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Total por cobrar" valor={pesos(total)} detalle={`${lista.length} clientes`} tono="deuda" />
        <Kpi etiqueta="Fuera de plazo" valor={pesos(vencidos.reduce((s, x) => s + x.monto, 0))} detalle={`${vencidos.length} clientes`} tono="deuda" />
        <Kpi etiqueta="Más de 15 días" valor={pesos(totales[2] + totales[3])} tono="yema" />
        <Kpi etiqueta="Esta semana" valor={pesos(totales[0])} tono="ok" />
      </div>
      <Tabla vacia={lista.length === 0 && "Nadie debe. ¡Todo al día!"}>
        <thead>
          <tr><th className={TH}>Cliente</th><th className={TH}>Desde</th><th className={THN}>0–7 días</th><th className={THN}>8–15</th><th className={THN}>16–30</th><th className={THN}>+30</th><th className={THN}>Total</th><th className={TH}>Acciones</th></tr>
        </thead>
        <tbody>
          {lista.map((x) => {
            const t = tramos(x.cliente.id);
            const fuera = diasDesde(x.desde) > (x.cliente.plazo ?? 7);
            const texto = `Hola ${x.cliente.nombre.split(" ")[0]}, ¿cómo estás? Te escribimos de Fresco para recordarte que quedó pendiente ${pesos(x.monto)} de ${x.pedidos === 1 ? "tu último pedido" : `tus últimos ${x.pedidos} pedidos`}. ¡Gracias! 🥑🥚`;
            return (
              <tr key={x.cliente.id}>
                <td className={TD + " font-medium whitespace-nowrap"}>{x.cliente.nombre} {fuera && <Pill tono="deuda">Fuera de plazo</Pill>}</td>
                <td className={TD + " cifra"}>{fechaTabla(x.desde)}</td>
                {t.map((v, i) => <td key={i} className={TDN + (v && i >= 2 ? " text-deuda" : "")}>{v ? pesos(v) : "—"}</td>)}
                <td className={TDN + " font-semibold"}>{pesos(x.monto)}</td>
                <td className={TD + " whitespace-nowrap"}>
                  <a href={whatsapp(x.cliente.telefono, texto)} target="_blank" rel="noopener noreferrer" className="mr-1 inline-flex h-8 items-center gap-1 rounded-md bg-[#25d366] px-2.5 text-[12.5px] font-semibold text-white">
                    <Icono nombre="whatsapp" size={15} /> Recordar
                  </a>
                  <Boton className="h-8! px-2.5! text-[12.5px]!" onClick={() => setPagando(x)}>Registrar pago</Boton>
                </td>
              </tr>
            );
          })}
        </tbody>
        {lista.length > 0 && (
          <tfoot>
            <tr className={TOTAL}><td className={TD} colSpan={2}>Total</td>{totales.map((v, i) => <td key={i} className={TDN}>{pesos(v)}</td>)}<td className={TDN}>{pesos(total)}</td><td className={TD} /></tr>
          </tfoot>
        )}
      </Tabla>
      <Modal titulo={`Pago de ${pagando?.cliente.nombre ?? ""}`} abierto={!!pagando} onCerrar={() => setPagando(null)} ancho="max-w-md">
        {pagando && <FormPago deudor={pagando} onListo={() => setPagando(null)} />}
      </Modal>
    </>
  );
}

function FormPago({ deudor, onListo }: { deudor: Deudor; onListo: () => void }) {
  const { pagarCliente } = useDatos();
  const [monto, setMonto] = useState(String(deudor.monto));
  const [metodo, setMetodo] = useState<MetodoPago>("transferencia");
  const [error, setError] = useState("");
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const n = numero(monto);
        if (!(n > 0)) return setError("Escribe el monto.");
        pagarCliente(deudor.cliente.id, Math.min(n, deudor.monto), metodo);
        onListo();
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <Campo etiqueta="Monto" ayuda={`Debe ${pesos(deudor.monto)}. Se abona primero a lo más antiguo.`}><input inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Forma de pago">
        <select value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)} className={INPUT}><option value="transferencia">Transferencia</option><option value="efectivo">Efectivo</option></select>
      </Campo>
      <div className="sm:col-span-2"><PieForm error={error} onCancelar={onListo} guardar="Registrar pago" /></div>
    </form>
  );
}
