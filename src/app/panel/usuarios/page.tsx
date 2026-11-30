"use client";

import { useAviso } from "@/components/Avisos";
import GuiaPagina from "@/components/GuiaPagina";
import { useState } from "react";
import { Boton, Caja, Campo, Encabezado, FILA, INPUT, Modal, PieForm, Pill, TD, TH, Tabla } from "@/components/panel";
import { useDatos } from "@/lib/datos";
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
        <thead><tr><th className={TH}>Nombre</th><th className={TH}>Correo</th><th className={TH}>Rol</th><th className={TH}>Acceso</th></tr></thead>
        <tbody>
          {datos.usuarios.map((u) => (
            <tr key={u.id} className={FILA} onClick={() => setAbierto(u)}>
              <td className={TD + " font-medium"}>{u.nombre}{u.id === usuario?.id && <span className="text-tinta-suave"> (tú)</span>}</td>
              <td className={TD}>{u.correo}</td>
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

function FormUsuario({ u, onListo }: { u?: Usuario; onListo: () => void }) {
  const { datos, usuario, guardarUsuario, enNube } = useDatos();
  const avisar = useAviso();
  const [nombre, setNombre] = useState(u?.nombre ?? "");
  const [correo, setCorreo] = useState(u?.correo ?? "");
  const [rol, setRol] = useState<Rol>(u?.rol ?? "repartidor");
  const [activo, setActivo] = useState(u?.activo ?? true);
  const [error, setError] = useState("");
  const yo = u?.id === usuario?.id;
  const adminsActivos = datos.usuarios.filter((x) => x.rol === "admin" && x.activo && x.id !== u?.id).length;

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError("Escribe el nombre.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo.trim())) return setError("Revisa el correo.");
    if (datos.usuarios.some((x) => x.id !== u?.id && x.correo.toLowerCase() === correo.trim().toLowerCase())) return setError("Ya hay alguien con ese correo.");
    // siempre tiene que quedar al menos un administrador con acceso
    if ((rol !== "admin" || !activo) && u?.rol === "admin" && adminsActivos === 0) return setError("Tiene que quedar al menos un administrador con acceso.");
    avisar(u ? "✓ Cambios guardados" : `✓ ${nombre.trim()} agregado. Ahora debe crear su clave con su correo.`);
    guardarUsuario({ id: u?.id, nombre: nombre.trim(), correo: correo.trim().toLowerCase(), rol, activo });
    onListo();
  }

  return (
    <form onSubmit={guardar} noValidate className="grid gap-3">
      <Campo etiqueta="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} className={INPUT} /></Campo>
      <Campo etiqueta="Correo (con este entra)" ayuda={enNube && u ? "El correo es su cuenta: para cambiarlo, agrégala de nuevo con el correo nuevo y quítale el acceso a esta." : undefined}>
        <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} disabled={enNube && !!u} className={INPUT + " disabled:bg-[#f4f5f1]"} />
      </Campo>
      <Campo etiqueta="Rol">
        <select value={rol} onChange={(e) => setRol(e.target.value as Rol)} disabled={yo} className={INPUT}>
          {(["admin", "repartidor"] as Rol[]).map((r) => <option key={r} value={r}>{nombreRol(r)}</option>)}
        </select>
      </Campo>
      {!yo && (
        <label className="flex items-center gap-2 text-[14px]">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 accent-[#3f6b22]" /> Tiene acceso
        </label>
      )}
      {!u && <p className="text-[12.5px] text-tinta-suave">Después dile que abra la app, toque “¿Primera vez? Crear mi clave” y use este mismo correo.</p>}
      <PieForm error={error} onCancelar={onListo} />
    </form>
  );
}
