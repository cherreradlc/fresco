import { mismoDia } from "./calculos";
import { gananciaPedido, type Inventario } from "./inventario";
import { cantidad, deudaPedido, pesos, totalPedido, type Datos, type Pedido } from "./tipos";

/**
 * El cierre de un día: qué se entregó, cuánto se cobró y cómo, qué quedó
 * fiado, gastos, mermas y lo que viene mañana. Con `soloDe` cuenta solo lo de
 * esa persona (la vista del repartidor).
 */
export function resumenDia(d: Datos, inv: Inventario, dia: Date, soloDe?: string) {
  const mio = (p: Pedido) => !soloDe || !p.repartidorId || p.repartidorId === soloDe;
  const pedidos = d.pedidos.filter((p) => mismoDia(p.fecha, dia) && mio(p));
  const entregados = pedidos.filter((p) => p.entregado);
  const pendientes = pedidos.filter((p) => !p.entregado);

  // lo cobrado ese día, sea de ventas de ese día o de deudas antiguas
  const cobros = d.pedidos.flatMap((p) =>
    (p.cobros ?? []).filter((c) => mismoDia(c.fecha, dia) && (!soloDe || c.usuarioId === soloDe)).map((c) => ({ ...c, pedido: p })),
  );
  const efectivo = cobros.filter((c) => c.metodo === "efectivo").reduce((s, c) => s + c.monto, 0);
  const transferencia = cobros.filter((c) => c.metodo === "transferencia").reduce((s, c) => s + c.monto, 0);
  const deudasAntiguas = cobros.filter((c) => !mismoDia(c.pedido.fecha, dia)).reduce((s, c) => s + c.monto, 0);

  const gastos = d.gastos.filter((g) => mismoDia(g.fecha, dia) && (!soloDe || g.creadoPor === soloDe));
  const mermas = d.ajustes.filter((a) => a.cantidad < 0 && mismoDia(a.fecha, dia) && (!soloDe || a.creadoPor === soloDe));
  const compras = soloDe ? [] : d.compras.filter((c) => mismoDia(c.fecha, dia));

  const productos = d.productos
    .map((pr) => {
      const ls = entregados.flatMap((p) => p.lineas.filter((l) => l.productoId === pr.id));
      return { producto: pr, cantidad: ls.reduce((s, l) => s + l.cantidad, 0), monto: ls.reduce((s, l) => s + l.cantidad * l.precio, 0) };
    })
    .filter((x) => x.cantidad > 0);

  // la caja de cada repartidor: efectivo cobrado menos lo que pagó de su bolsillo
  const porPersona = d.usuarios
    .filter((u) => !soloDe || u.id === soloDe)
    .map((u) => {
      const ef = cobros.filter((c) => c.usuarioId === u.id && c.metodo === "efectivo").reduce((s, c) => s + c.monto, 0);
      const tr = cobros.filter((c) => c.usuarioId === u.id && c.metodo === "transferencia").reduce((s, c) => s + c.monto, 0);
      const ga = d.gastos.filter((g) => g.creadoPor === u.id && mismoDia(g.fecha, dia)).reduce((s, g) => s + g.monto, 0);
      const ent = d.pedidos.filter((p) => mismoDia(p.fecha, dia) && p.repartidorId === u.id);
      // lo que ya entregó de su caja ese día, y si un administrador lo recibió
      const rinde = d.rendiciones.filter((r) => r.usuarioId === u.id && mismoDia(r.fecha, dia));
      const rendido = rinde.reduce((s, r) => s + r.monto, 0);
      return { usuario: u, efectivo: ef, transferencia: tr, gastos: ga, entregar: ef - ga, rendido, porRendir: Math.max(0, ef - ga - rendido), rendiciones: rinde, entregas: ent.filter((p) => p.entregado).length, total: ent.length };
    })
    .filter((x) => x.efectivo || x.transferencia || x.gastos || x.total || x.rendido);

  const manana = new Date(dia);
  manana.setDate(manana.getDate() + 1);
  const deManana = d.pedidos.filter((p) => mismoDia(p.fecha, manana) && mio(p));
  const cargaManana = d.productos
    .map((pr) => ({ producto: pr, n: deManana.reduce((s, p) => s + p.lineas.filter((l) => l.productoId === pr.id).reduce((x, l) => x + l.cantidad, 0), 0) }))
    .filter((x) => x.n > 0);

  const totalGastos = gastos.reduce((s, g) => s + g.monto, 0);
  return {
    pedidos,
    entregados,
    pendientes,
    vendido: entregados.reduce((s, p) => s + totalPedido(p), 0),
    ganancia: entregados.reduce((s, p) => s + gananciaPedido(inv, p), 0),
    cobros,
    efectivo,
    transferencia,
    cobrado: efectivo + transferencia,
    deudasAntiguas,
    fiado: entregados.reduce((s, p) => s + deudaPedido(p), 0),
    gastos,
    totalGastos,
    mermas,
    compras,
    totalCompras: compras.reduce((s, c) => s + c.cantidad * c.costoUnitario, 0),
    productos,
    porPersona,
    deManana,
    cargaManana,
    /** efectivo que hay que rendir (de quien se pidió, o de todos) */
    entregar: efectivo - totalGastos,
  };
}

export type ResumenDia = ReturnType<typeof resumenDia>;

/** El resumen en texto, para mandarlo por WhatsApp. */
export function textoResumen(r: ResumenDia, dia: Date, quien?: string) {
  const fecha = dia.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
  return [
    `🥑🥚 *Resumen del día${quien ? " · " + quien : ""}*`,
    fecha,
    "",
    `Entregas: ${r.entregados.length} de ${r.pedidos.length}`,
    `Vendido: ${pesos(r.vendido)}`,
    `Cobrado: ${pesos(r.cobrado)} (efectivo ${pesos(r.efectivo)} · transferencia ${pesos(r.transferencia)})`,
    r.fiado ? `Quedó fiado: ${pesos(r.fiado)}` : "",
    r.totalGastos ? `Gastos: ${pesos(r.totalGastos)}` : "",
    `*Efectivo para entregar: ${pesos(r.entregar)}*`,
    r.productos.length ? "" : "",
    ...r.productos.map((x) => `• ${cantidad(x.cantidad, x.producto.unidad)} ${x.producto.nombre}`),
    r.pendientes.length ? `\nQuedaron sin entregar: ${r.pendientes.length}` : "",
    r.mermas.length ? `Mermas anotadas: ${r.mermas.length}` : "",
  ]
    .filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0))
    .join("\n")
    .trim();
}
