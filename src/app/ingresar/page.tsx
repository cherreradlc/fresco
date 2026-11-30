"use client";

import { sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { correoParaEntrar, limpiarUsuario } from "@/lib/cuentas";
import { useDatos } from "@/lib/datos";
import { hayNube, nube } from "@/lib/nube";
import { nombreRol } from "@/lib/permisos";
import { inicioDe } from "@/lib/sesion";

/**
 * Ingreso. Los administradores entran con su correo; el repartidor con su
 * usuario ("matias"). Las cuentas las crea un administrador en Usuarios: a un
 * administrador nuevo le llega un correo para crear su clave, y al repartidor
 * se la da quien lo agregó.
 *
 * En la demostración cualquier clave sirve.
 */
const ERRORES: Record<string, string> = {
  "auth/invalid-credential": "El usuario o la clave no coinciden.",
  "auth/wrong-password": "El usuario o la clave no coinciden.",
  "auth/user-not-found": "El usuario o la clave no coinciden.",
  "auth/invalid-email": "Revisa lo que escribiste: un correo o tu usuario.",
  "auth/user-disabled": "Esta cuenta no tiene acceso. Habla con un administrador.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos y vuelve a probar.",
  "auth/network-request-failed": "Sin conexión. Para entrar la primera vez se necesita internet.",
};

export default function Ingresar() {
  const router = useRouter();
  const { datos, usuario, cuenta, entrar: abrirSesion } = useDatos();
  const cuentasDemo = hayNube ? [] : datos.usuarios.filter((u) => u.activo);
  const [acceso, setAcceso] = useState(cuentasDemo[0]?.correo ?? "");
  const [clave, setClave] = useState(hayNube ? "" : "palta123");
  const [ver, setVer] = useState(false);
  const [olvide, setOlvide] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [entrando, setEntrando] = useState(false);

  // ya tiene sesión y acceso: a lo suyo
  useEffect(() => {
    if (usuario) router.replace(inicioDe(usuario.rol));
  }, [usuario, router]);

  const escrito = acceso.trim().toLowerCase();
  const esUsuario = !!escrito && !escrito.includes("@");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAviso("");
    if (!escrito) return setError("Escribe tu correo o tu usuario.");

    if (olvide) {
      if (esUsuario) return setError("Si eres repartidor, pídele a un administrador que te ponga una clave nueva.");
      setEntrando(true);
      try {
        if (hayNube) await sendPasswordResetEmail(nube().auth, escrito);
        setAviso("Si ese correo tiene cuenta, te llegó un link para crear una clave nueva. Revisa también spam.");
        setOlvide(false);
      } catch (err) {
        setError(ERRORES[(err as { code?: string }).code ?? ""] ?? "No se pudo enviar. Revisa el correo.");
      } finally {
        setEntrando(false);
      }
      return;
    }

    if (clave.length < (hayNube ? 6 : 4)) return setError("La clave es muy corta.");

    if (!hayNube) {
      const u = cuentasDemo.find((x) => x.correo.toLowerCase() === escrito || (x.usuario && x.usuario === limpiarUsuario(escrito)));
      if (!u) return setError("No hay una cuenta con ese correo o usuario.");
      // sin "Un momento…": la pantalla puede volver a mostrarse al cerrar sesión y quedaría pegada
      abrirSesion(u.id);
      return;
    }

    setEntrando(true);
    try {
      await signInWithEmailAndPassword(nube().auth, correoParaEntrar(escrito), clave);
    } catch (err) {
      setError(ERRORES[(err as { code?: string }).code ?? ""] ?? "No se pudo entrar. Revisa los datos e intenta de nuevo.");
    } finally {
      setEntrando(false);
    }
  }

  const campo = "w-full rounded-[16px] border border-linea bg-white px-4 py-3.5 text-[16px] outline-none focus:border-palta focus:ring-2 focus:ring-palta/20";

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

  return (
    <main className="mx-auto flex min-h-[100svh] max-w-md flex-col px-6 pt-[max(env(safe-area-inset-top),48px)] pb-[max(env(safe-area-inset-bottom),28px)]">
      <div className="entrar flex flex-col items-center text-center">
        <span className="flex size-28 items-center justify-center rounded-[32px] bg-brote shadow-[0_18px_40px_-22px_rgb(43_74_22/0.6)]">
          <Logo className="h-20 w-auto" />
        </span>
        <h1 className="mt-5 font-display text-[52px] leading-none font-extrabold tracking-[-0.035em] text-palta">fresco</h1>
        <p className="mt-2 text-[15.5px] text-tinta-suave">Pedidos, cobros y stock en tu celular.</p>
      </div>

      <form onSubmit={enviar} noValidate className="entrar mt-10 flex flex-col gap-4">
        {olvide && <h2 className="font-display text-[20px] font-semibold">Recuperar mi clave</h2>}
        <label className="flex flex-col gap-1.5">
          <span className="text-[14px] font-medium">{olvide ? "Tu correo" : "Correo o usuario"}</span>
          <input
            type="text"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={acceso}
            onChange={(e) => setAcceso(e.target.value)}
            placeholder={olvide ? "nombre@correo.cl" : "Correo (administradores) o usuario (repartidor)"}
            className={campo}
          />
        </label>
        {!olvide && (
          <label className="flex flex-col gap-1.5">
            <span className="text-[14px] font-medium">Contraseña</span>
            <span className="relative">
              <input type={ver ? "text" : "password"} autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} className={`${campo} pr-20`} />
              <button type="button" onClick={() => setVer((v) => !v)} className="toque absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-3 py-1.5 text-[13.5px] font-medium text-palta">
                {ver ? "Ocultar" : "Ver"}
              </button>
            </span>
          </label>
        )}

        <p className="min-h-5 text-[14px] font-medium text-deuda" aria-live="polite">{error}</p>
        {aviso && <p className="-mt-3 rounded-[14px] bg-brote px-4 py-3 text-[14px] text-palta" role="status">{aviso}</p>}

        <button type="submit" disabled={entrando} className="toque rounded-full bg-palta py-4 text-[17px] font-semibold text-crema shadow-[0_12px_24px_-14px_rgb(43_74_22/0.8)] disabled:opacity-80">
          {entrando ? "Un momento…" : olvide ? "Mandarme el link" : "Entrar"}
        </button>
        <button type="button" onClick={() => { setOlvide((v) => !v); setError(""); setAviso(""); }} className="text-center text-[14.5px] font-medium text-palta">
          {olvide ? "← Volver a entrar" : "¿Olvidaste tu contraseña?"}
        </button>
        {!olvide && esUsuario && <p className="-mt-2 text-center text-[13px] text-tinta-suave">Repartidor: si olvidaste tu clave, pídele una nueva a un administrador.</p>}
      </form>

      {/* demo: probar cada tipo de cuenta con un toque */}
      {!hayNube && (
        <div className="mt-auto pt-10">
          <p className="text-center text-[13px] text-tinta-suave">Demo: elige una cuenta (cualquier clave sirve)</p>
          <div className="mt-2.5 flex flex-wrap justify-center gap-2">
            {cuentasDemo.map((u) => {
              const valor = u.usuario ?? u.correo;
              return (
                <button key={u.id} type="button" onClick={() => { setAcceso(valor); setError(""); }}
                  className={`toque rounded-full border px-3.5 py-2 text-[13.5px] ${acceso === valor ? "border-palta bg-brote font-semibold text-palta" : "border-linea bg-white"}`}>
                  {u.nombre.split(" ")[0]} · {nombreRol(u.rol)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}

