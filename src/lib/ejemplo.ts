import { precioPara, type Ajuste, type Compra, type Datos, type Gasto, type Linea, type Pedido, type Usuario } from "./tipos";

/**
 * Datos de ejemplo para mostrar la app: personas y pedidos inventados, con
 * fechas relativas a hoy para que el inicio siempre tenga algo que mostrar.
 * Las paltas se compraron a tres precios distintos, como pasa en la vida real.
 */

const dia = (offset: number, hora = 10) => {
  const d = new Date();
  d.setHours(hora, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.toISOString();
};

export function datosDeEjemplo(): Datos {
  const productos = [
    { id: "palta", nombre: "Palta Hass", unidad: "kg", precioDetalle: 3500, precioMayor: 2800, minMayor: 10, costo: 1500, stock: 0, alerta: 20, disponible: true, emoji: "🥑" },
    { id: "huevo", nombre: "Huevos de campo", unidad: "bandeja", precioDetalle: 6500, precioMayor: 5400, minMayor: 5, costo: 2900, stock: 0, alerta: 15, disponible: true, emoji: "🥚" },
    { id: "queso", nombre: "Queso de cabra", unidad: "unidad", precioDetalle: 7000, precioMayor: 6000, minMayor: 3, costo: 3600, stock: 0, alerta: 3, disponible: true, emoji: "🧀" },
  ];

  const usuarios: Usuario[] = [
    { id: "u1", nombre: "Andrés Soto", correo: "andres@fresco.cl", rol: "admin", activo: true },
    { id: "u2", nombre: "Carla Pizarro", correo: "carla@fresco.cl", rol: "admin", activo: true },
    { id: "u3", nombre: "Matías Rivera", correo: "matias@repartidores.fresco.invalid", usuario: "matias", rol: "repartidor", activo: true },
  ];

  const clientes = [
    { id: "c1", nombre: "Almacén Don Tito", tipo: "mayorista" as const, telefono: "56911111111", direccion: "Av. Francisco de Aguirre 1240, La Serena", plazo: 15, lat: -29.9058, lng: -71.2441 },
    { id: "c2", nombre: "Restaurant La Pica", tipo: "mayorista" as const, telefono: "56922222222", direccion: "Balmaceda 455, La Serena", plazo: 30, lat: -29.9037, lng: -71.2522 },
    { id: "c3", nombre: "Minimarket Sol", tipo: "mayorista" as const, telefono: "56933333333", direccion: "Los Carrera 880, Coquimbo", plazo: 15, lat: -29.9583, lng: -71.3383 },
    { id: "c4", nombre: "Carmen Rojas", tipo: "detalle" as const, telefono: "56944444444", direccion: "Pasaje Los Aromos 12, La Serena", lat: -29.9201, lng: -71.2412 },
    { id: "c5", nombre: "Pedro Muñoz", tipo: "detalle" as const, telefono: "56955555555", direccion: "Calle Larga 230, Coquimbo", lat: -29.9655, lng: -71.3302 },
    { id: "c6", nombre: "Café Mirador", tipo: "mayorista" as const, telefono: "56966666666", direccion: "Av. del Mar 3100, La Serena", nota: "Entregar antes de las 9", plazo: 7, lat: -29.9302, lng: -71.2747, precios: { huevo: 5200 } as Record<string, number> },
    { id: "c7", nombre: "Lucía Fernández", tipo: "detalle" as const, telefono: "56977777777", direccion: "Los Pinos 45, La Serena", lat: -29.8952, lng: -71.2389 },
  ];
  const cli = (cid: string) => clientes.find((c) => c.id === cid)!;

  let n = 0;
  const pedido = (clienteId: string, offset: number, items: [string, number][], pago: "todo" | "nada" | number, entregado: boolean, quien = "u3"): Pedido => {
    const lineas: Linea[] = items.map(([productoId, cantidad]) => ({ productoId, cantidad, precio: precioPara(productos.find((x) => x.id === productoId)!, cli(clienteId), cantidad) }));
    const total = lineas.reduce((s, l) => s + l.cantidad * l.precio, 0);
    const pagado = pago === "todo" ? total : pago === "nada" ? 0 : pago;
    n++;
    return {
      id: "v" + (1000 + n),
      clienteId,
      fecha: dia(offset),
      lineas,
      pagado,
      metodo: pagado > 0 ? (n % 2 ? "efectivo" : "transferencia") : undefined,
      cobros: pagado > 0 ? [{ fecha: dia(offset, 11), monto: pagado, metodo: n % 2 ? "efectivo" : "transferencia", usuarioId: quien }] : [],
      entregado,
      repartidorId: "u3",
      creado: dia(Math.min(offset, 0) - 1),
      creadoPor: n % 3 ? "u1" : "u2",
    };
  };

  const pedidos = [
    // hoy, por entregar
    pedido("c1", 0, [["palta", 10], ["huevo", 4]], "nada", false),
    pedido("c6", 0, [["huevo", 3], ["queso", 2]], "todo", false),
    pedido("c4", 0, [["palta", 2]], "todo", false),
    // mañana
    pedido("c2", 1, [["palta", 8], ["huevo", 2]], "nada", false),
    // historial y fiados
    pedido("c1", -3, [["palta", 12], ["huevo", 5]], 20000, true),
    pedido("c3", -5, [["huevo", 6]], "nada", true),
    pedido("c2", -9, [["palta", 6], ["queso", 1]], "nada", true),
    pedido("c5", -2, [["huevo", 1], ["palta", 1]], "nada", true),
    pedido("c7", -1, [["huevo", 2]], "todo", true),
    pedido("c6", -4, [["huevo", 4], ["palta", 3]], "todo", true),
    pedido("c4", -6, [["queso", 1], ["huevo", 1]], "todo", true),
    pedido("c3", -12, [["palta", 15]], "todo", true),
    pedido("c1", -14, [["palta", 10], ["huevo", 6]], "todo", true),
    pedido("c2", -18, [["huevo", 4]], "todo", true),
    pedido("c6", -20, [["huevo", 5], ["queso", 2]], "todo", true),
  ];

  const compra = (id: string, offset: number, proveedor: string, productoId: string, cantidad: number, costoUnitario: number, pagada = true): Compra => ({
    id, fecha: dia(offset, 7), proveedor, productoId, cantidad, costoUnitario, pagada, creadoPor: "u1",
  });
  const compras: Compra[] = [
    compra("k1", -22, "Agrícola Valle del Elqui", "palta", 60, 1400),
    compra("k2", -22, "Granja Los Aromos", "huevo", 30, 2800),
    compra("k3", -22, "Quesería Cabra Feliz", "queso", 6, 3500),
    compra("k4", -8, "Feria Lo Valledor", "palta", 40, 1650, false),
    compra("k5", -6, "Granja Los Aromos", "huevo", 25, 3000),
    compra("k6", -5, "Quesería Cabra Feliz", "queso", 4, 3700, false),
    compra("k7", -1, "Agrícola Valle del Elqui", "palta", 20, 1550),
  ];

  const ajustes: Ajuste[] = [{ id: "a1", fecha: dia(-3, 18), productoId: "palta", cantidad: -3, motivo: "Se pasaron de maduras", creadoPor: "u3" }];

  const gastos: Gasto[] = [
    { id: "g1", fecha: dia(-15), categoria: "Bencina", monto: 35000, creadoPor: "u3" },
    { id: "g2", fecha: dia(-7), categoria: "Bandejas y bolsas", monto: 18500, creadoPor: "u1" },
    { id: "g3", fecha: dia(-2), categoria: "Bencina", monto: 30000, creadoPor: "u3" },
  ];

  return {
    productos,
    clientes,
    pedidos,
    compras,
    ajustes,
    gastos,
    usuarios,
    rendiciones: [],
    fijos: [
      { id: "f1", clienteId: "c6", dias: [1, 4], lineas: [{ productoId: "huevo", cantidad: 3 }, { productoId: "palta", cantidad: 4 }], activo: true },
      { id: "f2", clienteId: "c2", dias: [2, 5], lineas: [{ productoId: "palta", cantidad: 8 }], activo: true, nota: "Antes del almuerzo" },
    ],
    historial: [
      { id: "r2", fecha: dia(-1, 9), usuarioId: "u1", texto: "Anotó una compra: 20 de Palta Hass a $1.550 c/u (Agrícola Valle del Elqui)" },
      { id: "r1", fecha: dia(-3, 18), usuarioId: "u3", texto: "Ajustó el stock de Palta Hass: -3 (Se pasaron de maduras)" },
    ],
    historico: historicoDeEjemplo(),
    bodega: { direccion: "Av. Balmaceda 2885, La Serena", lat: -29.9268, lng: -71.2585 },
  };
}

function historicoDeEjemplo() {
  const hoy = new Date();
  // los 5 meses anteriores, con verano subiendo: las paltas se venden más
  return [318000, 342000, 365000, 351000, 398000].map((ventas, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - 5 + i, 1);
    return { mes: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"), ventas };
  });
}
