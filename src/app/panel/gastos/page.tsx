"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Campo, Encabezado, FILA, INPUT, Modal, PieForm, TD, TDN, TH, THN, TOTAL, Tabla, aFechaInput, deFechaInput, fechaTabla, numero } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { csv, descargar, fechaCL } from "@/lib/finanzas";
import { CATEGORIAS_GASTO, pesos, type Gasto } from "@/lib/tipos";

/** Bencina, bandejas, sueldos…: lo que se gasta para vender. Entra en la ganancia del mes. */
export default function Gastos() {
  const { datos } = useDatos();
  const [abierto, setAbierto] = useState<Gasto | "nuevo" | null>(null);
  const lista = [...datos.gastos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const nombre = (id?: string) => datos.usuarios.find((u) => u.id === id)?.nombre.split(" ")[0] ?? "—";

  return (
    <>
      <GuiaPagina pagina="gastos" />
      <Encabezado ruta="Finanzas › Gastos" titulo="Gastos">
        <Boton onClick={() => descargar("gastos.csv", csv([["Fecha", "Categoría", "Monto", "Nota", "Anotó"], ...lista.map((g) => [fechaCL(g.fecha), g.categoria, g.monto, g.nota, nombre(g.creadoPor)])]))}>⬇ Exportar a Excel</Boton>
        <Boton tipo="primario" onClick={() => setAbierto("nuevo")}>+ Anotar gasto</Boton>
      </Encabezado>
      <Tabla vacia={lista.length === 0 && "Sin gastos anotados."}>
        <thead><tr><th className={TH}>Fecha</th><th className={TH}>Categoría</th><th className={TH}>Nota</th><th className={TH}>Anotó</th><th className={THN}>Monto</th></tr></thead>
        <tbody>
          {lista.map((g) => (
            <tr key={g.id} className={FILA} onClick={() => setAbierto(g)}>
              <td className={TD + " cifra"}>{fechaTabla(g.fecha)}</td>
              <td className={TD}>{g.categoria}</td>
              <td className={TD + " text-tinta-suave"}>{g.nota ?? ""}</td>
              <td className={TD}>{nombre(g.creadoPor)}</td>
              <td className={TDN}>{pesos(g.monto)}</td>
            </tr>
          ))}
        </tbody>
        {lista.length > 0 && <tfoot><tr className={TOTAL}><td className={TD} colSpan={4}>Total</td><td className={TDN}>{pesos(lista.reduce((s, g) => s + g.monto, 0))}</td></tr></tfoot>}
      </Tabla>
      <Modal titulo={abierto === "nuevo" ? "Anotar gasto" : "Corregir gasto"} abierto={!!abierto} onCerrar={() => setAbierto(null)} ancho="max-w-lg">
        {abierto && <FormGasto key={abierto === "nuevo" ? "n" : abierto.id} gasto={abierto === "nuevo" ? undefined : abierto} onListo={() => setAbierto(null)} />}
      </Modal>
    </>
  );
}

function FormGasto({ gasto, onListo }: { gasto?: Gasto; onListo: () => void }) {
  const { guardarGasto, borrarGasto, reponer } = useDatos();
  const avisar = useAviso();
  const [fecha, setFecha] = useState(aFechaInput(gasto?.fecha ?? new Date().toISOString()));
  const [categoria, setCategoria] = useState<Gasto["categoria"]>(gasto?.categoria ?? "Bencina");
  const [monto, setMonto] = useState(gasto ? String(gasto.monto) : "");
  const [nota, setNota] = useState(gasto?.nota ?? "");
  const [error, setError] = useState("");
  return (
    <form
      noValidate
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!(numero(monto) > 0)) return setError("Escribe el monto.");
        avisar(gasto ? "✓ Gasto corregido" : "✓ Gasto anotado");
        guardarGasto({ id: gasto?.id, fecha: deFechaInput(fecha), categoria, monto: numero(monto), nota: nota.trim() || undefined, creadoPor: gasto?.creadoPor });
        onListo();
      }}
    >
      <Campo etiqueta="Fecha"><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={INPUT} /></Campo>
      <Campo etiqueta="Categoría">
        <select value={categoria} onChange={(e) => setCategoria(e.target.value as Gasto["categoria"])} className={INPUT}>{CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}</select>
      </Campo>
      <Campo etiqueta="Monto"><input inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} className={INPUT + " cifra"} /></Campo>
      <Campo etiqueta="Nota"><input value={nota} onChange={(e) => setNota(e.target.value)} className={INPUT} /></Campo>
      <div className="sm:col-span-2"><PieForm error={error} onCancelar={onListo} onBorrar={gasto ? () => { borrarGasto(gasto.id); onListo(); avisar("Gasto eliminado", { accion: { texto: "Deshacer", hacer: () => reponer("gastos", [gasto], "Recuperó un gasto eliminado") } }); } : undefined} /></div>
    </form>
  );
}
