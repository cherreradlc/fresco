"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { datosDeEjemplo } from "./ejemplo";
import { calcularInventario, type Inventario } from "./inventario";
import type { Ajuste, Cliente, Compra, Datos, Gasto, MetodoPago, Pedido, Producto, Usuario } from "./tipos";
import { totalPedido } from "./tipos";

/**
 * Por ahora todo vive en este navegador (localStorage). Las pantallas solo
 * hablan con este contexto, así que pasar a una base de datos en línea con
 * cuentas reales cambia este archivo y nada más.
 *
 * Cada cambio queda en el historial con quién lo hizo, y una vez al día se
 * guarda una copia completa (las últimas 7) para poder volver atrás.
 */

const CLAVE = "fresco:datos:v5";
const CLAVE_COPIAS = "fresco:copias:v5";
const CLAVE_SESION = "fresco-sesion";

export type Copia = { fecha: string; datos: Datos };

type Nuevo<T extends { id: string }> = Omit<T, "id"> & { id?: string };

type Acciones = {
  /** los productos ya traen el stock y el costo calculados */
  datos: Datos;
  inv: Inventario;
  listo: boolean;
  usuario: Usuario | null;
  entrar: (usuarioId: string) => void;
  salir: () => void;

  guardarPedido: (p: Omit<Pedido, "id" | "creado">) => Pedido;
  editarPedido: (id: string, cambios: Partial<Pedido>) => void;
  borrarPedido: (id: string) => void;
  marcarEntregado: (id: string, entregado: boolean) => void;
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

  copias: () => Copia[];
  restaurar: (d: Datos, motivo: string) => void;
  marcarRespaldo: () => void;
  reiniciar: () => void;
};

const Ctx = createContext<Acciones | null>(null);

const nuevoId = (p: string) => p + Math.random().toString(36).slice(2, 9);
const ahora = () => new Date().toISOString();
const VACIO: Datos = { productos: [], clientes: [], pedidos: [], compras: [], ajustes: [], gastos: [], usuarios: [], historial: [], historico: [] };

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

