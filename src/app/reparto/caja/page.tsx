"use client";

import Link from "next/link";
import { useState } from "react";
import { Cargando, Pantalla, Tarjeta, Titulo } from "@/components/ui";
import { mismoDia } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { pesos } from "@/lib/tipos";

/**
 * La caja del día del repartidor: lo que cobró en efectivo y por
 * transferencia, menos la bencina que pagó. Lo que queda es lo que entrega al
 * terminar. Reemplaza la cuenta que hoy se saca en el cuaderno.
 */
export default function Caja() {
  const { datos, listo, usuario, guardarGasto, salir } = useDatos();
  const [bencina, setBencina] = useState("");

  if (!listo || !usuario) return <Pantalla titulo="Mi caja"><Cargando /></Pantalla>;

  const cobros = datos.pedidos.flatMap((p) =>
    (p.cobros ?? []).filter((c) => c.usuarioId === usuario.id && mismoDia(c.fecha)).map((c) => ({ ...c, cliente: datos.clientes.find((x) => x.id === p.clienteId)?.nombre ?? "" })),
  );
  const efectivo = cobros.filter((c) => c.metodo === "efectivo").reduce((s, c) => s + c.monto, 0);
  const transferencias = cobros.filter((c) => c.metodo === "transferencia").reduce((s, c) => s + c.monto, 0);
  const gastos = datos.gastos.filter((g) => g.creadoPor === usuario.id && mismoDia(g.fecha));
  const totalGastos = gastos.reduce((s, g) => s + g.monto, 0);
  const entregar = efectivo - totalGastos;

  return (
    <Pantalla titulo="Mi caja de hoy">
      <Tarjeta fondo="bg-palta" className="entrar border-0 text-crema">
        <p className="text-[14px] opacity-85">Efectivo para entregar</p>
        <p className="cifra mt-1 font-display text-[40px] leading-none font-semibold">{pesos(entregar)}</p>
        <p className="mt-2 text-[13.5px] opacity-85">Efectivo cobrado {pesos(efectivo)} − gastos {pesos(totalGastos)}</p>
      </Tarjeta>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Tarjeta><p className="text-[13px] text-tinta-suave">💵 Efectivo</p><p className="cifra font-display text-[22px] font-semibold">{pesos(efectivo)}</p></Tarjeta>
        <Tarjeta><p className="text-[13px] text-tinta-suave">📲 Transferencias</p><p className="cifra font-display text-[22px] font-semibold">{pesos(transferencias)}</p></Tarjeta>
      </div>

      <Titulo>Cobros de hoy</Titulo>
      {cobros.length === 0 ? (
        <p className="text-[15px] text-tinta-suave">Todavía no cobras nada hoy.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {cobros.map((c, i) => (
            <li key={i} className="cifra flex items-center justify-between rounded-[14px] bg-white px-4 py-2.5 text-[14.5px]">
              <span className="truncate">{c.metodo === "efectivo" ? "💵" : "📲"} {c.cliente}</span>
              <span className="font-semibold">{pesos(c.monto)}</span>
            </li>
          ))}
        </ul>
      )}

      <Titulo>Bencina y otros gastos</Titulo>
      {gastos.map((g) => (
        <p key={g.id} className="cifra flex justify-between py-1 text-[14.5px]"><span>⛽ {g.categoria}</span><span>{pesos(g.monto)}</span></p>
      ))}
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(bencina.replace(/\D/g, ""));
          if (n > 0) guardarGasto({ fecha: new Date().toISOString(), categoria: "Bencina", monto: n, nota: "Pagado con lo cobrado" });
          setBencina("");
        }}
      >
        <span className="flex flex-1 items-center gap-1 rounded-[14px] border border-linea bg-white px-4 focus-within:border-palta">
          <span className="text-tinta-suave">$</span>
          <input inputMode="numeric" value={bencina} onChange={(e) => setBencina(e.target.value)} placeholder="Bencina que pagaste" aria-label="Bencina que pagaste"
            className="cifra w-full bg-transparent py-3 text-[16px] outline-none" />
        </span>
        <button type="submit" className="toque h-12 rounded-[14px] bg-tinta px-5 text-[15px] font-semibold text-crema">Anotar</button>
      </form>

      <Link href="/reparto/resumen" className="toque mt-8 flex h-12 items-center justify-center rounded-[16px] bg-tinta text-[15px] font-semibold text-crema">
        Ver el resumen del día
      </Link>
      <button type="button" onClick={salir} className="toque mt-3 w-full rounded-[16px] py-3.5 text-[14.5px] font-medium text-deuda">
        Cerrar sesión
      </button>
    </Pantalla>
  );
}

