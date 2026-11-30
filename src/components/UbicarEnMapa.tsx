"use client";

import { useState } from "react";
import Mapa from "@/components/Mapa";
import { Boton } from "@/components/panel";
import { ubicar, type Punto } from "@/lib/geo";

/**
 * Dónde queda una dirección: se busca sola y, si quedó mal (pasa con pasajes
 * o parcelas), se arrastra el punto al lugar correcto.
 */
export default function UbicarEnMapa({ direccion, punto, onCambio }: { direccion: string; punto: Punto | null; onCambio: (p: Punto) => void }) {
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState(false);

  async function buscar() {
    if (!direccion.trim()) return setAviso("Escribe primero la dirección.");
    setBuscando(true);
    setAviso("");
    try {
      const p = await ubicar(direccion.includes(",") ? direccion : `${direccion}, Coquimbo`);
      if (p) onCambio(p);
      else setAviso("No la encontré. Agrega la comuna (por ejemplo “, La Serena”) o arrastra el punto en el mapa.");
    } catch {
      setAviso("Sin conexión para buscar la dirección.");
    } finally {
      setBuscando(false);
    }
  }

  return (
    <div>
      {punto ? (
        <Mapa alto={220} marcas={[{ id: "p", ...punto, etiqueta: "📍", tono: "pendiente", titulo: "Arrástralo si no quedó justo", arrastrable: true }]} onMover={(_, lat, lng) => onCambio({ lat, lng })} />
      ) : (
        <p className="rounded-lg border border-dashed border-[#d5d9cf] px-3 py-4 text-center text-[13px] text-tinta-suave">Todavía no está ubicada en el mapa.</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Boton onClick={buscar} disabled={buscando}>{buscando ? "Buscando…" : punto ? "Volver a buscar la dirección" : "Buscar en el mapa"}</Boton>
        {punto && <span className="text-[12.5px] text-tinta-suave">Si el punto no quedó justo, arrástralo.</span>}
      </div>
      {aviso && <p className="mt-1.5 text-[13px] text-[#8a5c00]">{aviso}</p>}
    </div>
  );
}
