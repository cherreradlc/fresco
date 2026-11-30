"use client";

import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, doc, limit, onSnapshot, orderBy, query, writeBatch } from "firebase/firestore";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { datosDeEjemplo } from "./ejemplo";
import { calcularInventario, type Inventario } from "./inventario";
import { hayNube, nube } from "./nube";
import type { Ajuste, Bodega, Cliente, Rendicion, Compra, Datos, Gasto, MetodoPago, Pedido, PedidoFijo, Producto, Usuario } from "./tipos";
import { diaClave, numeroVenta, precioPara, totalPedido } from "./tipos";

/**
 * Todas las pantallas hablan solo con este contexto. Debajo hay dos formas de
 * guardar:
 *
 * - En línea (Firebase): cuentas reales y una base compartida. Firestore
 *   guarda una copia en el dispositivo, así se puede anotar sin señal y se
 *   sube sola al volver.
 * - Demostración (sin Firebase configurado): todo en este navegador, con
 *   datos de ejemplo. Es la demo pública del portafolio.
 *
 * Cada acción arma el estado nuevo completo; después se compara con el
 * anterior y solo se escriben los documentos que cambiaron. Así las acciones
 * no saben cuál de las dos formas se está usando.
 *
 * Cada cambio queda en el historial con quién lo hizo, y una vez al día se
 * guarda una copia completa en el dispositivo (las últimas 7).
 */

const CLAVE = "fresco:datos:v9";
const CLAVE_COPIAS = "fresco:copias:v9";
const CLAVE_SESION = "fresco-sesion";

/** las colecciones de la base, en el mismo orden que los campos de Datos */
const COLECCIONES = ["productos", "clientes", "pedidos", "compras", "ajustes", "gastos", "usuarios", "fijos", "rendiciones", "historial"] as const;
type Coleccion = (typeof COLECCIONES)[number];

export type Copia = { fecha: string; datos: Datos };
export type Sync = { enLinea: boolean; pendiente: boolean; error: string };

type Nuevo<T extends { id: string }> = Omit<T, "id"> & { id?: string };

type Acciones = {
  /** los productos ya traen el stock y el costo calculados */
  datos: Datos;
  inv: Inventario;
  listo: boolean;
  usuario: Usuario | null;
  /** en línea: el correo con que se entró, aunque no tenga acceso todavía */
  cuenta: string | null;
  enNube: boolean;
  sync: Sync;
  entrar: (usuarioId: string) => void;
  salir: () => void;

  guardarPedido: (p: Omit<Pedido, "id" | "creado">) => Pedido;
  editarPedido: (id: string, cambios: Partial<Pedido>) => void;
  borrarPedido: (id: string) => void;
  marcarEntregado: (id: string, entregado: boolean) => void;
  /**
   * Entrega de una vez todos los pedidos de una parada y anota lo cobrado
   * (repartido de lo más antiguo a lo más nuevo). Un solo cambio en el historial.
   */
  entregar: (ids: string[], monto: number, metodo: MetodoPago) => void;
  registrarPago: (pedidoId: string, monto: number, metodo?: MetodoPago) => void;
  /** reparte un pago entre las deudas del cliente, de la más antigua a la más nueva */
  pagarCliente: (clienteId: string, monto: number, metodo?: MetodoPago) => void;

  guardarCliente: (c: Nuevo<Cliente>) => Cliente;
  borrarCliente: (id: string) => void;
  guardarProducto: (p: Nuevo<Omit<Producto, "stock" | "costo">>) => void;
  actualizarProducto: (id: string, cambios: Partial<Producto>) => void;
  borrarProducto: (id: string) => void;

  guardarCompra: (c: Nuevo<Compra>) => void;
  borrarCompra: (id: string) => void;
  guardarAjuste: (a: Nuevo<Ajuste>) => void;
  borrarAjuste: (id: string) => void;
  guardarGasto: (g: Nuevo<Gasto>) => void;
  borrarGasto: (id: string) => void;
  guardarUsuario: (u: Nuevo<Usuario>) => void;
  guardarFijo: (f: Nuevo<PedidoFijo>) => void;
  /** guarda dónde queda un cliente (el repartidor también puede, solo esto) */
  ubicarCliente: (id: string, lat: number, lng: number) => void;
  guardarBodega: (b: Bodega) => void;
  /** el repartidor entrega el efectivo del día */
  rendirCaja: (monto: number) => void;
  /** un administrador confirma que lo recibió */
  recibirRendicion: (id: string) => void;
  /** vuelve a dejar unos documentos como estaban (para "Deshacer") */
  reponer: (col: "pedidos" | "clientes" | "compras" | "gastos" | "ajustes" | "fijos", docs: { id: string }[], texto: string) => void;
  borrarFijo: (id: string) => void;

  copias: () => Copia[];
  restaurar: (d: Datos, motivo: string) => void;
  marcarRespaldo: () => void;
  reiniciar: () => void;
};

