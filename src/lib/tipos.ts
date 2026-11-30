/** El negocio: paltas, huevos y a veces queso de cabra, por mayor y al detalle. */

export type Producto = {
  id: string;
  nombre: string;
  /** cómo se vende: "kg", "bandeja", "unidad" */
  unidad: string;
  precioDetalle: number;
  precioMayor: number;
  /** desde esta cantidad un mayorista paga precio por mayor; antes, precio detalle */
  minMayor: number;
  /**
   * Calculados, no se guardan: salen de las compras, las ventas y los ajustes
   * (ver inventario.ts). El costo es el promedio de lo que queda en bodega.
   */
  costo: number;
  stock: number;
  /** bajo esta cantidad, la app avisa que queda poco */
  alerta: number;
  /** el queso no siempre hay */
  disponible: boolean;
  emoji: string;
};

export type TipoCliente = "mayorista" | "detalle";

export type Cliente = {
  id: string;
  nombre: string;
  tipo: TipoCliente;
  /** solo números, con código de país: 56912345678 */
  telefono: string;
  direccion: string;
  nota?: string;
  /** días de crédito que se le dan (0 = paga al recibir) */
  plazo?: number;
  /** precio acordado con este cliente, por producto: manda sobre la lista */
  precios?: Record<string, number>;
  /** dónde queda, para el mapa de la ruta (se busca sola con la dirección y se puede mover a mano) */
  lat?: number;
  lng?: number;
};

/** De dónde sale el repartidor cada mañana. */
export type Bodega = { direccion: string; lat: number; lng: number };

export type Linea = { productoId: string; cantidad: number; precio: number };

export type MetodoPago = "efectivo" | "transferencia";

export type Pedido = {
  id: string;
  clienteId: string;
  /** ISO, el día de entrega */
  fecha: string;
  lineas: Linea[];
  /** lo que ya pagó: igual al total si pagó todo, 0 si quedó fiado */
  pagado: number;
  metodo?: MetodoPago;
  entregado: boolean;
  /** quién lo reparte */
  repartidorId?: string;
  /** quién cobró y cuánto, para cuadrar la caja de cada repartidor */
  cobros?: Cobro[];
  nota?: string;
  /** si salió de un pedido fijo, cuál */
  fijoId?: string;
  creado: string;
  creadoPor?: string;
};

/**
 * Un pedido que se repite: "Café Mirador, 3 bandejas todos los lunes y
 * jueves". La app crea solo el pedido de cada día (hoy y mañana).
 */
export type PedidoFijo = {
  id: string;
  clienteId: string;
  /** 0 domingo … 6 sábado */
  dias: number[];
  lineas: { productoId: string; cantidad: number }[];
  activo: boolean;
  /** días (AAAA-MM-DD) que no se entregan: feriados o cuando el cliente avisa */
  saltar?: string[];
  nota?: string;
};

export type Cobro = { fecha: string; monto: number; metodo: MetodoPago; usuarioId: string };

/**
 * Una compra de mercadería = un lote. Cada lote guarda a cuánto se pagó, así
 * la ganancia de cada venta sale con el precio real de lo que se vendió
 * (primero sale lo que entró primero).
 */
export type Compra = {
  id: string;
  fecha: string;
  proveedor: string;
  productoId: string;
  cantidad: number;
  /** lo que se pagó por kilo, bandeja o unidad */
  costoUnitario: number;
  pagada: boolean;
  nota?: string;
  creadoPor?: string;
};

/** Mermas (paltas que se pasaron, huevos rotos) o diferencias al contar. */
export type Ajuste = {
  id: string;
  fecha: string;
  productoId: string;
  /** negativo: salió; positivo: apareció de más al contar */
  cantidad: number;
  motivo: string;
  creadoPor?: string;
};

export const CATEGORIAS_GASTO = ["Bencina", "Bandejas y bolsas", "Sueldos", "Arriendo", "Teléfono", "Otro"] as const;

export type Gasto = {
  id: string;
  fecha: string;
  categoria: (typeof CATEGORIAS_GASTO)[number];
  monto: number;
  nota?: string;
  creadoPor?: string;
};

export type Rol = "admin" | "repartidor";

export type Usuario = {
  id: string;
  nombre: string;
  correo: string;
  /** repartidor: el nombre de usuario con que entra ("matias") */
  usuario?: string;
  rol: Rol;
  activo: boolean;
};

/** Quién hizo qué y cuándo: los dos administradores ven todo lo que cambió. */
export type Registro = { id: string; fecha: string; usuarioId: string; texto: string };

/**
 * El repartidor entrega el efectivo del día al terminar. Queda pendiente
 * hasta que un administrador confirma que lo recibió.
 */
export type Rendicion = { id: string; usuarioId: string; fecha: string; monto: number; recibida?: string; recibidaPor?: string };

export type Datos = {
  productos: Producto[];
  clientes: Cliente[];
  pedidos: Pedido[];
  compras: Compra[];
  ajustes: Ajuste[];
  gastos: Gasto[];
  usuarios: Usuario[];
  historial: Registro[];
  fijos: PedidoFijo[];
  rendiciones: Rendicion[];
  /** ventas totales de meses anteriores, para la proyección */
  historico: { mes: string; ventas: number }[];
  ultimoRespaldo?: string;
  /** en línea: el último respaldo que llegó solo por correo */
  ultimoRespaldoAuto?: string;
  bodega?: Bodega;
};

export const totalPedido = (p: Pedido) => p.lineas.reduce((s, l) => s + l.cantidad * l.precio, 0);
export const deudaPedido = (p: Pedido) => Math.max(0, totalPedido(p) - p.pagado);

/** "1 bandeja", "3 bandejas", "2 unidades"; el kilo no cambia */
export const cantidad = (n: number, unidad: string) =>
  `${n.toLocaleString("es-CL")} ${n === 1 || unidad === "kg" ? unidad : unidad === "unidad" ? "unidades" : unidad + "s"}`;

/**
 * El precio que corresponde: el acordado con el cliente si tiene uno; si no,
 * por mayor solo si es mayorista y llega al mínimo.
 */
export const precioPara = (p: Producto, cliente: Pick<Cliente, "tipo" | "precios"> | undefined, cant: number) =>
  cliente?.precios?.[p.id] ?? (cliente?.tipo === "mayorista" && cant >= p.minMayor ? p.precioMayor : p.precioDetalle);

/** "2026-11-30" en la hora de aquí */
export const diaClave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const pesos = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("es-CL");

/** el número que se muestra: los pedidos fijos llevan F y la fecha */
export const numeroVenta = (p: Pick<Pedido, "id" | "fijoId">) =>
  p.fijoId ? "F" + p.id.slice(-8).replace(/-/g, "") : p.id.toUpperCase();
