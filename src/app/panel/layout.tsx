"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { abrirGuia } from "@/components/Guia";
import Logo from "@/components/Logo";
import { EstadoSync, Icono } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { nombreRol } from "@/lib/permisos";
import { useAcceso } from "@/lib/sesion";

/**
 * El panel de los dos administradores, armado como un ERP: barra arriba,
 * módulos a la izquierda agrupados como en Defontana (ventas, abastecimiento,
 * inventario, finanzas, administración) y el trabajo al centro. En el
 * celular el menú se abre con el botón de arriba.
 */

type Item = { href: string; label: string; icono: Parameters<typeof Icono>[0]["nombre"] };
const MENU: { grupo: string; items: Item[] }[] = [
  {
    grupo: "",
    items: [
      { href: "/panel", label: "Inicio", icono: "inicio" },
      { href: "/panel/dia", label: "Resumen del día", icono: "portapapeles" },
    ],
  },
  {
    grupo: "Ventas",
    items: [
      { href: "/panel/ventas", label: "Pedidos", icono: "pedidos" },
      { href: "/panel/fijos", label: "Pedidos fijos", icono: "calendario" },
      { href: "/panel/clientes", label: "Clientes", icono: "clientes" },
      { href: "/panel/cobranza", label: "Cobranza", icono: "cobrar" },
    ],
  },
  {
    grupo: "Abastecimiento",
    items: [
      { href: "/panel/compras", label: "Compras y lotes", icono: "camion" },
      { href: "/panel/inventario", label: "Inventario y precios", icono: "stock" },
    ],
  },
  {
    grupo: "Finanzas",
    items: [
      { href: "/panel/gastos", label: "Gastos", icono: "recibo" },
      { href: "/panel/reportes", label: "Reportes", icono: "resumen" },
    ],
  },
  {
    grupo: "Administración",
    items: [
      { href: "/panel/negocio", label: "Punto de partida", icono: "pin" },
      { href: "/panel/usuarios", label: "Usuarios y permisos", icono: "escudo" },
      { href: "/panel/historial", label: "Historial de cambios", icono: "reloj" },
      { href: "/panel/respaldo", label: "Respaldo", icono: "nube" },
    ],
  },
];

export default function PanelLayout({ children }: { children: ReactNode }) {
  const usuario = useAcceso(["admin"]);
  const { salir } = useDatos();
  const ruta = usePathname();
  const [menu, setMenu] = useState(false);

  // la guía abre el menú en el celular para mostrar cada sección
  useEffect(() => {
    const pedir = (e: Event) => setMenu(window.innerWidth < 1024 && (e as CustomEvent<boolean>).detail);
    window.addEventListener("fresco:menu", pedir);
    return () => window.removeEventListener("fresco:menu", pedir);
  }, []);

  if (!usuario) return <div className="min-h-[100svh]" aria-busy="true" />;

  return (
    <div className="min-h-[100svh] bg-[#f1f3ee] text-tinta">
      {/* barra superior */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 bg-palta-oscura px-3 text-white sm:px-4">
        <button type="button" data-guia="boton-menu" onClick={() => setMenu((v) => !v)} aria-label="Menú" aria-expanded={menu} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-white/10 lg:hidden">
          <Icono nombre="menu" size={22} />
        </button>
        <Link href="/panel" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white/95"><Logo className="h-6 w-auto" /></span>
          <span className="font-display text-[19px] font-extrabold tracking-[-0.03em]">fresco</span>
        </Link>
        <span className="hidden text-[13px] text-white/60 sm:inline">· Paltas, huevos y quesos</span>
        <span className="flex-1" />
        {/* la guía de uso se vuelve a ver desde aquí */}
        <button
          type="button"
          data-guia="ayuda"
          onClick={abrirGuia}
          aria-label="Ver la guía de uso"
          className="flex h-8 items-center gap-1.5 rounded-full border border-white/25 px-2.5 text-[13px] text-white/90 hover:bg-white/10"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-[12px] font-bold text-palta-oscura">?</span>
          <span className="hidden sm:inline">Guía</span>
        </button>
        <Link href="/reparto" data-guia="vista-repartidor" className="hidden rounded-md px-2.5 py-1.5 text-[13px] text-white/80 hover:bg-white/10 sm:inline">Vista repartidor</Link>
        <div className="flex items-center gap-2 border-l border-white/15 pl-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-palta-clara text-[13px] font-bold text-palta-oscura">
            {usuario.nombre.split(" ").filter((x) => /^\p{L}/u.test(x)).map((x) => x[0]).slice(0, 2).join("")}
          </span>
          <span className="hidden leading-tight md:block">
            <span className="block text-[13px] font-medium">{usuario.nombre}</span>
            <span className="block text-[11.5px] text-white/60">{nombreRol(usuario.rol)}</span>
          </span>
          <button type="button" onClick={salir} className="ml-1 rounded-md px-2 py-1.5 text-[12.5px] text-white/80 hover:bg-white/10">Salir</button>
        </div>
      </header>

      <div className="flex">
        {/* módulos */}
        {menu && <button type="button" aria-label="Cerrar menú" onClick={() => setMenu(false)} className="fixed inset-0 top-14 z-20 bg-black/30 lg:hidden" />}
        <nav
          aria-label="Módulos"
          className={`fixed top-14 bottom-0 z-20 w-60 shrink-0 overflow-y-auto border-r border-[#e1e4dc] bg-white py-3 transition-transform lg:sticky lg:h-[calc(100svh-56px)] lg:translate-x-0 ${menu ? "translate-x-0" : "-translate-x-full"}`}
        >
          {MENU.map((g) => (
            <div key={g.grupo} className="mb-2">
              {g.grupo && <p className="px-4 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-tinta-suave/80 uppercase">{g.grupo}</p>}
              <ul>
                {g.items.map((it) => {
                  const activo = it.href === "/panel" ? ruta === "/panel" : ruta.startsWith(it.href);
                  return (
                    <li key={it.href}>
                      <Link
                        href={it.href}
                        data-guia={`menu-${it.href}`}
                        onClick={() => setMenu(false)}
                        aria-current={activo ? "page" : undefined}
                        className={`mx-2 flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13.5px] ${activo ? "bg-brote font-semibold text-palta" : "text-tinta hover:bg-[#f4f5f1]"}`}
                      >
                        <Icono nombre={it.icono} size={18} />
                        {it.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {/* en el celular la barra de arriba no tiene espacio: el link va aquí */}
          <Link href="/reparto" data-guia="vista-repartidor-menu" onClick={() => setMenu(false)} className="mx-2 mt-2 flex items-center gap-2.5 rounded-md border-t border-[#e9ebe5] px-2.5 pt-3 pb-2 text-[13.5px] text-palta sm:hidden">
            <Icono nombre="camion" size={18} />
            Vista repartidor
          </Link>
        </nav>

        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
          <EstadoSync />
          {children}
        </main>
      </div>
    </div>
  );
}
