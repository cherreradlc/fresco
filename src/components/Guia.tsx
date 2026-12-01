"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * Guía paso a paso: oscurece la pantalla, ilumina una parte (marcada con
 * data-guia="…") y explica para qué sirve. Sale sola la primera vez que cada
 * persona entra en este dispositivo, y se vuelve a ver con el botón "?".
 *
 * Si lo que hay que mostrar no está a la vista (por ejemplo el menú lateral
 * en el celular) prueba el siguiente objetivo de la lista, y si ninguno se ve
 * muestra la explicación al centro.
 */
export type Paso = {
  objetivo?: string | string[];
  titulo: string;
  texto: ReactNode;
  /** lo que se muestra está en el menú lateral: en el celular se abre solo */
  menu?: boolean;
};

/** pide abrir o cerrar el menú lateral del panel (solo tiene efecto en pantallas chicas) */
const pedirMenu = (abierto: boolean) => window.dispatchEvent(new CustomEvent("fresco:menu", { detail: abierto }));

const EVENTO = "fresco:guia";
const visto = (id: string) => `fresco:guia:${id}`;

/** pide abrir la guía de esta página */
export const abrirGuia = () => window.dispatchEvent(new Event(EVENTO));

export default function Guia({ id, pasos, auto }: { id: string; pasos: Paso[]; auto: boolean }) {
  const [i, setI] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [ancho, setAncho] = useState(1024);
  // qué objetivo se encontró: si es el botón del menú, se explica que está ahí adentro
  const [cual, setCual] = useState("");
  const tarjeta = useRef<HTMLDivElement>(null);
  const tituloId = useId();

  const cerrar = useCallback(() => {
    setI(null);
    pedirMenu(false);
    try {
      localStorage.setItem(visto(id), new Date().toISOString());
    } catch {}
  }, [id]);

  // la primera vez, o si llegó con ?guia=1 desde el botón de otra pantalla
  useEffect(() => {
    let yaVista = false;
    try {
      yaVista = !!localStorage.getItem(visto(id));
    } catch {}
    const pedida = new URLSearchParams(window.location.search).has("guia");
    if (pedida) window.history.replaceState(null, "", window.location.pathname);
    // si ya hay un formulario abierto (por ejemplo "+ Ingresar compra" desde el inicio), la guía espera a la próxima visita
    const t = setTimeout(() => (pedida || (auto && !yaVista && !document.querySelector("dialog[open]"))) && setI(0), 500);
    const abrir = () => setI(0);
    window.addEventListener(EVENTO, abrir);
    return () => {
      clearTimeout(t);
      window.removeEventListener(EVENTO, abrir);
    };
  }, [id, auto]);

  // encontrar lo que se ilumina: el primer objetivo que esté a la vista
  const buscar = useCallback(() => {
    if (i === null) return null;
    for (const o of ([] as string[]).concat(pasos[i].objetivo ?? [])) {
      const el = document.querySelector<HTMLElement>(`[data-guia="${o}"]`);
      const r = el?.getBoundingClientRect();
      if (el && r && r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth) return el;
    }
    return null;
  }, [i, pasos]);

  const medir = useCallback(() => {
    setAncho(window.innerWidth);
    const el = buscar();
    setRect(el?.getBoundingClientRect() ?? null);
    setCual(el?.dataset.guia ?? "");
  }, [buscar]);

  useLayoutEffect(() => {
    if (i === null) return;
    // en el celular el menú se abre para mostrar la sección, y se cierra en los demás pasos
    pedirMenu(!!pasos[i].menu);
    const el = buscar();
    const cuadro = requestAnimationFrame(medir);
    const otraVez = setTimeout(medir, 200); // cuando el menú termina de abrirse
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > window.innerHeight - 220) {
        const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({ block: "center", behavior: quieto ? "auto" : "smooth" });
      }
    }
    const t = setTimeout(medir, 350);
    tarjeta.current?.focus();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      cancelAnimationFrame(cuadro);
      clearTimeout(otraVez);
      clearTimeout(t);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [i, pasos, buscar, medir]);

  // teclado: Esc cierra, flechas avanzan y retroceden
  useEffect(() => {
    if (i === null) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      if (e.key === "ArrowRight") setI((x) => (x !== null && x < pasos.length - 1 ? x + 1 : x));
      if (e.key === "ArrowLeft") setI((x) => (x ? x - 1 : x));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [i, pasos.length, cerrar]);

  if (i === null) return null;
  const paso = pasos[i];
  const ultimo = i === pasos.length - 1;
  const celular = ancho < 640;
  const M = 6; // aire alrededor de lo iluminado

  // dónde va la explicación: abajo en el celular; al lado o debajo en el computador
  let pos: React.CSSProperties = {};
  if (!rect) pos = celular ? { left: 12, right: 12, bottom: 12 } : { left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 420 };
  else if (celular) pos = rect.top > window.innerHeight / 2 ? { left: 12, right: 12, top: 12 } : { left: 12, right: 12, bottom: 12 };
  else if (window.innerWidth - rect.right > 400) pos = { left: rect.right + 18, top: Math.min(Math.max(12, rect.top - 8), window.innerHeight - 260), width: 360 };
  else if (window.innerHeight - rect.bottom > 250) pos = { left: Math.min(Math.max(12, rect.left), window.innerWidth - 392), top: rect.bottom + 14, width: 380 };
  else pos = { left: Math.min(Math.max(12, rect.left), window.innerWidth - 392), bottom: window.innerHeight - rect.top + 14, width: 380 };

  return (
    <div className="fixed inset-0 z-[100]" aria-live="polite">
      {/* el fondo oscuro, con un hueco donde está lo que se explica */}
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-[14px] ring-3 ring-palta-clara transition-all duration-300 motion-reduce:transition-none"
          style={{ left: rect.left - M, top: rect.top - M, width: rect.width + M * 2, height: rect.height + M * 2, boxShadow: "0 0 0 9999px rgb(20 28 14 / 0.62)" }}
        />
      ) : (
        <div className="fixed inset-0 bg-[rgb(20_28_14/0.62)]" />
      )}
      {/* mientras dura la guía, lo de atrás no se toca */}
      <div className="fixed inset-0" onClick={(e) => e.stopPropagation()} />

      <div
        ref={tarjeta}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        className="fixed rounded-[18px] bg-white p-5 text-tinta shadow-[0_24px_60px_-20px_rgb(0_0_0/0.5)] outline-none"
        style={pos}
      >
        <p className="text-[12px] font-semibold tracking-[0.06em] text-palta uppercase">Paso {i + 1} de {pasos.length}</p>
        <h2 id={tituloId} className="mt-1 font-display text-[20px] leading-tight font-semibold">{paso.titulo}</h2>
        <div className="mt-2 text-[14.5px] leading-relaxed text-tinta-suave">{paso.texto}</div>
        {(cual === "boton-menu" || (paso.menu && celular)) && <p className="mt-2 text-[13.5px] font-medium text-palta">En el celular está en el menú ☰ de arriba a la izquierda.</p>}
        {/* avance */}
        <div className="mt-4 flex gap-1" aria-hidden="true">
          {pasos.map((_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-palta" : "bg-cascara"}`} />)}
        </div>
        <div className="mt-4 flex items-center gap-2">
          {!ultimo && <button type="button" onClick={cerrar} className="rounded-full px-2 py-2 text-[13.5px] text-tinta-suave hover:text-tinta">Saltar guía</button>}
          <span className="flex-1" />
          {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="toque h-10 rounded-full border border-linea px-4 text-[14px] font-medium">Atrás</button>}
          <button type="button" onClick={() => (ultimo ? cerrar() : setI(i + 1))} className="toque h-10 rounded-full bg-palta px-5 text-[14px] font-semibold text-crema">
            {ultimo ? "¡Listo!" : "Siguiente"}
          </button>
        </div>
      </div>
    </div>
  );
}
