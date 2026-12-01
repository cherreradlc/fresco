import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import nodemailer from "nodemailer";

/**
 * Respaldo diario automático. Vercel llama a esta dirección todas las mañanas
 * (vercel.json → crons). Lee toda la base y la manda por correo a los
 * administradores como un archivo que se puede restaurar desde
 * Panel › Respaldo › "Restaurar desde archivo". Cada correo queda guardado en
 * su bandeja: es un historial de respaldos que no depende de Firebase.
 *
 * Variables (solo en Vercel, nunca en el código):
 *   FIREBASE_SERVICE_ACCOUNT  la llave de servicio de Firebase (JSON, o en base64)
 *   GMAIL_USER, GMAIL_APP_PASSWORD  la cuenta que envía
 *   CRON_SECRET  Vercel la manda sola en cada llamada programada
 */
export const maxDuration = 60;

const COLECCIONES = ["productos", "clientes", "pedidos", "compras", "ajustes", "gastos", "usuarios", "fijos", "rendiciones", "historial"] as const;

function base() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT ?? "";
    const json = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    initializeApp({ credential: cert(JSON.parse(json)) });
  }
  return getFirestore();
}

const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("No autorizado", { status: 401 });
  }

  const db = base();
  const datos: Record<string, unknown[]> = {};
  for (const col of COLECCIONES) {
    const snap = await db.collection(col).get();
    datos[col] = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  }
  const cfg = (await db.doc("config/general").get()).data() ?? {};
  const respaldo = { app: "fresco", version: 6, fecha: new Date().toISOString(), datos: { ...datos, historico: cfg.historico ?? [], bodega: cfg.bodega, ultimoRespaldo: cfg.ultimoRespaldo } };

  type U = { correo: string; rol: string; activo: boolean };
  const para = (datos.usuarios as U[]).filter((u) => u.rol === "admin" && u.activo && !u.correo.endsWith(".invalid")).map((u) => u.correo);
  if (!para.length) return Response.json({ ok: false, motivo: "sin administradores" });

  // un resumen en el cuerpo, para ver de un vistazo que el respaldo trae lo de ayer
  type P = { fecha: string; lineas: { cantidad: number; precio: number }[]; pagado: number; entregado: boolean };
  const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const pedidos = datos.pedidos as P[];
  const total = (p: P) => p.lineas.reduce((s, l) => s + l.cantidad * l.precio, 0);
  const deAyer = pedidos.filter((p) => p.fecha.slice(0, 10) === ayer);
  const porCobrar = pedidos.filter((p) => p.entregado).reduce((s, p) => s + Math.max(0, total(p) - p.pagado), 0);
  const hoy = new Date().toLocaleDateString("es-CL", { timeZone: "America/Santiago" });

  const correo = nodemailer.createTransport({ service: "gmail", auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  await correo.sendMail({
    from: `Fresco · respaldo <${process.env.GMAIL_USER}>`,
    to: para.join(", "),
    subject: `Respaldo de Fresco · ${hoy}`,
    text: [
      `Respaldo automático de Fresco del ${hoy}.`,
      "",
      `Ventas de ayer: ${deAyer.length} por ${pesos(deAyer.reduce((s, p) => s + total(p), 0))}`,
      `Por cobrar: ${pesos(porCobrar)}`,
      `En el archivo: ${pedidos.length} ventas, ${datos.compras.length} compras, ${datos.clientes.length} clientes.`,
      "",
      "Guarda este correo. Si algún día se pierde información, en Fresco ve a Panel › Respaldo › Restaurar desde archivo y elige el archivo adjunto.",
    ].join("\n"),
    attachments: [{ filename: `fresco-respaldo-${new Date().toISOString().slice(0, 10)}.json`, content: JSON.stringify(respaldo), contentType: "application/json" }],
  });

  await db.doc("config/general").set({ ultimoRespaldoAuto: new Date().toISOString() }, { merge: true });
  return Response.json({ ok: true, para: para.length, ventas: pedidos.length });
}
