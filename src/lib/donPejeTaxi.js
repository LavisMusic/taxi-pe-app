// Don Peje en Taxi PE: lo que entiende sin IA (no gasta tokens) y lo que
// le pasa a la IA para elegir. Solo prepara: abrir el radar con el destino
// escrito, mostrar tarjetas de conductores, dejar elegidos al conductor y la
// membresía en la recarga… El último botón siempre lo toca la persona.

// Minúsculas, sin tildes ni signos (igual que en GuiaDonPeje).
export const normalizar = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Palabras que no son parte de un nombre.
const VACIAS = new Set(
  (
    "a al la el lo los las le les un una unos unas de del y o con por para que mi me te se su sus tu " +
    "hola oye don peje porfa por favor please gracias ahora ya hoy " +
    "quiero quisiera necesito puedes podrias dame pon ponle ponme hazme haz " +
    "busca buscame buscar buscalo encuentra encuentrame ubica ubicame muestrame mostrar ver veo abre abreme abrir " +
    "recarga recargale recargar recargarle recargame recargarlo recargue renueva renuevale renovar vende vendele venderle " +
    "membresia membresias plan planes paquete paquetes mensual anual mes meses dias " +
    "conductor conductora conductores chofer taxista taxi taxis repartidor ficha perfil datos " +
    "ir voy vamos viaje viajar carrera llevame lleva llevar pidele pedirle contacta contactar contactame llama llamar escribele escribir " +
    "numero telefono celular cel placa al nombre llamado llamada"
  ).split(" ")
);

// Palabras que quedan de lo que dijo (para comparar con nombres).
export function palabrasNombre(texto, quitar = []) {
  const fuera = new Set(quitar.flatMap((q) => normalizar(q).split(" ")));
  return normalizar(texto)
    .split(" ")
    .filter((w) => w.length >= 3 && !VACIAS.has(w) && !fuera.has(w) && !/^\d+$/.test(w));
}

// Números de 6 o más dígitos (teléfono) que dijo.
export function digitosDe(texto) {
  return (String(texto || "").match(/\d[\d\s-]{4,}\d/g) || []).map((d) => d.replace(/\D/g, "")).filter((d) => d.length >= 6);
}

// Conductores que coinciden con lo que dijo: por teléfono (o placa) o por
// las palabras de su nombre. Devuelve los de mejor coincidencia.
export function buscarConductores(lista, texto, { quitar = [] } = {}) {
  const todos = Array.isArray(lista) ? lista : [];
  const nums = digitosDe(texto);
  if (nums.length) {
    const porTel = todos.filter((c) => {
      const tel = String(c.telefono || "").replace(/\D/g, "");
      return tel && nums.some((n) => tel.endsWith(n) || n.endsWith(tel.slice(-9)));
    });
    if (porTel.length) return porTel;
  }
  const t = normalizar(texto).replace(/ /g, "");
  const porPlaca = todos.filter((c) => {
    const p = normalizar(c.placa).replace(/ /g, "");
    return p.length >= 5 && t.includes(p);
  });
  if (porPlaca.length) return porPlaca;
  const ws = palabrasNombre(texto, quitar);
  if (!ws.length) return [];
  let mejor = 0;
  const conPuntos = todos.map((c) => {
    const ns = normalizar(c.nombre).split(" ");
    const puntos = ws.filter((w) => ns.some((n) => n === w || (w.length >= 4 && n.startsWith(w)))).length;
    if (puntos > mejor) mejor = puntos;
    return { c, puntos };
  });
  return mejor ? conPuntos.filter((x) => x.puntos === mejor).map((x) => x.c) : [];
}

// La membresía que nombró ("la Básica", "el plan Oro"…), la de nombre más largo.
export function paqueteEnTexto(paquetes, texto) {
  const t = ` ${normalizar(texto)} `;
  return (
    (Array.isArray(paquetes) ? paquetes : [])
      .filter((p) => p && p.activo !== false && normalizar(p.nombre).length >= 3)
      .map((p) => ({ p, n: normalizar(p.nombre).replace(/^(membresia|plan|paquete) /, "") }))
      .filter(({ n }) => t.includes(` ${n} `))
      .sort((a, b) => b.n.length - a.n.length)[0]?.p || null
  );
}

// "Busca un taxi hacia la Plaza de Armas", "llévame al aeropuerto",
// "quiero ir a Miraflores" → "la Plaza de Armas" (como lo dijo).
export function extraerDestino(dicho) {
  const s = String(dicho || "").trim().replace(/[.!?¡¿]+$/g, "");
  const t = normalizar(s);
  if (!/\b(taxi|ir|voy|vamos|llevame|lleva|llevar|viaje|carrera|movilidad)\b/.test(t)) return null;
  if (t.split(" ").length > 16) return null;
  // Después de la palabra que pide el viaje.
  const pide = /(?:^|[^a-záéíóúñ])(taxi|ir|voy|vamos|ll[eé]vame|lleva|llevar|viaje|carrera|movilidad)(?![a-záéíóúñ])/i.exec(s);
  if (!pide) return null;
  let resto = s.slice(pide.index + pide[0].length);
  const m = /(?:^|\s)(?:hacia|hasta|para|al|a)\s+(.{3,})$/i.exec(resto);
  if (!m) return null;
  resto = m[1].trim();
  // "para ir a la plaza" → "la plaza".
  for (let i = 0; i < 2; i += 1) {
    const otra = /^(?:ir|irme|llegar|llevarme)\s+(?:hacia|hasta|al|a)\s+(.{3,})$/i.exec(resto);
    if (otra) resto = otra[1].trim();
  }
  if (/^(con|ir|irme|el chat|mensajes|mi perfil)(\s|$)/i.test(resto)) return null;
  return resto.slice(0, 80) || null;
}

// Para la IA: primero los que coinciden con lo que dijo (o lo de antes),
// luego el resto, hasta `max`.
export function listaParaIA(lista, textos, convertir, { max = 30, quitar = [] } = {}) {
  const vistos = new Set();
  const salida = [];
  const sumar = (c) => {
    if (!c || vistos.has(c.id) || salida.length >= max) return;
    vistos.add(c.id);
    salida.push(convertir(c));
  };
  textos.filter(Boolean).forEach((t) => buscarConductores(lista, t, { quitar }).forEach(sumar));
  (Array.isArray(lista) ? lista : []).forEach(sumar);
  return salida;
}

// Una por línea con «• » (para el globo).
export function enLista(nombres) {
  return nombres.map((n) => `• ${n}`).join("\n");
}
