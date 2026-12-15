// La voz de Don Peje: lee en voz alta lo que dice en su cuadro (la guía y la
// charla) con la voz del teléfono (speechSynthesis, sin costo). El botón de
// sonido del cuadro la apaga (CLAVE_SONIDO_DONPEJE en GuiaDonPeje).
// iPhone: la voz solo arranca después de un toque; `desbloquearVoz()` se
// llama en el primer toque del aura o del cuadro.

let vozCache = null;
function vozEspanol() {
  const s = window.speechSynthesis;
  const voces = s?.getVoices?.() || [];
  if (vozCache && voces.includes(vozCache)) return vozCache;
  vozCache =
    voces.find((v) => /^es[-_]PE/i.test(v.lang)) ||
    voces.find((v) => /^es[-_](419|US|MX|CO|AR|CL)/i.test(v.lang)) ||
    voces.find((v) => /^es/i.test(v.lang)) ||
    null;
  return vozCache;
}

export const soportaVoz = () => typeof window !== "undefined" && "speechSynthesis" in window;

// Sin emojis, viñetas ni marcas: solo lo que se dice.
export function textoParaVoz(t) {
  return String(t || "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#`>~|]/g, "")
    .replace(/^\s*[-•·]\s*/gm, "")
    .replace(/\bS\/\s?(\d)/g, "$1 soles ")
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/\s+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Velocidad de la voz (como las notas de voz: 1x, 1.25x, 1.5x, 2x). Se
// guarda en el dispositivo; el cuadro y Configuraciones la cambian.
export const VELOCIDADES_VOZ = [1, 1.25, 1.5, 2];
export const EVENTO_VELOCIDAD_VOZ = "tz-donpeje-voz-velocidad";
const CLAVE_VELOCIDAD = "tz-donpeje-voz-vel";
export function velocidadVoz() {
  try {
    const v = Number(localStorage.getItem(CLAVE_VELOCIDAD));
    return VELOCIDADES_VOZ.includes(v) ? v : 1;
  } catch {
    return 1;
  }
}
export function guardarVelocidadVoz(v) {
  const vel = VELOCIDADES_VOZ.includes(v) ? v : 1;
  try {
    localStorage.setItem(CLAVE_VELOCIDAD, String(vel));
  } catch {
    /* sin almacenamiento */
  }
  window.dispatchEvent(new CustomEvent(EVENTO_VELOCIDAD_VOZ, { detail: { velocidad: vel } }));
  return vel;
}
export const siguienteVelocidad = (v) => VELOCIDADES_VOZ[(VELOCIDADES_VOZ.indexOf(v) + 1) % VELOCIDADES_VOZ.length];
export const textoVelocidad = (v) => `${String(v).replace(".", ",")}x`;

let desbloqueada = false;
export function desbloquearVoz() {
  if (desbloqueada || !soportaVoz()) return;
  desbloqueada = true;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch {
    /* sin voz */
  }
}

let actual = null;
// Dice el texto (corta lo anterior). onInicio / onFin para el brillo del aura.
export function hablar(texto, { onInicio, onFin } = {}) {
  if (!soportaVoz()) return;
  const limpio = textoParaVoz(texto);
  const s = window.speechSynthesis;
  s.cancel();
  if (!limpio) {
    onFin?.();
    return;
  }
  const u = new SpeechSynthesisUtterance(limpio);
  const v = vozEspanol();
  if (v) u.voice = v;
  u.lang = v?.lang || "es-PE";
  u.rate = Math.min(2.6, 1.05 * velocidadVoz());
  u.pitch = 1.05;
  u.onstart = () => onInicio?.();
  u.onend = () => {
    if (actual === u) actual = null;
    onFin?.();
  };
  u.onerror = () => {
    if (actual === u) actual = null;
    onFin?.();
  };
  actual = u;
  s.speak(u);
}

// Solo si de verdad está hablando: en iPhone, tocar el sintetizador de voz
// deja al dictado sin micrófono (se quedaba esperando y no oía nada).
export function callar() {
  if (!soportaVoz()) return;
  actual = null;
  const s = window.speechSynthesis;
  if (s.speaking || s.pending) s.cancel();
}
