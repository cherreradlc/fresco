"use client";

import { useState } from "react";
import GuiaPagina from "@/components/GuiaPagina";
import { Boton, Caja, Campo, Encabezado, INPUT } from "@/components/panel";
import UbicarEnMapa from "@/components/UbicarEnMapa";
import { useDatos } from "@/lib/datos";
import type { Punto } from "@/lib/geo";

/**
 * De dónde sale el repartidor: el mapa de la ruta calcula el orden de las
 * entregas desde aquí (o desde donde esté el repartidor, si lo elige).
 */
export default function Negocio() {
  const { datos, guardarBodega } = useDatos();
  const [direccion, setDireccion] = useState(datos.bodega?.direccion ?? "");
  const [punto, setPunto] = useState<Punto | null>(datos.bodega ? { lat: datos.bodega.lat, lng: datos.bodega.lng } : null);
  const [aviso, setAviso] = useState("");
  const sinCambios = !!datos.bodega && datos.bodega.direccion === direccion.trim() && datos.bodega.lat === punto?.lat && datos.bodega.lng === punto?.lng;

  return (
    <>
      <GuiaPagina pagina="negocio" />
      <Encabezado ruta="Administración › Punto de partida" titulo="Punto de partida de la ruta" />
      <Caja className="max-w-2xl" guia="bodega">
        <p className="mb-3 text-[13.5px] text-tinta-suave">
          La bodega o casa desde donde sale el repartidor. El mapa de la ruta ordena las entregas saliendo de aquí. Si un día sale de otro lado, el repartidor puede elegir “Desde donde estoy”.
        </p>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!direccion.trim()) return setAviso("Escribe la dirección.");
            if (!punto) return setAviso("Ubica la dirección en el mapa con “Buscar en el mapa”.");
            guardarBodega({ direccion: direccion.trim(), lat: punto.lat, lng: punto.lng });
            setAviso("Guardado. Las rutas nuevas salen desde aquí.");
          }}
        >
          <Campo etiqueta="Dirección"><input value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Ej: Av. Balmaceda 2885, La Serena" className={INPUT} /></Campo>
          <UbicarEnMapa direccion={direccion} punto={punto} onCambio={setPunto} />
          <div className="flex items-center gap-3">
            <Boton tipo="primario" type="submit" disabled={sinCambios}>Guardar</Boton>
            {aviso && <p className="text-[13.5px] text-palta" role="status">{aviso}</p>}
          </div>
        </form>
      </Caja>
    </>
  );
}
