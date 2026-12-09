// Temas de Don Peje (2026-12-09) — MISMO archivo en Taxi-PE y Caja
// (src/components/mascota/temasDonPeje.js).
// Se eligen en el chat (Detalles → «Personaliza a Don Peje») y se guardan en
// la cuenta (mi_guia_guardar, clave "mascota_tema"). Cuáles se pueden usar
// depende del plan o membresía: el mismo nivel de la IA (breve < normal <
// detallado). Si el plan baja, vuelve al de siempre.
//   cuerpo: tinte del metal (multiplica la textura plateada)
//   metal / rugosidad: cuánto brilla
//   led: luces del cuerpo (franjas, ruedas, orejas)
//   ojos: la cara de la pantalla

export const NIVELES_TEMA = ["breve", "normal", "detallado"];

export const TEMAS = [
  { id: "plata", nombre: "Plata", nivel: "breve", cuerpo: "#ffffff", metal: null, rugosidad: null, led: "#46e4ff", ojos: "#5ff3ff" },
  { id: "grafito", nombre: "Grafito", nivel: "breve", cuerpo: "#5d6475", metal: 0.85, rugosidad: 0.32, led: "#7cf7ff", ojos: "#8ff8ff" },
  { id: "dorado", nombre: "Dorado", nivel: "normal", cuerpo: "#ffcf6b", metal: 0.95, rugosidad: 0.25, led: "#ffb13d", ojos: "#ffd36b" },
  { id: "cian", nombre: "Cian neón", nivel: "normal", cuerpo: "#9ff4ff", metal: 0.7, rugosidad: 0.3, led: "#2be8ff", ojos: "#2be8ff" },
  { id: "rosa", nombre: "Rosa neón", nivel: "detallado", cuerpo: "#ffb3dc", metal: 0.75, rugosidad: 0.3, led: "#ff2f9e", ojos: "#ff6ec2" },
  { id: "selva", nombre: "Verde selva", nivel: "detallado", cuerpo: "#a8f5c8", metal: 0.7, rugosidad: 0.34, led: "#39ffb0", ojos: "#5dffbe" },
];

export const TEMA_BASE = "plata";

// ¿Lo puede usar con este nivel de IA? (sin IA = el nivel más bajo)
export function temaPermitido(id, nivel) {
  const t = TEMAS.find((x) => x.id === id);
  if (!t) return false;
  const mio = Math.max(0, NIVELES_TEMA.indexOf(nivel || "breve"));
  return NIVELES_TEMA.indexOf(t.nivel) <= mio;
}

export function temaDe(id) {
  return TEMAS.find((x) => x.id === id) || TEMAS[0];
}
