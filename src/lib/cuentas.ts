/**
 * Las cuentas de Fresco.
 *
 * - Administradores: entran con su correo. Un administrador los agrega y les
 *   llega un correo para crear su clave.
 * - Repartidor: entra con un nombre de usuario ("matias"). Firebase solo
 *   conoce correos, así que por dentro el usuario se guarda como un correo
 *   interno que no existe (matias@repartidores.fresco.invalid) y que nunca
 *   recibe mensajes; la persona solo ve y escribe "matias". La clave la pone
 *   un administrador, y también la cambia si se le olvida.
 *
 * Nadie puede crearse una cuenta solo: las crea el servidor (api/usuarios)
 * cuando lo pide un administrador.
 */
export const DOMINIO_REPARTIDOR = "repartidores.fresco.invalid";

/** "Matías Rivera" → "matias.rivera"; solo letras, números, punto y guion */
export const limpiarUsuario = (texto: string) =>
  texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.|\.$/g, "");

/** lo que se escribe al entrar: un correo, o un usuario de repartidor */
export const correoParaEntrar = (texto: string) => {
  const t = texto.trim().toLowerCase();
  return t.includes("@") ? t : `${limpiarUsuario(t)}@${DOMINIO_REPARTIDOR}`;
};

export const esCuentaRepartidor = (correo: string) => correo.endsWith("@" + DOMINIO_REPARTIDOR);

/** cómo se muestra el acceso de alguien: su correo, o su usuario */
export const accesoVisible = (correo: string) => (esCuentaRepartidor(correo) ? correo.split("@")[0] : correo);
