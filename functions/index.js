/**
 * Lo que corre en el servidor de Firebase (Cloud Functions). La app en sí son
 * archivos estáticos en Firebase Hosting; esto es lo único que necesita un
 * servidor:
 *
 *  - usuarios: crear y administrar cuentas. Solo lo puede pedir un
 *    administrador con su sesión abierta. Nadie puede crearse una cuenta solo.
 *  - respaldo: todas las mañanas manda por correo a los administradores un
 *    archivo con toda la base (se restaura desde Panel › Respaldo).
 *
 * Configuración (no va en el código):
 *  - secreto GMAIL_APP_PASSWORD:  firebase functions:secrets:set GMAIL_APP_PASSWORD
 *  - GMAIL_USER y APP_URL en functions/.env
 */
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import nodemailer from "nodemailer";

initializeApp();
const db = getFirestore();
const auth = getAuth();

const REGION = "southamerica-west1"; // Santiago, cerca de la base
const GMAIL_APP_PASSWORD = defineSecret("GMAIL_APP_PASSWORD");
const GMAIL_USER = defineString("GMAIL_USER");
const APP_URL = defineString("APP_URL", { default: "" });

// mismo formato que src/lib/cuentas.ts
const DOMINIO_REPARTIDOR = "repartidores.fresco.invalid";
const limpiarUsuario = (t) =>
  String(t ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.|\.$/g, "");

const correo = () => nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER.value(), pass: GMAIL_APP_PASSWORD.value() } });
const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CL");

/** la lista que muestra la pantalla de ingreso: nombre y correo de los administradores con acceso */
async function publicarAdmins() {
  const admins = await db.collection("usuarios").where("rol", "==", "admin").where("activo", "==", true).get();
  await db.doc("publico/ingreso").set({ admins: admins.docs.map((d) => ({ nombre: d.data().nombre, correo: d.id })) });
}

/* ------------------------------------------------------------------ */
/* cuentas                                                              */

