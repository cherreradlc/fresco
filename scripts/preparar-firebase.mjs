// Deja lista la base nueva: crea a los primeros administradores (sin ellos
// nadie podría entrar), con su cuenta, y los productos de partida. Se corre
// una sola vez.
//
//   node scripts/preparar-firebase.mjs <llave-de-servicio.json> "Nombre <correo>" ["Nombre <correo>" ...]
//
// Imprime un link por administrador para que cree su contraseña (se puede
// mandar por WhatsApp o correo). Los precios se cambian después en
// Panel › Inventario y precios; al repartidor lo agregan ellos en Usuarios.
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const [llave, ...personas] = process.argv.slice(2);
if (!llave || !personas.length) {
  console.error('Uso: node scripts/preparar-firebase.mjs llave.json "Nombre <correo>" ...');
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(readFileSync(llave, "utf8"))) });
const db = getFirestore();
const auth = getAuth();

for (const p of personas) {
  const m = p.match(/^(.+?)\s*<([^>]+)>$/);
  if (!m) throw new Error(`No entiendo "${p}": usa "Nombre <correo>"`);
  const nombre = m[1].trim();
  const correo = m[2].trim().toLowerCase();
  try {
    await auth.createUser({ email: correo, emailVerified: true, displayName: nombre });
  } catch (e) {
    if (e.code !== "auth/email-already-exists") throw e;
  }
  await db.doc(`usuarios/${correo}`).set({ id: correo, nombre, correo, rol: "admin", activo: true });
  const link = await auth.generatePasswordResetLink(correo, process.env.APP_URL ? { url: process.env.APP_URL + "/ingresar" } : undefined);
  console.log(`\nAdministrador: ${nombre} <${correo}>\n  Link para crear su contraseña:\n  ${link}`);
}

// la pantalla de ingreso muestra los nombres de los administradores para elegir
const admins = await db.collection("usuarios").where("rol", "==", "admin").where("activo", "==", true).get();
await db.doc("publico/ingreso").set({ admins: admins.docs.map((d) => ({ nombre: d.data().nombre, correo: d.id })) });

const hay = await db.collection("productos").limit(1).get();
if (hay.empty) {
  const productos = [
    { id: "palta", nombre: "Palta Hass", unidad: "kg", precioDetalle: 3500, precioMayor: 2800, minMayor: 10, alerta: 20, disponible: true, emoji: "🥑" },
    { id: "huevo", nombre: "Huevos de campo", unidad: "bandeja", precioDetalle: 6500, precioMayor: 5400, minMayor: 5, alerta: 15, disponible: true, emoji: "🥚" },
    { id: "queso", nombre: "Queso de cabra", unidad: "unidad", precioDetalle: 7000, precioMayor: 6000, minMayor: 3, alerta: 3, disponible: true, emoji: "🧀" },
  ];
  for (const pr of productos) await db.doc(`productos/${pr.id}`).set(pr);
  console.log("\nProductos de partida creados (revisen los precios en el panel).");
}
console.log("\nListo.");