export function DatosProvider({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<Datos>(VACIO);
  const [listo, setListo] = useState(false);
  const [sesion, setSesion] = useState<string | null>(null);
  // para firmar cada cambio sin rehacer todas las acciones cuando cambia la sesión
  const quien = useRef<string>("");

  useEffect(() => {
    const t = setTimeout(() => {
      let d: Datos;
      try {
        const raw = localStorage.getItem(CLAVE);
        d = raw ? (JSON.parse(raw) as Datos) : datosDeEjemplo();
      } catch {
        d = datosDeEjemplo();
      }
      setBase(d);
      guardarCopiaDiaria(d);
      try {
        setSesion(localStorage.getItem(CLAVE_SESION));
      } catch {}
      setListo(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!listo) return;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(base));
    } catch {
      // sin almacenamiento: sigue funcionando mientras la pestaña esté abierta
    }
  }, [base, listo]);

  const usuario = useMemo(() => base.usuarios.find((u) => u.id === sesion && u.activo) ?? null, [base.usuarios, sesion]);
  useEffect(() => {
    quien.current = usuario?.id ?? "";
  }, [usuario]);

  /** aplica un cambio y lo anota en el historial */
  const cambiar = useCallback((fn: (d: Datos) => Datos, texto: string | ((d: Datos) => string)) => {
    setBase((d) => {
      const n = fn(d);
      const t = typeof texto === "string" ? texto : texto(d);
      return { ...n, historial: [{ id: nuevoId("r"), fecha: ahora(), usuarioId: quien.current, texto: t }, ...n.historial].slice(0, 500) };
    });
  }, []);

  const entrar = useCallback((id: string) => {
    try {
      localStorage.setItem(CLAVE_SESION, id);
    } catch {}
    setSesion(id);
  }, []);
  const salir = useCallback(() => {
    try {
      localStorage.removeItem(CLAVE_SESION);
    } catch {}
    setSesion(null);
  }, []);

  const nombreCliente = (d: Datos, id: string) => d.clientes.find((c) => c.id === id)?.nombre ?? "cliente";
  const nombreProducto = (d: Datos, id: string) => d.productos.find((c) => c.id === id)?.nombre ?? "producto";
  const plata = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

  /* ---------------- ventas ---------------- */

  const guardarPedido = useCallback(
    (p: Omit<Pedido, "id" | "creado">) => {
      const nuevo: Pedido = { ...p, id: nuevoId("p"), creado: ahora(), creadoPor: quien.current };
      if (nuevo.pagado > 0 && !nuevo.cobros) nuevo.cobros = [{ fecha: ahora(), monto: nuevo.pagado, metodo: p.metodo ?? "efectivo", usuarioId: quien.current }];
      setBase((d) => ({
        ...d,
        pedidos: [nuevo, ...d.pedidos],
        historial: [{ id: nuevoId("r"), fecha: ahora(), usuarioId: quien.current, texto: `Anotó una venta a ${nombreCliente(d, p.clienteId)} por ${plata(totalPedido(nuevo))}` }, ...d.historial],
      }));
      return nuevo;
    },
    [],
  );

  const editarPedido = useCallback(
    (id: string, cambios: Partial<Pedido>) =>
      cambiar((d) => ({ ...d, pedidos: d.pedidos.map((p) => (p.id === id ? { ...p, ...cambios } : p)) }), (d) => `Corrigió la venta ${id.toUpperCase()} de ${nombreCliente(d, d.pedidos.find((p) => p.id === id)?.clienteId ?? "")}`),
    [cambiar],
  );

  const borrarPedido = useCallback(
    (id: string) =>
      cambiar(
        (d) => ({ ...d, pedidos: d.pedidos.filter((x) => x.id !== id) }),
        (d) => {
          const p = d.pedidos.find((x) => x.id === id);
          return `Borró la venta ${id.toUpperCase()}${p ? ` de ${nombreCliente(d, p.clienteId)} por ${plata(totalPedido(p))}` : ""}`;
        },
      ),
    [cambiar],
  );

  const marcarEntregado = useCallback(
    (id: string, entregado: boolean) =>
      cambiar((d) => ({ ...d, pedidos: d.pedidos.map((p) => (p.id === id ? { ...p, entregado } : p)) }), `${entregado ? "Entregó" : "Desmarcó como entregada"} la venta ${id.toUpperCase()}`),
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
            return { ...p, pagado: p.pagado + abono, cobros: [...(p.cobros ?? []), { fecha: ahora(), monto: abono, metodo, usuarioId: quien.current }] };
          }),
        }),
        `Cobró ${plata(monto)} (${metodo}) de la venta ${pedidoId.toUpperCase()}`,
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
      }, `Registró un pago de ${plata(monto)} (${metodo})`),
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
    (id: string) => cambiar((d) => ({ ...d, clientes: d.clientes.filter((c) => c.id !== id) }), (d) => `Borró el cliente ${nombreCliente(d, id)}`),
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
  const borrarCompra = useCallback((id: string) => cambiar((d) => ({ ...d, compras: d.compras.filter((x) => x.id !== id) }), `Borró la compra ${id}`), [cambiar]);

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
  const borrarAjuste = useCallback((id: string) => cambiar((d) => ({ ...d, ajustes: d.ajustes.filter((x) => x.id !== id) }), `Borró el ajuste ${id}`), [cambiar]);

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
  const borrarGasto = useCallback((id: string) => cambiar((d) => ({ ...d, gastos: d.gastos.filter((x) => x.id !== id) }), `Borró el gasto ${id}`), [cambiar]);

  const guardarUsuario = useCallback(
    (u: Nuevo<Usuario>) => {
      const usuario: Usuario = { ...u, id: u.id ?? nuevoId("u") };
      cambiar(
        (d) => ({ ...d, usuarios: u.id ? d.usuarios.map((x) => (x.id === u.id ? usuario : x)) : [...d.usuarios, usuario] }),
        `${u.id ? "Editó" : "Agregó"} el usuario ${usuario.nombre}${u.id && !u.activo ? " (sin acceso)" : ""}`,
      );
    },
    [cambiar],
  );

  /* ---------------- respaldo ---------------- */

  const copias = useCallback(() => leerCopias(), []);
  const restaurar = useCallback((d: Datos, motivo: string) => cambiar((cur) => ({ ...VACIO, ...d, historial: cur.historial }), `Restauró ${motivo}`), [cambiar]);
  const marcarRespaldo = useCallback(() => setBase((d) => ({ ...d, ultimoRespaldo: ahora() })), []);
  const reiniciar = useCallback(() => setBase(datosDeEjemplo()), []);

  // el stock y el costo se calculan desde los lotes
  const inv = useMemo(() => calcularInventario(base), [base]);
  const datos = useMemo(() => ({ ...base, productos: inv.productos }), [base, inv]);

  const valor = useMemo(
    () => ({
      datos, inv, listo, usuario, entrar, salir,
      guardarPedido, editarPedido, borrarPedido, marcarEntregado, registrarPago, pagarCliente,
      guardarCliente, borrarCliente, guardarProducto, actualizarProducto, borrarProducto,
      guardarCompra, borrarCompra, guardarAjuste, borrarAjuste, guardarGasto, borrarGasto, guardarUsuario,
      copias, restaurar, marcarRespaldo, reiniciar,
    }),
    [datos, inv, listo, usuario, entrar, salir, guardarPedido, editarPedido, borrarPedido, marcarEntregado, registrarPago, pagarCliente,
      guardarCliente, borrarCliente, guardarProducto, actualizarProducto, borrarProducto, guardarCompra, borrarCompra, guardarAjuste,
      borrarAjuste, guardarGasto, borrarGasto, guardarUsuario, copias, restaurar, marcarRespaldo, reiniciar],
  );
  // las pantallas recién se dibujan con los datos del navegador y la hora real:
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
