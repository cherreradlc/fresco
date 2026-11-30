import type { Inventario } from "./inventario";
import { totalPedido, type Datos } from "./tipos";

/**
 * Cuentas de los reportes. Sin SII: solo lo que el negocio anota (ventas,
 * compras por lote, mermas y gastos). Las cifras son para decidir, no
 * reemplazan lo que lleve el contador.
 */

export const claveMes = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const nombreMes = (clave: string, largo = false) => {
  const [y, m] = clave.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("es-CL", { month: largo ? "long" : "short" }).replace(".", "");
};

export const enRango = (iso: string, desde: Date, hasta: Date) => {
  const f = new Date(iso);
  return f >= desde && f <= hasta;
};

/**
 * Resultado de un período. Una venta cuenta cuando se ENTREGA (no cuando se
 * anota): así todas las pantallas dicen lo mismo. "anotado" es lo que hay en
 * pedidos para esos días, entregado o no.
 */
export function resultado(d: Datos, inv: Inventario, desde: Date, hasta: Date) {
  const delPeriodo = d.pedidos.filter((p) => enRango(p.fecha, desde, hasta));
  const pedidos = delPeriodo.filter((p) => p.entregado);
  const anotado = delPeriodo.reduce((s, p) => s + totalPedido(p), 0);
  const porEntregar = delPeriodo.length - pedidos.length;
  const ventas = pedidos.reduce((s, p) => s + totalPedido(p), 0);
  const costo = pedidos.reduce((s, p) => s + (inv.costoPedido.get(p.id) ?? 0), 0);
  const gastos = d.gastos.filter((g) => enRango(g.fecha, desde, hasta));
  const totalGastos = gastos.reduce((s, g) => s + g.monto, 0);
  const mermas = d.ajustes
    .filter((a) => a.cantidad < 0 && enRango(a.fecha, desde, hasta))
    .reduce((s, a) => s + -a.cantidad * (d.productos.find((p) => p.id === a.productoId)?.costo ?? 0), 0);
  const bruta = ventas - costo;
  const final = bruta - totalGastos - mermas;
  const porCategoria = new Map<string, number>();
  for (const g of gastos) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) ?? 0) + g.monto);
  return { pedidos: pedidos.length, anotado, porEntregar, ventas, costo, bruta, gastos: totalGastos, porCategoria, mermas, final, margen: ventas ? final / ventas : 0 };
}

/** Por producto: cuánto se vendió, a qué precio promedio y cuánto dejó. */
export function porProducto(d: Datos, desde: Date, hasta: Date) {
  const pedidos = d.pedidos.filter((p) => p.entregado && enRango(p.fecha, desde, hasta));
  // costo por línea: se reparte el costo del pedido según la cantidad de cada producto al costo de su lote
  return d.productos
    .map((pr) => {
      const lineas = pedidos.flatMap((p) => p.lineas.filter((l) => l.productoId === pr.id));
      const cantidad = lineas.reduce((s, l) => s + l.cantidad, 0);
      const monto = lineas.reduce((s, l) => s + l.cantidad * l.precio, 0);
      return { producto: pr, cantidad, monto, precioMedio: cantidad ? monto / cantidad : 0 };
    })
    .sort((a, b) => b.monto - a.monto);
}

/** Ventas de los meses anteriores + el actual, y 3 meses proyectados con la tendencia. */
export function proyeccion(d: Datos) {
  const hoy = new Date();
  const delMes = (iso: string) => claveMes(new Date(iso)) === claveMes(hoy);
  const mesActual = d.pedidos.filter((p) => delMes(p.fecha) && new Date(p.fecha) <= hoy).reduce((s, p) => s + totalPedido(p), 0);
  const diasMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  const cierreEstimado = Math.round((mesActual / hoy.getDate()) * diasMes);
  // los 5 meses anteriores: lo anotado en la app o, si es de antes, lo que se cargó a mano
  const previos = [5, 4, 3, 2, 1].map((k) => {
    const mes = claveMes(new Date(hoy.getFullYear(), hoy.getMonth() - k, 1));
    const anotado = d.pedidos.filter((p) => claveMes(new Date(p.fecha)) === mes).reduce((s, p) => s + totalPedido(p), 0);
    return { mes, ventas: anotado || (d.historico.find((h) => h.mes === mes)?.ventas ?? 0) };
  });
  const desde = previos.findIndex((x) => x.ventas > 0);
  const reales = [...(desde < 0 ? [] : previos.slice(desde)), { mes: claveMes(hoy), ventas: cierreEstimado }];
  const n = reales.length;
  const mx = (n - 1) / 2;
  const my = reales.reduce((a, r) => a + r.ventas, 0) / n;
  const den = reales.reduce((s, _, i) => s + (i - mx) ** 2, 0) || 1;
  const pendiente = reales.reduce((s, r, i) => s + (i - mx) * (r.ventas - my), 0) / den;
  const base = my - pendiente * mx;
  const futuros = [1, 2, 3].map((k) => ({
    mes: claveMes(new Date(hoy.getFullYear(), hoy.getMonth() + k, 1)),
    ventas: Math.max(0, Math.round(base + pendiente * (n - 1 + k))),
  }));
  return { reales, futuros, mesActual, cierreEstimado };
}

/* ------------------------------------------------------------------ */
/* planillas en CSV que Excel abre directo (con ; y tildes bien)        */

const celda = (v: string | number | undefined) => {
  const s = String(v ?? "");
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csv = (filas: (string | number | undefined)[][]) => "﻿" + filas.map((f) => f.map(celda).join(";")).join("\r\n");
export const fechaCL = (iso: string) => new Date(iso).toLocaleDateString("es-CL");

export function descargar(nombre: string, contenido: string, tipo = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