export const usuarios = onCall({ region: REGION, secrets: [GMAIL_APP_PASSWORD] }, async (req) => {
  const quien = (req.auth?.token?.email ?? "").toLowerCase();
  if (!quien) throw new HttpsError("unauthenticated", "Tu sesión venció. Vuelve a entrar.");
  const ficha = (await db.doc(`usuarios/${quien}`).get()).data();
  if (!ficha || ficha.rol !== "admin" || !ficha.activo) throw new HttpsError("permission-denied", "Solo un administrador puede hacer esto.");

  const b = req.data ?? {};
  const anotar = (texto) => db.collection("historial").add({ fecha: new Date().toISOString(), usuarioId: quien, texto });
  const malo = (texto) => new HttpsError("invalid-argument", texto);

  if (b.accion === "crear") {
    const nombre = String(b.nombre ?? "").trim();
    if (!nombre) throw malo("Falta el nombre.");

    if (b.rol === "repartidor") {
      const usuario = limpiarUsuario(b.usuario);
      if (usuario.length < 3) throw malo("El usuario debe tener al menos 3 letras.");
      if (String(b.clave ?? "").length < 6) throw malo("La clave debe tener al menos 6 caracteres.");
      const email = `${usuario}@${DOMINIO_REPARTIDOR}`;
      try {
        await auth.createUser({ email, password: String(b.clave), emailVerified: true, displayName: nombre });
      } catch (e) {
        if (e.code === "auth/email-already-exists") throw malo(`Ya existe el usuario “${usuario}”. Elige otro.`);
        throw e;
      }
      await db.doc(`usuarios/${email}`).set({ id: email, nombre, correo: email, usuario, rol: "repartidor", activo: true });
      await anotar(`Agregó al repartidor ${nombre} (usuario ${usuario})`);
      return { ok: true, id: email };
    }

    const email = String(b.correo ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw malo("Revisa el correo.");
    try {
      await auth.createUser({ email, emailVerified: true, displayName: nombre });
    } catch (e) {
      if (e.code !== "auth/email-already-exists") throw e;
    }
    await db.doc(`usuarios/${email}`).set({ id: email, nombre, correo: email, rol: "admin", activo: true });
    await publicarAdmins();
    const link = await auth.generatePasswordResetLink(email, APP_URL.value() ? { url: APP_URL.value() + "/ingresar" } : undefined);
    await correo().sendMail({
      from: `Fresco <${GMAIL_USER.value()}>`,
      to: email,
      subject: "Tu acceso a Fresco",
      text: `Hola ${nombre.split(" ")[0]}:\n\nTe dieron acceso como administrador a Fresco. Para crear tu contraseña abre este link:\n\n${link}\n\nDespués abre la app, toca "Administrador", elige tu nombre y entra con esa contraseña${APP_URL.value() ? `: ${APP_URL.value()}` : ""}.\n`,
    });
    await anotar(`Agregó al administrador ${nombre} (${email})`);
    return { ok: true, id: email };
  }

  const id = String(b.id ?? "").toLowerCase();
  const otro = (await db.doc(`usuarios/${id}`).get()).data();
  if (!otro) throw malo("No encontré a esa persona.");
  const cuenta = await auth.getUserByEmail(id).catch(() => null);

  if (b.accion === "clave") {
    if (otro.rol !== "repartidor") throw malo("Los administradores cambian su clave con “¿Olvidaste tu contraseña?”.");
    if (String(b.clave ?? "").length < 6) throw malo("La clave debe tener al menos 6 caracteres.");
    if (!cuenta) throw malo("Esa persona no tiene cuenta.");
    await auth.updateUser(cuenta.uid, { password: String(b.clave) });
    await anotar(`Cambió la clave de ${otro.nombre}`);
    return { ok: true };
  }

  if (b.accion === "acceso") {
    const activo = !!b.activo;
    if (!activo && id === quien) throw malo("No puedes quitarte el acceso a ti mismo.");
    if (!activo && otro.rol === "admin") {
      const admins = await db.collection("usuarios").where("rol", "==", "admin").where("activo", "==", true).get();
      if (admins.size <= 1) throw malo("Tiene que quedar al menos un administrador con acceso.");
    }
    if (cuenta) await auth.updateUser(cuenta.uid, { disabled: !activo });
    await db.doc(`usuarios/${id}`).update({ activo });
    if (otro.rol === "admin") await publicarAdmins();
    await anotar(`${activo ? "Dio" : "Quitó el"} acceso a ${otro.nombre}`);
    return { ok: true };
  }

  if (b.accion === "editar") {
    const nombre = String(b.nombre ?? otro.nombre).trim();
    await db.doc(`usuarios/${id}`).update({ nombre });
    if (otro.rol === "admin") await publicarAdmins();
    await anotar(`Editó a ${nombre}`);
    return { ok: true };
  }

  throw malo("No entendí qué hacer.");
});

/* ------------------------------------------------------------------ */
/* respaldo diario                                                      */

const COLECCIONES = ["productos", "clientes", "pedidos", "compras", "ajustes", "gastos", "usuarios", "fijos", "rendiciones", "historial"];

export const respaldo = onSchedule({ schedule: "0 7 * * *", timeZone: "America/Santiago", region: REGION, secrets: [GMAIL_APP_PASSWORD] }, async () => {
  const datos = {};
  for (const col of COLECCIONES) {
    const snap = await db.collection(col).get();
    datos[col] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  const cfg = (await db.doc("config/general").get()).data() ?? {};
  const archivo = { app: "fresco", version: 6, fecha: new Date().toISOString(), datos: { ...datos, historico: cfg.historico ?? [], bodega: cfg.bodega, ultimoRespaldo: cfg.ultimoRespaldo } };

  const para = datos.usuarios.filter((u) => u.rol === "admin" && u.activo).map((u) => u.correo);
  if (!para.length) return;

  // un resumen en el cuerpo, para ver de un vistazo que el respaldo trae lo de ayer
  const total = (p) => p.lineas.reduce((s, l) => s + l.cantidad * l.precio, 0);
  const ayer = new Date(Date.now() - 86400000).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
  const deAyer = datos.pedidos.filter((p) => p.entregado && new Date(p.fecha).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" }) === ayer);
  const porCobrar = datos.pedidos.filter((p) => p.entregado).reduce((s, p) => s + Math.max(0, total(p) - p.pagado), 0);
  const hoy = new Date().toLocaleDateString("es-CL", { timeZone: "America/Santiago" });

  await correo().sendMail({
    from: `Fresco · respaldo <${GMAIL_USER.value()}>`,
    to: para.join(", "),
    subject: `Respaldo de Fresco · ${hoy}`,
    text: [
      `Respaldo automático de Fresco del ${hoy}.`,
      "",
      `Entregado ayer: ${deAyer.length} pedidos por ${pesos(deAyer.reduce((s, p) => s + total(p), 0))}`,
      `Por cobrar: ${pesos(porCobrar)}`,
      `En el archivo: ${datos.pedidos.length} pedidos, ${datos.compras.length} compras, ${datos.clientes.length} clientes.`,
      "",
      "Guarda este correo. Si algún día se pierde información, en Fresco ve a Panel › Respaldo › Restaurar desde archivo y elige el archivo adjunto.",
    ].join("\n"),
    attachments: [{ filename: `fresco-respaldo-${new Date().toISOString().slice(0, 10)}.json`, content: JSON.stringify(archivo), contentType: "application/json" }],
  });
  await db.doc("config/general").set({ ultimoRespaldoAuto: new Date().toISOString() }, { merge: true });
});
