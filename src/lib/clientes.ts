import type { Cliente } from "./tipos";

const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Otro cliente con el mismo WhatsApp o el mismo nombre (sin contar mayúsculas ni tildes).
 * Sirve para avisar antes de crear un cliente repetido.
 */
export function clienteRepetido(clientes: Cliente[], nombre: string, telefono: string, idActual?: string): { cliente: Cliente; por: "whatsapp" | "nombre" } | null {
  const otros = clientes.filter((c) => c.id !== idActual);
  const porFono = otros.find((c) => c.telefono === telefono);
  if (porFono) return { cliente: porFono, por: "whatsapp" };
  const n = normal(nombre);
  const porNombre = otros.find((c) => normal(c.nombre) === n);
  return porNombre ? { cliente: porNombre, por: "nombre" } : null;
}

export const avisoRepetido = (r: NonNullable<ReturnType<typeof clienteRepetido>>) =>
  r.por === "whatsapp"
    ? `Ese WhatsApp ya es de “${r.cliente.nombre}”. Si es otra persona, toca Guardar de nuevo.`
    : `Ya hay un cliente llamado “${r.cliente.nombre}”${r.cliente.direccion ? ` (${r.cliente.direccion})` : ""}. Si es otro, toca Guardar de nuevo.`;
