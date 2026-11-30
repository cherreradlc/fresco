"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useEffect, useState } from "react";
import { Boton, Caja, Campo, Encabezado, FILA, Filtros, INPUT, Modal, PieForm, Pill, TD, TDN, TH, THN, TOTAL, Tabla, aFechaInput, deFechaInput, fechaTabla, numero } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { csv, descargar, fechaCL } from "@/lib/finanzas";
import { cantidad, pesos, type Compra } from "@/lib/tipos";

/**
 * Cada compra es un lote con su propio precio: las paltas a veces salen a
 * $1.400 y a veces a $1.650. La tabla muestra, lote por lote, cuánto se
 * compró, cuánto se vendió, en cuánto se vendió y cuánto dejó.
 */
export default function Compras() {
  const { datos, inv } = useDatos();
  const [productoId, setProductoId] = useState("");
  const [abierta, setAbierta] = useState<Compra | "nueva" | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("nueva")) {
      const t = setTimeout(() => setAbierta("nueva"), 0);
      window.history.replaceState(null, "", "/panel/compras");
      return () => clearTimeout(t);
    }
  }, []);

  const producto = (id: string) => datos.productos.find((p) => p.id === id);
  const lista = datos.compras.filter((c) => !productoId || c.productoId === productoId).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const filas = lista.map((c) => {
    const l = inv.lotes.get(c.id)!;
    const costoVendido = l.vendido * c.costoUnitario;
    return { c, l, total: c.cantidad * c.costoUnitario, ganancia: l.ingreso - costoVendido };
  });

  function exportar() {
    descargar(
      "compras-por-lote.csv",
      csv([
        ["Fecha", "Proveedor", "Producto", "Comprado", "Unidad", "Precio unit.", "Total pagado", "Vendido", "Merma", "Queda", "Ingreso por ventas", "Ganancia del lote", "Pagada"],
        ...filas.map(({ c, l, total, ganancia }) => [fechaCL(c.fecha), c.proveedor, producto(c.productoId)?.nombre, c.cantidad, producto(c.productoId)?.unidad, c.costoUnitario, total, l.vendido, l.merma, l.queda, l.ingreso, ganancia, c.pagada ? "Sí" : "No"]),
      ]),
    );
  }

  return (
    <>
      <GuiaPagina pagina="compras" />
      <Encabezado ruta="Abastecimiento › Compras y lotes" titulo="Compras y lotes">
        <Boton onClick={exportar}>⬇ Exportar a Excel</Boton>
        <Boton tipo="primario" onClick={() => setAbierta("nueva")}>+ Ingresar compra</Boton>
      </Encabezado>

      {/* a cuánto está saliendo cada producto */}
      <div data-guia="costos" className="mb-4 grid gap-3 sm:grid-cols-3">
        {datos.productos.map((p) => {
          const precios = datos.compras.filter((c) => c.productoId === p.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
          const min = Math.min(...precios.map((c) => c.costoUnitario));
          const max = Math.max(...precios.map((c) => c.costoUnitario));
          return (
            <Caja key={p.id}>
              <p className="text-[13px] text-tinta-suave">{p.emoji} {p.nombre}</p>
              <p className="cifra font-display text-[22px] font-semibold">{pesos(p.costo)} <span className="text-[13px] font-normal text-tinta-suave">costo promedio / {p.unidad}</span></p>
              <p className="cifra mt-0.5 text-[12.5px] text-tinta-suave">
                {precios.length ? `Última: ${pesos(precios[0].costoUnitario)} · entre ${pesos(min)} y ${pesos(max)}` : "Sin compras"} · stock {cantidad(p.stock, p.unidad)}
              </p>
            </Caja>
          );
        })}
      </div>

      <Filtros>
        <Campo etiqueta="Producto">
          <select value={productoId} onChange={(e) => setProductoId(e.target.value)} className={INPUT}>
            <option value="">Todos</option>
            {datos.productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </Campo>
        <p className="pb-2 text-[12.5px] text-tinta-suave">Lo que entra primero sale primero: cada venta usa el precio del lote más antiguo que todavía tiene.</p>
      </Filtros>

      <Tabla vacia={lista.length === 0 && "No hay compras."}>
        <thead>
          <tr>
            <th className={TH}>Fecha</th><th className={TH}>Lote</th><th className={THN}>Comprado</th><th className={THN}>Precio unit.</th>
            <th className={THN} data-movil="ocultar">Total pagado</th><th className={THN}>Vendido · queda</th><th className={THN}>Vendido en</th><th className={THN}>Ganancia</th><th className={TH}>Pago</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(({ c, l, total, ganancia }) => {
            const u = producto(c.productoId)?.unidad ?? "";
            return (
              <tr key={c.id} className={FILA} onClick={() => setAbierta(c)}>
                <td className={TD + " cifra whitespace-nowrap"}>{fechaTabla(c.fecha)}</td>
                <td className={TD + " whitespace-nowrap"}>
                  {producto(c.productoId)?.emoji} {producto(c.productoId)?.nombre ?? "—"}
                  <span className="block text-[12px] text-tinta-suave">{c.proveedor}</span>
                </td>
                <td className={TDN}>{cantidad(c.cantidad, u)}</td>
                <td className={TDN + " font-semibold"}>{pesos(c.costoUnitario)}</td>
                <td className={TDN}>{pesos(total)}</td>
                <td className={TDN}>
                  {l.vendido}{l.merma > 0 && <span className="text-deuda" title="merma"> −{l.merma}</span>} · {l.queda > 0 ? l.queda : <span className="text-tinta-suave">agotado</span>}
                </td>
                <td className={TDN}>{pesos(l.ingreso)}</td>
                <td className={TDN + (ganancia < 0 ? " text-deuda" : " text-palta")}>{pesos(ganancia)}</td>
                <td className={TD}>{c.pagada ? <Pill tono="ok">Pagada</Pill> : <Pill tono="info">Por pagar</Pill>}</td>
              </tr>
            );
          })}
        </tbody>
        {filas.length > 0 && (
          <tfoot>
            <tr className={TOTAL}>
              <td className={TD} colSpan={4}>{filas.length} lotes</td>
              <td className={TDN}>{pesos(filas.reduce((s, f) => s + f.total, 0))}</td>
              <td className={TD} />
              <td className={TDN}>{pesos(filas.reduce((s, f) => s + f.l.ingreso, 0))}</td>
              <td className={TDN}>{pesos(filas.reduce((s, f) => s + f.ganancia, 0))}</td>
              <td className={TD} />
            </tr>
          </tfoot>
        )}
      </Tabla>

      <Modal titulo={abierta === "nueva" ? "Ingresar compra" : "Corregir compra"} abierto={!!abierta} onCerrar={() => setAbierta(null)}>
        {abierta && <FormCompra key={abierta === "nueva" ? "n" : abierta.id} compra={abierta === "nueva" ? undefined : abierta} onListo={() => setAbierta(null)} />}
      </Modal>
    </>
  );
}

