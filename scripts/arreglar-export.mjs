// Después de "next build" (output: export): el navegador pide los archivos de
// precarga de cada pantalla con puntos en el nombre
// (/panel/ventas/__next.panel.ventas.__PAGE__.txt), pero Next los escribe en
// subcarpetas (/panel/ventas/__next.panel/ventas/__PAGE__.txt). Sin esto,
// cambiar de pantalla funciona igual pero más lento y con errores 404.
// Aquí se copia cada uno al nombre que el navegador busca.
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const RAIZ = "out";
let copiados = 0;

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : [p];
  });
}

function recorrer(dir) {
  for (const nombre of readdirSync(dir)) {
    const p = join(dir, nombre);
    if (!statSync(p).isDirectory()) continue;
    if (nombre.startsWith("__next.")) {
      for (const f of archivos(p)) {
        const plano = nombre + "." + relative(p, f).split(sep).join(".");
        const destino = join(dir, plano);
        if (!existsSync(destino)) {
          copyFileSync(f, destino);
          copiados++;
        }
      }
    } else recorrer(p);
  }
}

if (existsSync(RAIZ)) {
  recorrer(RAIZ);
  console.log(`archivos de precarga listos: ${copiados}`);
}
