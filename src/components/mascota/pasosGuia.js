// Pasos de la guía de bienvenida de Don Peje en Taxi PE, por rol (los
// archivos de la mascota son los mismos que en Caja; este es el de Taxi).
//   abrir:    qué abrir antes de señalar (en Taxi no hace falta).
//   objetivo: selector de lo que se señala (si no está en pantalla, el paso
//             se salta solo).
//   hecho:    (estado) => true si ya lo tiene (ese paso se salta).
//   accion:   animación al empezar el paso.
//   pantalla: true si Don Peje puede abrirla él mismo (toca su botón) cuando
//             se la piden ("abre mensajes", "llévame al dashboard"…).
//   nombre:   cómo la nombra ("Te llevo a {nombre}").
//   claves:   frases (sin tildes, en minúsculas) que la reconocen.
// Los pasos con `hecho: () => true` no salen en la guía: solo sirven para
// que Don Peje abra esa pantalla cuando se la piden.
// `{nombre}` en el texto se cambia por el nombre del usuario.

const OCULTO = () => true;

export const PASOS = {
  pasajero: [
    {
      id: "hola",
      texto: "¡Hola, {nombre}! Soy Don Peje, el robot asistente de Taxi PE. Te enseño a pedir tu taxi en un minuto. ¿Vamos?",
      boton: "¡Vamos!",
      accion: "saludar",
    },
    {
      id: "localidad",
      objetivo: ".tz-localidad-filtro-wrap",
      pantalla: true,
      nombre: "tu localidad",
      claves: ["localidad", "mi zona", "mi ciudad"],
      texto: "Primero elige tu localidad para ver los taxis de tu zona.",
    },
    {
      id: "radar",
      objetivo: ".tz-radar-btn",
      pantalla: true,
      nombre: "el radar",
      claves: ["radar", "el mapa", "mi destino"],
      texto: "Toca el radar para marcar tu destino en el mapa y ver qué taxis están cerca de ti.",
    },
    {
      id: "conductores",
      objetivo: ".tz-grid",
      texto: 'Estos son los conductores disponibles: toca uno para ver su perfil, o "Contactar" para pedirle el viaje y acordar el precio.',
    },
    {
      id: "gemas",
      objetivo: ".tz-fila-saldo",
      texto: "Tus gemas: las ganas con tus viajes y compras, y te sirven para pagar parte de ellos.",
    },
    {
      id: "mensajes",
      objetivo: '[aria-label="Mensajes"]',
      pantalla: true,
      nombre: "Mensajes",
      claves: ["mensajes", "mis chats", "el chat"],
      texto: "En Mensajes conversas con tu conductor y te llegan los avisos de Taxi PE.",
    },
    {
      id: "perfil",
      objetivo: '[aria-label="Perfil"]',
      pantalla: true,
      nombre: "tu perfil",
      claves: ["perfil", "mi cuenta", "mis datos"],
      texto: "Y aquí está tu perfil: tu foto, tu nombre y tus calificaciones.",
    },
    {
      id: "fin",
      texto: "¡Listo, {nombre}! Ya puedes pedir tu taxi. Si me necesitas, tócame aquí en la esquina.",
      boton: "¡Gracias, Don Peje!",
      accion: "celebrar",
      emocion: "feliz",
    },
  ],

  conductor: [
    {
      id: "hola",
      texto: "¡Hola, {nombre}! Soy Don Peje, el robot asistente de Taxi PE. Te muestro cómo recibir pasajeros y pedidos. ¿Vamos?",
      boton: "¡Vamos!",
      accion: "saludar",
    },
    {
      id: "estado",
      objetivo: ".tz-estado-toggle",
      texto: "Este es tu interruptor: tócalo para ponerte Activo y que los pasajeros te vean. Vuelve a tocarlo cuando quieras descansar.",
    },
    {
      id: "paneles",
      objetivo: ".tz-paneles-tabs",
      texto: "Cambia entre Viajes y Delivery: en Delivery te llegan los pedidos de las tiendas para que los repartas.",
    },
    {
      id: "mensajes",
      objetivo: '[aria-label="Mensajes"]',
      pantalla: true,
      nombre: "Mensajes",
      claves: ["mensajes", "mis chats", "el chat"],
      texto: "En Mensajes te escriben los pasajeros y las tiendas.",
    },
    {
      id: "perfil",
      objetivo: '[aria-label="Editar perfil"]',
      pantalla: true,
      nombre: "tu perfil",
      claves: ["perfil", "mi cuenta", "mis datos", "mi vehiculo", "mi auto"],
      texto: "En tu perfil pones tu foto y tu vehículo, y ves tu membresía y tus calificaciones.",
    },
    {
      id: "cierre",
      objetivo: ".tz-footer-btn-cierre",
      pantalla: true,
      nombre: "el cierre de tu turno",
      claves: ["cierre", "cerrar turno", "cerrar mi turno", "cierra mi turno"],
      texto: "Al terminar tu día, cierra tu turno aquí y verás todo lo que hiciste.",
    },
    {
      id: "historial",
      objetivo: ".tz-footer-btn-misventas",
      pantalla: true,
      hecho: OCULTO,
      nombre: "tu historial",
      claves: ["historial", "mis viajes", "mis carreras"],
      texto: "En tu historial ves tus viajes y entregas.",
    },
    {
      id: "dashboard",
      objetivo: ".tz-footer-btn-stock",
      pantalla: true,
      hecho: OCULTO,
      nombre: "tu dashboard",
      claves: ["dashboard", "estadisticas", "mis numeros"],
      texto: "En tu dashboard ves tus ganancias, horas y zonas.",
    },
    {
      id: "recargar",
      objetivo: ".tz-footer-btn-catalogo",
      pantalla: true,
      hecho: OCULTO,
      nombre: "Recargar",
      claves: ["recargar", "recarga", "mi membresia", "renovar", "mejorar membresia", "mejorar mi membresia"],
      texto: "Aquí recargas o mejoras tu membresía.",
    },
    {
      id: "meta",
      objetivo: ".tz-footer-btn-localidades",
      pantalla: true,
      hecho: OCULTO,
      nombre: "tu meta del día",
      claves: ["meta"],
      texto: "Aquí pones tu meta del día y ves cuánto te falta.",
    },
    {
      id: "fin",
      texto: "¡Eso es todo, {nombre}! A rodar. Si me necesitas, tócame aquí en la esquina.",
      boton: "¡Gracias, Don Peje!",
      accion: "celebrar",
      emocion: "feliz",
    },
  ],

  recolector: [
    {
      id: "hola",
      texto: "¡Hola, {nombre}! Soy Don Peje, el robot asistente de Taxi PE. Te enseño a usar tu panel de recolector. ¿Vamos?",
      boton: "¡Vamos!",
      accion: "saludar",
    },
    {
      id: "registrar",
      objetivo: '[aria-label="Registrar conductor"]',
      pantalla: true,
      nombre: "el registro de conductores",
      claves: ["registrar", "registro", "conductor nuevo", "nuevo conductor"],
      texto: "Con este botón registras a un conductor nuevo y verificas su número.",
    },
    {
      id: "numeros",
      objetivo: ".tz-stats",
      texto: "Aquí ves lo que llevas cobrado hoy y el cupo que te queda para recargar.",
    },
    {
      id: "recarga",
      objetivo: ".tz-main form.tz-payment-modal",
      texto: "Con la recarga rápida le cargas membresía o créditos a un conductor: eliges el plan, cobras y listo.",
    },
    {
      id: "autorecarga",
      objetivo: ".tz-footer-btn-stock",
      pantalla: true,
      nombre: "la recarga de tu saldo",
      claves: ["mi saldo", "mi cupo", "autorecarga", "recargar mi", "recarga mi"],
      texto: "Cuando se te acabe el cupo, recarga tu saldo de recolector desde aquí.",
    },
    {
      id: "cierre",
      objetivo: ".tz-footer-btn-cierre",
      pantalla: true,
      nombre: "el cierre de caja",
      claves: ["cierre", "cerrar caja", "cerrar mi caja", "cerrar turno", "cerrar mi turno"],
      texto: "Al terminar tu turno, haz el cierre: queda registrado todo lo que cobraste.",
    },
    {
      id: "mensajes",
      objetivo: '[aria-label="Mensajes"]',
      pantalla: true,
      hecho: OCULTO,
      nombre: "Mensajes",
      claves: ["mensajes", "mis chats", "el chat"],
      texto: "En Mensajes conversas con los conductores.",
    },
    {
      id: "historial",
      objetivo: '[data-guia="reco-historial"]',
      pantalla: true,
      hecho: OCULTO,
      nombre: "tu historial de ventas",
      claves: ["historial", "mis ventas", "ventas"],
      texto: "Aquí ves todas las recargas que hiciste.",
    },
    {
      id: "dashboard",
      objetivo: '[data-guia="reco-dashboard"]',
      pantalla: true,
      hecho: OCULTO,
      nombre: "tu dashboard",
      claves: ["dashboard", "estadisticas", "mis numeros"],
      texto: "En tu dashboard ves cómo van tus ventas.",
    },
    {
      id: "fin",
      texto: "¡Listo, {nombre}! Ya conoces tu panel. Si me necesitas, tócame aquí en la esquina.",
      boton: "¡Gracias, Don Peje!",
      accion: "celebrar",
      emocion: "feliz",
    },
  ],
};

