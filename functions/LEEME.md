# Funciones de Firebase (sin usar por ahora)

Hoy lo del servidor (crear cuentas y el respaldo diario) corre en Vercel: `src/app/api/`.
Esta carpeta es la misma lógica para Cloud Functions, por si algún día el proyecto pasa al plan Blaze
y se quiere tener todo en Firebase. Para usarla: agregar `functions` y `hosting` a `firebase.json`
y volver a `output: "export"` en `next.config.ts`.
