"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useDatos } from "@/lib/datos";
import { inicioDe } from "@/lib/sesion";

/** La entrada: cada uno va a lo suyo. Administradores al panel, repartidor a su ruta. */
export default function Entrada() {
  const { usuario } = useDatos();
  const router = useRouter();
  useEffect(() => {
    router.replace(usuario ? inicioDe(usuario.rol) : "/ingresar");
  }, [usuario, router]);
  return <div className="min-h-[100svh]" aria-busy="true" />;
}