const Ctx = createContext<Acciones | null>(null);

const nuevoId = (p: string) => p + Math.random().toString(36).slice(2, 9);
const ahora = () => new Date().toISOString();
const VACIO: Datos = { productos: [], clientes: [], pedidos: [], compras: [], ajustes: [], gastos: [], usuarios: [], fijos: [], rendiciones: [], historial: [], historico: [] };

function leerCopias(): Copia[] {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_COPIAS) ?? "[]") as Copia[];
  } catch {
    return [];
  }
}

/** una copia por día, las 7 más nuevas */
function guardarCopiaDiaria(d: Datos) {
  try {
    const copias = leerCopias();
    const hoy = new Date().toDateString();
    if (copias[0] && new Date(copias[0].fecha).toDateString() === hoy) return;
    localStorage.setItem(CLAVE_COPIAS, JSON.stringify([{ fecha: ahora(), datos: d }, ...copias].slice(0, 7)));
  } catch {}
}

/** lo que se guarda de cada documento (el stock y el costo se calculan, no se guardan) */
function paraGuardar(col: Coleccion, x: { id: string }) {
  if (col !== "productos") return x;
  const { stock: _s, costo: _c, ...resto } = x as Producto;
  void _s;
  void _c;
  return resto;
}

/** el orden en que llegan de la base */
const ORDEN: Partial<Record<Coleccion, (a: never, b: never) => number>> = {
  pedidos: (a: Pedido, b: Pedido) => b.fecha.localeCompare(a.fecha),
  compras: (a: Compra, b: Compra) => b.fecha.localeCompare(a.fecha),
  gastos: (a: Gasto, b: Gasto) => b.fecha.localeCompare(a.fecha),
  ajustes: (a: Ajuste, b: Ajuste) => b.fecha.localeCompare(a.fecha),
  historial: (a: { fecha: string }, b: { fecha: string }) => b.fecha.localeCompare(a.fecha),
  clientes: (a: Cliente, b: Cliente) => a.nombre.localeCompare(b.nombre),
};

