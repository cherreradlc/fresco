"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Campo, Encabezado, FILA, INPUT, Modal, PieForm, Pill, TD, TDN, TH, THN, Tabla, aFechaInput, deFechaInput, fechaTabla, numero, porcentaje } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { cantidad, pesos, type Ajuste, type Producto } from "@/lib/tipos";

/** Productos con su stock, costo, precios de venta y margen. Abajo, las mermas y ajustes. */
export default function Inventario() {
  const { datos } = useDatos();
  const [prod, setProd] = useState<Producto | "nuevo" | null>(null);
  const [ajuste, setAjuste] = useState<Ajuste | "nuevo" | null>(null);
  const nombre = (id?: string) => datos.usuarios.find((u) => u.id === id)?.nombre.split(" ")[0] ?? "—";

  return (
    <>
      <GuiaPagina pagina="inventario" />
      <Encabezado ruta="Abastecimiento › Inventario y precios" titulo="Inventario y precios">
        <Boton onClick={() => setAjuste("nuevo")}>Anotar merma o ajuste</Boton>
        <Boton tipo="primario" onClick={() => setProd("nuevo")}>+ Nuevo producto</Boton>
      </Encabezado>

      <Tabla>
        <thead>
          <tr>
            <th className={TH}>Producto</th><th className={THN}>Stock</th><th className={THN}>Costo prom.</th><th className={THN} data-movil="ocultar">Valor</th>
            <th className={THN}>Precio detalle</th><th className={THN}>Margen</th><th className={THN}>Precio mayor</th><th className={THN}>Margen</th><th className={THN} data-movil="ocultar">Mayor desde</th><th className={TH}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {datos.productos.map((p) => {
            const bajo = p.disponible && p.stock <= p.alerta;
            return (
              <tr key={p.id} className={FILA} onClick={() => setProd(p)}>
                <td className={TD + " font-medium whitespace-nowrap"}>{p.emoji} {p.nombre}</td>
                <td className={TDN + (bajo ? " font-semibold text-[#8a5c00]" : "")}>{cantidad(p.stock, p.unidad)}</td>
                <td className={TDN}>{pesos(p.costo)}</td>
                <td className={TDN}>{pesos(Math.max(0, p.stock) * p.costo)}</td>
                <td className={TDN}>{pesos(p.precioDetalle)}</td>
                <td className={TDN + " text-palta"}>{porcentaje((p.precioDetalle - p.costo) / p.precioDetalle)}</td>
                <td className={TDN}>{pesos(p.precioMayor)}</td>
                <td className={TDN + " text-palta"}>{porcentaje((p.precioMayor - p.costo) / p.precioMayor)}</td>
                <td className={TDN}>{cantidad(p.minMayor, p.unidad)}</td>
                <td className={TD + " whitespace-nowrap"}>{!p.disponible ? <Pill>No se vende</Pill> : bajo ? <Pill tono="yema">Queda poco</Pill> : <Pill tono="ok">OK</Pill>}</td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      <p className="mt-2 text-[12.5px] text-tinta-suave">El stock no se escribe a mano: sube con cada compra y baja con cada venta o merma. Para corregirlo, anota un ajuste.</p>

      <h2 className="mt-7 mb-2 text-[14px] font-semibold">Mermas y ajustes</h2>
      <Tabla guia="ajustes" vacia={datos.ajustes.length === 0 && "Sin mermas anotadas."}>
        <thead>
          <tr><th className={TH}>Fecha</th><th className={TH}>Producto</th><th className={THN}>Cantidad</th><th className={TH}>Motivo</th><th className={TH}>Anotó</th></tr>
        </thead>
        <tbody>
          {[...datos.ajustes].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((a) => {
            const p = datos.productos.find((x) => x.id === a.productoId);
            return (
              <tr key={a.id} className={FILA} onClick={() => setAjuste(a)}>
                <td className={TD + " cifra"}>{fechaTabla(a.fecha)}</td>
                <td className={TD}>{p?.emoji} {p?.nombre}</td>
                <td className={TDN + (a.cantidad < 0 ? " text-deuda" : " text-palta")}>{a.cantidad > 0 ? "+" : ""}{a.cantidad} {p?.unidad}</td>
                <td className={TD}>{a.motivo}</td>
                <td className={TD}>{nombre(a.creadoPor)}</td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>

      <Modal titulo={prod === "nuevo" ? "Nuevo producto" : `Editar ${prod ? prod.nombre : ""}`} abierto={!!prod} onCerrar={() => setProd(null)}>
        {prod && <FormProducto key={prod === "nuevo" ? "n" : prod.id} producto={prod === "nuevo" ? undefined : prod} onListo={() => setProd(null)} />}
      </Modal>
      <Modal titulo={ajuste === "nuevo" ? "Anotar merma o ajuste" : "Corregir ajuste"} abierto={!!ajuste} onCerrar={() => setAjuste(null)} ancho="max-w-lg">
        {ajuste && <FormAjuste key={ajuste === "nuevo" ? "n" : ajuste.id} ajuste={ajuste === "nuevo" ? undefined : ajuste} onListo={() => setAjuste(null)} />}
      </Modal>
    </>
  );
}

function FormProducto({ producto, onListo }: { producto?: Producto; onListo: () => void }) {
  const { guardarProducto, borrarProducto, datos } = useDatos();
  const avisar = useAviso();
  const [f, setF] = useState({
    nombre: producto?.nombre ?? "",
    emoji: producto?.emoji ?? "📦",
    unidad: producto?.unidad ?? "kg",
    precioDetalle: String(producto?.precioDetalle ?? ""),
    precioMayor: String(producto?.precioMayor ?? ""),
    minMayor: String(producto?.minMayor ?? "10"),
    alerta: String(producto?.alerta ?? "5"),
    disponible: producto?.disponible ?? true,
  });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));
  const usado = producto && (datos.compras.some((c) => c.productoId === producto.id) || datos.pedidos.some((p) => p.lineas.some((l) => l.productoId === producto.id)));

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.nombre.trim()) return setError("Escribe el nombre.");
    if (!(numero(f.precioDetalle) > 0) || !(numero(f.precioMayor) > 0)) return setError("Escribe los dos precios de venta.");
    avisar(producto ? "✓ Producto actualizado" : "✓ Producto agregado");
    guardarProducto({
      id: producto?.id, nombre: f.nombre.trim(), emoji: f.emoji, unidad: f.unidad, precioDetalle: numero(f.precioDetalle), precioMayor: numero(f.precioMayor),
      minMayor: numero(f.minMayor), alerta: numero(f.alerta), disponible: f.disponible,
    });
    onListo();
  }

  return (
    <form onSubmit={guardar} noValidate className="grid gap-3 sm:grid-cols-3">
      <Campo etiqueta="Nombre" className="sm:col-span-2"><input value={f.nombre} onChange={set("nombre")} className={INPUT} /></Campo>
      <Campo etiqueta="Ícono"><input value={f.emoji} onChange={set("emoji")} className={INPUT} maxLength={4} /></Campo>
      <Campo etiqueta="Se vende por">
        <select value={f.unidad} onChange={set("unidad")} className={INPUT}>
          <option value="kg">kg</option><option value="bandeja">bandeja</option><option value="unidad">unidad</option><option value="caja">caja</option>
        </select>
      </Campo>
      <Campo etiqueta="Precio detalle"><input inputMode="numeric" value={f.precioDetalle} onChange={set("precioDetalle")} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Precio por mayor"><input inputMode="numeric" value={f.precioMayor} onChange={set("precioMayor")} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Por mayor desde" ayuda={`${f.unidad} en un pedido`}><input inputMode="decimal" value={f.minMayor} onChange={set("minMayor")} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Avisar cuando queden" ayuda={f.unidad}><input inputMode="decimal" value={f.alerta} onChange={set("alerta")} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="A la venta">
        <span className="flex h-9 items-center gap-2 text-[14px]"><input type="checkbox" checked={f.disponible} onChange={set("disponible")} className="h-4 w-4 accent-[#3f6b22]" /> Disponible</span>
      </Campo>
      {producto && <p className="cifra text-[13px] text-tinta-suave sm:col-span-3">Costo promedio actual {pesos(producto.costo)} (sale de las compras). Cambiar el precio no toca las ventas ya hechas.</p>}
      <div className="sm:col-span-3">
        <PieForm
          error={error}
          onCancelar={onListo}
          onBorrar={producto ? () => {
            if (usado) return setError("Este producto tiene compras o ventas: mejor desmárcalo como disponible para no perder el historial.");
            if (confirm(`¿Eliminar ${producto.nombre}?`)) { borrarProducto(producto.id); onListo(); }
          } : undefined}
        />
      </div>
    </form>
  );
}

function FormAjuste({ ajuste, onListo }: { ajuste?: Ajuste; onListo: () => void }) {
  const { datos, guardarAjuste, borrarAjuste, reponer } = useDatos();
  const avisar = useAviso();
  const [fecha, setFecha] = useState(aFechaInput(ajuste?.fecha ?? new Date().toISOString()));
  const [productoId, setProductoId] = useState(ajuste?.productoId ?? datos.productos[0]?.id ?? "");
  const [sentido, setSentido] = useState<"menos" | "mas">(ajuste && ajuste.cantidad > 0 ? "mas" : "menos");
  const [cant, setCant] = useState(ajuste ? String(Math.abs(ajuste.cantidad)) : "");
  const [motivo, setMotivo] = useState(ajuste?.motivo ?? "Se pasaron de maduras");
  const [error, setError] = useState("");

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!(numero(cant) > 0)) return setError("Escribe la cantidad.");
    avisar("✓ Ajuste de stock anotado");
    guardarAjuste({ id: ajuste?.id, fecha: deFechaInput(fecha, 18), productoId, cantidad: (sentido === "menos" ? -1 : 1) * numero(cant), motivo: motivo.trim() || "Ajuste", creadoPor: ajuste?.creadoPor });
    onListo();
  }
  return (
    <form onSubmit={guardar} noValidate className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Fecha"><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} /></Campo>
      <Campo etiqueta="Producto">
        <select value={productoId} onChange={(e) => setProductoId(e.target.value)} className={INPUT}>
          {datos.productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
      </Campo>
      <Campo etiqueta="Tipo">
        <select value={sentido} onChange={(e) => setSentido(e.target.value as "menos" | "mas")} className={INPUT}>
          <option value="menos">Salió (merma, rotos, regalo)</option>
          <option value="mas">Sobró al contar</option>
        </select>
      </Campo>
      <Campo etiqueta="Cantidad"><input inputMode="decimal" value={cant} onChange={(e) => setCant(e.target.value)} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Motivo" className="sm:col-span-2"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={INPUT} /></Campo>
      <div className="sm:col-span-2">
        <PieForm error={error} onCancelar={onListo} onBorrar={ajuste ? () => { borrarAjuste(ajuste.id); onListo(); avisar("Ajuste eliminado", { accion: { texto: "Deshacer", hacer: () => reponer("ajustes", [ajuste], "Recuperó un ajuste de stock") } }); } : undefined} />
      </div>
    </form>
  );
}
