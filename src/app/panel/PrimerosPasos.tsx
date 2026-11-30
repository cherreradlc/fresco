"use client";

import Link from "next/link";
import { useState } from "react";
import { Icono } from "@/components/ui";
import { useDatos } from "@/lib/datos";

/**
 * Lo primero al estrenar la app (la base parte vacía): una lista de lo que
 * hay que dejar listo, que se va marcando sola a medida que se hace.
 * Desaparece cuando está todo, o si la ocultan.
 */
const OCULTO = "fresco:primeros-pasos:oculto";

export default function PrimerosPasos() {
  const { datos } = useDatos();
  const [oculto, setOculto] = useState(() => {
    try {
      return !!localStorage.getItem(OCULTO);
    } catch {
      return false;
    }
  });
  const pasos = [
    { hecho: datos.productos.length > 0 && (datos.historial.some((r) => /producto|precio/i.test(r.texto)) || datos.pedidos.length > 0), titulo: "Revisa tus productos y precios", texto: "Paltas, huevos y queso ya vienen; cambia los precios a los tuyos.", href: "/panel/inventario" },
    { hecho: datos.compras.length > 0, titulo: "Ingresa la mercadería que tienes hoy", texto: "Así parte el stock y la app sabe a cuánto la compraste.", href: "/panel/compras?nueva=1" },
    { hecho: datos.clientes.length > 0, titulo: "Agrega tus clientes", texto: "Con su WhatsApp, dirección y si compran por mayor.", href: "/panel/clientes" },
    { hecho: !!datos.bodega, titulo: "Pon el punto de partida de la ruta", texto: "La dirección desde donde sale el repartidor.", href: "/panel/negocio" },
    { hecho: datos.usuarios.some((u) => u.rol === "repartidor" && u.activo), titulo: "Agrega al repartidor", texto: "Le eliges un usuario y una clave, y se los das para que entre.", href: "/panel/usuarios" },
  ];
  const listos = pasos.filter((p) => p.hecho).length;
  if (oculto || listos === pasos.length) return null;
  const siguiente = pasos.findIndex((p) => !p.hecho);

  return (
    <section className="mb-4 rounded-lg border-2 border-palta/30 bg-white p-4 sm:p-5" aria-labelledby="primeros-pasos">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="primeros-pasos" className="font-display text-[19px] font-semibold">Primeros pasos</h2>
        <span className="text-[13px] text-tinta-suave">{listos} de {pasos.length} listos</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eef0ea]" aria-hidden="true">
        <div className="h-full rounded-full bg-palta transition-all" style={{ width: `${(listos / pasos.length) * 100}%` }} />
      </div>
      <ol className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-5">
        {pasos.map((p, i) => (
          <li key={p.titulo}>
            <Link
              href={p.href}
              className={`flex h-full gap-2.5 rounded-lg border p-3 transition-colors ${p.hecho ? "border-transparent bg-brote/60" : i === siguiente ? "border-palta bg-white hover:bg-brote/40" : "border-[#e1e4dc] bg-white hover:bg-[#f7faf1]"}`}
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${p.hecho ? "bg-palta text-white" : "border-2 border-palta/40 text-palta"}`}>
                {p.hecho ? <Icono nombre="check" size={14} /> : i + 1}
              </span>
              <span>
                <span className={`block text-[13.5px] font-semibold ${p.hecho ? "text-tinta-suave line-through" : ""}`}>{p.titulo}</span>
                {!p.hecho && <span className="mt-0.5 block text-[12.5px] text-tinta-suave">{p.texto}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(OCULTO, "1");
          } catch {}
          setOculto(true);
        }}
        className="mt-3 text-[13px] text-tinta-suave underline underline-offset-2"
      >
        Ocultar por ahora
      </button>
    </section>
  );
}
