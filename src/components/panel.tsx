"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Piezas del panel de administración, al estilo de un ERP (Defontana):
 * encabezado con ruta y acciones, barra de filtros, tablas densas con
 * totales y formularios en una ventana encima.
 */

export function Encabezado({ ruta, titulo, children }: { ruta: string; titulo: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[12.5px] text-tinta-suave">{ruta}</p>
        <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.01em]">{titulo}</h1>
      </div>
      {children && <div data-guia="acciones" className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Boton({
  children,
  onClick,
  tipo = "secundario",
  type = "button",
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  tipo?: "primario" | "secundario" | "peligro" | "texto";
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
}) {
  const t = {
    primario: "bg-palta text-white hover:bg-palta-oscura",
    secundario: "border border-[#d5d9cf] bg-white hover:bg-[#f4f5f1]",
    peligro: "border border-deuda/30 bg-white text-deuda hover:bg-deuda-clara",
    texto: "text-palta hover:bg-brote",
  }[tipo];
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-[13.5px] font-medium transition-colors disabled:opacity-40 ${t} ${className}`}>
      {children}
    </button>
  );
}

export function Caja({ titulo, accion, children, className = "", sinPadding, guia }: { titulo?: string; accion?: ReactNode; children: ReactNode; className?: string; sinPadding?: boolean; guia?: string }) {
  return (
    <section data-guia={guia} className={`rounded-lg border border-[#e1e4dc] bg-white ${className}`}>
      {titulo && (
        <header className="flex items-center justify-between gap-3 border-b border-[#e9ebe5] px-4 py-2.5">
          <h2 className="text-[14px] font-semibold">{titulo}</h2>
          {accion}
        </header>
      )}
      <div className={sinPadding ? "" : "p-4"}>{children}</div>
    </section>
  );
}

export function Kpi({ etiqueta, valor, detalle, tono }: { etiqueta: string; valor: string; detalle?: ReactNode; tono?: "ok" | "deuda" | "yema" }) {
  const borde = tono === "ok" ? "border-l-palta" : tono === "deuda" ? "border-l-deuda" : tono === "yema" ? "border-l-yema" : "border-l-[#c8cdc0]";
  return (
    <div className={`rounded-lg border border-l-4 border-[#e1e4dc] bg-white px-4 py-3 ${borde}`}>
      <p className="text-[12.5px] text-tinta-suave">{etiqueta}</p>
      <p className="cifra mt-0.5 font-display text-[24px] leading-tight font-semibold">{valor}</p>
      {detalle && <p className="mt-0.5 text-[12.5px] text-tinta-suave">{detalle}</p>}
    </div>
  );
}

export function Filtros({ children }: { children: ReactNode }) {
  return <div data-guia="filtros" className="mb-3 flex flex-wrap items-end gap-2.5 rounded-lg border border-[#e1e4dc] bg-white px-3 py-2.5">{children}</div>;
}

/** Tabla con scroll propio en pantallas chicas (la página no se corre hacia el lado). */
/**
 * Tabla del panel. En el celular cada fila se vuelve una tarjeta con el
 * nombre de cada dato encima (lo toma de los títulos de la tabla), así no
 * hay que deslizar hacia el lado para ver el total o el estado.
 */
export function Tabla({ children, vacia, guia = "tabla" }: { children: ReactNode; vacia?: string | false; guia?: string }) {
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    const ths = [...t.querySelectorAll<HTMLTableCellElement>("thead th")];
    const titulos = ths.map((th) => th.textContent?.replace(/[▲▼]/g, "").trim() ?? "");
    const ocultas = ths.map((th) => th.dataset.movil === "ocultar");
    for (const fila of t.querySelectorAll("tbody tr, tfoot tr")) {
      let col = 0;
      for (const td of fila.querySelectorAll<HTMLTableCellElement>(":scope > td")) {
        td.dataset.label = td.colSpan > 1 ? "" : (titulos[col] ?? "");
        if (td.colSpan <= 1 && ocultas[col]) td.dataset.ocultar = "1";
        else delete td.dataset.ocultar;
        col += td.colSpan || 1;
      }
    }
  });
  return (
    <div data-guia={guia} className="tabla-movil overflow-x-auto rounded-lg border border-[#e1e4dc] bg-white">
      <table ref={ref} className="w-full min-w-[640px] border-collapse text-[13.5px]">{children}</table>
      {vacia && <p className="px-4 py-8 text-center text-[14px] text-tinta-suave">{vacia}</p>}
    </div>
  );
}
/** Título de columna que ordena la tabla al tocarlo. */
export function ThOrden({ children, campo, orden, onOrden, numero, movil }: { children: ReactNode; campo: string; orden: { campo: string; asc: boolean }; onOrden: (o: { campo: string; asc: boolean }) => void; numero?: boolean; movil?: "ocultar" }) {
  const activo = orden.campo === campo;
  return (
    <th className={numero ? THN : TH} data-movil={movil} aria-sort={activo ? (orden.asc ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onOrden({ campo, asc: activo ? !orden.asc : !numero })} className={`inline-flex items-center gap-1 uppercase hover:text-tinta ${activo ? "text-tinta" : ""}`}>
        {children}
        <span aria-hidden="true" className={activo ? "" : "opacity-30"}>{activo && orden.asc ? "▲" : "▼"}</span>
      </button>
    </th>
  );
}

/** "Mostrar más" en vez de una lista infinita. */
export function MostrarMas({ visibles, total, onMas }: { visibles: number; total: number; onMas: () => void }) {
  if (visibles >= total) return null;
  return (
    <div className="mt-3 flex items-center justify-center gap-3 text-[13.5px] text-tinta-suave">
      Mostrando {visibles} de {total}
      <Boton onClick={onMas}>Mostrar {Math.min(50, total - visibles)} más</Boton>
    </div>
  );
}

export const TH = "border-b border-[#e1e4dc] bg-[#f6f7f3] px-3 py-2 text-left text-[11.5px] font-semibold tracking-[0.04em] whitespace-nowrap text-tinta-suave uppercase";
export const THN = TH + " text-right";
export const TD = "border-b border-[#eef0ea] px-3 py-2 align-middle";
export const TDN = TD + " cifra text-right whitespace-nowrap";
export const FILA = "transition-colors hover:bg-[#f7faf1] cursor-pointer";
export const TOTAL = "bg-[#f6f7f3] font-semibold";

export function Pill({ children, tono = "neutro" }: { children: ReactNode; tono?: "neutro" | "ok" | "deuda" | "yema" | "info" }) {
  const t = {
    neutro: "bg-[#eef0ea] text-tinta-suave",
    ok: "bg-brote text-palta",
    deuda: "bg-deuda-clara text-deuda",
    yema: "bg-yema-clara text-[#8a5c00]",
    info: "bg-[#e3edf7] text-[#2c5a85]",
  }[tono];
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${t}`}>{children}</span>;
}

/** Ventana encima de la página, con el foco adentro y Esc para cerrar. */
export function Modal({ titulo, abierto, onCerrar, children, ancho = "max-w-2xl" }: { titulo: string; abierto: boolean; onCerrar: () => void; children: ReactNode; ancho?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      onClick={(e) => e.target === ref.current && onCerrar()}
      className={`m-auto w-[calc(100%-24px)] ${ancho} rounded-xl border border-[#e1e4dc] bg-white p-0 text-tinta shadow-2xl backdrop:bg-black/35`}
    >
      {abierto && (
        <div className="flex max-h-[88svh] flex-col">
          <header className="flex items-center justify-between border-b border-[#e9ebe5] px-5 py-3">
            <h2 className="font-display text-[18px] font-semibold">{titulo}</h2>
            <button type="button" onClick={onCerrar} aria-label="Cerrar" className="flex h-8 w-8 items-center justify-center rounded-md text-[20px] text-tinta-suave hover:bg-[#f0f2ec]">×</button>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export const INPUT = "h-9 w-full rounded-md border border-[#d5d9cf] bg-white px-2.5 text-[14px] outline-none focus:border-palta focus:ring-2 focus:ring-palta/15";

export function Campo({ etiqueta, children, className = "", ayuda }: { etiqueta: string; children: ReactNode; className?: string; ayuda?: string }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-[12.5px] font-medium text-tinta-suave">{etiqueta}</span>
      {children}
      {ayuda && <span className="text-[12px] text-tinta-suave">{ayuda}</span>}
    </label>
  );
}

/** Pie de los formularios: borrar a la izquierda, cancelar y guardar a la derecha. */
export function PieForm({ onCancelar, onBorrar, guardar = "Guardar", error }: { onCancelar: () => void; onBorrar?: () => void; guardar?: string; error?: string }) {
  return (
    <div className="mt-5 border-t border-[#e9ebe5] pt-4">
      {error && <p className="mb-3 text-[13.5px] font-medium text-deuda" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {onBorrar && <Boton tipo="peligro" onClick={onBorrar}>Eliminar</Boton>}
        <span className="flex-1" />
        <Boton onClick={onCancelar}>Cancelar</Boton>
        <Boton tipo="primario" type="submit">{guardar}</Boton>
      </div>
    </div>
  );
}

/** "2026-11-30" para un input de fecha, en la hora de aquí */
export const aFechaInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const deFechaInput = (v: string, hora = 10) => {
  const [y, m, d] = v.split("-").map(Number);
  return new Date(y, m - 1, d, hora).toISOString();
};
export const numero = (v: string) => Number(String(v).replace(/\./g, "").replace(",", ".")) || 0;
export const fechaTabla = (iso: string) => new Date(iso).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "2-digit" });
export const porcentaje = (x: number) => (isFinite(x) ? `${Math.round(x * 100)}%` : "—");
