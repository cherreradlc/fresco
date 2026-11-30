"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Caja, Campo, Encabezado, FILA, INPUT, Modal, PieForm, Pill, TD, TH, Tabla } from "@/components/panel";
import { useDatos } from "@/lib/datos";
import { accesoVisible, DOMINIO_REPARTIDOR, limpiarUsuario } from "@/lib/cuentas";
import { nube } from "@/lib/nube";
import { nombreRol } from "@/lib/permisos";
import type { Rol, Usuario } from "@/lib/tipos";

/** Quién entra y con qué permisos. Quitar el acceso no borra lo que esa persona anotó. */
const QUE_PUEDE: [string, boolean, boolean][] = [
  ["Ver su ruta del día, llamar y abrir el mapa", true, true],
  ["Anotar pedidos (con los precios de la lista)", true, true],
  ["Marcar entregas y cobrar (efectivo o transferencia)", true, true],
  ["Agregar un cliente nuevo", true, true],
  ["Anotar bencina y mermas", true, true],
  ["Ver su caja del día", true, true],
  ["Elegir si la ruta sale de la bodega o de donde está", true, true],
  ["Cambiar la dirección de la bodega", true, false],
  ["Cambiar precios de venta", true, false],
  ["Ver costos, ganancias y reportes", true, false],
  ["Ingresar y corregir compras", true, false],
  ["Corregir o eliminar ventas", true, false],
  ["Editar o eliminar clientes", true, false],
  ["Usuarios, historial y respaldos", true, false],
];