export function DatosProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<Datos>(VACIO);
  const baseRef = useRef<Datos>(VACIO);
  const [listo, setListo] = useState(false);
  const [sesion, setSesion] = useState<string | null>(null);
  const [cuenta, setCuenta] = useState<string | null>(null);
  const [sync, setSync] = useState<Sync>({ enLinea: true, pendiente: false, error: "" });
  // para firmar cada cambio sin rehacer todas las acciones cuando cambia la sesión
  const quien = useRef<string>("");

  /** reemplaza el estado (y la referencia que leen las acciones) */
  const poner = useCallback((n: Datos) => {
    baseRef.current = n;
    setBase(n);
  }, []);

  /* ---------------- cargar ---------------- */

  // demostración: lo guardado en este navegador
  useEffect(() => {
    if (hayNube) return;
    const t = setTimeout(() => {
      let d: Datos;
      try {
        const raw = localStorage.getItem(CLAVE);
        d = raw ? { ...VACIO, ...(JSON.parse(raw) as Datos) } : datosDeEjemplo();
      } catch {
        d = datosDeEjemplo();
      }
      poner(d);
      guardarCopiaDiaria(d);
      try {
        setSesion(localStorage.getItem(CLAVE_SESION));
      } catch {}
      setListo(true);
    }, 0);
    return () => clearTimeout(t);
  }, [poner]);

  useEffect(() => {
    if (hayNube || !listo) return;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(base));
    } catch {
      // sin almacenamiento: sigue funcionando mientras la pestaña esté abierta
    }
  }, [base, listo]);

  // en línea: primero la cuenta, después cada colección en vivo
  useEffect(() => {
    if (!hayNube) return;
    const { auth } = nube();
    return onAuthStateChanged(auth, (u) => {
      // solo cuentan los correos verificados: nadie puede hacerse pasar por otro
      setCuenta(u?.email && u.emailVerified ? u.email.toLowerCase() : null);
      if (!u?.emailVerified) {
        poner(VACIO);
        setListo(true);
      } else setListo(false); // hasta que lleguen sus datos se ve la bienvenida
    });
  }, [poner]);

  useEffect(() => {
    if (!hayNube || !cuenta) return;
    const { db } = nube();
    const cargadas = new Set<string>();
    const pendientes = new Set<string>();
    const TOTAL = COLECCIONES.length; // el historial cuenta aunque no se pueda leer (repartidor)
    const marcar = (col: string) => {
      cargadas.add(col);
      if (cargadas.size >= TOTAL) {
        setListo(true);
        guardarCopiaDiaria(baseRef.current);
      }
    };
    const subs = COLECCIONES.map((col) =>
      onSnapshot(
        // del historial basta con lo más reciente
        col === "historial" ? query(collection(db, col), orderBy("fecha", "desc"), limit(400)) : collection(db, col),
        { includeMetadataChanges: true },
        (snap) => {
          const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id })) as never[];
          const orden = ORDEN[col];
          if (orden) docs.sort(orden);
          poner({ ...baseRef.current, [col]: docs });
          if (snap.metadata.hasPendingWrites) pendientes.add(col);
          else pendientes.delete(col);
          setSync((s) => ({ ...s, pendiente: pendientes.size > 0 }));
          marcar(col);
        },
        () => marcar(col), // sin permiso (el repartidor no lee el historial): se sigue igual
      ),
    );
    const cfg = onSnapshot(doc(db, "config", "general"), (s) => {
      const c = s.data() ?? {};
      poner({ ...baseRef.current, ultimoRespaldo: c.ultimoRespaldo, ultimoRespaldoAuto: c.ultimoRespaldoAuto, historico: c.historico ?? [], bodega: c.bodega });
    }, () => {});
    return () => {
      subs.forEach((u) => u());
      cfg();
    };
  }, [cuenta, poner]);

  // con o sin señal
  useEffect(() => {
    const ver = () => setSync((s) => ({ ...s, enLinea: navigator.onLine }));
    ver();
    window.addEventListener("online", ver);
    window.addEventListener("offline", ver);
    return () => {
      window.removeEventListener("online", ver);
      window.removeEventListener("offline", ver);
    };
  }, []);

  const usuario = useMemo(() => {
    const id = hayNube ? cuenta : sesion;
    return base.usuarios.find((u) => u.id === id && u.activo) ?? null;
  }, [base.usuarios, sesion, cuenta]);
  useEffect(() => {
    quien.current = usuario?.id ?? "";
  }, [usuario]);

  /* ---------------- guardar ---------------- */

  /** escribe en la base solo lo que cambió entre dos estados */
  const escribir = useCallback((antes: Datos, despues: Datos) => {
    if (!hayNube) return;
    const { db } = nube();
    const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [];
    for (const col of COLECCIONES) {
      const previos = new Map((antes[col] as { id: string }[]).map((x) => [x.id, x]));
      const siguen = new Set<string>();
      for (const x of despues[col] as { id: string }[]) {
        siguen.add(x.id);
        if (previos.get(x.id) !== x) ops.push((b) => b.set(doc(db, col, x.id), paraGuardar(col, x)));
      }
      // el historial solo crece: nunca se borra desde la app
      if (col !== "historial") for (const id of previos.keys()) if (!siguen.has(id)) ops.push((b) => b.delete(doc(db, col, id)));
    }
    if (antes.ultimoRespaldo !== despues.ultimoRespaldo || antes.historico !== despues.historico || antes.bodega !== despues.bodega) {
      const cfg: Record<string, unknown> = {};
      if (antes.ultimoRespaldo !== despues.ultimoRespaldo) cfg.ultimoRespaldo = despues.ultimoRespaldo ?? null;
      if (antes.historico !== despues.historico) cfg.historico = despues.historico;
      if (antes.bodega !== despues.bodega) cfg.bodega = despues.bodega ?? null;
      ops.push((b) => b.set(doc(db, "config", "general"), cfg, { merge: true }));
    }
    // una tanda tiene como máximo 500 escrituras
    for (let i = 0; i < ops.length; i += 450) {
      const b = writeBatch(db);
      ops.slice(i, i + 450).forEach((op) => op(b));
      // sin señal la promesa espera; el cambio ya quedó guardado en el dispositivo
      b.commit().catch((e: { code?: string }) =>
        setSync((s) => ({ ...s, error: e.code === "permission-denied" ? "No tienes permiso para ese cambio: no se guardó." : "No se pudo guardar el último cambio. Revisa la conexión." })),
      );
    }
  }, []);

  /** aplica un cambio, lo anota en el historial y lo guarda */
  const cambiar = useCallback(
    (fn: (d: Datos) => Datos, texto: string | ((d: Datos) => string) | null) => {
      const antes = baseRef.current;
      const n = fn(antes);
      const t = texto === null ? null : typeof texto === "string" ? texto : texto(antes);
      const despues = t ? { ...n, historial: [{ id: nuevoId("r"), fecha: ahora(), usuarioId: quien.current, texto: t }, ...n.historial].slice(0, hayNube ? undefined : 500) } : n;
      poner(despues);
      escribir(antes, despues);
    },
    [poner, escribir],
  );

  const entrar = useCallback((id: string) => {
    try {
      localStorage.setItem(CLAVE_SESION, id);
    } catch {}
    setSesion(id);
  }, []);
  const salir = useCallback(() => {
    if (hayNube) {
      signOut(nube().auth);
      return;
    }
    try {
      localStorage.removeItem(CLAVE_SESION);
    } catch {}
    setSesion(null);
  }, []);

  const nombreCliente = (d: Datos, id: string) => d.clientes.find((c) => c.id === id)?.nombre ?? "cliente";
  const nombreProducto = (d: Datos, id: string) => d.productos.find((c) => c.id === id)?.nombre ?? "producto";
  const num = (d: Datos, id: string) => numeroVenta(d.pedidos.find((p) => p.id === id) ?? { id });
  const plata = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

  /* ---------------- ventas ---------------- */

  const guardarPedido = useCallback(
    (p: Omit<Pedido, "id" | "creado">) => {
      const nuevo: Pedido = { ...p, id: nuevoId("p"), creado: ahora(), creadoPor: quien.current };
      if (nuevo.pagado > 0 && !nuevo.cobros) nuevo.cobros = [{ fecha: ahora(), monto: nuevo.pagado, metodo: p.metodo ?? "efectivo", usuarioId: quien.current }];
      cambiar((d) => ({ ...d, pedidos: [nuevo, ...d.pedidos] }), (d) => `Anotó un pedido de ${nombreCliente(d, p.clienteId)} por ${plata(totalPedido(nuevo))}`);
      return nuevo;
    },
    [cambiar],
  );

  const editarPedido = useCallback(
    (id: string, cambios: Partial<Pedido>) =>
      cambiar((d) => ({ ...d, pedidos: d.pedidos.map((p) => (p.id === id ? { ...p, ...cambios } : p)) }), (d) => `Corrigió el pedido ${num(d, id)} de ${nombreCliente(d, d.pedidos.find((p) => p.id === id)?.clienteId ?? "")}`),
    [cambiar],
  );

  const borrarPedido = useCallback(
    (id: string) =>
      cambiar(
        (d) => {
          const p = d.pedidos.find((x) => x.id === id);
          // si venía de un pedido fijo, ese día queda saltado para que no se vuelva a crear
          const fijos = p?.fijoId
            ? d.fijos.map((f) => (f.id === p.fijoId ? { ...f, saltar: [...(f.saltar ?? []), diaClave(new Date(p.fecha))].slice(-30) } : f))
            : d.fijos;
          return { ...d, pedidos: d.pedidos.filter((x) => x.id !== id), fijos };
        },
        (d) => {
          const p = d.pedidos.find((x) => x.id === id);
          return `Borró el pedido ${num(d, id)}${p ? ` de ${nombreCliente(d, p.clienteId)} por ${plata(totalPedido(p))}` : ""}`;
        },
      ),
    [cambiar],
  );

  const marcarEntregado = useCallback(
    (id: string, entregado: boolean) =>
      cambiar((d) => ({ ...d, pedidos: d.pedidos.map((p) => (p.id === id ? { ...p, entregado } : p)) }), (d) => `${entregado ? "Entregó" : "Desmarcó como entregado"} el pedido ${num(d, id)} de ${nombreCliente(d, d.pedidos.find((p) => p.id === id)?.clienteId ?? "")}`),
    [cambiar],
  );

  const entregar = useCallback(
    (ids: string[], monto: number, metodo: MetodoPago) =>
      cambiar(
        (d) => {
          let resta = monto;
          const orden = d.pedidos.filter((p) => ids.includes(p.id)).sort((a, b) => a.fecha.localeCompare(b.fecha));
          const abonos = new Map<string, number>();
          for (const p of orden) {
            const abono = Math.max(0, Math.min(totalPedido(p) - p.pagado, resta));
            if (abono > 0) abonos.set(p.id, abono);
            resta -= abono;
          }
          return {
            ...d,
            pedidos: d.pedidos.map((p) => {
              if (!ids.includes(p.id)) return p;
              const a = abonos.get(p.id) ?? 0;
              return a > 0
                ? { ...p, entregado: true, pagado: p.pagado + a, metodo, cobros: [...(p.cobros ?? []), { fecha: ahora(), monto: a, metodo, usuarioId: quien.current }] }
                : { ...p, entregado: true };
            }),
          };
        },
        (d) => {
          const p = d.pedidos.find((x) => ids.includes(x.id));
          return `Entregó a ${nombreCliente(d, p?.clienteId ?? "")}${monto > 0 ? ` y cobró ${plata(monto)} (${metodo})` : " (quedó debiendo)"}`;
        },
      ),
    [cambiar],
  );

  const registrarPago = useCallback(
    (pedidoId: string, monto: number, metodo: MetodoPago = "efectivo") =>
      cambiar(
        (d) => ({
          ...d,
          pedidos: d.pedidos.map((p) => {
            if (p.id !== pedidoId) return p;
            const abono = Math.min(totalPedido(p) - p.pagado, monto);
            return { ...p, pagado: p.pagado + abono, metodo, cobros: [...(p.cobros ?? []), { fecha: ahora(), monto: abono, metodo, usuarioId: quien.current }] };
          }),
        }),
        `Cobró ${plata(monto)} (${metodo}) del pedido ${num(baseRef.current, pedidoId)}`,
      ),
    [cambiar],
  );

  const pagarCliente = useCallback(
    (clienteId: string, monto: number, metodo: MetodoPago = "transferencia") =>
      cambiar((d) => {
        let resta = monto;
        const orden = [...d.pedidos].filter((p) => p.clienteId === clienteId).sort((a, b) => a.fecha.localeCompare(b.fecha));
        const pagos = new Map<string, number>();
        for (const p of orden) {
          if (resta <= 0) break;
          const debe = totalPedido(p) - p.pagado;
          if (debe <= 0) continue;
          const abono = Math.min(debe, resta);
          pagos.set(p.id, abono);
          resta -= abono;
        }
        return {
          ...d,
          pedidos: d.pedidos.map((p) =>
            pagos.has(p.id)
              ? { ...p, pagado: p.pagado + pagos.get(p.id)!, cobros: [...(p.cobros ?? []), { fecha: ahora(), monto: pagos.get(p.id)!, metodo, usuarioId: quien.current }] }
              : p,
          ),
        };
      }, (d) => `Registró un pago de ${plata(monto)} (${metodo}) de ${nombreCliente(d, clienteId)}`),
    [cambiar],
  );

  /* ---------------- maestros ---------------- */

  const guardarCliente = useCallback(
    (c: Nuevo<Cliente>) => {
      const cliente: Cliente = { ...c, id: c.id ?? nuevoId("c") };
      cambiar(
        (d) => ({ ...d, clientes: c.id ? d.clientes.map((x) => (x.id === c.id ? cliente : x)) : [...d.clientes, cliente] }),
        `${c.id ? "Editó" : "Agregó"} el cliente ${cliente.nombre}`,
      );
      return cliente;
    },
    [cambiar],
  );

  const borrarCliente = useCallback(
    (id: string) => cambiar((d) => ({ ...d, clientes: d.clientes.filter((c) => c.id !== id), fijos: d.fijos.filter((f) => f.clienteId !== id) }), (d) => `Borró el cliente ${nombreCliente(d, id)}`),
    [cambiar],
  );

  const guardarProducto = useCallback(
    (p: Nuevo<Omit<Producto, "stock" | "costo">>) => {
      const id = p.id ?? nuevoId("pr");
      cambiar((d) => {
        const previo = d.productos.find((x) => x.id === id);
        const prod: Producto = { stock: 0, costo: 0, ...previo, ...p, id };
        return { ...d, productos: previo ? d.productos.map((x) => (x.id === id ? prod : x)) : [...d.productos, prod] };
      }, `${p.id ? "Editó" : "Agregó"} el producto ${p.nombre}`);
    },
    [cambiar],
  );

  const actualizarProducto = useCallback(
    (id: string, cambios: Partial<Producto>) =>
      cambiar((d) => ({ ...d, productos: d.productos.map((p) => (p.id === id ? { ...p, ...cambios } : p)) }), (d) => `Cambió ${Object.keys(cambios).join(", ")} de ${nombreProducto(d, id)}`),
    [cambiar],
  );

  const borrarProducto = useCallback(
    (id: string) => cambiar((d) => ({ ...d, productos: d.productos.filter((p) => p.id !== id) }), (d) => `Borró el producto ${nombreProducto(d, id)}`),
    [cambiar],
  );

  /* ---------------- compras, ajustes, gastos ---------------- */

  const guardarCompra = useCallback(
    (c: Nuevo<Compra>) => {
      const compra: Compra = { ...c, id: c.id ?? nuevoId("k"), creadoPor: c.creadoPor ?? quien.current };
      cambiar(
        (d) => ({ ...d, compras: c.id ? d.compras.map((x) => (x.id === c.id ? compra : x)) : [compra, ...d.compras] }),
        (d) => `${c.id ? "Corrigió" : "Anotó"} una compra: ${compra.cantidad} de ${nombreProducto(d, compra.productoId)} a ${plata(compra.costoUnitario)} c/u (${compra.proveedor})`,
      );
    },
    [cambiar],
  );
  const borrarCompra = useCallback(
    (id: string) =>
      cambiar((d) => ({ ...d, compras: d.compras.filter((x) => x.id !== id) }), (d) => {
        const c = d.compras.find((x) => x.id === id);
        return c ? `Borró la compra de ${c.cantidad} de ${nombreProducto(d, c.productoId)} a ${plata(c.costoUnitario)} (${c.proveedor})` : "Borró una compra";
      }),
    [cambiar],
  );

  const guardarAjuste = useCallback(
    (a: Nuevo<Ajuste>) => {
      const ajuste: Ajuste = { ...a, id: a.id ?? nuevoId("a"), creadoPor: a.creadoPor ?? quien.current };
      cambiar(
        (d) => ({ ...d, ajustes: a.id ? d.ajustes.map((x) => (x.id === a.id ? ajuste : x)) : [ajuste, ...d.ajustes] }),
        (d) => `Ajustó el stock de ${nombreProducto(d, a.productoId)}: ${a.cantidad > 0 ? "+" : ""}${a.cantidad} (${a.motivo})`,
      );
    },
    [cambiar],
  );
  const borrarAjuste = useCallback((id: string) => cambiar((d) => ({ ...d, ajustes: d.ajustes.filter((x) => x.id !== id) }), "Borró un ajuste de stock"), [cambiar]);

  const guardarGasto = useCallback(
    (g: Nuevo<Gasto>) => {
      const gasto: Gasto = { ...g, id: g.id ?? nuevoId("g"), creadoPor: g.creadoPor ?? quien.current };
      cambiar(
        (d) => ({ ...d, gastos: g.id ? d.gastos.map((x) => (x.id === g.id ? gasto : x)) : [gasto, ...d.gastos] }),
        `${g.id ? "Corrigió" : "Anotó"} un gasto: ${gasto.categoria} ${plata(gasto.monto)}`,
      );
    },
    [cambiar],
  );
  const borrarGasto = useCallback((id: string) => cambiar((d) => ({ ...d, gastos: d.gastos.filter((x) => x.id !== id) }), "Borró un gasto"), [cambiar]);

  const guardarUsuario = useCallback(
    (u: Nuevo<Usuario>) => {
      // en línea, la cuenta se reconoce por el correo: es el nombre del documento
      const usuario: Usuario = { ...u, id: u.id ?? (hayNube ? u.correo.toLowerCase() : nuevoId("u")) };
      cambiar(
        (d) => ({ ...d, usuarios: u.id ? d.usuarios.map((x) => (x.id === u.id ? usuario : x)) : [...d.usuarios, usuario] }),
        `${u.id ? "Editó" : "Agregó"} a ${usuario.nombre}${!usuario.activo ? " (sin acceso)" : ""}`,
      );
    },
    [cambiar],
  );

  const guardarFijo = useCallback(
    (f: Nuevo<PedidoFijo>) => {
      const fijo: PedidoFijo = { ...f, id: f.id ?? nuevoId("f") };
      cambiar(
        (d) => ({ ...d, fijos: f.id ? d.fijos.map((x) => (x.id === f.id ? fijo : x)) : [...d.fijos, fijo] }),
        (d) => `${f.id ? "Cambió" : "Creó"} el pedido fijo de ${nombreCliente(d, fijo.clienteId)}`,
      );
    },
    [cambiar],
  );
  const borrarFijo = useCallback(
    (id: string) => cambiar((d) => ({ ...d, fijos: d.fijos.filter((f) => f.id !== id) }), (d) => `Borró el pedido fijo de ${nombreCliente(d, d.fijos.find((f) => f.id === id)?.clienteId ?? "")}`),
    [cambiar],
  );

  const ubicarCliente = useCallback(
    (id: string, lat: number, lng: number) =>
      cambiar((d) => ({ ...d, clientes: d.clientes.map((c) => (c.id === id ? { ...c, lat, lng } : c)) }), null),
    [cambiar],
  );
  const rendirCaja = useCallback(
    (monto: number) => {
      const r: Rendicion = { id: nuevoId("e"), usuarioId: quien.current, fecha: ahora(), monto };
      cambiar((d) => ({ ...d, rendiciones: [r, ...d.rendiciones] }), `Entregó la caja: ${plata(monto)} en efectivo`);
    },
    [cambiar],
  );
  const recibirRendicion = useCallback(
    (id: string) =>
      cambiar(
        (d) => ({ ...d, rendiciones: d.rendiciones.map((r) => (r.id === id ? { ...r, recibida: ahora(), recibidaPor: quien.current } : r)) }),
        (d) => {
          const r = d.rendiciones.find((x) => x.id === id);
          return `Recibió la caja de ${d.usuarios.find((u) => u.id === r?.usuarioId)?.nombre ?? "un repartidor"}: ${plata(r?.monto ?? 0)}`;
        },
      ),
    [cambiar],
  );
  const reponer = useCallback(
    (col: "pedidos" | "clientes" | "compras" | "gastos" | "ajustes" | "fijos", docs: { id: string }[], texto: string) =>
      cambiar((d) => {
        const lista = d[col] as { id: string }[];
        const ids = new Set(docs.map((x) => x.id));
        // los que existen se reemplazan; los borrados vuelven al principio
        const resto = lista.map((x) => (ids.has(x.id) ? docs.find((y) => y.id === x.id)! : x));
        const nuevos = docs.filter((x) => !lista.some((y) => y.id === x.id));
        return { ...d, [col]: [...nuevos, ...resto] } as Datos;
      }, texto),
    [cambiar],
  );

  const guardarBodega = useCallback(
    (b: Bodega) => cambiar((d) => ({ ...d, bodega: b }), `Cambió el punto de partida de la ruta: ${b.direccion}`),
    [cambiar],
  );

  /* ---------------- pedidos fijos: se crean solos para hoy y mañana ---------------- */

  useEffect(() => {
    if (!listo || !usuario) return;
    const d = baseRef.current;
    const nuevos: Pedido[] = [];
    for (const offset of [0, 1]) {
      const dia = new Date();
      dia.setDate(dia.getDate() + offset);
      const clave = diaClave(dia);
      for (const f of d.fijos) {
        if (!f.activo || !f.dias.includes(dia.getDay()) || f.saltar?.includes(clave)) continue;
        // el mismo nombre en todos los dispositivos: si dos lo crean a la vez, queda uno solo
        const id = `fijo-${f.id}-${clave}`;
        if (d.pedidos.some((p) => p.id === id)) continue;
        const cliente = d.clientes.find((c) => c.id === f.clienteId);
        if (!cliente) continue;
        const fecha = new Date(dia);
        fecha.setHours(10, 0, 0, 0);
        nuevos.push({
          id,
          clienteId: f.clienteId,
          fecha: fecha.toISOString(),
          lineas: f.lineas
            .map((l) => {
              const pr = d.productos.find((x) => x.id === l.productoId);
              return pr && { productoId: l.productoId, cantidad: l.cantidad, precio: precioPara(pr, cliente, l.cantidad) };
            })
            .filter((l): l is NonNullable<typeof l> => !!l),
          pagado: 0,
          entregado: false,
          cobros: [],
          repartidorId: d.usuarios.find((u) => u.rol === "repartidor" && u.activo)?.id,
          nota: f.nota,
          fijoId: f.id,
          creado: `${clave}T06:00:00.000Z`,
          creadoPor: "fijo",
        });
      }
    }
    if (nuevos.length) cambiar((x) => ({ ...x, pedidos: [...nuevos, ...x.pedidos] }), null);
  }, [listo, usuario, base.fijos, base.pedidos.length, cambiar]);

  /* ---------------- respaldo ---------------- */

  const copias = useCallback(() => leerCopias(), []);
  const restaurar = useCallback((d: Datos, motivo: string) => cambiar((cur) => ({ ...VACIO, ...d, historial: cur.historial }), `Restauró ${motivo}`), [cambiar]);
  const marcarRespaldo = useCallback(() => cambiar((d) => ({ ...d, ultimoRespaldo: ahora() }), null), [cambiar]);
  const reiniciar = useCallback(() => poner(datosDeEjemplo()), [poner]);

  // el stock y el costo se calculan desde los lotes
  const inv = useMemo(() => calcularInventario(base), [base]);
  const datos = useMemo(() => ({ ...base, productos: inv.productos }), [base, inv]);

  const valor = useMemo(
    () => ({
      datos, inv, listo, usuario, cuenta, enNube: hayNube, sync, entrar, salir,
      guardarPedido, editarPedido, borrarPedido, marcarEntregado, entregar, registrarPago, pagarCliente,
      guardarCliente, borrarCliente, guardarProducto, actualizarProducto, borrarProducto,
      guardarCompra, borrarCompra, guardarAjuste, borrarAjuste, guardarGasto, borrarGasto, guardarUsuario, guardarFijo, borrarFijo, ubicarCliente, guardarBodega, rendirCaja, recibirRendicion, reponer,
      copias, restaurar, marcarRespaldo, reiniciar,
    }),
    [datos, inv, listo, usuario, cuenta, sync, entrar, salir, guardarPedido, editarPedido, borrarPedido, marcarEntregado, entregar, registrarPago, pagarCliente,
      guardarCliente, borrarCliente, guardarProducto, actualizarProducto, borrarProducto, guardarCompra, borrarCompra, guardarAjuste,
      borrarAjuste, guardarGasto, borrarGasto, guardarUsuario, guardarFijo, borrarFijo, ubicarCliente, guardarBodega, rendirCaja, recibirRendicion, reponer, copias, restaurar, marcarRespaldo, reiniciar],
  );
  // las pantallas recién se dibujan con los datos y la hora real:
  // antes de eso (y al armar la página en el servidor) se ve la bienvenida
  return (
    <Ctx.Provider value={valor}>
      {listo ? (
        children
      ) : (
        <div className="flex min-h-[100svh] flex-col items-center justify-center gap-3 bg-palta text-crema">
          <span className="text-[44px]" aria-hidden="true">🥑🥚</span>
          <span className="font-display text-[30px] font-semibold">Fresco</span>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useDatos() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useDatos fuera de DatosProvider");
  return c;
}
