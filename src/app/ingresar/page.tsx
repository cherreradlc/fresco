"use client";

import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { useDatos } from "@/lib/datos";
import { hayNube, nube } from "@/lib/nube";
import { nombreRol } from "@/lib/permisos";
import { inicioDe } from "@/lib/sesion";

/**
 * Bienvenida e ingreso.
 *
 * En línea (Firebase) son cuentas reales: un administrador agrega a la persona
 * en Usuarios con su correo, y ella crea su clave aquí la primera vez. El
 * correo se confirma con un link, así nadie puede entrar con un correo ajeno.
 *
 * En la demostración el correo elige una de las cuentas de ejemplo y
 * cualquier clave sirve.
 */
type Modo = "entrar" | "crear" | "olvide";

const ERRORES: Record<string, string> = {
  "auth/invalid-credential": "El correo o la clave no coinciden.",
  "auth/wrong-password": "El correo o la clave no coinciden.",
  "auth/user-not-found": "No hay una cuenta con ese correo. Si es tu primera vez, elige “Crear mi clave”.",
  "auth/email-already-in-use": "Ese correo ya tiene clave: entra con ella o usa “Olvidé mi clave”.",
  "auth/weak-password": "La clave debe tener al menos 6 caracteres.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos y vuelve a probar.",
  "auth/network-request-failed": "Sin conexión. Para entrar la primera vez se necesita internet.",
};

