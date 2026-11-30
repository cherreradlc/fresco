"use client";

import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Caja, Campo, Encabezado, Filtros, INPUT, Kpi, TD, TDN, TH, THN, Tabla, aFechaInput, deFechaInput, porcentaje } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { csv, descargar, enRango, nombreMes, porProducto, proyeccion, resultado } from "@/lib/finanzas";
import { gananciaPedido } from "@/lib/inventario";
import { cantidad, pesos, totalPedido } from "@/lib/tipos";

/** El estado de resultados del período, por producto y por cliente, y la proyección. */
export default function Reportes() {
  const { datos, inv } = useDatos();
  const hoy = new Date();
  const [periodo, setPeriodo] = useState<"mes" | "pasado" | "30" | "otro">("mes");
  const [desdeTxt, setDesdeTxt] = useState(aFechaInput(new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString()));
  const [hastaTxt, setHastaTxt] = useState(aFechaInput(hoy.toISOString()));

  const rango = (): [Date, Date] => {
    if (periodo === "mes") return [new Date(hoy.getFullYear(), hoy.getMonth(), 1), new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0, 23, 59)];
    if (periodo === "pasado") return [new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), new Date(hoy.getFullYear(), hoy.getMonth(), 0, 23, 59)];
    if (periodo === "30") return [new Date(hoy.getTime() - 30 * 86400000), hoy];
    return [new Date(deFechaInput(desdeTxt, 0)), new Date(deFechaInput(hastaTxt, 23))];
  };
  const [desde, hasta] = rango();
  const r = resultado(datos, inv, desde, hasta);
  const prods = porProducto(datos, desde, hasta);
  const clientes = datos.clientes
    .map((c) => {
      const ps = datos.pedidos.filter((p) => p.clienteId === c.id && p.entregado && enRango(p.fecha, desde, hasta));
      return { c, ventas: ps.reduce((s, p) => s + totalPedido(p), 0), ganancia: ps.reduce((s, p) => s + gananciaPedido(inv, p), 0), n: ps.length };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.ventas - a.ventas);
  const proy = proyeccion(datos);
  const maxProy = Math.max(1, ...proy.reales.map((x) => x.ventas), ...proy.futuros.map((x) => x.ventas));

  const filasER: [string, number, boolean?][] = [
    ["Ventas", r.ventas],
    ["Costo de la mercadería vendida", -r.costo],
    ["Ganancia bruta", r.bruta, true],
    ...[...r.porCategoria.entries()].map(([k, v]) => [`Gasto: ${k}`, -v] as [string, number]),
    ["Mermas (a costo)", -r.mermas],
    ["Ganancia del período", r.final, true],
  ];

  return (
    <>
      <GuiaPagina pagina="reportes" />
      <Encabezado ruta="Finanzas › Reportes" titulo="Reportes">
        <Boton onClick={() => descargar("estado-de-resultados.csv", csv([["Concepto", "Monto"], ...filasER.map(([a, b]) => [a, b])]))}>⬇ Exportar a Excel</Boton>
      </Encabezado>
      <Filtros>
        <Campo etiqueta="Período">
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value as typeof periodo)} className={INPUT}>
            <option value="mes">Este mes</option><option value="pasado">Mes pasado</option><option value="30">Últimos 30 días</option><option value="otro">Elegir fechas</option>
          </select>
        </Campo>
        {periodo === "otro" && (
          <>
            <Campo etiqueta="Desde"><input type="date" value={desdeTxt} onChange={(e) => setDesdeTxt(e.target.value)} className={INPUT} /></Campo>
            <Campo etiqueta="Hasta"><input type="date" value={hastaTxt} onChange={(e) => setHastaTxt(e.target.value)} className={INPUT} /></Campo>
          </>
        )}
      </Filtros>

      <div data-guia="kpis" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Ventas entregadas" valor={pesos(r.ventas)} detalle={`${r.pedidos} pedidos${r.porEntregar ? ` · ${r.porEntregar} sin entregar aún` : ""}`} tono="ok" />
        <Kpi etiqueta="Ganancia bruta" valor={pesos(r.bruta)} detalle={porcentaje(r.ventas ? r.bruta / r.ventas : 0) + " de las ventas"} />
        <Kpi etiqueta="Gastos y mermas" valor={pesos(r.gastos + r.mermas)} tono="yema" />
        <Kpi etiqueta="Ganancia final" valor={pesos(r.final)} detalle={porcentaje(r.margen) + " de las ventas"} tono={r.final >= 0 ? "ok" : "deuda"} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Caja titulo="Estado de resultados" sinPadding guia="resultados">
          <table className="w-full text-[13.5px]">
            <tbody>
              {filasER.map(([k, v, fuerte]) => (
                <tr key={k} className={fuerte ? "bg-[#f6f7f3] font-semibold" : ""}>
                  <td className="border-b border-[#eef0ea] px-4 py-2">{k}</td>
                  <td className={`cifra border-b border-[#eef0ea] px-4 py-2 text-right ${v < 0 ? "text-deuda" : ""}`}>{pesos(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Caja>

        <Caja titulo="Ventas por mes y proyección" guia="proyeccion">
          <div className="flex h-44 items-end gap-2" role="img" aria-label="Ventas mensuales y proyección">
            {[...proy.reales.map((x) => ({ ...x, f: false })), ...proy.futuros.map((x) => ({ ...x, f: true }))].map((x) => (
              <div key={x.mes} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="cifra text-[10.5px] text-tinta-suave">{Math.round(x.ventas / 1000)}k</span>
                <div className={`w-full rounded-t ${x.f ? "border-2 border-dashed border-palta/50 bg-brote" : "bg-palta/80"}`} style={{ height: `${(x.ventas / maxProy) * 100}%` }} />
                <span className="text-[10.5px] text-tinta-suave capitalize">{nombreMes(x.mes)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12.5px] text-tinta-suave">Este mes va en {pesos(proy.mesActual)}; a este ritmo cierra en {pesos(proy.cierreEstimado)}. Las barras punteadas siguen la tendencia.</p>
        </Caja>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div>
          <h2 className="mb-2 text-[14px] font-semibold">Por producto</h2>
          <Tabla>
            <thead><tr><th className={TH}>Producto</th><th className={THN}>Vendido</th><th className={THN}>Precio prom.</th><th className={THN}>Ventas</th></tr></thead>
            <tbody>
              {prods.map((x) => (
                <tr key={x.producto.id}>
                  <td className={TD}>{x.producto.emoji} {x.producto.nombre}</td>
                  <td className={TDN}>{cantidad(x.cantidad, x.producto.unidad)}</td>
                  <td className={TDN}>{pesos(x.precioMedio)}</td>
                  <td className={TDN}>{pesos(x.monto)}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </div>
        <div>
          <h2 className="mb-2 text-[14px] font-semibold">Mejores clientes</h2>
          <Tabla vacia={clientes.length === 0 && "Sin ventas en el período."}>
            <thead><tr><th className={TH}>Cliente</th><th className={THN}>Compras</th><th className={THN}>Ventas</th><th className={THN}>Ganancia</th></tr></thead>
            <tbody>
              {clientes.slice(0, 8).map((x) => (
                <tr key={x.c.id}>
                  <td className={TD}>{x.c.nombre}</td>
                  <td className={TDN}>{x.n}</td>
                  <td className={TDN}>{pesos(x.ventas)}</td>
                  <td className={TDN + " text-palta"}>{pesos(x.ganancia)}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </div>
      </div>
    </>
  );
}
