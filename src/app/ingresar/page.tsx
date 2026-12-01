"use client";

import { sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { correoParaEntrar, limpiarUsuario } from "@/lib/cuentas";
import { useDatos } from "@/lib/datos";
import { hayNube, nube } from "@/lib/nube";
import { inicioDe } from "@/lib/sesion";

/**
 * Ingreso en dos pasos:
 * 1. ¿Administrador o repartidor?
 * 2. Administrador: toca su nombre y escribe su contraseña (sin escribir el
 *    correo). Repartidor: escribe su usuario y su contraseña.
 *
 * Los nombres de los administradores salen de una lista pública chica
 * (publico/ingreso) que se actualiza sola al agregar o quitar uno. Las
 * cuentas las crea un administrador en Usuarios. En la demostración
 * cualquier clave sirve.
 */
type Paso = "inicio" | "admin" | "repartidor";
type Admin = { nombre: string; correo: string };

const ERRORES: Record<string, string> = {
  "auth/invalid-credential": "La contraseña no coincide.",
  "auth/wrong-password": "La contraseña no coincide.",
  "auth/user-not-found": "El usuario o la contraseña no coinciden.",
  "auth/invalid-email": "Revisa el usuario: solo letras y números.",
  "auth/user-disabled": "Esta cuenta no tiene acceso. Habla con un administrador.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos y vuelve a probar.",
  "auth/network-request-failed": "Sin conexión. Para entrar se necesita internet.",
};
const RECUERDA = "fresco:ingreso:ultimo";

export default function Ingresar() {
  const router = useRouter();
  const { datos, usuario, cuenta, entrar: abrirSesion } = useDatos();
  const [paso, setPaso] = useState<Paso>("inicio");
  const [admins, setAdmins] = useState<Admin[] | null>(hayNube ? null : []);
  const [elegido, setElegido] = useState<Admin | null>(null);
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [clave, setClave] = useState(hayNube ? "" : "palta123");
  const [ver, setVer] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [entrando, setEntrando] = useState(false);

  // ya tiene sesión y acceso: a lo suyo
  useEffect(() => {
    if (usuario) router.replace(inicioDe(usuario.rol));
  }, [usuario, router]);

  // los administradores que se muestran para elegir
  useEffect(() => {
    if (!hayNube) return;
    getDoc(doc(nube().db, "publico", "ingreso"))
      .then((s) => setAdmins(((s.data()?.admins ?? []) as Admin[]).sort((a, b) => a.nombre.localeCompare(b.nombre))))
      .catch(() => setAdmins([]));
  }, []);
  const lista: Admin[] = hayNube
    ? (admins ?? [])
    : datos.usuarios.filter((u) => u.rol === "admin" && u.activo).map((u) => ({ nombre: u.nombre, correo: u.correo }));

  // vuelve a lo último que usó este teléfono
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const u = JSON.parse(localStorage.getItem(RECUERDA) ?? "null") as { paso: Paso; correo?: string; usuario?: string } | null;
        if (!u) return;
        setPaso(u.paso);
        if (u.usuario) setNombreUsuario(u.usuario);
        if (u.correo) setElegido({ nombre: "", correo: u.correo });
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  // el elegido recordado toma su nombre cuando llega la lista
  const elegidoVisible = elegido ? (lista.find((a) => a.correo === elegido.correo) ?? (elegido.nombre ? elegido : null)) : null;

  function ir(p: Paso) {
    setPaso(p);
    setError("");
    setAviso("");
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAviso("");
    const correo = paso === "admin" ? elegidoVisible?.correo : nombreUsuario.trim() ? correoParaEntrar(nombreUsuario) : "";
    if (!correo) return setError(paso === "admin" ? "Toca tu nombre." : "Escribe tu usuario.");
    if (clave.length < (hayNube ? 6 : 4)) return setError("La contraseña es muy corta.");
    try {
      localStorage.setItem(RECUERDA, JSON.stringify(paso === "admin" ? { paso, correo } : { paso, usuario: limpiarUsuario(nombreUsuario) }));
    } catch {}

    if (!hayNube) {
      // el repartidor se reconoce por su usuario, o por su primer nombre (datos guardados antes de que existiera el usuario)
      const escrito = limpiarUsuario(nombreUsuario);
      const u = datos.usuarios.find((x) => x.activo && (x.correo === correo || (!!escrito && x.rol === "repartidor" && (x.usuario === escrito || limpiarUsuario(x.nombre.split(" ")[0]) === escrito || x.correo.split("@")[0] === escrito))));
      if (!u) return setError("No hay una cuenta con ese usuario.");
      // sin "Un momento…": esta pantalla puede volver a mostrarse al cerrar sesión y quedaría pegada
      abrirSesion(u.id);
      return;
    }
    setEntrando(true);
    try {
      await signInWithEmailAndPassword(nube().auth, correo, clave);
    } catch (err) {
      setError(ERRORES[(err as { code?: string }).code ?? ""] ?? "No se pudo entrar. Revisa los datos e intenta de nuevo.");
    } finally {
      setEntrando(false);
    }
  }

  async function olvide() {
    setError("");
    if (!elegidoVisible) return setError("Primero toca tu nombre.");
    try {
      if (hayNube) await sendPasswordResetEmail(nube().auth, elegidoVisible.correo);
      setAviso(`Te mandamos un link a ${elegidoVisible.correo} para crear una contraseña nueva. Revisa también spam.`);
    } catch {
      setError("No se pudo enviar. Revisa la conexión.");
    }
  }

  const campo = "w-full rounded-[16px] border border-linea bg-white px-4 py-3.5 text-[16px] outline-none focus:border-palta focus:ring-2 focus:ring-palta/20";
  const iniciales = (n: string) => n.split(" ").filter((x) => /^\p{L}/u.test(x)).map((x) => x[0]).slice(0, 2).join("").toUpperCase();

  // entró, pero su cuenta no tiene acceso (se lo quitaron, o falta su ficha)
  if (hayNube && cuenta && !usuario) {
    return (
      <main className="mx-auto flex min-h-[100svh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo className="h-16 w-auto" />
        <p className="font-display text-[22px] font-semibold">Tu cuenta no tiene acceso</p>
        <p className="text-[15px] text-tinta-suave">Habla con un administrador de Fresco.</p>
        <button type="button" onClick={() => signOut(nube().auth)} className="toque mt-2 rounded-full bg-palta px-6 py-3 font-semibold text-crema">Salir</button>
      </main>
    );
  }

  const claveCampo = (
    <label className="flex flex-col gap-1.5">
      <span className="text-[14px] font-medium">Contraseña</span>
      <span className="relative">
        <input type={ver ? "text" : "password"} autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} className={`${campo} pr-20`} />
        <button type="button" onClick={() => setVer((v) => !v)} className="toque absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-3 py-1.5 text-[13.5px] font-medium text-palta">
          {ver ? "Ocultar" : "Ver"}
        </button>
      </span>
    </label>
  );
  const pie = (
    <>
      <p className="min-h-5 text-[14px] font-medium text-deuda" aria-live="polite">{error}</p>
      {aviso && <p className="-mt-3 rounded-[14px] bg-brote px-4 py-3 text-[14px] text-palta" role="status">{aviso}</p>}
      <button type="submit" disabled={entrando} className="toque rounded-full bg-palta py-4 text-[17px] font-semibold text-crema shadow-[0_12px_24px_-14px_rgb(43_74_22/0.8)] disabled:opacity-80">
        {entrando ? "Un momento…" : "Entrar"}
      </button>
    </>
  );

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-md flex-col px-6 pt-[max(env(safe-area-inset-top),40px)] pb-[max(env(safe-area-inset-bottom),28px)]">
      <div className="entrar flex flex-col items-center text-center">
        <span className={`flex items-center justify-center rounded-[32px] bg-brote shadow-[0_18px_40px_-22px_rgb(43_74_22/0.6)] ${paso === "inicio" ? "size-28" : "size-20"}`}>
          <Logo className={paso === "inicio" ? "h-20 w-auto" : "h-14 w-auto"} />
        </span>
        <h1 className={`mt-4 font-display leading-none font-extrabold tracking-[-0.035em] text-palta ${paso === "inicio" ? "text-[52px]" : "text-[40px]"}`}>fresco</h1>
        {paso === "inicio" && <p className="mt-2 text-[15.5px] text-tinta-suave">Pedidos, cobros y stock en tu celular.</p>}
      </div>

      {paso === "inicio" && (
        <section className="entrar mt-10" aria-labelledby="quien">
          <h2 id="quien" className="text-center font-display text-[20px] font-semibold">¿Cómo entras?</h2>
          <div className="mt-4 flex flex-col gap-3">
            <button type="button" onClick={() => ir("admin")} className="toque flex items-center gap-4 rounded-[20px] border border-linea bg-white p-4 text-left shadow-[0_10px_24px_-18px_rgb(43_74_22/0.5)]">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-palta text-[22px] text-crema" aria-hidden="true">🗂️</span>
              <span className="flex-1">
                <span className="block text-[17px] font-semibold">Administrador</span>
                <span className="block text-[13.5px] text-tinta-suave">Panel completo: pedidos, compras, precios y reportes</span>
              </span>
              <span className="text-[20px] text-tinta-suave" aria-hidden="true">›</span>
            </button>
            <button type="button" onClick={() => ir("repartidor")} className="toque flex items-center gap-4 rounded-[20px] border border-linea bg-white p-4 text-left shadow-[0_10px_24px_-18px_rgb(43_74_22/0.5)]">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-yema text-[22px]" aria-hidden="true">🚚</span>
              <span className="flex-1">
                <span className="block text-[17px] font-semibold">Repartidor</span>
                <span className="block text-[13.5px] text-tinta-suave">Tu ruta, entregas, cobros y tu día</span>
              </span>
              <span className="text-[20px] text-tinta-suave" aria-hidden="true">›</span>
            </button>
          </div>
          {!hayNube && <p className="mt-6 text-center text-[13px] text-tinta-suave">Demo: cualquier contraseña sirve. El repartidor de ejemplo es <strong>matias</strong>.</p>}
        </section>
      )}

      {paso === "admin" && (
        <form onSubmit={enviar} noValidate className="entrar mt-8 flex flex-col gap-4">
          <button type="button" onClick={() => ir("inicio")} className="-mb-1 self-start text-[14.5px] font-medium text-palta">← Volver</button>
          <fieldset>
            <legend className="font-display text-[20px] font-semibold">¿Quién eres?</legend>
            {admins === null ? (
              <p className="mt-3 text-[14.5px] text-tinta-suave">Cargando…</p>
            ) : lista.length === 0 ? (
              <p className="mt-3 text-[14.5px] text-tinta-suave">Todavía no hay administradores. Hay que crearlos al preparar la app.</p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {lista.map((a) => {
                  const si = elegidoVisible?.correo === a.correo;
                  return (
                    <button key={a.correo} type="button" aria-pressed={si} onClick={() => { setElegido(a); setError(""); }}
                      className={`toque flex flex-col items-center gap-2 rounded-[18px] border-2 px-3 py-4 ${si ? "border-palta bg-brote" : "border-linea bg-white"}`}>
                      <span className={`flex h-14 w-14 items-center justify-center rounded-full font-display text-[19px] font-bold ${si ? "bg-palta text-crema" : "bg-cascara text-palta"}`} aria-hidden="true">
                        {iniciales(a.nombre)}
                      </span>
                      <span className="text-center text-[15px] leading-tight font-semibold">{a.nombre}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
          {elegidoVisible && (
            <>
              {claveCampo}
              <button type="button" onClick={olvide} className="-mt-1 self-end text-[14px] font-medium text-palta">¿Olvidaste tu contraseña?</button>
            </>
          )}
          {pie}
        </form>
      )}

      {paso === "repartidor" && (
        <form onSubmit={enviar} noValidate className="entrar mt-8 flex flex-col gap-4">
          <button type="button" onClick={() => ir("inicio")} className="-mb-1 self-start text-[14.5px] font-medium text-palta">← Volver</button>
          <h2 className="font-display text-[20px] font-semibold">Repartidor</h2>
          <label className="flex flex-col gap-1.5">
            <span className="text-[14px] font-medium">Usuario</span>
            <input autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={nombreUsuario} onChange={(e) => setNombreUsuario(e.target.value)} placeholder="Ej: matias" className={campo} />
          </label>
          {claveCampo}
          <p className="-mt-1 text-[13px] text-tinta-suave">¿Olvidaste tu contraseña? Pídele una nueva a un administrador.</p>
          {pie}
        </form>
      )}
    </main>
  );
}
