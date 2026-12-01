import type { Ajuste, Compra, Datos, Pedido, Producto } from "./tipos";

/**
 * El inventario no se anota a mano: se calcula cada vez desde las compras
 * (lotes), las ventas y los ajustes. Lo que entró primero sale primero, así
 * cada venta se lleva el costo real del lote del que salió. Si alguien corrige
 * una compra o una venta, todo se vuelve a calcular solo.
 */

export type EstadoLote = {
  compra: Compra;
  vendido: number;
  /** cuánto se cobró por lo que salió de este lote */
  ingreso: number;
  merma: number;
  queda: number;
};

export type Inventario = {
  /** los productos con stock y costo promedio de lo que queda */
  productos: Producto[];
  lotes: Map<string, EstadoLote>;
  /** costo de lo vendido en cada pedido, para su ganancia */
  costoPedido: Map<string, number>;
};

type Salida = { fecha: string; productoId: string; cantidad: number; precio: number; pedidoId?: string; merma?: boolean };

export function calcularInventario(d: Pick<Datos, "productos" | "compras" | "pedidos" | "ajustes">): Inventario {
  const lotes = new Map<string, EstadoLote>();
  const costoPedido = new Map<string, number>();
  const productos: Producto[] = [];

  for (const base of d.productos) {
    const compras = d.compras.filter((c) => c.productoId === base.id);
    // las entradas positivas de un ajuste cuentan como un lote más, al último costo conocido
    type Entrada = { fecha: string; cantidad: number; costo: number; lote?: EstadoLote };
    const entradas: Entrada[] = compras.map((c) => {
      const lote: EstadoLote = { compra: c, vendido: 0, ingreso: 0, merma: 0, queda: c.cantidad };
      lotes.set(c.id, lote);
      return { fecha: c.fecha, cantidad: c.cantidad, costo: c.costoUnitario, lote };
    });
    const ultimoCosto = () => [...compras].sort((a, b) => b.fecha.localeCompare(a.fecha))[0]?.costoUnitario ?? base.costo ?? 0;
    for (const a of d.ajustes.filter((x) => x.productoId === base.id && x.cantidad > 0)) {
      entradas.push({ fecha: a.fecha, cantidad: a.cantidad, costo: ultimoCosto() });
    }
    entradas.sort((a, b) => a.fecha.localeCompare(b.fecha));

    const salidas: Salida[] = [
      ...d.pedidos.flatMap((p: Pedido) =>
        p.lineas.filter((l) => l.productoId === base.id).map((l) => ({ fecha: p.fecha, productoId: base.id, cantidad: l.cantidad, precio: l.precio, pedidoId: p.id })),
      ),
      ...d.ajustes
        .filter((a: Ajuste) => a.productoId === base.id && a.cantidad < 0)
        .map((a) => ({ fecha: a.fecha, productoId: base.id, cantidad: -a.cantidad, precio: 0, merma: true })),
    ].sort((a, b) => a.fecha.localeCompare(b.fecha));

    const restante = entradas.map((e) => e.cantidad);
    let i = 0;
    let sinStock = 0; // vendido sin compra registrada: se costea al último precio
    for (const s of salidas) {
      let falta = s.cantidad;
      let costo = 0;
      while (falta > 0 && i < entradas.length) {
        const toma = Math.min(falta, restante[i]);
        if (toma > 0) {
          costo += toma * entradas[i].costo;
          restante[i] -= toma;
          falta -= toma;
          const lote = entradas[i].lote;
          if (lote) {
            if (s.merma) lote.merma += toma;
            else {
              lote.vendido += toma;
              lote.ingreso += toma * s.precio;
            }
          }
        }
        if (restante[i] <= 0) i++;
      }
      if (falta > 0) {
        costo += falta * ultimoCosto();
        sinStock += falta;
      }
      if (s.pedidoId) costoPedido.set(s.pedidoId, (costoPedido.get(s.pedidoId) ?? 0) + costo);
    }

    entradas.forEach((e, k) => {
      if (e.lote) e.lote.queda = restante[k];
    });
    const stock = restante.reduce((a, b) => a + b, 0) - sinStock;
    const valor = entradas.reduce((s, e, k) => s + restante[k] * e.costo, 0);
    const enBodega = restante.reduce((a, b) => a + b, 0);
    productos.push({ ...base, stock: Math.round(stock * 100) / 100, costo: enBodega > 0 ? Math.round(valor / enBodega) : ultimoCosto() });
  }

  return { productos, lotes, costoPedido };
}

/** Ganancia de un pedido: lo cobrado menos lo que costó la mercadería. */
export const gananciaPedido = (inv: Inventario, p: Pedido) =>
  p.lineas.reduce((s, l) => s + l.cantidad * l.precio, 0) - (inv.costoPedido.get(p.id) ?? 0);
