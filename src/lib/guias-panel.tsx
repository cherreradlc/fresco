import type { Paso } from "@/components/Guia";

/**
 * Una guía corta por sección del panel. Sale la primera vez que cada
 * administrador entra a esa sección, y el botón "? Guía" muestra la de la
 * pantalla en que está. Los objetivos son los data-guia de cada pantalla
 * (acciones, filtros y tabla vienen de los componentes del panel).
 */

const cierre = (seccion: string): Paso => ({
  objetivo: "ayuda",
  titulo: "Listo",
  texto: <>Cuando quieras repasar {seccion}, toca <strong>? Guía</strong>: siempre muestra la guía de la pantalla en que estás.</>,
});

export const GUIAS_PANEL = {
  dia: [
    { titulo: "Resumen del día", texto: "El cierre de cada día: qué se entregó, cuánto se cobró y cómo, qué quedó fiado y qué viene mañana. Sirve para cuadrar la caja al final de la jornada." },
    { objetivo: "acciones", titulo: "Elige el día y compártelo", texto: "Por defecto es hoy; puedes mirar cualquier día anterior. Con Enviar mandas el resumen por WhatsApp a quien quieras." },
    { objetivo: "kpis", titulo: "Las cifras del día", texto: "Entregas hechas, lo vendido, lo cobrado en efectivo y transferencia, lo que quedó fiado y la ganancia ya descontados costos y gastos." },
    { objetivo: "entregas", titulo: "Cada venta del día", texto: "Cuánto pagó cada cliente, cuánto debe y si se entregó o no." },
    { objetivo: "caja-repartidores", titulo: "La caja de cada uno", texto: <>Lo que cobró cada repartidor en efectivo, menos la bencina que pagó: <strong>es lo que te tiene que entregar</strong>.</> },
    { objetivo: "manana", titulo: "Mañana", texto: "Las entregas ya anotadas para mañana y la carga que hay que preparar." },
    cierre("el resumen"),
  ],
  ventas: [
    { titulo: "Pedidos", texto: "Todos los pedidos en una tabla, como en un sistema contable: con filtros, totales y la ganancia de cada uno. Un pedido cuenta como venta cuando se entrega." },
    { objetivo: "acciones", titulo: "Crear y exportar", texto: <><strong>+ Nuevo pedido</strong> abre el formulario. <strong>Exportar a Excel</strong> descarga lo que estás viendo con los filtros puestos.</> },
    { objetivo: "filtros", titulo: "Filtros", texto: "Elige las fechas, un cliente, o muestra solo lo que falta entregar o lo que tiene saldo. También puedes buscar por número o nombre." },
    { objetivo: "tabla", titulo: "Toca un pedido para corregirlo", texto: <>Puedes cambiar los <strong>kilos, el precio</strong>, lo pagado, la fecha o el repartidor, o eliminarla. Las que empiezan con <strong>F</strong> vienen de un pedido fijo. Abajo están los totales.</> },
    cierre("los pedidos"),
  ],
  fijos: [
    { titulo: "Pedidos fijos", texto: "Para clientes que piden lo mismo cada semana. La app crea sola la venta de hoy y la de mañana, con el precio que le corresponde a ese cliente." },
    { objetivo: "acciones", titulo: "Crear uno", texto: "Elige el cliente, los días de entrega y cuánto lleva de cada producto." },
    { objetivo: "tabla", titulo: "Cambiar, saltar o pausar", texto: <>Toca uno para cambiarlo. Puedes <strong>saltar un día</strong> (feriado o local cerrado) o desmarcarlo como activo para pausarlo en vacaciones.</> },
    cierre("los pedidos fijos"),
  ],
  clientes: [
    { titulo: "Clientes", texto: "La cartera completa: cuánto compró cada uno este mes, cuánto debe y cuándo compró por última vez." },
    { objetivo: "acciones", titulo: "Agregar y exportar", texto: "Agrega un cliente nuevo o descarga la lista a Excel." },
    { objetivo: "filtros", titulo: "Buscar", texto: "Por nombre o dirección, y solo mayoristas o solo detalle." },
    { objetivo: "tabla", titulo: "La ficha", texto: <>Toca un cliente para editarlo: teléfono, dirección, días de crédito, una nota para el repartidor, <strong>dónde queda en el mapa</strong> (para la ruta) y su <strong>precio especial</strong> por producto. Abajo está su historial de compras.</> },
    cierre("clientes"),
  ],
  cobranza: [
    { titulo: "Cobranza", texto: "Lo que te deben, ordenado por antigüedad, igual que en un informe de cuentas por cobrar." },
    { objetivo: "kpis", titulo: "Lo urgente arriba", texto: "Total por cobrar, cuánto está fuera del plazo que le diste a cada cliente y cuánto lleva más de 15 días." },
    { objetivo: "tabla", titulo: "Cobrar", texto: <><strong>Recordar</strong> abre WhatsApp con un mensaje amable ya escrito. <strong>Registrar pago</strong> anota lo que pagó y lo abona primero a lo más antiguo.</> },
    cierre("la cobranza"),
  ],
  compras: [
    { titulo: "Compras y lotes", texto: "Cada compra de mercadería es un lote con su propio precio. Así sabes cuánto ganas de verdad aunque compres a precios distintos." },
    { objetivo: "costos", titulo: "A cuánto te sale cada producto", texto: "El costo promedio de lo que tienes en bodega, el último precio que pagaste y el rango entre el más barato y el más caro." },
    { objetivo: "acciones", titulo: "Ingresar una compra", texto: <>Escribe los kilos (o bandejas) y <strong>el precio por kilo o el total pagado</strong>: el otro se calcula solo. Marca si ya está pagada al proveedor.</> },
    { objetivo: "tabla", titulo: "Cada lote", texto: "Cuánto compraste, cuánto vendiste y cuánto queda, en cuánto lo vendiste y la ganancia de ese lote. Toca uno para corregirlo o marcarlo pagado." },
    cierre("las compras"),
  ],
  inventario: [
    { titulo: "Inventario y precios", texto: "Tus productos con su stock, costo, precios de venta y margen." },
    { objetivo: "tabla", titulo: "Cambiar precios", texto: <>Toca un producto para cambiar el <strong>precio detalle, el precio por mayor</strong> y desde cuántos kilos aplica el precio por mayor. El margen se actualiza solo.</> },
    { objetivo: "acciones", titulo: "Mermas y productos nuevos", texto: "Si algo se rompe, se pasa o sobra al contar, anótalo como merma o ajuste. Aquí también agregas un producto nuevo." },
    { objetivo: "ajustes", titulo: "Lo que se perdió", texto: "Cada merma con quién la anotó y por qué. El stock no se escribe a mano: sube con las compras y baja con las ventas y mermas." },
    cierre("el inventario"),
  ],
  gastos: [
    { titulo: "Gastos", texto: "Bencina, bandejas, bolsas, sueldos, arriendo: todo lo que cuesta vender. Se descuenta de la ganancia del mes." },
    { objetivo: "acciones", titulo: "Anotar un gasto", texto: "Elige la categoría y el monto. La bencina que anota el repartidor también aparece aquí." },
    { objetivo: "tabla", titulo: "Corregir", texto: "Toca un gasto para cambiarlo o eliminarlo." },
    cierre("los gastos"),
  ],
  reportes: [
    { titulo: "Reportes", texto: "Cómo le fue al negocio en un período: ventas, costos, gastos y ganancia." },
    { objetivo: "filtros", titulo: "El período", texto: "Este mes, el mes pasado, los últimos 30 días o las fechas que quieras." },
    { objetivo: "kpis", titulo: "Las cuatro cifras", texto: "Ventas, ganancia bruta (ventas menos lo que costó la mercadería), gastos y mermas, y la ganancia final." },
    { objetivo: "resultados", titulo: "Estado de resultados", texto: "El detalle línea por línea, como lo pide un contador. Se descarga a Excel con el botón de arriba." },
    { objetivo: "proyeccion", titulo: "Hacia adelante", texto: "Las ventas de los últimos meses y cuánto se proyecta vender los próximos tres si sigue la tendencia." },
    cierre("los reportes"),
  ],
  negocio: [
    { titulo: "Punto de partida", texto: "Desde aquí sale el repartidor cada mañana. El mapa de su ruta ordena las entregas partiendo de este lugar." },
    { objetivo: "bodega", titulo: "Escribe la dirección y ubícala", texto: <>Toca <strong>Buscar en el mapa</strong>. Si el punto no quedó justo, arrástralo al lugar correcto y guarda. Lo mismo se puede hacer en la ficha de cada cliente. Si la bodega cambia de lugar, cámbiala aquí: el repartidor la ve en su ruta y elige si sale desde ella o desde donde está.</> },
    cierre("el punto de partida"),
  ],
  usuarios: [
    { titulo: "Usuarios y permisos", texto: "Quién puede entrar a Fresco y qué puede hacer cada uno." },
    { objetivo: "acciones", titulo: "Agregar a alguien", texto: <>Elige si es <strong>repartidor</strong> (entra con un usuario y la clave que tú le pones) o <strong>administrador</strong> (entra con su correo; le llega un link para crear su clave). Si al repartidor se le olvida la clave, aquí le pones una nueva.</> },
    { objetivo: "tabla", titulo: "Cambiar o quitar el acceso", texto: "Toca a una persona para cambiar su rol o quitarle el acceso. Lo que anotó se mantiene." },
    { objetivo: "permisos", titulo: "Qué puede cada uno", texto: "El repartidor entrega, cobra y anota pedidos, pero no ve costos ni ganancias, no cambia precios y no borra nada." },
    cierre("los usuarios"),
  ],
  historial: [
    { titulo: "Historial de cambios", texto: "Todo lo que se anotó, corrigió o borró, con quién lo hizo y cuándo. Nadie puede borrar esta lista." },
    { objetivo: "filtros", titulo: "Buscar", texto: "Filtra por persona o busca una palabra, como “borró” o “palta”." },
    { objetivo: "tabla", titulo: "Lo borrado en rojo", texto: "Las eliminaciones se marcan en rojo para encontrarlas rápido." },
    cierre("el historial"),
  ],
  respaldo: [
    { titulo: "Respaldo", texto: "Tu información está protegida de tres formas: en la base de datos en línea, en un correo diario automático y en copias en este dispositivo." },
    { objetivo: "descargar", titulo: "Descargar o restaurar", texto: "Baja un archivo con todo para guardarlo donde quieras. Con ese archivo (o el del correo diario) puedes recuperar todo." },
    { objetivo: "planillas", titulo: "Para Excel o el contador", texto: "Ventas, compras, clientes y gastos, cada uno en su planilla." },
    { objetivo: "copias", titulo: "Volver a un día anterior", texto: "Si alguien se equivoca, vuelve a como estaba cualquiera de los últimos 7 días." },
    cierre("el respaldo"),
  ],
} satisfies Record<string, Paso[]>;
