import type { Paso } from "@/components/Guia";

/**
 * Lo que dice la guía de cada uno. Los objetivos son los data-guia de las
 * pantallas; si hay dos, el segundo es para cuando el primero no se ve (en el
 * celular el menú del panel está escondido detrás del botón ☰).
 */

const menu = (href: string) => [`menu-${href}`, "boton-menu"];

export const GUIA_ADMIN: Paso[] = [
  {
    titulo: "¡Bienvenido a Fresco!",
    texto: <>Te muestro en un minuto dónde está todo. Puedes saltarte la guía y volver a verla cuando quieras con el botón <strong>? Guía</strong> de arriba.</>,
  },
  {
    menu: true,
    objetivo: menu("/panel/dia"),
    titulo: "Resumen del día",
    texto: "Al final de la jornada: entregas, lo cobrado en efectivo y transferencia, lo que quedó fiado, la caja de cada repartidor y lo que viene mañana. Se puede mandar por WhatsApp.",
  },
  {
    objetivo: "kpis",
    titulo: "Cómo va el negocio",
    texto: <>Lo vendido hoy y en el mes, la <strong>ganancia real</strong> (ya descontado lo que costó la mercadería y los gastos), cuánto te deben y cuánto vale lo que hay en bodega.</>,
  },
  {
    objetivo: "acciones",
    titulo: "Lo que más vas a usar",
    texto: <><strong>+ Nuevo pedido</strong> para anotar un pedido y <strong>+ Ingresar compra</strong> cuando llega mercadería: ahí escribes los kilos y cuánto pagaste.</>,
  },
  {
    objetivo: "atencion",
    titulo: "Lo que necesita atención",
    texto: "Productos por acabarse, clientes que pasaron su plazo de pago y compras que falta pagar. Toca cualquiera para ir directo.",
  },
  {
    menu: true,
    objetivo: menu("/panel/ventas"),
    titulo: "Pedidos",
    texto: <>Todos los pedidos con filtros por fecha, cliente y estado. <strong>Toca uno para corregirlo</strong>: kilos, precio, lo pagado o la fecha. Cada uno muestra cuánto ganaste.</>,
  },
  {
    menu: true,
    objetivo: menu("/panel/fijos"),
    titulo: "Pedidos fijos",
    texto: "Para los clientes que piden lo mismo cada semana. La venta de cada día se crea sola y le aparece al repartidor.",
  },
  {
    menu: true,
    objetivo: menu("/panel/clientes"),
    titulo: "Clientes",
    texto: <>Agrega, corrige o elimina clientes. En la ficha puedes darle un <strong>precio especial</strong> por producto y días de crédito.</>,
  },
  {
    menu: true,
    objetivo: menu("/panel/cobranza"),
    titulo: "Cobranza",
    texto: "Quién te debe, ordenado por antigüedad, con un botón para recordarle por WhatsApp y otro para anotar el pago.",
  },
  {
    menu: true,
    objetivo: menu("/panel/compras"),
    titulo: "Compras y lotes",
    texto: <>Cada compra guarda <strong>a cuánto la pagaste</strong>. Si las paltas te salen a distinto precio cada vez, la ganancia de cada venta se calcula con el precio real del lote del que salió.</>,
  },
  {
    menu: true,
    objetivo: menu("/panel/inventario"),
    titulo: "Inventario y precios",
    texto: "Aquí cambias los precios de venta. El stock sube con las compras y baja con las ventas solo; si algo se rompe o se pasa, anótalo como merma.",
  },
  {
    menu: true,
    objetivo: menu("/panel/reportes"),
    titulo: "Gastos y reportes",
    texto: "Anota bencina, bandejas o sueldos en Gastos. En Reportes ves la ganancia del período, lo más vendido, los mejores clientes y la proyección.",
  },
  {
    menu: true,
    objetivo: menu("/panel/usuarios"),
    titulo: "Usuarios",
    texto: <>Agrega al repartidor con un <strong>usuario y una clave</strong> que tú le das, o a otro administrador con su <strong>correo</strong> (le llega un link para crear su clave).</>,
  },
  {
    menu: true,
    objetivo: menu("/panel/respaldo"),
    titulo: "Historial y respaldo",
    texto: "En Historial ves quién cambió qué y cuándo. En Respaldo descargas todo o vuelves a un día anterior. Además, cada mañana te llega un respaldo por correo.",
  },
  {
    menu: true,
    objetivo: ["vista-repartidor", "vista-repartidor-menu"],
    titulo: "La vista del repartidor",
    texto: "Así ves lo mismo que ve el repartidor en su celular: su ruta, sus cobros y su caja del día.",
  },
  {
    objetivo: "ayuda",
    titulo: "¿Se te olvidó algo?",
    texto: <>Cada sección tiene su propia guía, que sale la primera vez que entras. Toca <strong>? Guía</strong> cuando quieras para ver la de la pantalla en que estás.</>,
  },
];

