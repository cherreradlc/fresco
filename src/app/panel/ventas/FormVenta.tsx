"use client";

import { useState } from "react";
import { Boton, Campo, INPUT, PieForm, aFechaInput, deFechaInput, numero } from "@/components/panel";
import { comprobante } from "@/lib/calculos";
import { useAviso } from "@/components/Avisos";
import { useDatos } from "@/lib/datos";
import { numeroVenta, pesos, precioPara, totalPedido, type Linea, type MetodoPago, type Pedido } from "@/lib/tipos";

/**
 * Crear o corregir una venta: cliente, fecha, repartidor y cada línea con
 * cantidad (kilos, bandejas…) y precio, que se pueden cambiar a mano. El
 * precio de lista se pone solo al elegir el producto.
 */
export default function FormVenta({ pedido, onListo }: { pedido?: Pedido; onListo: () => void }) {
  const { datos, inv, usuario, guardarPedido, editarPedido, borrarPedido, guardarCliente, reponer } = useDatos();
  const avisar = useAviso();
  const repartidores = datos.usuarios.filter((u) => u.rol === "repartidor" && u.activo);
  const [clienteId, setClienteId] = useState(pedido?.clienteId ?? "");
  // el cliente se busca escribiendo (con muchos clientes una lista larga no sirve)
  const [busca, setBusca] = useState(datos.clientes.find((c) => c.id === pedido?.clienteId)?.nombre ?? "");
  const [nuevo, setNuevo] = useState<{ nombre: string; telefono: string; direccion: string; tipo: "detalle" | "mayorista" } | null>(null);
  const [fecha, setFecha] = useState(aFechaInput(pedido?.fecha ?? new Date().toISOString()));
  const [repartidorId, setRepartidorId] = useState(pedido?.repartidorId ?? repartidores[0]?.id ?? "");
  const [lineas, setLineas] = useState<{ productoId: string; cantidad: string; precio: string }[]>(
    pedido?.lineas.map((l) => ({ productoId: l.productoId, cantidad: String(l.cantidad), precio: String(l.precio) })) ?? [{ productoId: "", cantidad: "", precio: "" }],
  );
  const [pagado, setPagado] = useState(String(pedido?.pagado ?? 0));
  const [metodo, setMetodo] = useState<MetodoPago>(pedido?.metodo ?? "transferencia");
  const [entregado, setEntregado] = useState(pedido?.entregado ?? false);
  const [nota, setNota] = useState(pedido?.nota ?? "");
  const [error, setError] = useState("");

  const cliente = datos.clientes.find((c) => c.id === clienteId);
  const limpias: Linea[] = lineas
    .filter((l) => l.productoId && numero(l.cantidad) > 0)
    .map((l) => ({ productoId: l.productoId, cantidad: numero(l.cantidad), precio: numero(l.precio) }));
  const total = limpias.reduce((s, l) => s + l.cantidad * l.precio, 0);
  const costo = limpias.reduce((s, l) => s + l.cantidad * (datos.productos.find((p) => p.id === l.productoId)?.costo ?? 0), 0);
  // si se edita una venta ya hecha, el costo real es el de los lotes de los que salió
  const costoReal = pedido && totalPedido(pedido) === total ? (inv.costoPedido.get(pedido.id) ?? costo) : costo;

  const cambiarLinea = (i: number, cambio: Partial<(typeof lineas)[number]>) =>
    setLineas((ls) =>
      ls.map((l, k) => {
        if (k !== i) return l;
        const n = { ...l, ...cambio };
        // al elegir producto o cambiar la cantidad se sugiere el precio de lista (si no lo escribieron a mano)
        const prod = datos.productos.find((p) => p.id === n.productoId);
        if (prod && ("productoId" in cambio || ("cantidad" in cambio && (l.precio === "" || [prod.precioDetalle, prod.precioMayor].includes(numero(l.precio)))))) {
          n.precio = String(precioPara(prod, cliente, numero(n.cantidad)));
        }
        return n;
      }),
    );

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!clienteId) return setError(busca ? "Ese cliente no existe: elígelo de la lista o toca “+ Nuevo cliente”." : "Elige el cliente.");
    if (limpias.length === 0) return setError("Agrega al menos un producto con su cantidad.");
    if (limpias.some((l) => l.precio <= 0)) return setError("Revisa los precios: hay uno en cero.");
    const pago = Math.min(numero(pagado), total);
    const datosVenta = { clienteId, fecha: deFechaInput(fecha), lineas: limpias, pagado: pago, metodo: pago > 0 ? metodo : undefined, entregado, repartidorId: repartidorId || undefined, nota: nota.trim() || undefined };
    if (pedido) {
      // si ahora aparece pagado más que antes, ese abono queda como un cobro (para la caja)
      const abono = pago - pedido.pagado;
      const cobros = abono > 0 ? [...(pedido.cobros ?? []), { fecha: new Date().toISOString(), monto: abono, metodo, usuarioId: usuario?.id ?? "" }] : pedido.cobros;
      editarPedido(pedido.id, { ...datosVenta, cobros });
    } else guardarPedido(datosVenta);
    avisar(pedido ? "✓ Cambios guardados" : "✓ Pedido creado");
    onListo();
  }

  return (
    <form onSubmit={guardar} noValidate>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          {nuevo ? (
            <fieldset className="rounded-lg border border-palta/40 bg-brote/40 p-3">
              <legend className="px-1 text-[12.5px] font-semibold text-palta">Cliente nuevo</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <input aria-label="Nombre" placeholder="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} className={INPUT} />
                <input aria-label="WhatsApp" placeholder="WhatsApp: 9 1234 5678" inputMode="tel" value={nuevo.telefono} onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })} className={INPUT} />
                <input aria-label="Dirección" placeholder="Dirección y comuna" value={nuevo.direccion} onChange={(e) => setNuevo({ ...nuevo, direccion: e.target.value })} className={INPUT} />
                <select aria-label="Tipo" value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value as "detalle" | "mayorista" })} className={INPUT}>
                  <option value="detalle">Detalle</option><option value="mayorista">Mayorista</option>
                </select>
              </div>
              <div className="mt-2 flex gap-2">
                <Boton tipo="primario" onClick={() => {
                  const dig = nuevo.telefono.replace(/\D/g, "").replace(/^56/, "");
                  if (!nuevo.nombre.trim()) return setError("Escribe el nombre del cliente nuevo.");
                  if (dig.length !== 9) return setError("El WhatsApp del cliente nuevo debe tener 9 dígitos.");
                  const c = guardarCliente({ nombre: nuevo.nombre.trim(), telefono: "56" + dig, direccion: nuevo.direccion.trim(), tipo: nuevo.tipo });
                  setClienteId(c.id); setBusca(c.nombre); setNuevo(null); setError("");
                  avisar(`✓ Cliente agregado: ${c.nombre}`);
                }}>Agregar cliente</Boton>
                <Boton onClick={() => setNuevo(null)}>Cancelar</Boton>
              </div>
            </fieldset>
          ) : (
            <Campo etiqueta="Cliente">
              <span className="flex gap-2">
                <input
                  list="clientes-venta"
                  value={busca}
                  placeholder="Escribe para buscar…"
                  onChange={(e) => {
                    setBusca(e.target.value);
                    const c = datos.clientes.find((x) => x.nombre.toLowerCase() === e.target.value.trim().toLowerCase());
                    setClienteId(c?.id ?? "");
                  }}
                  className={INPUT}
                />
                <datalist id="clientes-venta">{datos.clientes.map((c) => <option key={c.id} value={c.nombre}>{c.tipo === "mayorista" ? "Mayorista" : "Detalle"}</option>)}</datalist>
                <Boton className="shrink-0" onClick={() => setNuevo({ nombre: busca, telefono: "", direccion: "", tipo: "detalle" })}>+ Nuevo cliente</Boton>
              </span>
              {busca && !clienteId && <span className="text-[12px] text-[#8a5c00]">Elige un cliente de la lista o crea uno nuevo.</span>}
            </Campo>
          )}
        </div>
        <Campo etiqueta="Fecha de entrega">
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} />
        </Campo>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-[13.5px]">
          <thead>
            <tr className="text-left text-[11.5px] font-semibold tracking-[0.04em] text-tinta-suave uppercase">
              <th className="pb-1.5">Producto</th><th className="w-28 pb-1.5">Cantidad</th><th className="w-32 pb-1.5">Precio unit.</th><th className="w-28 pb-1.5 text-right">Subtotal</th><th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {lineas.map((l, i) => {
              const prod = datos.productos.find((p) => p.id === l.productoId);
              return (
                <tr key={i}>
                  <td className="pr-2 pb-2">
                    <select value={l.productoId} onChange={(e) => cambiarLinea(i, { productoId: e.target.value })} className={INPUT} aria-label="Producto">
                      <option value="">Elegir…</option>
                      {datos.productos.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.nombre}</option>)}
                    </select>
                  </td>
                  <td className="pr-2 pb-2">
                    <span className="relative block">
                      <input inputMode="decimal" value={l.cantidad} onChange={(e) => cambiarLinea(i, { cantidad: e.target.value })} className={INPUT + " cifra pr-12"} aria-label="Cantidad" />
                      <span className="absolute top-1/2 right-2 -translate-y-1/2 text-[12px] text-tinta-suave">{prod?.unidad}</span>
                    </span>
                  </td>
                  <td className="pr-2 pb-2">
                    <input inputMode="numeric" value={l.precio} onChange={(e) => cambiarLinea(i, { precio: e.target.value })} className={INPUT + " cifra"} aria-label="Precio unitario" />
                  </td>
                  <td className="cifra pb-2 text-right">{pesos(numero(l.cantidad) * numero(l.precio))}</td>
                  <td className="pb-2 pl-1">
                    <button type="button" onClick={() => setLineas((ls) => ls.filter((_, k) => k !== i))} aria-label="Quitar línea" className="h-8 w-8 rounded-md text-tinta-suave hover:bg-deuda-clara hover:text-deuda">×</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Boton tipo="texto" onClick={() => setLineas((ls) => [...ls, { productoId: "", cantidad: "", precio: "" }])}>+ Agregar producto</Boton>

      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Campo etiqueta="Pagado">
          <input inputMode="numeric" value={pagado} onChange={(e) => setPagado(e.target.value)} className={INPUT + " cifra"} />
          <span className="flex gap-1.5">
            <button type="button" onClick={() => setPagado(String(total))} className="rounded bg-brote px-2 py-1 text-[12px] font-semibold text-palta">Pagó todo</button>
            <button type="button" onClick={() => setPagado("0")} className="rounded bg-[#eef0ea] px-2 py-1 text-[12px] font-semibold text-tinta-suave">No pagó</button>
          </span>
        </Campo>
        <Campo etiqueta="Forma de pago">
          <select value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPago)} className={INPUT}>
            <option value="transferencia">Transferencia</option>
            <option value="efectivo">Efectivo</option>
          </select>
        </Campo>
        <Campo etiqueta="Repartidor">
          <select value={repartidorId} onChange={(e) => setRepartidorId(e.target.value)} className={INPUT}>
            <option value="">Sin asignar</option>
            {repartidores.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Entrega">
          <span className="flex h-9 items-center gap-2 text-[14px]">
            <input type="checkbox" checked={entregado} onChange={(e) => setEntregado(e.target.checked)} className="h-4 w-4 accent-[#3f6b22]" /> Entregada
          </span>
        </Campo>
        <Campo etiqueta="Nota para el repartidor" className="sm:col-span-4">
          <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej: tocar el timbre de atrás" className={INPUT} />
        </Campo>
      </div>

      <dl className="cifra mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-[#f6f7f3] px-4 py-3 text-[13.5px] sm:grid-cols-4">
        <div><dt className="text-tinta-suave">Total</dt><dd className="font-display text-[20px] font-semibold">{pesos(total)}</dd></div>
        <div><dt className="text-tinta-suave">Costo mercadería</dt><dd className="text-[16px]">{pesos(costoReal)}</dd></div>
        <div><dt className="text-tinta-suave">Ganancia</dt><dd className={`text-[16px] font-semibold ${total - costoReal >= 0 ? "text-palta" : "text-deuda"}`}>{pesos(total - costoReal)}</dd></div>
        <div><dt className="text-tinta-suave">Saldo</dt><dd className={`text-[16px] font-semibold ${total - numero(pagado) > 0 ? "text-deuda" : ""}`}>{pesos(Math.max(0, total - numero(pagado)))}</dd></div>
      </dl>

      {pedido && (
        <a href={comprobante(datos, pedido)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#1c9e4b] hover:underline">
          Enviar nota de venta por WhatsApp →
        </a>
      )}
      <PieForm
        error={error}
        onCancelar={onListo}
        onBorrar={pedido ? () => { borrarPedido(pedido.id); onListo(); avisar(`Pedido ${numeroVenta(pedido)} eliminado`, { accion: { texto: "Deshacer", hacer: () => reponer("pedidos", [pedido], `Recuperó el pedido ${numeroVenta(pedido)}`) } }); } : undefined}
        guardar={pedido ? "Guardar cambios" : "Crear pedido"}
      />
    </form>
  );
}
