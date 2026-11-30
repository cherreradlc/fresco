"use client";

import { useState } from "react";
import { useAviso } from "@/components/Avisos";
import { aFechaInput, deFechaInput } from "@/components/panel";
import { Cargando, Etiqueta, Icono, Pantalla, Tarjeta, Titulo } from "@/components/ui";
import { mismoDia } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { resumenDia, textoResumen } from "@/lib/resumen";
import { cantidad, deudaPedido, pesos, totalPedido } from "@/lib/tipos";

/**
 * "Mi día": la caja y el cierre del repartidor en una sola pantalla. Arriba
 * el efectivo que tiene que entregar; ahí mismo anota la bencina y avisa que
 * entregó la caja (queda pendiente hasta que un administrador lo confirma).
 * Abajo, cómo le fue: entregas, cobros, lo que quedó fiado y lo de mañana.
 */
export default function MiDia() {
  const { datos, inv, listo, usuario, guardarGasto, rendirCaja } = useDatos();
  const avisar = useAviso();
  const [fecha, setFecha] = useState(() => aFechaInput(new Date().toISOString()));
  const [bencina, setBencina] = useState("");
  const [confirmando, setConfirmando] = useState(false);

  if (!listo || !usuario) return <Pantalla titulo="Mi día"><Cargando /></Pantalla>;

  const dia = new Date(deFechaInput(fecha, 12));
  const esHoy = mismoDia(dia.toISOString());
  // un administrador mirando esta vista ve el día completo
  const soloYo = usuario.rol === "repartidor" ? usuario.id : undefined;
  const r = resumenDia(datos, inv, dia, soloYo);
  const mia = r.porPersona.find((x) => x.usuario.id === usuario.id);
  const porRendir = mia?.porRendir ?? Math.max(0, r.entregar);
  const cliente = (id: string) => datos.clientes.find((c) => c.id === id)?.nombre ?? "";
  const nombre = (id?: string) => datos.usuarios.find((u) => u.id === id)?.nombre.split(" ")[0] ?? "";
  const wa = `https://wa.me/?text=${encodeURIComponent(textoResumen(r, dia, usuario.nombre.split(" ")[0]))}`;
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

  return (
    <Pantalla titulo="Mi día">
      <label className="-mt-1 flex items-center gap-2 text-[14.5px] text-tinta-suave">
        Día
        <input type="date" value={fecha} max={aFechaInput(new Date().toISOString())} onChange={(e) => e.target.value && setFecha(e.target.value)}
          className="rounded-[12px] border border-linea bg-white px-3 py-2 text-[15px] text-tinta outline-none focus:border-palta" />
      </label>

      {/* la caja: lo más importante al terminar */}
      <Tarjeta fondo="bg-palta" className="entrar mt-4 border-0 text-crema">
        <p className="text-[14px] opacity-85">{porRendir > 0 || !mia?.rendido ? "Efectivo para entregar" : "✓ Entregaste la caja"}</p>
        <p className="cifra mt-1 font-display text-[40px] leading-none font-semibold">{pesos(porRendir > 0 || !mia?.rendido ? porRendir : mia.rendido)}</p>
        <p className="mt-2 text-[13.5px] opacity-85">
          Cobraste {pesos(r.efectivo)} en efectivo − gastos {pesos(r.totalGastos)}{mia?.rendido && porRendir > 0 ? ` − ya entregado ${pesos(mia.rendido)}` : ""}
        </p>
        {esHoy && soloYo && porRendir > 0 && (
          confirmando ? (
            <div className="mt-4 rounded-[14px] bg-crema/15 p-3">
              <p className="text-[14.5px] font-medium">¿Le entregaste {pesos(porRendir)} en efectivo a un administrador?</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setConfirmando(false)} className="toque h-12 rounded-[12px] bg-crema/20 text-[15px] font-semibold">No, todavía</button>
                <button type="button" onClick={() => { rendirCaja(porRendir); setConfirmando(false); avisar(`✓ Avisaste que entregaste ${pesos(porRendir)}. Falta que un administrador lo confirme.`); }}
                  className="toque h-12 rounded-[12px] bg-yema text-[15px] font-semibold text-tinta">Sí, la entregué</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmando(true)} className="toque mt-4 h-12 w-full rounded-[14px] bg-yema text-[15px] font-semibold text-tinta">
              Entregué la caja
            </button>
          )
        )}
      </Tarjeta>
      {mia && mia.rendiciones.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {mia.rendiciones.map((x) => (
            <li key={x.id} className="cifra flex items-center justify-between rounded-[12px] bg-white px-4 py-2.5 text-[14px]">
              <span>Entregaste {pesos(x.monto)} · {hora(x.fecha)}</span>
              {x.recibida ? <Etiqueta tono="ok">✓ Recibió {nombre(x.recibidaPor)}</Etiqueta> : <Etiqueta tono="yema">Por confirmar</Etiqueta>}
            </li>
          ))}
        </ul>
      )}

      {/* la bencina se descuenta de lo que hay que entregar */}
      {esHoy && soloYo && (
        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(bencina.replace(/\D/g, ""));
            if (!(n > 0)) return;
            guardarGasto({ fecha: new Date().toISOString(), categoria: "Bencina", monto: n, nota: "Pagado con lo cobrado" });
            setBencina("");
            avisar(`✓ Bencina anotada: ${pesos(n)}`);
          }}
        >
          <label className="flex flex-1 items-center gap-1 rounded-[14px] border border-linea bg-white px-4 focus-within:border-palta">
            <span className="sr-only">Bencina que pagaste</span>
            <span aria-hidden="true">⛽</span>
            <span className="text-tinta-suave">$</span>
            <input inputMode="numeric" value={bencina} onChange={(e) => setBencina(e.target.value)} placeholder="Bencina que pagaste" className="cifra w-full bg-transparent py-3 text-[16px] outline-none" />
          </label>
          <button type="submit" disabled={!bencina} className="toque h-12 rounded-[14px] bg-tinta px-5 text-[15px] font-semibold text-crema disabled:opacity-40">Anotar</button>
        </form>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tarjeta>
          <p className="text-[13px] text-tinta-suave">Entregas</p>
          <p className="cifra font-display text-[24px] font-semibold">{r.entregados.length} <span className="text-[15px] font-normal text-tinta-suave">de {r.pedidos.length}</span></p>
        </Tarjeta>
        <Tarjeta>
          <p className="text-[13px] text-tinta-suave">Entregado</p>
          <p className="cifra font-display text-[24px] font-semibold">{pesos(r.vendido)}</p>
        </Tarjeta>
        <Tarjeta>
          <p className="text-[13px] text-tinta-suave"><span aria-hidden="true">📲 </span>Transferencias</p>
          <p className="cifra font-display text-[22px] font-semibold">{pesos(r.transferencia)}</p>
        </Tarjeta>
        <Tarjeta fondo={r.fiado ? "bg-deuda-clara" : "bg-white"}>
          <p className={`text-[13px] ${r.fiado ? "text-deuda" : "text-tinta-suave"}`}>Quedó fiado</p>
          <p className={`cifra font-display text-[22px] font-semibold ${r.fiado ? "text-deuda" : ""}`}>{pesos(r.fiado)}</p>
        </Tarjeta>
      </div>
      {r.deudasAntiguas > 0 && <p className="mt-2 text-[13.5px] text-palta">Incluye {pesos(r.deudasAntiguas)} de deudas de otros días que cobraste.</p>}

      {r.cobros.length > 0 && (
        <>
          <Titulo>Cobros</Titulo>
          <ul className="flex flex-col gap-1.5">
            {r.cobros.map((c, i) => (
              <li key={i} className="cifra flex items-center justify-between rounded-[14px] bg-white px-4 py-2.5 text-[14.5px]">
                <span className="truncate"><span aria-hidden="true">{c.metodo === "efectivo" ? "💵 " : "📲 "}</span>{cliente(c.pedido.clienteId)}<span className="sr-only"> ({c.metodo})</span></span>
                <span className="font-semibold">{pesos(c.monto)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {r.productos.length > 0 && (
        <>
          <Titulo>Lo que entregaste</Titulo>
          <p className="cifra text-[16px]">
            {r.productos.map((x) => (
              <span key={x.producto.id} className="mr-3 inline-block"><span aria-hidden="true">{x.producto.emoji} </span>{cantidad(x.cantidad, x.producto.unidad)}<span className="sr-only"> de {x.producto.nombre}</span></span>
            ))}
          </p>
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
          {r.gastos.map((g) => <p key={g.id} className="cifra flex justify-between py-1 text-[14.5px]"><span><span aria-hidden="true">⛽ </span>{g.categoria}</span><span>{pesos(g.monto)}</span></p>)}
          {r.mermas.map((a) => {
            const p = datos.productos.find((x) => x.id === a.productoId);
            return <p key={a.id} className="flex justify-between py-1 text-[14.5px]"><span>{p?.nombre}: {a.motivo}</span><span>{cantidad(-a.cantidad, p?.unidad ?? "")}</span></p>;
          })}
        </>
      )}

      {r.deManana.length > 0 && (
        <>
          <Titulo>Mañana</Titulo>
          <p className="text-[15px]">{r.deManana.length} {r.deManana.length === 1 ? "pedido" : "pedidos"} · {r.cargaManana.map((x) => cantidad(x.n, x.producto.unidad) + " " + x.producto.nombre.split(" ")[0].toLowerCase()).join(", ")}</p>
        </>
      )}

      <a href={wa} target="_blank" rel="noopener noreferrer" className="toque mt-8 flex h-13 items-center justify-center gap-2 rounded-[18px] bg-[#25d366] py-3.5 text-[16px] font-semibold text-white">
        <Icono nombre="whatsapp" size={22} /> Enviar resumen por WhatsApp
      </a>
    </Pantalla>
  );
}