export const GUIA_REPARTIDOR: Paso[] = [
  {
    titulo: "¡Hola! Así funciona tu app",
    texto: "Aquí ves tus entregas del día, anotas lo que te pagan y llevas tu caja. Son unos pocos pasos; puedes volver a verlos con el botón ?.",
  },
  {
    objetivo: "carga",
    titulo: "Lo que subes a la camioneta",
    texto: "La suma de todo lo que tienes que entregar hoy, para cargar de una vez.",
  },
  {
    objetivo: "mapa",
    titulo: "El mapa de tu ruta",
    texto: <>La app calcula en qué orden conviene entregar. La lista de abajo queda en ese orden, el número amarillo es tu próxima entrega y lo entregado se pone gris. Toca un punto para ir a esa entrega. Elige si sales <strong>desde la bodega</strong> o <strong>desde donde estás</strong> y toca <strong>Ordenar mi ruta</strong>.</>,
  },
  {
    objetivo: "pedido",
    titulo: "Cada entrega",
    texto: <>Nombre, lo que lleva y cuánto cobrar. <strong>Toca la dirección</strong> para abrirla en el mapa. Si hay un aviso en amarillo, léelo antes de llegar.</>,
  },
  {
    objetivo: "contacto",
    titulo: "Llamar o escribir",
    texto: "El teléfono llama al cliente y el botón verde le escribe por WhatsApp que vas en camino.",
  },
  {
    objetivo: "entregar",
    titulo: "Entregar y cobrar",
    texto: <>Al entregar, toca <strong>Entregar</strong> y elige cómo te pagó: efectivo, transferencia, una parte o fiado. Si te equivocas, toca <strong>Deshacer</strong> en el aviso de abajo. Después puedes mandarle la <strong>nota de venta</strong> por WhatsApp.</>,
  },
  {
    objetivo: "tab-/pedidos/nuevo",
    titulo: "Anotar un pedido",
    texto: "Si un cliente te pide algo en la calle, anótalo aquí. El precio se pone solo.",
  },
  {
    objetivo: "tab-/cobrar",
    titulo: "Cobrar deudas",
    texto: "Quién debe y cuánto. Si alguien te paga una deuda, anótalo aquí.",
  },
  {
    objetivo: ["tab-/reparto/resumen", "tab-/panel"],
    titulo: "Mi día: tu caja",
    texto: <>Lo que cobraste, la bencina que pagaste y <strong>cuánto efectivo tienes que entregar</strong>. Al terminar, toca <strong>Entregué la caja</strong>: un administrador lo confirma. También ves cómo te fue y lo puedes mandar por WhatsApp.</>,
  },
  {
    objetivo: "merma",
    titulo: "Si algo se rompe",
    texto: "Huevos rotos o paltas que se pasaron: anótalo aquí para que el stock cuadre.",
  },
  {
    titulo: "Sin señal no pasa nada",
    texto: "Puedes seguir anotando aunque no tengas internet. Todo se guarda en el teléfono y se sube solo cuando vuelve la señal.",
  },
  {
    objetivo: "ayuda",
    titulo: "¿Dudas?",
    texto: <>Toca <strong>?</strong> cuando quieras para ver esta guía otra vez.</>,
  },
];
