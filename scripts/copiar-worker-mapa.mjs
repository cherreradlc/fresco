// El mapa (MapLibre) dibuja en un "worker" aparte que el navegador baja como
// archivo suelto. Se copia a public/ en cada build para que siempre sea la
// misma versión que la librería instalada.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/maplibre", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre/maplibre-gl-worker.mjs");
console.log("worker del mapa copiado");
