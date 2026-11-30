"use client";

import GuiaPagina from "@/components/GuiaPagina";
import { useRef, useState } from "react";
import { Boton, Caja, Encabezado, fechaTabla } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { csv, descargar, fechaCL } from "@/lib/finanzas";
import { deudaPedido, numeroVenta, totalPedido, type Datos } from "@/lib/tipos";

/**
 * Tres capas de respaldo:
 * 1. una copia automática por día (las últimas 7), para volver atrás un error;
 * 2. un archivo completo para guardar donde quieran (Drive, correo, pendrive);
 * 3. planillas para abrir en Excel o pasarle al contador.
 * En línea se suma un respaldo diario automático al correo de los administradores
 * (src/app/api/respaldo), y la base misma vive en Firebase, no en un teléfono.
 */
export default function Respaldo() {
  const { datos, copias, restaurar, marcarRespaldo, enNube } = useDatos();
  const archivo = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const lista = copias();
  const hoy = new Date().toISOString().slice(0, 10);

  function bajarTodo() {
    // las cifras calculadas (stock y costo) se vuelven a sacar de los lotes al restaurar
    descargar(`fresco-respaldo-${hoy}.json`, JSON.stringify({ app: "fresco", version: 6, fecha: new Date().toISOString(), datos }, null, 1), "application/json");
    marcarRespaldo();
    setMsg("Respaldo descargado. Guárdalo en tu Drive o mándatelo por correo.");
  }

  function planillas() {
    const cli = (id: string) => datos.clientes.find((c) => c.id === id)?.nombre ?? "";
    const prod = (id: string) => datos.productos.find((p) => p.id === id)?.nombre ?? "";
    descargar(`ventas-${hoy}.csv`, csv([["N°", "Fecha", "Cliente", "Producto", "Cantidad", "Precio", "Subtotal", "Total venta", "Pagado", "Saldo"], ...datos.pedidos.flatMap((p) => p.lineas.map((l) => [numeroVenta(p), fechaCL(p.fecha), cli(p.clienteId), prod(l.productoId), l.cantidad, l.precio, l.cantidad * l.precio, totalPedido(p), p.pagado, deudaPedido(p)]))]));
    setTimeout(() => descargar(`compras-${hoy}.csv`, csv([["Fecha", "Proveedor", "Producto", "Cantidad", "Precio unit.", "Total", "Pagada"], ...datos.compras.map((c) => [fechaCL(c.fecha), c.proveedor, prod(c.productoId), c.cantidad, c.costoUnitario, c.cantidad * c.costoUnitario, c.pagada ? "Sí" : "No"])])), 300);
    setTimeout(() => descargar(`clientes-${hoy}.csv`, csv([["Nombre", "Tipo", "Teléfono", "Dirección"], ...datos.clientes.map((c) => [c.nombre, c.tipo, "+" + c.telefono, c.direccion])])), 600);
    setTimeout(() => descargar(`gastos-${hoy}.csv`, csv([["Fecha", "Categoría", "Monto", "Nota"], ...datos.gastos.map((g) => [fechaCL(g.fecha), g.categoria, g.monto, g.nota])])), 900);
  }

  async function subir(f: File) {
    try {
      const j = JSON.parse(await f.text()) as { app?: string; datos?: Datos };
      if (j.app !== "fresco" || !j.datos?.pedidos || !j.datos?.usuarios) throw new Error();
      if (!confirm(`¿Reemplazar todo por el respaldo de ${j.datos.pedidos.length} ventas? Lo de ahora queda en las copias diarias.`)) return;
      restaurar(j.datos, `un respaldo desde archivo (${f.name})`);
      setMsg("Listo: se restauró el respaldo.");
    } catch {
      setMsg("Ese archivo no es un respaldo de Fresco.");
    }
  }

  return (
    <>
      <GuiaPagina pagina="respaldo" />
      <Encabezado ruta="Administración › Respaldo" titulo="Respaldo de la información" />
      {msg && <p className="mb-4 rounded-lg border border-palta/30 bg-brote px-4 py-2.5 text-[14px] text-palta" role="status">{msg}</p>}

      {enNube && (
        <div className="mb-4 rounded-lg border border-[#e1e4dc] bg-white px-4 py-3 text-[13.5px]">
          <strong>Respaldo automático:</strong> cada mañana llega un correo a los administradores con todo adjunto.{" "}
          {datos.ultimoRespaldoAuto ? <>El último salió el <strong>{fechaTabla(datos.ultimoRespaldoAuto)}</strong>.</> : "Todavía no sale el primero."}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Caja titulo="Descargar todo" guia="descargar">
          <p className="text-[13.5px] text-tinta-suave">Un solo archivo con ventas, compras, clientes, gastos, usuarios e historial. Con él se puede recuperar todo en cualquier computador.</p>
          <p className="mt-2 text-[13px]">Último respaldo descargado: <strong>{datos.ultimoRespaldo ? fechaTabla(datos.ultimoRespaldo) : "nunca"}</strong></p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton tipo="primario" onClick={bajarTodo}>⬇ Descargar respaldo</Boton>
            <Boton onClick={() => archivo.current?.click()}>Restaurar desde archivo</Boton>
            <input ref={archivo} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) subir(f); e.target.value = ""; }} />
          </div>
        </Caja>

        <Caja titulo="Planillas para Excel o el contador" guia="planillas">
          <p className="text-[13.5px] text-tinta-suave">Ventas (una fila por producto), compras por lote, clientes y gastos, cada uno en su planilla.</p>
          <div className="mt-3"><Boton onClick={planillas}>⬇ Descargar planillas</Boton></div>
        </Caja>

        <Caja titulo="Copias automáticas (una por día)" className="lg:col-span-2" sinPadding guia="copias">
          {lista.length === 0 ? (
            <p className="px-4 py-4 text-[13.5px] text-tinta-suave">Todavía no hay copias: se guarda una cada día al abrir la app.</p>
          ) : (
            <ul className="divide-y divide-[#eef0ea]">
              {lista.map((c) => (
                <li key={c.fecha} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13.5px]">
                  <span>
                    <strong>{new Date(c.fecha).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" })}</strong>
                    <span className="text-tinta-suave"> · {c.datos.pedidos.length} ventas, {c.datos.compras?.length ?? 0} compras, {c.datos.clientes.length} clientes</span>
                  </span>
                  <Boton className="h-8!" onClick={() => { if (confirm("¿Volver a como estaba ese día? Lo de ahora queda en el historial.")) { restaurar(c.datos, `la copia del ${fechaCL(c.fecha)}`); setMsg("Listo: volviste a esa copia."); } }}>
                    Volver a esta copia
                  </Boton>
                </li>
              ))}
            </ul>
          )}
        </Caja>
      </div>

      {!enNube && (
        <p className="mt-5 max-w-3xl text-[12.5px] text-tinta-suave">
          En la versión en línea, además, los datos quedan en una base de datos y cada mañana llega un respaldo al correo de los administradores, sin que nadie tenga que acordarse.
        </p>
      )}
    </>
  );
}
