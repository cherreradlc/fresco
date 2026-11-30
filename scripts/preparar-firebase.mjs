// Deja lista la base nueva: crea a los primeros administradores (sin ellos
// nadie podría entrar) y los productos de partida. Se corre una sola vez.
//
//   node scripts/preparar-firebase.mjs <llave-de-servicio.json> "Nombre <correo>" ["Nombre <correo>" ...]
//
// Los precios se pueden cambiar después en Panel › Inventario y precios.
import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const [llave, ...personas] = process.argv.slice(2);
if (!llave || !personas.length) {
  console.error('Uso: node scripts/preparar-firebase.mjs llave.json "Nombre <correo>" ...');
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(readFileSync(llave, "utf8"))) });
const db = getFirestore();

for (const p of personas) {
  const m = p.match(/^(.+?)\s*<([^>]+)>$/);
  if (!m) throw new Error(`No entiendo "${p}": usa "Nombre <correo>"`);
  const correo = m[2].trim().toLowerCase();
  await db.doc(`usuarios/${correo}`).set({ id: correo, nombre: m[1].trim(), correo, rol: "admin", activo: true });
  console.log("Administrador:", m[1].trim(), correo);
}

const hay = await db.collection("productos").limit(1).get();
if (hay.empty) {
  const productos = [
    { id: "palta", nombre: "Palta Hass", unidad: "kg", precioDetalle: 3500, precioMayor: 2800, minMayor: 10, alerta: 20, disponible: true, emoji: "🥑" },
    { id: "huevo", nombre: "Huevos de campo", unidad: "bandeja", precioDetalle: 6500, precioMayor: 5400, minMayor: 5, alerta: 15, disponible: true, emoji: "🥚" },
    { id: "queso", nombre: "Queso de cabra", unidad: "unidad", precioDetalle: 7000, precioMayor: 6000, minMayor: 3, alerta: 3, disponible: true, emoji: "🧀" },
  ];
  for (const pr of productos) await db.doc(`productos/${pr.id}`).set(pr);
  console.log("Productos de partida creados (revisa los precios en el panel).");
}
console.log("Listo.");