PASOS.admin = [
  {
    id: "hola",
    texto: "¡Hola! Soy Don Peje, el robot asistente de Taxi PE. Te muestro tu panel de administrador en un minuto. ¿Vamos?",
    boton: "¡Vamos!",
    accion: "saludar",
  },
  {
    id: "numeros",
    objetivo: ".tz-stats",
    texto: "Aquí ves lo de hoy: las ventas, cuántos usuarios están conectados ahora y el usuario estrella.",
  },
  {
    id: "directorio",
    objetivo: '[data-guia="admin-directorio"]',
    texto: "En el directorio manejas a tus conductores: su membresía, su estado y sus datos.",
  },
  {
    id: "peticiones",
    objetivo: '[aria-label="Centro de Peticiones"]',
    pantalla: true,
    nombre: "Peticiones",
    claves: ["peticiones", "solicitudes", "pagos pendientes"],
    texto: "En Peticiones apruebas los pagos de membresías y recargas que te envían por Yape o banco.",
  },
  {
    id: "reportes",
    objetivo: '[aria-label="Centro de reportes"]',
    pantalla: true,
    nombre: "Reportes",
    claves: ["reportes", "quejas", "denuncias"],
    texto: "En Reportes revisas las quejas de pasajeros y conductores, y decides qué hacer.",
  },
  {
    id: "usuarios",
    objetivo: '[aria-label="Usuarios"]',
    pantalla: true,
    nombre: "Usuarios",
    claves: ["usuarios", "pasajeros", "recolectores"],
    texto: "En Usuarios ves y administras a todos: pasajeros, conductores y recolectores.",
  },
  {
    id: "membresias",
    objetivo: ".tz-footer-btn-stock",
    pantalla: true,
    nombre: "Configurar membresías",
    claves: ["membresias", "paquetes", "planes"],
    texto: "Aquí configuras las membresías y paquetes que venden tus recolectores.",
  },
  {
    id: "dashboard",
    objetivo: ".tz-footer-btn-dashboard",
    pantalla: true,
    nombre: "el Dashboard",
    claves: ["dashboard", "estadisticas"],
    texto: "Y en el Dashboard ves cómo va todo: viajes, horas pico, zonas y más.",
  },
  {
    id: "cierre",
    objetivo: ".tz-footer-btn-cierre",
    pantalla: true,
    nombre: "el cierre de caja",
    claves: ["cierre", "cerrar caja", "cerrar mi caja", "cerrar turno"],
    texto: "Al terminar el día, cierra tu caja aquí.",
  },
  {
    id: "gastos",
    objetivo: ".tz-footer-btn-gastos",
    pantalla: true,
    hecho: OCULTO,
    nombre: "Gastos",
    claves: ["gastos", "gasto"],
    texto: "Aquí anotas los gastos.",
  },
  {
    id: "historial",
    objetivo: '[data-guia="admin-historial"]',
    pantalla: true,
    hecho: OCULTO,
    nombre: "el historial de ventas",
    claves: ["historial", "ventas"],
    texto: "Aquí ves todas las ventas.",
  },
  {
    id: "categorias",
    objetivo: '[data-guia="admin-categorias"]',
    pantalla: true,
    hecho: OCULTO,
    nombre: "Categorías",
    claves: ["categorias"],
    texto: "Aquí manejas las categorías de los conductores.",
  },
  {
    id: "descripciones",
    objetivo: '[data-guia="admin-descripciones"]',
    pantalla: true,
    hecho: OCULTO,
    nombre: "Descripciones",
    claves: ["descripciones"],
    texto: "Aquí editas las descripciones.",
  },
  {
    id: "localidades",
    objetivo: ".tz-footer-btn-localidades",
    pantalla: true,
    hecho: OCULTO,
    nombre: "Localidades",
    claves: ["localidades", "zonas", "ciudades"],
    texto: "Aquí manejas las localidades.",
  },
  {
    id: "ajustes",
    objetivo: ".tz-footer-btn-ajustes",
    pantalla: true,
    hecho: OCULTO,
    nombre: "Ajustes",
    claves: ["ajustes", "configuracion"],
    texto: "Aquí están los ajustes de la plataforma.",
  },
  {
    id: "fiados",
    objetivo: '[aria-label="Fiados"]',
    pantalla: true,
    hecho: OCULTO,
    nombre: "Fiados",
    claves: ["fiados", "fiado", "libreta", "deudas"],
    texto: "Aquí está la libreta de fiados.",
  },
  {
    id: "top",
    objetivo: '[aria-label="Top Usuarios"]',
    pantalla: true,
    hecho: OCULTO,
    nombre: "Top Usuarios",
    claves: ["top", "mejores usuarios", "ranking"],
    texto: "Aquí ves a los mejores usuarios.",
  },
  {
    id: "fin",
    texto: "¡Eso es todo! Ya conoces tu panel. Si me necesitas, tócame aquí en la esquina.",
    boton: "¡Gracias, Don Peje!",
    accion: "celebrar",
    emocion: "feliz",
  },
];

// Lo que ya tiene cada rol para saltar pasos hechos (en Taxi, nada todavía).
export function leerEstado() {
  return Promise.resolve({});
}