function FormCompra({ compra, onListo }: { compra?: Compra; onListo: () => void }) {
  const { datos, guardarCompra, borrarCompra, reponer } = useDatos();
  const avisar = useAviso();
  const [fecha, setFecha] = useState(aFechaInput(compra?.fecha ?? new Date().toISOString()));
  const [proveedor, setProveedor] = useState(compra?.proveedor ?? "");
  const [productoId, setProductoId] = useState(compra?.productoId ?? datos.productos[0]?.id ?? "");
  const [cant, setCant] = useState(compra ? String(compra.cantidad) : "");
  const [unit, setUnit] = useState(compra ? String(compra.costoUnitario) : "");
  const [total, setTotal] = useState(compra ? String(compra.cantidad * compra.costoUnitario) : "");
  const [pagada, setPagada] = useState(compra?.pagada ?? true);
  const [nota, setNota] = useState(compra?.nota ?? "");
  const [error, setError] = useState("");
  const prod = datos.productos.find((p) => p.id === productoId);
  const proveedores = [...new Set(datos.compras.map((c) => c.proveedor))];

  // se puede escribir el precio por kilo o el total pagado: el otro se calcula
  const conUnit = (v: string) => { setUnit(v); setTotal(numero(cant) && numero(v) ? String(Math.round(numero(cant) * numero(v))) : ""); };
  const conTotal = (v: string) => { setTotal(v); setUnit(numero(cant) && numero(v) ? String(Math.round(numero(v) / numero(cant))) : ""); };
  const conCant = (v: string) => { setCant(v); if (numero(unit)) setTotal(String(Math.round(numero(v) * numero(unit)))); };

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!proveedor.trim()) return setError("Escribe a quién se le compró.");
    if (!(numero(cant) > 0)) return setError("Escribe cuánto se compró.");
    if (!(numero(unit) > 0)) return setError("Escribe cuánto se pagó (por unidad o el total).");
    avisar(compra ? "✓ Compra corregida" : `✓ Compra ingresada: +${numero(cant)} ${prod?.unidad ?? ""} al stock`);
    guardarCompra({ id: compra?.id, fecha: deFechaInput(fecha, 7), proveedor: proveedor.trim(), productoId, cantidad: numero(cant), costoUnitario: numero(unit), pagada, nota: nota.trim() || undefined, creadoPor: compra?.creadoPor });
    onListo();
  }

  return (
    <form onSubmit={guardar} noValidate className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Fecha"><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} /></Campo>
      <Campo etiqueta="Proveedor">
        <input list="proveedores" value={proveedor} onChange={(e) => setProveedor(e.target.value)} placeholder="Ej: Feria Lo Valledor" className={INPUT} />
        <datalist id="proveedores">{proveedores.map((p) => <option key={p} value={p} />)}</datalist>
      </Campo>
      <Campo etiqueta="Producto">
        <select value={productoId} onChange={(e) => setProductoId(e.target.value)} className={INPUT}>
          {datos.productos.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.nombre}</option>)}
        </select>
      </Campo>
      <Campo etiqueta={`Cantidad comprada (${prod?.unidad ?? ""})`}><input inputMode="decimal" value={cant} onChange={(e) => conCant(e.target.value)} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta={`Precio pagado por ${prod?.unidad ?? "unidad"}`} ayuda={prod ? `Promedio actual: ${pesos(prod.costo)}` : undefined}>
        <input inputMode="numeric" value={unit} onChange={(e) => conUnit(e.target.value)} className={INPUT + " cifra"} />
      </Campo>
      <Campo etiqueta="o el total pagado"><input inputMode="numeric" value={total} onChange={(e) => conTotal(e.target.value)} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Pago al proveedor">
        <span className="flex h-9 items-center gap-2 text-[14px]">
          <input type="checkbox" checked={pagada} onChange={(e) => setPagada(e.target.checked)} className="h-4 w-4 accent-[#3f6b22]" /> Ya está pagada
        </span>
      </Campo>
      <Campo etiqueta="Nota"><input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Calibre, calidad…" className={INPUT} /></Campo>
      {prod && numero(unit) > 0 && (
        <p className="cifra rounded-lg bg-[#f6f7f3] px-3 py-2 text-[13px] sm:col-span-2">
          Vendiendo al detalle a {pesos(prod.precioDetalle)} ganas {pesos(prod.precioDetalle - numero(unit))} por {prod.unidad}; por mayor a {pesos(prod.precioMayor)}, {pesos(prod.precioMayor - numero(unit))}.
        </p>
      )}
      <div className="sm:col-span-2">
        <PieForm
          error={error}
          onCancelar={onListo}
          onBorrar={compra ? () => { borrarCompra(compra.id); onListo(); avisar("Compra eliminada (su cantidad salió del stock)", { accion: { texto: "Deshacer", hacer: () => reponer("compras", [compra], "Recuperó una compra eliminada") } }); } : undefined}
          guardar={compra ? "Guardar cambios" : "Ingresar compra"}
        />
      </div>
    </form>
  );
}
