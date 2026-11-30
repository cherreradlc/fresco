"use client";

import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Campo, Encabezado, Filtros, INPUT, MostrarMas, TD, TH, Tabla } from "@/components/panel";
import { useDatos } from "@/lib/datos";

/** Todo lo que se anotó o cambió, con quién y cuándo. Nadie puede borrar esta lista. */
export default function Historial() {
  const { datos } = useDatos();
  const [quien, setQuien] = useState("");
  const [busca, setBusca] = useState("");
  const [cuantos, setCuantos] = useState(100);
  const lista = datos.historial.filter((r) => (!quien || r.usuarioId === quien) && r.texto.toLowerCase().includes(busca.toLowerCase()));
  const nombre = (id: string) => datos.usuarios.find((u) => u.id === id)?.nombre ?? "—";

  return (
    <>
      <GuiaPagina pagina="historial" />
      <Encabezado ruta="Administración › Historial de cambios" titulo="Historial de cambios" />
      <Filtros>
        <Campo etiqueta="Persona">
          <select value={quien} onChange={(e) => setQuien(e.target.value)} className={INPUT}>
            <option value="">Todos</option>
            {datos.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Buscar" className="min-w-48 flex-1"><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ej: compra, borró, palta" className={INPUT} /></Campo>
      </Filtros>
      <Tabla vacia={lista.length === 0 && "Sin cambios."}>
        <thead><tr><th className={TH}>Fecha y hora</th><th className={TH}>Persona</th><th className={TH}>Qué hizo</th></tr></thead>
        <tbody>
          {lista.slice(0, cuantos).map((r) => (
            <tr key={r.id}>
              <td className={TD + " cifra whitespace-nowrap"}>{new Date(r.fecha).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
              <td className={TD + " whitespace-nowrap"}>{nombre(r.usuarioId)}</td>
              <td className={TD + (r.texto.startsWith("Borró") ? " text-deuda" : "")}>{r.texto}</td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      <MostrarMas visibles={Math.min(cuantos, lista.length)} total={lista.length} onMas={() => setCuantos((n) => n + 50)} />
    </>
  );
}