export default function Usuarios() {
  const { datos, usuario } = useDatos();
  const [abierto, setAbierto] = useState<Usuario | "nuevo" | null>(null);

  return (
    <>
      <GuiaPagina pagina="usuarios" />
      <Encabezado ruta="Administración › Usuarios y permisos" titulo="Usuarios y permisos">
        <Boton tipo="primario" onClick={() => setAbierto("nuevo")}>+ Agregar persona</Boton>
      </Encabezado>
      <Tabla>
        <thead><tr><th className={TH}>Nombre</th><th className={TH}>Entra con</th><th className={TH}>Rol</th><th className={TH}>Acceso</th></tr></thead>
        <tbody>
          {datos.usuarios.map((u) => (
            <tr key={u.id} className={FILA} onClick={() => setAbierto(u)}>
              <td className={TD + " font-medium"}>{u.nombre}{u.id === usuario?.id && <span className="text-tinta-suave"> (tú)</span>}</td>
              <td className={TD}>{u.usuario ? <>usuario <strong>{u.usuario}</strong></> : u.correo}</td>
              <td className={TD}>{u.rol === "admin" ? <Pill tono="ok">Administrador</Pill> : <Pill tono="info">Repartidor</Pill>}</td>
              <td className={TD}>{u.activo ? <Pill tono="ok">Activo</Pill> : <Pill>Sin acceso</Pill>}</td>
            </tr>
          ))}
        </tbody>
      </Tabla>

      <Caja titulo="Qué puede hacer cada uno" className="mt-5" sinPadding guia="permisos">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-[13.5px]">
            <thead><tr><th className={TH}>Acción</th><th className={TH + " text-center"}>Administrador</th><th className={TH + " text-center"}>Repartidor</th></tr></thead>
            <tbody>
              {QUE_PUEDE.map(([a, ad, re]) => (
                <tr key={a}>
                  <td className={TD}>{a}</td>
                  <td className={TD + " text-center"}>{ad ? <span className="text-palta" aria-label="Sí">✓</span> : <span className="text-tinta-suave/50" aria-label="No">—</span>}</td>
                  <td className={TD + " text-center"}>{re ? <span className="text-palta" aria-label="Sí">✓</span> : <span className="text-tinta-suave/50" aria-label="No">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Caja>

      <Modal titulo={abierto === "nuevo" ? "Agregar persona" : abierto ? abierto.nombre : ""} abierto={!!abierto} onCerrar={() => setAbierto(null)} ancho="max-w-lg">
        {abierto && <FormUsuario key={abierto === "nuevo" ? "n" : abierto.id} u={abierto === "nuevo" ? undefined : abierto} onListo={() => setAbierto(null)} />}
      </Modal>
    </>
  );
}

/**
 * Agregar o editar a alguien. Administrador: con su correo (le llega un link
 * para crear su clave). Repartidor: con un usuario y una clave que pone el
 * administrador, y que puede cambiar aquí si se le olvida.
 */
function FormUsuario({ u, onListo }: { u?: Usuario; onListo: () => void }) {
  const { datos, usuario, guardarUsuario, enNube } = useDatos();
  const avisar = useAviso();
  const [nombre, setNombre] = useState(u?.nombre ?? "");
  const [correo, setCorreo] = useState(u?.rol === "admin" ? u.correo : "");
  const [rol, setRol] = useState<Rol>(u?.rol ?? "repartidor");
  const [nombreUsuario, setNombreUsuario] = useState(u?.usuario ?? "");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [activo, setActivo] = useState(u?.activo ?? true);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const yo = u?.id === usuario?.id;
  const adminsActivos = datos.usuarios.filter((x) => x.rol === "admin" && x.activo && x.id !== u?.id).length;
  // el usuario se sugiere solo con el primer nombre
  const sugerido = limpiarUsuario(nombre.split(" ")[0] ?? "");
  const usuarioFinal = limpiarUsuario(nombreUsuario || sugerido);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!nombre.trim()) return setError("Escribe el nombre.");
    if (rol === "admin" && !u && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo.trim())) return setError("Revisa el correo.");
    if (rol === "repartidor" && !u && usuarioFinal.length < 3) return setError("El usuario debe tener al menos 3 letras.");
    if (rol === "repartidor" && (!u || clave) && clave.length < 6) return setError("La clave debe tener al menos 6 caracteres.");
    const id = rol === "admin" ? correo.trim().toLowerCase() : `${usuarioFinal}@${DOMINIO_REPARTIDOR}`;
    if (!u && datos.usuarios.some((x) => x.id === id || (rol === "repartidor" && x.usuario === usuarioFinal)))
      return setError(rol === "admin" ? "Ya hay alguien con ese correo." : `Ya existe el usuario “${usuarioFinal}”. Elige otro.`);
    // siempre tiene que quedar al menos un administrador con acceso
    if (!activo && u?.rol === "admin" && adminsActivos === 0) return setError("Tiene que quedar al menos un administrador con acceso.");

    if (!enNube) {
      // demostración: todo queda en este navegador
      guardarUsuario({ id: u?.id, nombre: nombre.trim(), correo: u?.correo ?? id, usuario: rol === "repartidor" ? (u?.usuario ?? usuarioFinal) : undefined, rol, activo });
      avisar(
        u
          ? "✓ Cambios guardados"
          : rol === "admin"
            ? `✓ ${nombre.trim()} agregado. Le llegará un correo para crear su clave.`
            : `✓ ${nombre.trim()} agregado. Entra con el usuario “${usuarioFinal}” y la clave que pusiste.`,
      );
      return onListo();
    }
    setEnviando(true);
    try {
      if (!u) await llamarCuentas({ accion: "crear", rol, nombre: nombre.trim(), correo: correo.trim(), usuario: usuarioFinal, clave });
      else {
        if (nombre.trim() !== u.nombre) await llamarCuentas({ accion: "editar", id: u.id, nombre: nombre.trim() });
        if (clave) await llamarCuentas({ accion: "clave", id: u.id, clave });
        if (activo !== u.activo) await llamarCuentas({ accion: "acceso", id: u.id, activo });
      }
      avisar(
        u
          ? clave
            ? "✓ Clave cambiada. Avísale la nueva."
            : "✓ Cambios guardados"
          : rol === "admin"
            ? `✓ Listo. A ${correo.trim()} le llegó un correo para crear su clave.`
            : `✓ Listo. ${nombre.trim().split(" ")[0]} entra con el usuario “${usuarioFinal}” y la clave que pusiste.`,
      );
      onListo();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="grid gap-3">
      {!u && (
        <fieldset>
          <legend className="mb-1 text-[12.5px] font-medium text-tinta-suave">¿Qué va a hacer?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["repartidor", "admin"] as Rol[]).map((r) => (
              <button key={r} type="button" aria-pressed={rol === r} onClick={() => setRol(r)}
                className={`rounded-md px-3 py-2.5 text-left text-[13.5px] ${rol === r ? "bg-palta text-white" : "border border-[#d5d9cf] bg-white"}`}>
                <span className="block font-semibold">{nombreRol(r)}</span>
                <span className={`block text-[12px] ${rol === r ? "opacity-85" : "text-tinta-suave"}`}>{r === "admin" ? "Entra con su correo" : "Entra con un usuario"}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <Campo etiqueta="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Matías Rivera" className={INPUT} /></Campo>

      {rol === "admin" ? (
        <Campo etiqueta="Correo (con este entra)" ayuda={u ? "El correo es su cuenta y no se cambia." : "Le llegará un correo para crear su contraseña."}>
          <input type="email" value={u ? u.correo : correo} onChange={(e) => setCorreo(e.target.value)} disabled={!!u} className={INPUT + " disabled:bg-[#f4f5f1]"} />
        </Campo>
      ) : (
        <>
          <Campo etiqueta="Usuario (con este entra)" ayuda={u ? "El usuario no se cambia." : `Solo letras y números, sin espacios. Quedará: ${usuarioFinal || "…"}`}>
            <input value={u ? (u.usuario ?? accesoVisible(u.correo)) : nombreUsuario} onChange={(e) => setNombreUsuario(e.target.value)} placeholder={sugerido || "matias"} disabled={!!u} autoCapitalize="none" className={INPUT + " disabled:bg-[#f4f5f1]"} />
          </Campo>
          <Campo etiqueta={u ? "Nueva clave (déjala vacía para no cambiarla)" : "Clave (mínimo 6)"} ayuda={u ? "Si se le olvidó, escribe una nueva y avísale." : "Anótala y dásela: con su usuario y esta clave entra a la app."}>
            <span className="flex gap-2">
              <input type={verClave ? "text" : "password"} value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" className={INPUT} />
              <Boton onClick={() => setVerClave((v) => !v)}>{verClave ? "Ocultar" : "Ver"}</Boton>
            </span>
          </Campo>
        </>
      )}

      {u && !yo && (
        <label className="flex items-center gap-2 text-[14px]">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 accent-[#3f6b22]" /> Tiene acceso
        </label>
      )}
      <PieForm error={error} onCancelar={onListo} guardar={enviando ? "Guardando…" : u ? "Guardar" : "Agregar"} />
    </form>
  );
}

/** pide al servidor crear o cambiar una cuenta, con la sesión del administrador */
async function llamarCuentas(cuerpo: Record<string, unknown>) {
  const token = await nube().auth.currentUser?.getIdToken();
  const r = await fetch("/api/usuarios", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(cuerpo) });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!r.ok || !j.ok) throw new Error(j.error ?? "No se pudo guardar. Revisa la conexión.");
}
