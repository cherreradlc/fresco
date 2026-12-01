"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from "firebase/firestore";

/**
 * Firebase: cuentas reales (Authentication) y una base de datos compartida
 * (Firestore) que también guarda todo en el celular, así la app sigue
 * funcionando sin señal y sube lo anotado cuando vuelve.
 *
 * Si no están las variables NEXT_PUBLIC_FIREBASE_*, la app queda en modo
 * demostración (todo en este navegador, con datos de ejemplo). Así funciona
 * la demo pública del portafolio con el mismo código.
 *
 * Estas claves no son secretas: Firebase las entrega para ponerlas en la
 * página. Lo que protege los datos son las reglas (firestore.rules).
 */
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const hayNube = !!(config.apiKey && config.projectId);

let app: FirebaseApp | undefined;
let db: Firestore | undefined;
let auth: Auth | undefined;

/** las funciones del servidor viven en Santiago, igual que la base */
export const REGION_FUNCIONES = "southamerica-west1";

/** llama una función del servidor con la sesión de quien está conectado */
export async function llamarFuncion<T = unknown>(nombre: string, datos: unknown): Promise<T> {
  const fn = httpsCallable(getFunctions(nube().app, REGION_FUNCIONES), nombre);
  try {
    return (await fn(datos)).data as T;
  } catch (e) {
    // los errores del servidor ya vienen en palabras para la persona
    const m = (e as { message?: string; code?: string }).message ?? "";
    throw new Error(m && !/internal|unavailable/i.test((e as { code?: string }).code ?? "") ? m : "No se pudo guardar. Revisa la conexión.");
  }
}

export function nube() {
  if (!hayNube) throw new Error("Firebase no está configurado");
  if (!app) {
    app = getApps()[0] ?? initializeApp(config);
    db = initializeFirestore(app, {
      // guarda todo en el dispositivo: abre y anota sin señal
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
    auth = getAuth(app);
    auth.languageCode = "es";
  }
  return { app: app!, db: db!, auth: auth! };
}
