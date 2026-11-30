"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useDatos } from "./datos";
import type { Rol } from "./tipos";

/**
 * Por ahora la cuenta solo queda marcada en este navegador (demo). Cuando
 * haya base de datos en línea, el ingreso será con cuentas reales y estas
 * mismas reglas se revisan en el servidor.
 *
 * Devuelve el usuario si puede estar aquí; si no, lo manda a donde corresponde.
 */
export function useAcceso(roles?: Rol[]) {
  const { usuario, listo } = useDatos();
  const router = useRouter();
  const permitido = !!usuario && (!roles || roles.includes(usuario.rol));
  useEffect(() => {
    if (!listo || permitido) return;
    router.replace(!usuario ? "/ingresar" : usuario.rol === "admin" ? "/panel" : "/reparto");
  }, [listo, permitido, usuario, router]);
  return permitido ? usuario : null;
}

/** la portada de cada uno */
export const inicioDe = (rol: Rol) => (rol === "admin" ? "/panel" : "/reparto");
