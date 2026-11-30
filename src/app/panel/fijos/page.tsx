"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Campo, Encabezado, FILA, INPUT, Modal, PieForm, Pill, TD, TDN, TH, THN, Tabla, aFechaInput, numero } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { diaClave, pesos, precioPara, type PedidoFijo } from "@/lib/tipos";

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

/**
 * Los clientes que piden lo mismo cada semana. La app crea sola el pedido de
 * hoy y de mañana; si un día no se entrega, se salta (o se borra ese pedido).
 */
export default function Fijos() {
  const { datos } = useDatos();
  const [abierto, setAbierto] = useState<PedidoFijo | "nuevo" | null>(null);
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id);
  const valor = (f: PedidoFijo) => {
    const c = cliente(f.clienteId);
    return f.lineas.reduce((s, l) => {
      const pr = datos.productos.find((p) => p.id === l.productoId);
      return s + (pr ? l.cantidad * precioPara(pr, c, l.cantidad) : 0);
    }, 0);
  };
  const semanal = datos.fijos.filter((f) => f.activo).reduce((s, f) => s + valor(f) * f.dias.length, 0);

  return (
    <>
      <GuiaPagina pagina="fijos" />
      <Encabezado ruta="Ventas › Pedidos fijos" titulo="Pedidos fijos">
        <Boton tipo="primario" onClick={() => setAbierto("nuevo")}>+ Nuevo pedido fijo</Boton>
      </Encabezado>
      <p className="mb-3 max-w-3xl text-[13.5px] text-tinta-suave">
        Cada pedido fijo crea solo la venta de hoy y de mañana, con el precio que le corresponde al cliente. Aparece en la ruta del repartidor como cualquier otra. Con los activos se venden unos <strong className="text-tinta">{pesos(semanal)} por semana</strong>.
      </p>
      <Tabla vacia={datos.fijos.length === 0 && "Todavía no hay pedidos fijos."}>
        <thead>
          <tr><th className={TH}>Cliente</th><th className={TH}>Días</th><th className={TH}>Qué lleva</th><th className={THN}>Cada vez</th><th className={TH}>Estado</th></tr>
        </thead>
        <tbody>
          {datos.fijos.map((f) => (
            <tr key={f.id} className={FILA} onClick={() => setAbierto(f)}>
              <td className={TD + " font-medium whitespace-nowrap"}>{cliente(f.clienteId)?.nombre ?? "—"}</td>
              <td className={TD + " whitespace-nowrap"}>{ORDEN_DIAS.filter((d) => f.dias.includes(d)).map((d) => DIAS[d]).join(", ")}</td>
              <td className={TD + " text-tinta-suave"}>
                {f.lineas.map((l) => { const p = datos.productos.find((x) => x.id === l.productoId); return `${l.cantidad} ${p?.unidad ?? ""} ${p?.nombre.split(" ")[0].toLowerCase() ?? ""}`; }).join(" · ")}
              </td>
              <td className={TDN}>{pesos(valor(f))}</td>
              <td className={TD}>{f.activo ? <Pill tono="ok">Activo</Pill> : <Pill>Pausado</Pill>}</td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      <Modal titulo={abierto === "nuevo" ? "Nuevo pedido fijo" : "Pedido fijo"} abierto={!!abierto} onCerrar={() => setAbierto(null)}>
        {abierto && <FormFijo key={abierto === "nuevo" ? "n" : abierto.id} fijo={abierto === "nuevo" ? undefined : abierto} onListo={() => setAbierto(null)} />}
      </Modal>
    </>
  );
}

function FormFijo({ fijo, onListo }: { fijo?: PedidoFijo; onListo: () => void }) {
  const { datos, guardarFijo, borrarFijo, reponer } = useDatos();
  const avisar = useAviso();
  const [clienteId, setClienteId] = useState(fijo?.clienteId ?? "");
  const [dias, setDias] = useState<number[]>(fijo?.dias ?? [1]);
  const [cant, setCant] = useState<Record<string, string>>(Object.fromEntries((fijo?.lineas ?? []).map((l) => [l.productoId, String(l.cantidad)])));
  const [activo, setActivo] = useState(fijo?.activo ?? true);
  const [nota, setNota] = useState(fijo?.nota ?? "");
  const [saltar, setSaltar] = useState<string[]>(fijo?.saltar ?? []);
  const [diaSaltar, setDiaSaltar] = useState("");
  const [error, setError] = useState("");
  const hoy = diaClave(new Date());

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const lineas = Object.entries(cant).filter(([, v]) => numero(v) > 0).map(([productoId, v]) => ({ productoId, cantidad: numero(v) }));
    if (!clienteId) return setError("Elige el cliente.");
    if (!dias.length) return setError("Marca al menos un día.");
    if (!lineas.length) return setError("Escribe cuánto lleva de al menos un producto.");
    avisar(fijo ? "✓ Pedido fijo actualizado" : "✓ Pedido fijo creado");
    guardarFijo({ id: fijo?.id, clienteId, dias, lineas, activo, nota: nota.trim() || undefined, saltar: saltar.filter((d) => d >= hoy) });
    onListo();
  }

  return (
    <form onSubmit={guardar} noValidate className="grid gap-3">
      <Campo etiqueta="Cliente">
        <select value={clienteId} onChange={(e) => setClienteId(e.target.value)} className={INPUT}>
          <option value="">Elegir…</option>
          {datos.clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </Campo>
      <fieldset>
        <legend className="mb-1 text-[12.5px] font-medium text-tinta-suave">Días de entrega</legend>
        <div className="flex flex-wrap gap-1.5">
          {ORDEN_DIAS.map((d) => {
            const si = dias.includes(d);
            return (
              <button key={d} type="button" aria-pressed={si} onClick={() => setDias((x) => (si ? x.filter((y) => y !== d) : [...x, d]))}
                className={`h-9 w-12 rounded-md text-[13.5px] font-medium ${si ? "bg-palta text-white" : "border border-[#d5d9cf] bg-white"}`}>
                {DIAS[d]}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        {datos.productos.filter((p) => p.disponible).map((p) => (
          <Campo key={p.id} etiqueta={`${p.emoji} ${p.nombre} (${p.unidad})`}>
            <input inputMode="decimal" value={cant[p.id] ?? ""} onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.value }))} placeholder="0" className={INPUT + " cifra"} />
          </Campo>
        ))}
      </div>
      <Campo etiqueta="Nota para el repartidor"><input value={nota} onChange={(e) => setNota(e.target.value)} className={INPUT} /></Campo>
      <fieldset>
        <legend className="mb-1 text-[12.5px] font-medium text-tinta-suave">Días que no se entrega (feriado, cliente cerrado)</legend>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" min={aFechaInput(new Date().toISOString())} value={diaSaltar} onChange={(e) => setDiaSaltar(e.target.value)} className={INPUT.replace("w-full", "w-44")} aria-label="Día que no se entrega" />
          <Boton onClick={() => { if (diaSaltar && !saltar.includes(diaSaltar)) setSaltar((s) => [...s, diaSaltar].sort()); setDiaSaltar(""); }}>Saltar ese día</Boton>
          {saltar.filter((d) => d >= hoy).map((d) => (
            <button key={d} type="button" onClick={() => setSaltar((s) => s.filter((x) => x !== d))} className="rounded bg-[#eef0ea] px-2 py-1 text-[12.5px]" aria-label={`Quitar ${d}`}>
              {new Date(d + "T12:00").toLocaleDateString("es-CL", { day: "numeric", month: "short" })} ×
            </button>
          ))}
        </div>
      </fieldset>
      <span className="flex items-center gap-2 text-[14px]">
        <input id="fijo-activo" type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 accent-[#3f6b22]" />
        <label htmlFor="fijo-activo">Activo (desmárcalo para pausarlo, por ejemplo en vacaciones)</label>
      </span>
      <PieForm error={error} onCancelar={onListo} onBorrar={fijo ? () => { borrarFijo(fijo.id); onListo(); avisar("Pedido fijo eliminado (los pedidos ya creados se mantienen)", { accion: { texto: "Deshacer", hacer: () => reponer("fijos", [fijo], "Recuperó un pedido fijo") } }); } : undefined} />
    </form>
  );
}
