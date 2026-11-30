"use client";

import Guia from "@/components/Guia";
import { useDatos } from "@/lib/datos";
import { GUIAS_PANEL } from "@/lib/guias-panel";

/** La guía de una sección del panel: sale la primera vez que se entra ahí. */
export default function GuiaPagina({ pagina }: { pagina: keyof typeof GUIAS_PANEL }) {
  const { usuario } = useDatos();
  if (!usuario) return null;
  return <Guia id={`panel-${pagina}-${usuario.id}`} pasos={GUIAS_PANEL[pagina]} auto />;
}
