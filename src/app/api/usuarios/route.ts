import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import nodemailer from "nodemailer";
import { DOMINIO_REPARTIDOR, limpiarUsuario } from "@/lib/cuentas";

/**
 * Crear y administrar cuentas. Solo lo puede pedir un administrador con su
 * sesión abierta (se revisa su credencial y su ficha en "usuarios").
 *
 *  - crear administrador: { accion: "crear", rol: "admin", nombre, correo }
 *      → se crea la cuenta y le llega un correo para poner su clave.
 *  - crear repartidor: { accion: "crear", rol: "repartidor", nombre, usuario, clave }
 *      → entra con ese usuario y esa clave.
 *  - cambiar clave del repartidor: { accion: "clave", id, clave }
 *  - dar o quitar acceso: { accion: "acceso", id, activo }
 *  - cambiar nombre o rol: { accion: "editar", id, nombre, rol }
 *
 * Variables: FIREBASE_SERVICE_ACCOUNT, GMAIL_USER, GMAIL_APP_PASSWORD (las
 * mismas del respaldo diario) y APP_URL (la dirección de la app, para el link).
 */
export const maxDuration = 30;

function base() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT ?? "";
    const json = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    initializeApp({ credential: cert(JSON.parse(json)) });
  }
  return { auth: getAuth(), db: getFirestore() };
}

/** la lista que muestra la pantalla de ingreso: solo nombre y correo de los administradores con acceso */
async function publicarAdmins(db: ReturnType<typeof getFirestore>) {
  const admins = await db.collection("usuarios").where("rol", "==", "admin").where("activo", "==", true).get();
  await db.doc("publico/ingreso").set({ admins: admins.docs.map((d) => ({ nombre: d.data().nombre, correo: d.id })) });
}

const error = (texto: string, estado = 400) => Response.json({ ok: false, error: texto }, { status: estado });

export async function POST(req: Request) {
  const { auth, db } = base();

  // ¿quién lo pide? tiene que ser un administrador con acceso
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  let quien: string;
  try {
    const t = await auth.verifyIdToken(token);
    quien = (t.email ?? "").toLowerCase();
  } catch {
    return error("Tu sesión venció. Vuelve a entrar.", 401);
  }
  const ficha = (await db.doc(`usuarios/${quien}`).get()).data();
  if (!ficha || ficha.rol !== "admin" || !ficha.activo) return error("Solo un administrador puede hacer esto.", 403);

  const b = (await req.json()) as Record<string, string | boolean>;
  const anotar = (texto: string) => db.collection("historial").add({ fecha: new Date().toISOString(), usuarioId: quien, texto });

  if (b.accion === "crear") {
    const nombre = String(b.nombre ?? "").trim();
    if (!nombre) return error("Falta el nombre.");
    let correo: string;
    if (b.rol === "repartidor") {
      const usuario = limpiarUsuario(String(b.usuario ?? ""));
      if (usuario.length < 3) return error("El usuario debe tener al menos 3 letras.");
      if (String(b.clave ?? "").length < 6) return error("La clave debe tener al menos 6 caracteres.");
      correo = `${usuario}@${DOMINIO_REPARTIDOR}`;
      try {
        await auth.createUser({ email: correo, password: String(b.clave), emailVerified: true, displayName: nombre });
      } catch (e) {
        if ((e as { code?: string }).code === "auth/email-already-exists") return error(`Ya existe el usuario “${usuario}”. Elige otro.`);
        throw e;
      }
      await db.doc(`usuarios/${correo}`).set({ id: correo, nombre, correo, usuario, rol: "repartidor", activo: true });
      await anotar(`Agregó al repartidor ${nombre} (usuario ${usuario})`);
      return Response.json({ ok: true, id: correo });
    }
    correo = String(b.correo ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) return error("Revisa el correo.");
    try {
      await auth.createUser({ email: correo, emailVerified: true, displayName: nombre });
    } catch (e) {
      if ((e as { code?: string }).code !== "auth/email-already-exists") throw e;
    }
    await db.doc(`usuarios/${correo}`).set({ id: correo, nombre, correo, rol: "admin", activo: true });
    // el link para que ponga su clave le llega al correo
    const link = await auth.generatePasswordResetLink(correo, process.env.APP_URL ? { url: process.env.APP_URL + "/ingresar" } : undefined);
    await nodemailer
      .createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } })
      .sendMail({
        from: `Fresco <${process.env.GMAIL_USER}>`,
        to: correo,
        subject: "Tu acceso a Fresco",
        text: `Hola ${nombre.split(" ")[0]}:\n\nTe dieron acceso como administrador a Fresco. Para crear tu contraseña abre este link:\n\n${link}\n\nDespués entra con tu correo y esa contraseña${process.env.APP_URL ? ` en ${process.env.APP_URL}` : ""}.\n`,
      });
    await publicarAdmins(db);
    await anotar(`Agregó al administrador ${nombre} (${correo})`);
    return Response.json({ ok: true, id: correo });
  }

  const id = String(b.id ?? "").toLowerCase();
  const otro = (await db.doc(`usuarios/${id}`).get()).data();
  if (!otro) return error("No encontré a esa persona.");
  const cuenta = await auth.getUserByEmail(id).catch(() => null);

  if (b.accion === "clave") {
    if (otro.rol !== "repartidor") return error("Los administradores cambian su clave con “¿Olvidaste tu contraseña?”.");
    if (String(b.clave ?? "").length < 6) return error("La clave debe tener al menos 6 caracteres.");
    if (!cuenta) return error("Esa persona no tiene cuenta.");
    await auth.updateUser(cuenta.uid, { password: String(b.clave) });
    await anotar(`Cambió la clave de ${otro.nombre}`);
    return Response.json({ ok: true });
  }

  if (b.accion === "acceso") {
    const activo = !!b.activo;
    if (!activo && id === quien) return error("No puedes quitarte el acceso a ti mismo.");
    if (!activo && otro.rol === "admin") {
      const admins = await db.collection("usuarios").where("rol", "==", "admin").where("activo", "==", true).get();
      if (admins.size <= 1) return error("Tiene que quedar al menos un administrador con acceso.");
    }
    if (cuenta) await auth.updateUser(cuenta.uid, { disabled: !activo });
    await db.doc(`usuarios/${id}`).update({ activo });
    if (otro.rol === "admin") await publicarAdmins(db);
    await anotar(`${activo ? "Dio" : "Quitó el"} acceso a ${otro.nombre}`);
    return Response.json({ ok: true });
  }

  if (b.accion === "editar") {
    const nombre = String(b.nombre ?? otro.nombre).trim();
    await db.doc(`usuarios/${id}`).update({ nombre });
    if (otro.rol === "admin") await publicarAdmins(db);
    await anotar(`Editó a ${nombre}`);
    return Response.json({ ok: true });
  }

  return error("No entendí qué hacer.");
}
