"use client";

import { useState } from "react";
import { aFechaInput, deFechaInput } from "@/components/panel";
import { Cargando, Etiqueta, Icono, Pantalla, Tarjeta, Titulo } from "@/components/ui";
import { useDatos } from "@/lib/datos";
import { resumenDia, textoResumen } from "@/lib/resumen";
import { cantidad, deudaPedido, pesos, totalPedido } from "@/lib/tipos";

/**
 * El cierre del día del repartidor: cuántas entregas hizo, cuánto cobró y
 * cómo, qué quedó fiado y el efectivo que tiene que entregar. Se puede mandar
 * por WhatsApp al dueño y mirar días anteriores.
 */
export default function ResumenRepartidor() {
  const { datos, inv, listo, usuario } = useDatos();
  const [fecha, setFecha] = useState(() => aFechaInput(new Date().toISOString()));

  if (!listo || !usuario) return <Pantalla titulo="Resumen del día" atras="/reparto"><Cargando /></Pantalla>;

  const dia = new Date(deFechaInput(fecha, 12));
  // un administrador mirando esta vista ve el día completo
  const r = resumenDia(datos, inv, dia, usuario.rol === "repartidor" ? usuario.id : undefined);
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id)?.nombre ?? "";
  const wa = `https://wa.me/?text=${encodeURIComponent(textoResumen(r, dia, usuario.nombre.split(" ")[0]))}`;

  return (
    <Pantalla titulo="Resumen del día" atras="/reparto">
      <label className="-mt-1 flex items-center gap-2 text-[14.5px] text-tinta-suave">
        Día
        <input type="date" value={fecha} max={aFechaInput(new Date().toISOString())} onChange={(e) => e.target.value && setFecha(e.target.value)}
          className="rounded-[12px] border border-linea bg-white px-3 py-2 text-[15px] text-tinta outline-none focus:border-palta" />
      </label>

      <Tarjeta fondo="bg-palta" className="entrar mt-4 border-0 text-crema">
        <p className="text-[14px] opacity-85">Efectivo para entregar</p>
        <p className="cifra mt-1 font-display text-[40px] leading-none font-semibold">{pesos(r.entregar)}</p>
        <p className="mt-2 text-[13.5px] opacity-85">Efectivo cobrado {pesos(r.efectivo)} − gastos {pesos(r.totalGastos)}</p>
      </Tarjeta>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Tarjeta>
          <p className="text-[13px] text-tinta-suave">Entregas</p>
          <p className="cifra font-display text-[24px] font-semibold">{r.entregados.length} <span className="text-[15px] font-normal text-tinta-suave">de {r.pedidos.length}</span></p>
        </Tarjeta>
        <Tarjeta>
          <p className="text-[13px] text-tinta-suave">Vendido</p>
          <p className="cifra font-display text-[24px] font-semibold">{pesos(r.vendido)}</p>
        </Tarjeta>
        <Tarjeta>
          <p className="text-[13px] text-tinta-suave">📲 Transferencias</p>
          <p className="cifra font-display text-[22px] font-semibold">{pesos(r.transferencia)}</p>
        </Tarjeta>
        <Tarjeta fondo={r.fiado ? "bg-deuda-clara" : "bg-white"}>
          <p className={`text-[13px] ${r.fiado ? "text-deuda" : "text-tinta-suave"}`}>Quedó fiado</p>
          <p className={`cifra font-display text-[22px] font-semibold ${r.fiado ? "text-deuda" : ""}`}>{pesos(r.fiado)}</p>
        </Tarjeta>
      </div>
      {r.deudasAntiguas > 0 && <p className="mt-2 text-[13.5px] text-palta">Incluye {pesos(r.deudasAntiguas)} de deudas de otros días que cobraste.</p>}

      {r.productos.length > 0 && (
        <>
          <Titulo>Lo que entregaste</Titulo>
          <p className="cifra text-[16px]">{r.productos.map((x) => `${x.producto.emoji} ${cantidad(x.cantidad, x.producto.unidad)}`).join("   ")}</p>
        </>
      )}

      {r.pendientes.length > 0 && (
        <>
          <Titulo>Quedaron sin entregar</Titulo>
          <ul className="flex flex-col gap-1.5">
            {r.pendientes.map((p) => (
              <li key={p.id} className="cifra flex justify-between rounded-[14px] bg-yema-clara px-4 py-2.5 text-[14.5px]">
                <span className="truncate">{cliente(p.clienteId)}</span>
                <span>{pesos(totalPedido(p))}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {r.entregados.some((p) => deudaPedido(p) > 0) && (
        <>
          <Titulo>Quedaron debiendo</Titulo>
          <ul className="flex flex-col gap-1.5">
            {r.entregados.filter((p) => deudaPedido(p) > 0).map((p) => (
              <li key={p.id} className="cifra flex justify-between rounded-[14px] bg-white px-4 py-2.5 text-[14.5px]">
                <span className="truncate">{cliente(p.clienteId)}</span>
                <Etiqueta tono="deuda">{pesos(deudaPedido(p))}</Etiqueta>
              </li>
            ))}
          </ul>
        </>
      )}

      {(r.gastos.length > 0 || r.mermas.length > 0) && (
        <>
          <Titulo>Gastos y mermas</Titulo>
          {r.gastos.map((g) => <p key={g.id} className="cifra flex justify-between py-1 text-[14.5px]"><span>⛽ {g.categoria}</span><span>{pesos(g.monto)}</span></p>)}
          {r.mermas.map((a) => {
            const p = datos.productos.find((x) => x.id === a.productoId);
            return <p key={a.id} className="flex justify-between py-1 text-[14.5px]"><span>{p?.emoji} {a.motivo}</span><span>{cantidad(-a.cantidad, p?.unidad ?? "")}</span></p>;
          })}
        </>
      )}

      {r.deManana.length > 0 && (
        <>
          <Titulo>Mañana</Titulo>
          <p className="text-[15px]">{r.deManana.length} entregas · {r.cargaManana.map((x) => `${x.producto.emoji} ${cantidad(x.n, x.producto.unidad)}`).join("  ")}</p>
        </>
      )}

      <a href={wa} target="_blank" rel="noopener noreferrer" className="toque mt-8 flex h-13 items-center justify-center gap-2 rounded-[18px] bg-[#25d366] py-3.5 text-[16px] font-semibold text-white">
        <Icono nombre="whatsapp" size={22} /> Enviar resumen por WhatsApp
      </a>
    </Pantalla>
  );
}