export default function Ingresar() {
  const router = useRouter();
  const { datos, usuario, cuenta, entrar: abrirSesion } = useDatos();
  const cuentasDemo = hayNube ? [] : datos.usuarios.filter((u) => u.activo);
  const [modo, setModo] = useState<Modo>("entrar");
  const [correo, setCorreo] = useState(cuentasDemo[0]?.correo ?? "");
  const [clave, setClave] = useState(hayNube ? "" : "palta123");
  const [ver, setVer] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [entrando, setEntrando] = useState(false);

  // ya tiene sesión y acceso: a lo suyo
  useEffect(() => {
    if (usuario) router.replace(inicioDe(usuario.rol));
  }, [usuario, router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const mail = correo.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return setError("Revisa tu correo, parece que le falta algo.");
    setError("");
    setAviso("");

    if (!hayNube) {
      if (clave.length < 4) return setError("La contraseña es muy corta.");
      const u = cuentasDemo.find((x) => x.correo.toLowerCase() === mail);
      if (!u) return setError("No hay una cuenta con ese correo. Pídele a un administrador que te agregue.");
      setEntrando(true);
      abrirSesion(u.id);
      return;
    }

    const { auth } = nube();
    setEntrando(true);
    try {
      if (modo === "olvide") {
        await sendPasswordResetEmail(auth, mail);
        setAviso("Te mandamos un correo con un link para crear una clave nueva. Revisa también la carpeta de spam.");
        setModo("entrar");
      } else if (modo === "crear") {
        if (clave.length < 6) throw { code: "auth/weak-password" };
        const r = await createUserWithEmailAndPassword(auth, mail, clave);
        await sendEmailVerification(r.user);
        await signOut(auth);
        setAviso("Listo. Te mandamos un correo para confirmar que es tuyo: abre el link y después entra aquí con tu clave.");
        setModo("entrar");
      } else {
        const r = await signInWithEmailAndPassword(auth, mail, clave);
        if (!r.user.emailVerified) {
          await sendEmailVerification(r.user).catch(() => {});
          await signOut(auth);
          setAviso("Falta confirmar tu correo: te volvimos a mandar el link. Ábrelo y vuelve a entrar.");
        }
      }
    } catch (err) {
      const code = (err as { code?: string }).code ?? "";
      setError(ERRORES[code] ?? "No se pudo. Revisa los datos e intenta de nuevo.");
    } finally {
      setEntrando(false);
    }
  }

  const campo = "w-full rounded-[16px] border border-linea bg-white px-4 py-3.5 text-[16px] outline-none focus:border-palta focus:ring-2 focus:ring-palta/20";
  const titulo = modo === "crear" ? "Crear mi clave" : modo === "olvide" ? "Recuperar mi clave" : "Entrar";

  // entró con una cuenta que nadie agregó (o a la que se le quitó el acceso)
  if (hayNube && cuenta && !usuario) {
    return (
      <main className="mx-auto flex min-h-[100svh] max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo className="h-16 w-auto" />
        <p className="font-display text-[22px] font-semibold">Tu cuenta todavía no tiene acceso</p>
        <p className="text-[15px] text-tinta-suave">Pídele a un administrador que te agregue en Usuarios con el correo <strong>{cuenta}</strong>.</p>
        <button type="button" onClick={() => signOut(nube().auth)} className="toque mt-2 rounded-full bg-palta px-6 py-3 font-semibold text-crema">Salir</button>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-md flex-col px-6 pt-[max(env(safe-area-inset-top),48px)] pb-[max(env(safe-area-inset-bottom),28px)]">
      {/* marca */}
      <div className="entrar flex flex-col items-center text-center">
        <span className="flex size-28 items-center justify-center rounded-[32px] bg-brote shadow-[0_18px_40px_-22px_rgb(43_74_22/0.6)]">
          <Logo className="h-20 w-auto" />
        </span>
        <h1 className="mt-5 font-display text-[52px] leading-none font-extrabold tracking-[-0.035em] text-palta">fresco</h1>
        <p className="mt-2 text-[15.5px] text-tinta-suave">Pedidos, cobros y stock en tu celular.</p>
      </div>

      <form onSubmit={enviar} noValidate className="entrar mt-10 flex flex-col gap-4">
        {hayNube && <h2 className="font-display text-[20px] font-semibold">{titulo}</h2>}
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-medium">Correo</span>
          <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={correo} onChange={(e) => setCorreo(e.target.value)} className={campo} />
        </label>
        {modo !== "olvide" && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[14px] font-medium">{modo === "crear" ? "Elige una clave (mínimo 6)" : "Contraseña"}</span>
            <span className="relative">
              <input type={ver ? "text" : "password"} autoComplete={modo === "crear" ? "new-password" : "current-password"} value={clave} onChange={(e) => setClave(e.target.value)} className={`${campo} pr-20`} />
              <button type="button" onClick={() => setVer((v) => !v)} className="toque absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-3 py-1.5 text-[13.5px] font-medium text-palta">
                {ver ? "Ocultar" : "Ver"}
              </button>
            </span>
          </label>
        )}
        {hayNube && modo === "entrar" && (
          <button type="button" onClick={() => { setModo("olvide"); setError(""); }} className="-mt-1 self-end text-[14px] font-medium text-palta">¿Olvidaste tu contraseña?</button>
        )}

        <p className="min-h-5 text-[14px] font-medium text-deuda" aria-live="polite">{error}</p>
        {aviso && <p className="-mt-3 rounded-[14px] bg-brote px-4 py-3 text-[14px] text-palta" role="status">{aviso}</p>}

        <button type="submit" disabled={entrando} className="toque rounded-full bg-palta py-4 text-[17px] font-semibold text-crema shadow-[0_12px_24px_-14px_rgb(43_74_22/0.8)] disabled:opacity-80">
          {entrando ? "Un momento…" : modo === "crear" ? "Crear mi clave" : modo === "olvide" ? "Mandarme el link" : "Entrar"}
        </button>

        {hayNube && (
          <button type="button" onClick={() => { setModo(modo === "entrar" ? "crear" : "entrar"); setError(""); setAviso(""); }} className="text-center text-[14.5px] font-medium text-palta">
            {modo === "entrar" ? "¿Primera vez? Crear mi clave" : "Ya tengo clave: entrar"}
          </button>
        )}
      </form>

      {/* demo: probar cada tipo de cuenta con un toque */}
      {!hayNube && (
        <div className="mt-auto pt-10">
          <p className="text-center text-[13px] text-tinta-suave">Demo: elige una cuenta (cualquier clave sirve)</p>
          <div className="mt-2.5 flex flex-wrap justify-center gap-2">
            {cuentasDemo.map((u) => (
              <button key={u.id} type="button" onClick={() => { setCorreo(u.correo); setError(""); }}
                className={`toque rounded-full border px-3.5 py-2 text-[13.5px] ${correo === u.correo ? "border-palta bg-brote font-semibold text-palta" : "border-linea bg-white"}`}>
                {u.nombre.split(" ")[0]} · {nombreRol(u.rol)}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
