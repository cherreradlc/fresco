import type { Rol } from "./tipos";

/**
 * Qué puede hacer cada uno. Los dos administradores pueden todo; el
 * repartidor ve su ruta, anota pedidos con los precios de la lista y cobra,
 * pero no ve costos ni ganancias y no puede borrar ni cambiar precios.
 *
 * Esta lista es la única fuente: las pantallas preguntan aquí, y cuando haya
 * base de datos en línea las mismas reglas se repiten en el servidor.
 */
const PERMISOS = {
  verPanel: ["admin"],
  verCostos: ["admin"],
  editarPrecios: ["admin"],
  editarVentas: ["admin"],
  borrar: ["admin"],
  compras: ["admin"],
  gastos: ["admin"],
  clientesEditar: ["admin"],
  /** el repartidor puede agregar un cliente nuevo en la calle; corregirlo o borrarlo no */
  clientesCrear: ["admin", "repartidor"],
  usuarios: ["admin"],
  respaldo: ["admin"],
  anotarPedido: ["admin", "repartidor"],
  cobrar: ["admin", "repartidor"],
  entregar: ["admin", "repartidor"],
  /** la bencina que pagó de su bolsillo o de lo cobrado: se descuenta de su caja */
  anotarGasto: ["admin", "repartidor"],
  /** mermas: el repartidor las anota y los administradores las ven en el historial */
  avisarMerma: ["admin", "repartidor"],
} satisfies Record<string, Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export const puede = (rol: Rol | undefined, p: Permiso) => !!rol && (PERMISOS[p] as Rol[]).includes(rol);

export const nombreRol = (r: Rol) => (r === "admin" ? "Administrador" : "Repartidor");
