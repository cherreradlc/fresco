"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Campo, Encabezado, FILA, Filtros, INPUT, Modal, PieForm, Pill, TD, TDN, TH, THN, Tabla, fechaTabla, numero } from "@/components/panel";
import { Icono } from "@/components/ui";
import UbicarEnMapa from "@/components/UbicarEnMapa";
import { ubicar } from "@/lib/geo";
import { inicioDelMes, whatsapp } from "@/lib/calculos";
import { useDatos } from "@/lib/datos";
import { avisoRepetido, clienteRepetido } from "@/lib/clientes";
import { csv, descargar } from "@/lib/finanzas";
import { deudaPedido, numeroVenta, pesos, totalPedido, type Cliente, type TipoCliente } from "@/lib/tipos";

/** La cartera de clientes: compras del mes, saldo y última compra. */
export default function Clientes() {
  const { datos } = useDatos();
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<"" | TipoCliente>("");
  const [abierto, setAbierto] = useState<Cliente | "nuevo" | null>(null);

  const resumen = (c: Cliente) => {
    const ps = datos.pedidos.filter((p) => p.clienteId === c.id);
    const mes = ps.filter((p) => new Date(p.fecha) >= inicioDelMes()).reduce((s, p) => s + totalPedido(p), 0);
    const saldo = ps.reduce((s, p) => s + (p.entregado ? deudaPedido(p) : 0), 0);
    const ultima = ps.map((p) => p.fecha).sort().at(-1);
    return { mes, saldo, ultima, n: ps.length };
  };
  const lista = datos.clientes.filter((c) => (!tipo || c.tipo === tipo) && `${c.nombre} ${c.direccion}`.toLowerCase().includes(busca.toLowerCase()));

  return (
    <>
      <GuiaPagina pagina="clientes" />
      <Encabezado ruta="Ventas › Clientes" titulo="Clientes">
        <Boton onClick={() => descargar("clientes.csv", csv([["Nombre", "Tipo", "Teléfono", "Dirección", "Plazo (días)", "Saldo"], ...datos.clientes.map((c) => [c.nombre, c.tipo, "+" + c.telefono, c.direccion, c.plazo ?? 0, resumen(c).saldo])]))}>⬇ Exportar a Excel</Boton>
        <Boton tipo="primario" onClick={() => setAbierto("nuevo")}>+ Nuevo cliente</Boton>
      </Encabezado>
      <Filtros>
        <Campo etiqueta="Buscar" className="min-w-48 flex-1"><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nombre o dirección" className={INPUT} /></Campo>
        <Campo etiqueta="Tipo">
          <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)} className={INPUT}>
            <option value="">Todos</option><option value="mayorista">Mayoristas</option><option value="detalle">Detalle</option>
          </select>
        </Campo>
      </Filtros>
      <Tabla vacia={lista.length === 0 && "No hay clientes con esa búsqueda."}>
        <thead>
          <tr><th className={TH}>Cliente</th><th className={TH}>Tipo</th><th className={TH} data-movil="ocultar">Dirección</th><th className={THN}>Este mes</th><th className={THN}>Saldo</th><th className={TH}>Última compra</th><th className={TH} /></tr>
        </thead>
        <tbody>
          {lista.map((c) => {
            const r = resumen(c);
            return (
              <tr key={c.id} className={FILA} onClick={() => setAbierto(c)}>
                <td className={TD + " font-medium whitespace-nowrap"}>{c.nombre}</td>
                <td className={TD + " whitespace-nowrap"}>{c.tipo === "mayorista" ? <Pill tono="yema">Mayorista</Pill> : <Pill>Detalle</Pill>} {c.precios && <Pill tono="info">Precio especial</Pill>}</td>
                <td className={TD + " max-w-64 truncate text-tinta-suave"}>{c.direccion}</td>
                <td className={TDN}>{pesos(r.mes)}</td>
                <td className={TDN + (r.saldo > 0 ? " font-semibold text-deuda" : "")}>{r.saldo > 0 ? pesos(r.saldo) : "—"}</td>
                <td className={TD + " cifra"}>{r.ultima ? fechaTabla(r.ultima) : "—"}</td>
                <td className={TD}>
                  <a href={whatsapp(c.telefono, `Hola ${c.nombre.split(" ")[0]}!`)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} aria-label={`WhatsApp a ${c.nombre}`} className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#1c9e4b] hover:bg-brote">
                    <Icono nombre="whatsapp" size={18} />
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      <Modal titulo={abierto === "nuevo" ? "Nuevo cliente" : abierto ? abierto.nombre : ""} abierto={!!abierto} onCerrar={() => setAbierto(null)} ancho="max-w-3xl">
        {abierto && <FichaCliente key={abierto === "nuevo" ? "n" : abierto.id} cliente={abierto === "nuevo" ? undefined : abierto} onListo={() => setAbierto(null)} />}
      </Modal>
    </>
  );
}

function FichaCliente({ cliente, onListo }: { cliente?: Cliente; onListo: () => void }) {
  const { datos, guardarCliente, borrarCliente, ubicarCliente, reponer } = useDatos();
  const avisar = useAviso();
  const [f, setF] = useState({
    nombre: cliente?.nombre ?? "",
    tipo: cliente?.tipo ?? ("detalle" as TipoCliente),
    telefono: cliente ? cliente.telefono.replace(/^56/, "") : "",
    direccion: cliente?.direccion ?? "",
    plazo: String(cliente?.plazo ?? 0),
    nota: cliente?.nota ?? "",
  });
  // precio acordado por producto: vacío = el de la lista
  const [punto, setPunto] = useState(cliente?.lat != null && cliente?.lng != null ? { lat: cliente.lat, lng: cliente.lng } : null);
  const [precios, setPrecios] = useState<Record<string, string>>(Object.fromEntries(Object.entries(cliente?.precios ?? {}).map(([k, v]) => [k, String(v)])));
  const [error, setError] = useState("");
  const [repetidoOk, setRepetidoOk] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const pedidos = cliente ? datos.pedidos.filter((p) => p.clienteId === cliente.id).sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const dig = f.telefono.replace(/\D/g, "").replace(/^56/, "");
    if (!f.nombre.trim()) return setError("Escribe el nombre.");
    if (dig.length !== 9) return setError("El teléfono debe tener 9 dígitos, por ejemplo 9 1234 5678.");
    const rep = clienteRepetido(datos.clientes, f.nombre, "56" + dig, cliente?.id);
    if (rep && repetidoOk !== rep.cliente.id) { setRepetidoOk(rep.cliente.id); return setError(avisoRepetido(rep)); }
    const especiales = Object.fromEntries(Object.entries(precios).filter(([, v]) => numero(v) > 0).map(([k, v]) => [k, numero(v)]));
    avisar(cliente ? "✓ Cliente actualizado" : "✓ Cliente agregado");
    const guardado = guardarCliente({
      id: cliente?.id, nombre: f.nombre.trim(), tipo: f.tipo, telefono: "56" + dig, direccion: f.direccion.trim(), plazo: numero(f.plazo), nota: f.nota.trim() || undefined,
      precios: Object.keys(especiales).length ? especiales : undefined,
      lat: punto?.lat,
      lng: punto?.lng,
    });
    // si nadie lo ubicó, se busca solo con la dirección (sin esperar)
    if (!punto && f.direccion.trim()) ubicar(f.direccion.trim()).then((p) => p && ubicarCliente(guardado.id, p.lat, p.lng)).catch(() => {});
    onListo();
  }

  return (
    <>
      <form onSubmit={guardar} noValidate className="grid gap-3 sm:grid-cols-3">
        <Campo etiqueta="Nombre" className="sm:col-span-2"><input value={f.nombre} onChange={set("nombre")} className={INPUT} /></Campo>
        <Campo etiqueta="Tipo">
          <select value={f.tipo} onChange={set("tipo")} className={INPUT}><option value="detalle">Detalle</option><option value="mayorista">Mayorista</option></select>
        </Campo>
        <Campo etiqueta="WhatsApp (+56)"><input inputMode="tel" value={f.telefono} onChange={set("telefono")} placeholder="9 1234 5678" className={INPUT + " cifra"} /></Campo>
        <Campo etiqueta="Dirección" className="sm:col-span-2"><input value={f.direccion} onChange={set("direccion")} className={INPUT} /></Campo>
        <Campo etiqueta="Días de crédito" ayuda="0 = paga al recibir"><input inputMode="numeric" value={f.plazo} onChange={set("plazo")} className={INPUT + " cifra"} /></Campo>
        <Campo etiqueta="Nota para el repartidor" className="sm:col-span-2"><input value={f.nota} onChange={set("nota")} placeholder="Ej: entregar antes de las 9" className={INPUT} /></Campo>
        <div className="sm:col-span-3">
          <p className="mb-1 text-[12.5px] font-medium text-tinta-suave">Ubicación para el mapa de la ruta</p>
          <UbicarEnMapa direccion={f.direccion} punto={punto} onCambio={setPunto} />
        </div>
        <fieldset className="rounded-lg border border-[#e1e4dc] px-3 pt-1 pb-3 sm:col-span-3">
          <legend className="px-1 text-[12.5px] font-medium text-tinta-suave">Precio especial para este cliente (vacío = precio de lista)</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {datos.productos.map((p) => (
              <Campo key={p.id} etiqueta={`${p.emoji} ${p.nombre} / ${p.unidad}`} ayuda={`Lista: ${pesos(f.tipo === "mayorista" ? p.precioMayor : p.precioDetalle)}${f.tipo === "mayorista" ? " por mayor" : ""}`}>
                <input inputMode="numeric" value={precios[p.id] ?? ""} onChange={(e) => setPrecios((x) => ({ ...x, [p.id]: e.target.value }))} placeholder="—" className={INPUT + " cifra"} />
              </Campo>
            ))}
          </div>
        </fieldset>
        <div className="sm:col-span-3">
          <PieForm
            error={error}
            onCancelar={onListo}
            onBorrar={cliente ? () => {
              if (pedidos.length) return setError(`Tiene ${pedidos.length} ventas registradas: no se puede borrar sin perder ese historial.`);
              borrarCliente(cliente.id); onListo(); avisar(`${cliente.nombre} eliminado`, { accion: { texto: "Deshacer", hacer: () => reponer("clientes", [cliente], `Recuperó el cliente ${cliente.nombre}`) } });
            } : undefined}
          />
        </div>
      </form>

      {pedidos.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 text-[13.5px] font-semibold">Historial de compras</h3>
          <ul className="divide-y divide-[#eef0ea] rounded-lg border border-[#e1e4dc] text-[13.5px]">
            {pedidos.slice(0, 12).map((p) => (
              <li key={p.id} className="cifra flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-tinta-suave">{fechaTabla(p.fecha)} · {numeroVenta(p)}</span>
                <span className="flex items-center gap-2">
                  {pesos(totalPedido(p))}
                  {deudaPedido(p) > 0 && <Pill tono="deuda">debe {pesos(deudaPedido(p))}</Pill>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
