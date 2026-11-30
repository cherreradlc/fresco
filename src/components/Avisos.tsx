"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Avisos cortos abajo de la pantalla: confirman lo que se acaba de hacer
 * ("✓ Entregado a Carmen") y, cuando se puede, ofrecen "Deshacer". Así un
 * toque equivocado no obliga a llamar a un administrador.
 */
type Aviso = { id: number; texto: string; accion?: { texto: string; hacer: () => void }; tono: "ok" | "error" };
type Avisar = (texto: string, opciones?: { accion?: Aviso["accion"]; tono?: Aviso["tono"] }) => void;

const Ctx = createContext<Avisar>(() => {});
export const useAviso = () => useContext(Ctx);

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const n = useRef(0);
  const quitar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), []);
  const avisar = useCallback<Avisar>(
    (texto, o) => {
      const id = ++n.current;
      setAvisos((a) => [...a.slice(-2), { id, texto, accion: o?.accion, tono: o?.tono ?? "ok" }]);
      // con "Deshacer" se da más tiempo
      setTimeout(() => quitar(id), o?.accion ? 9000 : 4500);
    },
    [quitar],
  );
  return (
    <Ctx.Provider value={avisar}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[90] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:px-6" aria-live="polite" role="status">
        {avisos.map((a) => (
          <AvisoCaja key={a.id} aviso={a} onCerrar={() => quitar(a.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function AvisoCaja({ aviso, onCerrar }: { aviso: Aviso; onCerrar: () => void }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <div
      className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[16px] px-4 py-3 text-[14.5px] shadow-[0_12px_30px_-10px_rgb(0_0_0/0.5)] transition-all duration-300 motion-reduce:transition-none ${
        aviso.tono === "error" ? "bg-deuda text-white" : "bg-tinta text-crema"
      } ${visible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}
    >
      <span className="flex-1">{aviso.texto}</span>
      {aviso.accion && (
        <button
          type="button"
          onClick={() => {
            aviso.accion!.hacer();
            onCerrar();
          }}
          className="shrink-0 rounded-full bg-yema px-3.5 py-1.5 text-[14px] font-semibold text-tinta"
        >
          {aviso.accion.texto}
        </button>
      )}
      <button type="button" onClick={onCerrar} aria-label="Cerrar aviso" className="shrink-0 text-[18px] leading-none opacity-70 hover:opacity-100">
        ×
      </button>
    </div>
  );
}
