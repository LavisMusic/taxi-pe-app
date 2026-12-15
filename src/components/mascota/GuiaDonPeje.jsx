import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Volume2, VolumeX, ChevronRight, SkipForward, Play, Moon, MessageCircle } from "lucide-react";
import { supabase } from "../../supabaseClient";
import DonPeje from "./DonPeje";
import AuraDonPeje from "./AuraDonPeje";
import {
  hablar,
  callar,
  desbloquearVoz,
  velocidadVoz,
  guardarVelocidadVoz,
  siguienteVelocidad,
  textoVelocidad,
  EVENTO_VELOCIDAD_VOZ,
} from "./vozDonPeje";
import ChatDonPeje from "./ChatDonPeje";
import { TEMA_BASE, temaDe, temaPermitido } from "./temasDonPeje";
import { PASOS, leerEstado } from "./pasosGuia";
import { useEscucha, entenderOrden } from "./useEscucha";
import { esIOS } from "../../lib/push";

// Don Peje.
//   * Fuera del chat es un aura (AuraDonPeje) en la esquina inferior
//     izquierda. Un toque abre su cuadro, que nace del aura y la lleva
//     adentro (en la fila de abajo, con los botones al centro). El cuadro es
//     como un chat: lo de Don Peje a la izquierda, lo que le dices a la
//     derecha. Mantener presionada el aura dicta directo; al soltarla, lo
//     dicho se corta y se envía. El robot 3D y su nombre viven solo en su
//     chat (ChatDonPeje).
//   * La guía: abre la pantalla que hace falta, pone el foco de luz en el
//     campo y la explica en el cuadro, en voz alta (vozDonPeje.js; el botón
//     de sonido apaga la voz y el de «1x» cambia su velocidad). Si el cuadro
//     tapa lo enfocado, sube (con el aura) a la esquina de arriba.
//   * Dormida: el aura tenue con "Zzz". Tocarla la despierta: sigue la guía
//     si falta, o pregunta "¿Qué necesitas?".
//   * Mientras haces el paso (tocas lo enfocado o se abre su ventana), el
//     cuadro queda en una línea con la pista del subpaso; el marco sigue a
//     cada subpaso y agrupa lo que le pertenece (campo + su botón). Si te
//     sales del paso sin hacerlo, se duerme y al despertarlo retoma ese paso.
// El progreso va en la cuenta (0186, profiles.guia_don_peje).

export const EVENTO_GUIA_ABRIR = "tz-guia-abrir";
export const EVENTO_MASCOTA = "tz-mascota-visible";
// Desde Configuraciones: repetir la guía desde el inicio, y prender o apagar
// sus sonidos ({ detail: { on } }).
export const EVENTO_GUIA_REPETIR = "tz-guia-repetir";
export const EVENTO_SONIDO = "tz-donpeje-sonido-cambio";
export const CLAVE_SONIDO_DONPEJE = "tz-donpeje-sonido";
// Lo que cambia lo que tiene el negocio (guardar el perfil, el tema…): la
// guía vuelve a leer el estado y, si el paso quedó hecho, lo celebra.
export const EVENTO_GUIA_CAMBIO = "tz-guia-cambio";
const PISTA = "Te observo… tómate tu tiempo.";
// La conversación con Don Peje se guarda en este dispositivo (por cuenta y
// rol) hasta que llegue la IA: los últimos mensajes, con fotos chicas.
const MAX_HISTORIAL = 60;
const claveChat = (uid, rol) => `tz-donpeje-chat-v1-${uid || "anon"}-${rol}`;
function guardarHistorial(clave, lista) {
  let l = lista.slice(-MAX_HISTORIAL);
  for (let intento = 0; intento < 4; intento += 1) {
    try {
      localStorage.setItem(clave, JSON.stringify(l));
      return;
    } catch {
      // Lleno: primero se quitan las fotos más antiguas, después mensajes.
      const i = l.findIndex((m) => m.imagen);
      l = i >= 0 ? l.map((m, j) => (j === i ? { ...m, imagen: null, texto: m.texto || "(foto)" } : m)) : l.slice(Math.ceil(l.length / 3));
    }
  }
}
const PISTA_VENTANA = "Te observo… cuando termines, ciérrala y seguimos.";

// Antes de llevarlo a un paso: cierra TODAS las ventanas abiertas (de la de
// arriba hacia abajo, con su propio botón de cerrar), menos el chat. Así el
// paso queda a la vista y, si vive en una ventana, se abre esa sola.
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
export async function cerrarVentanas() {
  window.dispatchEvent(new CustomEvent("tz-guia-abrir", { detail: { cerrar: true } }));
  for (let i = 0; i < 12; i += 1) {
    const abiertas = [...document.querySelectorAll(".tz-modal, .tz-fid-carrusel, .tz-fid-escena")].filter(
      (m) => !m.classList.contains("tz-dp-chat") && m.getClientRects().length
    );
    const ultima = abiertas[abiertas.length - 1];
    const boton = ultima?.querySelector(":scope > .tz-modal-close, :scope > .tz-fid-cerrar, .tz-modal-close, .tz-fid-cerrar");
    if (!boton) return;
    boton.click();
    await esperar(140);
  }
}

// Lo enfocado: el primer elemento visible de cada selector.
// Si lo señalado está en el pie de página plegado (PiePagina.jsx), lo abre.
const buscar = (sel) =>
  (Array.isArray(sel) ? sel : sel ? [sel] : [])
    .map((s) => document.querySelector(s))
    .filter((el) => {
      if (!el || !el.getClientRects().length) return false;
      if (el.closest(".tz-pie-plegable:not(.is-abierto)")) window.dispatchEvent(new Event("tz-pie-abrir"));
      return true;
    });

// Contenedores que recortan al elemento (p. ej. el modal que se desplaza):
// el marco solo enmarca lo que se ve, sin salirse del modal.
const recortes = new WeakMap();
function contenedores(el) {
  let l = recortes.get(el);
  if (l) return l;
  l = [];
  for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (/(auto|scroll|hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) l.push(a);
  }
  recortes.set(el, l);
  return l;
}
function rectVisible(el) {
  const r = el.getBoundingClientRect();
  let x0 = r.left;
  let y0 = r.top;
  let x1 = r.right;
  let y1 = r.bottom;
  contenedores(el).forEach((a) => {
    const c = a.getBoundingClientRect();
    x0 = Math.max(x0, c.left);
    y0 = Math.max(y0, c.top);
    x1 = Math.min(x1, c.right);
    y1 = Math.min(y1, c.bottom);
  });
  return x1 > x0 && y1 > y0 ? { left: x0, top: y0, right: x1, bottom: y1 } : null;
}

// Un marco para todo el grupo. Si no entra en la pantalla, solo lo último
// (el botón que toca ahora); y lo que sobra de la pantalla se recorta.
function unirRects(els) {
  const rs = els.map(rectVisible).filter(Boolean);
  if (!rs.length) return null;
  let x0 = Math.min(...rs.map((r) => r.left));
  let y0 = Math.min(...rs.map((r) => r.top));
  let x1 = Math.max(...rs.map((r) => r.right));
  let y1 = Math.max(...rs.map((r) => r.bottom));
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  if (rs.length > 1 && y1 - y0 > vh - 40) return unirRects([els[els.length - 1]]);
  if (y0 < 4 && y1 > 4) y0 = 4;
  if (y1 > vh - 4 && y0 < vh - 4) y1 = vh - 4;
  if (x0 < 4 && x1 > 4) x0 = 4;
  if (x1 > vw - 4 && x0 < vw - 4) x1 = vw - 4;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const abrir = (detalle) => window.dispatchEvent(new CustomEvent(EVENTO_GUIA_ABRIR, { detail: detalle }));

const CLAVE_SONIDO = CLAVE_SONIDO_DONPEJE;
const leerSonido = () => {
  try {
    return localStorage.getItem(CLAVE_SONIDO) === "1"; // apagada hasta que la encienda
  } catch {
    return false;
  }
};

// ¿Hay un modal o una escena (pantallazo) abierta? Don Peje se esconde al
// costado para no estorbar. Su propio chat no cuenta.
const SELECTOR_VENTANAS =
  ".tz-modal-backdrop:not(.tz-dp-chat-fondo), .tz-fid-escena-fondo, .tz-neon-bienvenida-overlay, .tz-exito-overlay, .tz-fijar, .tz-ubi-fondo";
function useHayVentana() {
  const [hay, setHay] = useState(false);
  useEffect(() => {
    let raf = 0;
    const mirar = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setHay(!!document.querySelector(SELECTOR_VENTANAS)));
    };
    const mo = new MutationObserver(mirar);
    mo.observe(document.body, { childList: true, subtree: true });
    mirar();
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  return hay;
}

// Escondido: dónde está la ventana de arriba y lo que te está mostrando
// (p. ej. los stocks que cambió) para acomodarse sin taparlo. El foco se
// suelta solo cuando ya no existe (cerraste la ventana).
const SELECTOR_CAJAS = ".tz-modal:not(.tz-dp-chat), .tz-fid-carrusel";
function unionVisible(els) {
  const rs = els.map(rectVisible).filter(Boolean);
  if (!rs.length) return null;
  const vh = window.innerHeight;
  const x0 = Math.min(...rs.map((r) => r.left));
  const x1 = Math.max(...rs.map((r) => r.right));
  const y0 = Math.max(0, Math.min(...rs.map((r) => r.top)));
  const y1 = Math.min(vh, Math.max(...rs.map((r) => r.bottom)));
  return y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
const mismoRect = (a, b) =>
  (!a && !b) || (!!a && !!b && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.w - b.w) < 2 && Math.abs(a.h - b.h) < 2);
function useZonaTapada(activo, focoSel, alSoltarFoco) {
  const [zona, setZona] = useState({ ventana: null, foco: null });
  const soltar = useRef(alSoltarFoco);
  soltar.current = alSoltarFoco;
  useEffect(() => {
    if (!activo) {
      setZona((z) => (z.ventana || z.foco ? { ventana: null, foco: null } : z));
      return undefined;
    }
    let raf = 0;
    let existio = false;
    let sinFoco = 0;
    const inicio = performance.now();
    const mirar = () => {
      const cajas = [...document.querySelectorAll(SELECTOR_CAJAS)].filter((el) => el.getClientRects().length);
      const r = cajas.length ? cajas[cajas.length - 1].getBoundingClientRect() : null;
      const ventana = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
      let foco = null;
      if (focoSel) {
        const els = [...document.querySelectorAll(focoSel)];
        const ahora = performance.now();
        if (els.length) {
          existio = true;
          sinFoco = 0;
          foco = unionVisible(els);
        } else if (existio) {
          if (!sinFoco) sinFoco = ahora;
          else if (ahora - sinFoco > 1500) soltar.current?.();
        } else if (ahora - inicio > 6000) soltar.current?.();
      }
      setZona((z) => (mismoRect(z.ventana, ventana) && mismoRect(z.foco, foco) ? z : { ventana, foco }));
      raf = requestAnimationFrame(mirar);
    };
    mirar();
    return () => cancelAnimationFrame(raf);
  }, [activo, focoSel]);
  return zona;
}

// Ancho útil SIN la barra de desplazamiento (con innerWidth el globo quedaba
// debajo de ella, cortado a la derecha).
const medirPantalla = () => ({ w: document.documentElement.clientWidth || window.innerWidth, h: window.innerHeight });
function usePantalla() {
  const [p, setP] = useState(medirPantalla);
  useEffect(() => {
    const f = () => setP(medirPantalla());
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return p;
}

// Lo que ocupan la muesca y la barra de inicio (env(safe-area-inset-*)),
// medido con un elemento de prueba: el aura va pegada abajo sin taparlas.
function useBordesSeguros() {
  const [b, setB] = useState({ arriba: 0, abajo: 0 });
  useEffect(() => {
    const el = document.createElement("div");
    el.style.cssText =
      "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)";
    document.body.appendChild(el);
    const medir = () => {
      const cs = getComputedStyle(el);
      const n = { arriba: parseFloat(cs.paddingTop) || 0, abajo: parseFloat(cs.paddingBottom) || 0 };
      setB((v) => (v.arriba === n.arriba && v.abajo === n.abajo ? v : n));
    };
    medir();
    window.addEventListener("resize", medir);
    return () => {
      window.removeEventListener("resize", medir);
      el.remove();
    };
  }, []);
  return b;
}

// Safari del iPhone/iPad en el navegador (no la app instalada): lo fijo en
// pantalla termina donde empieza su barra flotante de la dirección, y lo
// que baja de ahí se corta en el aire. Ahí Don Peje no se asoma desde
// abajo: queda entero por encima de la barra.
const SAFARI_IOS = (() => {
  if (typeof navigator === "undefined") return false;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let instalada = !!navigator.standalone;
  try {
    instalada = instalada || window.matchMedia("(display-mode: standalone)").matches;
  } catch {
    /* sin matchMedia */
  }
  return ios && !instalada;
})();

// Lo que va entendiendo el micrófono, con tope: se queda con lo último
// (desde el inicio de una palabra) y lo anterior se cambia por "…", para
// no llenar el globo ni llegar al aura.
export function recorteTranscripcion(t, tope) {
  const s = String(t || "").replace(/\s+/g, " ").trim();
  if (s.length <= tope) return s;
  const cola = s.slice(s.length - tope);
  const corte = cola.indexOf(" ");
  return `…${corte > 0 && corte < 16 ? cola.slice(corte + 1) : cola}`;
}

// Pitidos de robot mientras escribe (Web Audio; recién tras un toque).
function usePitidos(activo) {
  const ctx = useRef(null);
  const despertar = useCallback(() => {
    try {
      if (!ctx.current) ctx.current = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.current.state === "suspended") ctx.current.resume();
    } catch {
      /* sin audio */
    }
  }, []);
  const pitido = useCallback(() => {
    const c = ctx.current;
    if (!activo || !c || c.state !== "running") return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "square";
    o.frequency.value = 480 + Math.random() * 320;
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.035, c.currentTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.05);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.06);
  }, [activo]);
  // iPhone: con el audio de la página encendido, el dictado no oye el
  // micrófono. Se pausa antes de escuchar.
  const pausar = useCallback(() => {
    try {
      if (ctx.current && ctx.current.state === "running") ctx.current.suspend();
    } catch {
      /* sin audio */
    }
  }, []);
  return { despertar, pitido, pausar };
}

// Forma de la nube pixelada (esquinas en escalón) con la cola hacia Don
// Peje: abajo (globo encima de él) o arriba (globo debajo).
function formaNube(colaX, colaAbajo) {
  const X = `${Math.round(colaX)}px`;
  const c = (dx) => `calc(${X} ${dx < 0 ? "-" : "+"} ${Math.abs(dx)}px)`;
  if (colaAbajo) {
    const B = "calc(100% - 14px)";
    const b = (d) => `calc(100% - ${14 - d}px)`;
    return `polygon(0 8px, 4px 8px, 4px 4px, 8px 4px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px,
      calc(100% - 4px) 8px, 100% 8px, 100% calc(100% - 22px), calc(100% - 4px) calc(100% - 22px), calc(100% - 4px) calc(100% - 18px),
      calc(100% - 8px) calc(100% - 18px), calc(100% - 8px) ${B}, ${c(14)} ${B}, ${c(14)} ${b(4)}, ${c(9)} ${b(4)}, ${c(9)} ${b(9)},
      ${c(4)} ${b(9)}, ${c(4)} 100%, ${c(-4)} 100%, ${c(-4)} ${b(9)}, ${c(-9)} ${b(9)}, ${c(-9)} ${b(4)}, ${c(-14)} ${b(4)},
      ${c(-14)} ${B}, 8px ${B}, 8px calc(100% - 18px), 4px calc(100% - 18px), 4px calc(100% - 22px), 0 calc(100% - 22px))`;
  }
  return `polygon(0 22px, 4px 22px, 4px 18px, 8px 18px, 8px 14px, ${c(-14)} 14px, ${c(-14)} 10px, ${c(-9)} 10px, ${c(-9)} 5px,
    ${c(-4)} 5px, ${c(-4)} 0, ${c(4)} 0, ${c(4)} 5px, ${c(9)} 5px, ${c(9)} 10px, ${c(14)} 10px, ${c(14)} 14px,
    calc(100% - 8px) 14px, calc(100% - 8px) 18px, calc(100% - 4px) 18px, calc(100% - 4px) 22px, 100% 22px,
    100% calc(100% - 8px), calc(100% - 4px) calc(100% - 8px), calc(100% - 4px) calc(100% - 4px), calc(100% - 8px) calc(100% - 4px),
    calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 4px), 4px calc(100% - 4px), 4px calc(100% - 8px), 0 calc(100% - 8px))`;
}

// La misma nube, en píxeles, para dibujarla con SVG (borde neón, fondo con
// líneas y brillo). El brillo con "filter: drop-shadow" sobre el globo no
// se veía en los celulares (Safari/Chrome móvil no lo pintan sobre un
// recorte con clip-path); el filtro dentro de un SVG sí se ve en todos.
function puntosNube(w, h, colaX, colaAbajo) {
  const X = Math.round(colaX);
  const p = colaAbajo
    ? [
        [0, 8], [4, 8], [4, 4], [8, 4], [8, 0], [w - 8, 0], [w - 8, 4], [w - 4, 4], [w - 4, 8], [w, 8],
        [w, h - 22], [w - 4, h - 22], [w - 4, h - 18], [w - 8, h - 18], [w - 8, h - 14],
        [X + 14, h - 14], [X + 14, h - 10], [X + 9, h - 10], [X + 9, h - 5], [X + 4, h - 5], [X + 4, h],
        [X - 4, h], [X - 4, h - 5], [X - 9, h - 5], [X - 9, h - 10], [X - 14, h - 10], [X - 14, h - 14],
        [8, h - 14], [8, h - 18], [4, h - 18], [4, h - 22], [0, h - 22],
      ]
    : [
        [0, 22], [4, 22], [4, 18], [8, 18], [8, 14], [X - 14, 14], [X - 14, 10], [X - 9, 10], [X - 9, 5],
        [X - 4, 5], [X - 4, 0], [X + 4, 0], [X + 4, 5], [X + 9, 5], [X + 9, 10], [X + 14, 10], [X + 14, 14],
        [w - 8, 14], [w - 8, 18], [w - 4, 18], [w - 4, 22], [w, 22], [w, h - 8], [w - 4, h - 8], [w - 4, h - 4],
        [w - 8, h - 4], [w - 8, h], [8, h], [8, h - 4], [4, h - 4], [4, h - 8], [0, h - 8],
      ];
  return p.map(([x, y]) => `${x},${y}`).join(" ");
}

// El cuadro retro de Don Peje (sin cola): las mismas esquinas en escalón.
const FORMA_CUADRO = `polygon(0 8px, 4px 8px, 4px 4px, 8px 4px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px,
  calc(100% - 4px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 4px) calc(100% - 8px), calc(100% - 4px) calc(100% - 4px),
  calc(100% - 8px) calc(100% - 4px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 4px), 4px calc(100% - 4px), 4px calc(100% - 8px), 0 calc(100% - 8px))`;
function puntosCuadro(w, h) {
  const p = [
    [0, 8], [4, 8], [4, 4], [8, 4], [8, 0], [w - 8, 0], [w - 8, 4], [w - 4, 4], [w - 4, 8], [w, 8],
    [w, h - 8], [w - 4, h - 8], [w - 4, h - 4], [w - 8, h - 4], [w - 8, h], [8, h], [8, h - 4], [4, h - 4], [4, h - 8], [0, h - 8],
  ];
  return p.map(([x, y]) => `${x},${y}`).join(" ");
}

function NubeSvg({ ancho, alto, puntos }) {
  return (
    <svg className="tz-guia-nube-svg" width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true">
      <defs>
        <filter id="tz-nube-brillo" filterUnits="userSpaceOnUse" x={-24} y={-24} width={ancho + 48} height={alto + 48}>
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <pattern id="tz-nube-lineas" width="3" height="3" patternUnits="userSpaceOnUse">
          <rect className="tz-nube-linea" width="3" height="1" />
        </pattern>
      </defs>
      <polygon className="tz-nube-halo" points={puntos} filter="url(#tz-nube-brillo)" />
      <polygon className="tz-nube-fondo" points={puntos} />
      <polygon points={puntos} fill="url(#tz-nube-lineas)" />
      <polygon className="tz-nube-borde" points={puntos} />
    </svg>
  );
}

// Abrir el chat desde otra pantalla (detail: { texto } para preguntar algo
// de una vez) y pedir la mejora del plan o la membresía (detail: { destino:
// 'plan' | 'membresia' }; lo escucha la pantalla que sabe abrir el pago).
export const EVENTO_CHAT_DONPEJE = "tz-donpeje-chat";
export const EVENTO_MEJORAR_DONPEJE = "tz-donpeje-mejorar";
// Lo que va pasando con el dictado, en la burbuja (useEscucha `etapa`).
const ETAPA_ESCUCHA = {
  sonido: "Te oigo…",
  voz: "Te estoy entendiendo…",
};
// Otra pantalla le hace decir algo (y lo anota en la conversación):
// detail { texto, yo?: lo que hizo el usuario, emocion?, accion? }.
export const EVENTO_DECIR_DONPEJE = "tz-donpeje-decir";
const SIN_PASOS = [];

// sinGuia: solo charla y chat (p. ej. en el dashboard), sin pasos de guía.
// Modo tienda (Caja, cliente dentro de una tienda):
//   contextoExtra(dicho, antes) → { nombre, productos, grupos, pendiente, carrito }
//     para la IA (antes: lo último que dijo el usuario, del más viejo al más nuevo).
//   onPedido({ agregar, preguntas, abrir_carrito }) → la tienda lo aplica.
//   buscarLocal(dicho) → { texto, pedido } sin IA (o sin consultas), o null.
// Minúsculas, sin tildes ni signos.
const normalizar = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export default function GuiaDonPeje({
  rol = "admin",
  negocioId,
  nombre = "",
  pausada = false,
  sinGuia = false,
  contextoExtra = null,
  onPedido = null,
  buscarLocal = null,
  resolverLocal = null,
  onDirectorio = null,
  // Acciones (admin): prepararAcciones(acciones) → { texto, ejecutar() → Promise<{ texto, ok }> }
  // o { elegir() } si hay que escoger el producto (carrusel). Se guarda con
  // el Ok del usuario, o directo si activó "Guardar sin preguntarme".
  prepararAcciones = null,
}) {
  const pasosRol = sinGuia ? SIN_PASOS : PASOS[rol] || SIN_PASOS;
  const pantalla = usePantalla();
  const movil = pantalla.w < 640;
  const auraTam = movil ? 92 : 108;
  const bordes = useBordesSeguros();

  const [guia, setGuia] = useState(null); // { paso, terminada, dormido }
  // Paso que pidió por su cuenta ("llévame a…"): solo ese, no toda la guía.
  const [pasoSuelto, setPasoSuelto] = useState(null);
  const [oculta, setOculta] = useState(false);
  const [estado, setEstado] = useState(null); // al empezar: fija la lista de pasos
  const [estadoAhora, setEstadoAhora] = useState(null); // lo que tiene ahora (paso hecho)
  const [fase, setFase] = useState(null); // { clave: 'base' | 's0'… | 'ventana', pista }
  const [interactuo, setInteractuo] = useState(false); // ya empezó a hacer el paso
  const [expandido, setExpandido] = useState(false); // tocó la pista: el globo completo
  const [perdido, setPerdido] = useState(false); // lo enfocado se fue (espera un momento)
  const [modo, setModo] = useState(null); // 'guia' | 'charla' | 'dormido'
  const [indice, setIndice] = useState(0);
  const [rect, setRect] = useState(null);
  const [mensaje, setMensaje] = useState(null); // { texto, emocion } (respuesta libre)
  const [oido, setOido] = useState(""); // lo que entendió del micrófono
  const [escrito, setEscrito] = useState("");
  const [sonido, setSonido] = useState(leerSonido);
  const [velocidad, setVelocidad] = useState(velocidadVoz);
  // La conversación del cuadro (como un chat): { id, de: 'peje' | 'yo', texto, clave }.
  const [hilo, setHilo] = useState([]);
  // Chat con Don Peje.
  const [chatAbierto, setChatAbierto] = useState(false);
  const [anclaChat, setAnclaChat] = useState(null); // su lugar en la cabecera del chat
  const [historial, setHistorial] = useState([]);
  const [pensando, setPensando] = useState(false);
  const claveHist = useRef(null);
  const historialRef = useRef([]);
  historialRef.current = historial;
  // IA del mes (0213: donpeje_ia_mi_uso). null = sin IA (responde lo local).
  const [ia, setIa] = useState(null);
  const motor = useRef(null);
  // Tema elegido (en la cuenta: mi_guia_guardar "mascota_tema"); se usa solo
  // si su plan lo incluye (si no, el de siempre).
  const [tema, setTema] = useState(TEMA_BASE);
  const { despertar: despertarAudio, pitido, pausar: pausarAudio } = usePitidos(sonido);
  const primerNombre = (nombre || "").split(" ")[0] || "amigo";

  const pasos = useMemo(() => (estado ? pasosRol.filter((p) => !p.hecho || !p.hecho(estado)) : []), [pasosRol, estado]);
  const paso = modo === "guia" ? pasos[indice] : null;
  // Haciendo el paso: él se corre al costado y el globo queda en una línea.
  const trabajando = !!(paso && rect && !mensaje && !expandido && fase && (interactuo || fase.clave !== "base"));
  // Alto real del globo (para ubicarlo y no salirse de la pantalla).
  const globoRef = useRef(null);
  const [altoGlobo, setAltoGlobo] = useState(0);
  useLayoutEffect(() => {
    const el = globoRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => setAltoGlobo(el.offsetHeight));
    ro.observe(el);
    setAltoGlobo(el.offsetHeight);
    return () => ro.disconnect();
  });
  // Fuera del chat Don Peje es el aura (AuraDonPeje) con su cuadro en la
  // esquina: su lugar se calcula al dibujar (abajo, en el render).
  // En el chat: chiquito en la cabecera (el mismo robot, sin cargar otro).
  const enChat = !!(chatAbierto && anclaChat);
  // Con un modal o una escena encima (o pausada) se hace a un lado para no
  // estorbar; el globo sigue (menos en las escenas, que traen su propia
  // pregunta). En la compu conserva su tamaño y se va al margen libre junto
  // a la ventana; en el celular se achica y se asoma por el borde (cara y
  // llantas delanteras a la vista). Arriba o abajo: donde no tape lo que
  // te está mostrando (el foco, p. ej. los stocks que cambió).
  const hayVentana = useHayVentana();
  // Dormido no se mueve: se queda echado en su lugar aunque se abra una ventana.
  const tapado = !!((hayVentana || pausada) && !enChat && !(paso && rect) && modo !== "dormido");
  const [foco, setFoco] = useState(null); // selector de lo que te muestra
  const zona = useZonaTapada(tapado, foco, () => setFoco(null));
  const tam = enChat ? anclaChat.w : auraTam;
  const tamH = enChat ? Math.round(tam * 1.15) : tam;

  // Se vuelve a leer al abrir el chat y antes de responder si parecía
  // apagada (el superadmin la pudo prender con la app ya abierta).
  const iaLeida = useRef(0);
  const leerIa = useCallback(() => {
    iaLeida.current = Date.now();
    return supabase
      .rpc("donpeje_ia_mi_uso")
      .then(({ data, error }) => {
        const v = !error && data && typeof data.limite === "number" ? data : null;
        setIa(v);
        return v;
      })
      .catch(() => {
        setIa(null);
        return null;
      });
  }, []);
  useEffect(() => {
    leerIa();
  }, [leerIa]);

  // ---- Cargar progreso, si se muestra y lo que ya tiene el negocio.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [g, e] = await Promise.all([
        supabase.rpc("mi_guia_leer").then(({ data, error }) => (error ? {} : data || {})),
        leerEstado(rol, negocioId),
      ]);
      if (!vivo) return;
      try {
        const { data: s } = await supabase.auth.getSession();
        claveHist.current = claveChat(s?.session?.user?.id, rol);
        const guardado = JSON.parse(localStorage.getItem(claveHist.current) || "[]");
        if (vivo && Array.isArray(guardado)) setHistorial(guardado);
      } catch {
        /* sin almacenamiento */
      }
      if (!vivo) return;
      const mio = g?.[rol] || {};
      setGuia(mio);
      setOculta(false); // el aura siempre está (ya no se oculta desde Configuraciones)
      if (g?.mascota_tema?.tema) setTema(g.mascota_tema.tema);
      setEstado(e);
      setEstadoAhora(e);
      setModo(sinGuia || mio.terminada || mio.dormido ? "dormido" : "guia");
    })();
    return () => {
      vivo = false;
    };
  }, [rol, negocioId]);

  const temaEnUso = temaPermitido(tema, ia?.nivel) ? tema : TEMA_BASE;
  useEffect(() => {
    motor.current?.tema?.(temaDe(temaEnUso));
  }, [temaEnUso]);
  const elegirTema = useCallback((id) => {
    setTema(id);
    supabase.rpc("mi_guia_guardar", { p_rol: "mascota_tema", p_estado: { tema: id } }).then(() => {});
    motor.current?.hacer?.("celebrar");
  }, []);

  // Mostrar / ocultar desde Configuraciones.
  useEffect(() => {
    const f = (e) => setOculta(!e.detail?.visible);
    window.addEventListener(EVENTO_MASCOTA, f);
    return () => window.removeEventListener(EVENTO_MASCOTA, f);
  }, []);

  // Retoma donde quedó.
  useEffect(() => {
    if (!pasos.length || !guia?.paso) return;
    const i = pasos.findIndex((p) => p.id === guia.paso);
    if (i > 0) setIndice(i);
    // solo al cargar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pasos.length]);

  const guardar = useCallback(
    (cambios) => {
      setGuia((g) => {
        const nuevo = { ...(g || {}), ...cambios };
        // sinGuia (dashboard): solo charla; no toca el avance de la guía.
        if (!sinGuia) supabase.rpc("mi_guia_guardar", { p_rol: rol, p_estado: nuevo }).then(() => {});
        return nuevo;
      });
    },
    [rol, sinGuia]
  );

  // Vuelve a leer lo que tiene el negocio (al guardar algo o al salir de un
  // subpaso): si el paso quedó hecho, lo celebra y sigue.
  const refrescarEstado = useCallback(async () => {
    const e = await leerEstado(rol, negocioId);
    setEstadoAhora(e);
    return e;
  }, [rol, negocioId]);
  const refrescarRef = useRef(refrescarEstado);
  refrescarRef.current = refrescarEstado;
  useEffect(() => {
    const f = () => refrescarRef.current();
    window.addEventListener(EVENTO_GUIA_CAMBIO, f);
    return () => window.removeEventListener(EVENTO_GUIA_CAMBIO, f);
  }, []);

  // ---- Cada paso: abre lo que hace falta, busca el objetivo y lo sigue.
  // Enfoca el subpaso más avanzado que se cumple (`cuando`), o la ventana que
  // se abrió encima (p. ej. Productos), o el objetivo del paso; el marco
  // agrupa todo lo de ese momento (el campo y su botón).
  // Si lo que señala no existe en esta pantalla (p. ej. las gemas sin saldo),
  // ese paso se salta solo. Si ya lo vio y desaparece (cerró la pantalla),
  // se va a dormir esperando (salirRef).
  const pasarRef = useRef(null);
  const salirRef = useRef(null);
  const grupoRef = useRef([]);
  const ultimaInteraccion = useRef(0);
  useEffect(() => {
    grupoRef.current = [];
    setRect(null);
    setFase(null);
    setInteractuo(false);
    setExpandido(false);
    setPerdido(false);
    if (!paso) return undefined;
    let vivo = true;
    let cuadro = 0;
    if (paso.abrir) abrir(paso.abrir);
    const inicio = performance.now();
    let vistoAlguna = false;
    let sinNada = 0;
    let claveAnt = null;
    let previas = null; // ventanas que ya estaban (no son de este paso)
    const seguir = () => {
      if (!vivo) return;
      const ahora = performance.now();
      if (!previas && ahora - inicio > 400) previas = new Set(document.querySelectorAll(".tz-modal"));
      const base = buscar(paso.objetivo);
      let grupo = [];
      let clave = "base";
      let pista = paso.pista;
      const subs = paso.subpasos || [];
      for (let i = subs.length - 1; i >= 0; i -= 1) {
        if (document.querySelector(subs[i].cuando)) {
          grupo = buscar(subs[i].objetivo || subs[i].cuando);
          if (grupo.length) {
            clave = `s${i}`;
            pista = subs[i].pista || pista;
          }
          break;
        }
      }
      if (!grupo.length && base.length && previas) {
        const ventanas = [...document.querySelectorAll(".tz-modal")].filter(
          (m) => !previas.has(m) && !m.classList.contains("tz-dp-chat") && m.getClientRects().length
        );
        const v = ventanas[ventanas.length - 1];
        if (v && !base.some((b) => v.contains(b))) {
          grupo = [v];
          clave = "ventana";
          pista = paso.pistaVentana || PISTA_VENTANA;
        }
      }
      if (!grupo.length) grupo = base;
      grupoRef.current = grupo;
      if (grupo.length) {
        if (!vistoAlguna) grupo[0].scrollIntoView({ block: "center", behavior: "smooth" });
        vistoAlguna = true;
        if (sinNada) setPerdido(false);
        sinNada = 0;
        if (clave !== claveAnt) {
          // Salió de un subpaso o de su ventana: ¿ya lo hizo?
          if (claveAnt && claveAnt !== "base") refrescarRef.current?.();
          // Cerró la ventana de un paso que solo muestra algo: ya lo vio.
          if (claveAnt === "ventana" && clave === "base" && !paso.hecho) {
            pasarRef.current?.();
            return;
          }
          if (claveAnt === "ventana") setInteractuo(false);
          if (clave[0] === "s") grupo[grupo.length - 1].scrollIntoView({ block: "nearest", behavior: "smooth" });
          claveAnt = clave;
          setFase({ clave, pista });
        }
        const r = unirRects(grupo);
        setRect((prev) =>
          prev && r && Math.abs(prev.x - r.x) < 1 && Math.abs(prev.y - r.y) < 1 && Math.abs(prev.w - r.w) < 1 && Math.abs(prev.h - r.h) < 1 ? prev : r
        );
      } else if (!vistoAlguna) {
        setRect(null);
        if (!paso.abrir && ahora - inicio > 2600) {
          pasarRef.current?.();
          return;
        }
      } else {
        // Se fue (cerró la pantalla): sin marco, pero él y su pista se
        // quedan como estaban mientras espera un momento.
        if (!sinNada) {
          sinNada = ahora;
          setPerdido(true);
        } else if (ahora - sinNada > 1200) {
          salirRef.current?.();
          return;
        }
      }
      cuadro = requestAnimationFrame(seguir);
    };
    if (paso.objetivo) cuadro = requestAnimationFrame(seguir);
    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
    };
  }, [paso]);

  // Tocar (o enfocar) lo del paso = empezó a hacerlo.
  useEffect(() => {
    if (!paso?.objetivo) return undefined;
    const f = (e) => {
      const t = e.target;
      if (!(t instanceof Element) || t.closest(".tz-guia-globo, .tz-donpeje, .tz-aura-dp")) return;
      if (grupoRef.current.some((el) => el.contains(t))) {
        ultimaInteraccion.current = performance.now();
        setInteractuo(true);
        setExpandido(false);
      }
    };
    document.addEventListener("pointerdown", f, true);
    document.addEventListener("focusin", f, true);
    return () => {
      document.removeEventListener("pointerdown", f, true);
      document.removeEventListener("focusin", f, true);
    };
  }, [paso]);

  // El "¡Hola!" va una vez por turno (el primer despertar del día); después
  // solo "¿Qué necesitas?".
  const [saludo, setSaludo] = useState("¿Qué necesitas?");
  const elegirSaludo = () => {
    const clave = `tz-dp-saludo-${rol}`;
    const hoy = new Date().toDateString();
    let ya = false;
    try {
      ya = localStorage.getItem(clave) === hoy;
      if (!ya) localStorage.setItem(clave, hoy);
    } catch {
      /* sin almacenamiento */
    }
    const pista = esIOS() ? "Toca el aura para hablarme y tócala otra vez para enviar." : "Mantén presionada el aura para hablarme.";
    setSaludo(ya ? `¿Qué necesitas? ${pista}` : `¡Hola, ${primerNombre}! ¿Qué necesitas? ${pista}`);
  };

  // ---- Lo que dice ahora: una respuesta libre, el paso o el "¿qué necesitas?".
  const texto = useMemo(() => {
    if (mensaje) return mensaje.texto;
    if (paso && trabajando) return (fase?.pista || paso.pista || PISTA).replace("{nombre}", primerNombre);
    if (paso) return paso.texto.replace("{nombre}", primerNombre);
    if (modo === "charla") return saludo;
    return "";
  }, [mensaje, paso, modo, trabajando, fase, saludo]);
  const claveTexto = mensaje ? `m-${mensaje.id}` : paso ? (trabajando ? `c-${paso.id}-${fase?.clave}` : `p-${paso.id}`) : modo;

  useEffect(() => {
    if (!texto) return undefined;
    setEscrito("");
    let i = 0;
    const m = motor.current;
    if (mensaje) {
      m?.emocion(mensaje.emocion || "normal");
      if (mensaje.accion) m?.hacer(mensaje.accion);
    } else if (paso) {
      m?.emocion(paso.emocion || "normal");
      if (trabajando) {
        /* solo observa */
      } else if (paso.accion) m?.hacer(paso.accion);
      else if (paso.objetivo) m?.hacer("senalar");
    } else {
      m?.emocion("feliz");
    }
    const t = setInterval(() => {
      i += 1;
      setEscrito(texto.slice(0, i));
      // Sin sonido de escritura: ahora habla con su voz (vozDonPeje.js).
      if (i % 2 === 0) motor.current?.hablar(0.35 + Math.random() * 0.6);
      if (i >= texto.length) {
        clearInterval(t);
        motor.current?.hablar(0);
      }
    }, 26);
    return () => {
      clearInterval(t);
      motor.current?.hablar(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveTexto, texto, pitido]);
  const escribiendo = escrito.length < texto.length;

  // Cada cosa que dice entra al cuadro como un mensaje (a la izquierda). Los
  // pasos de la guía se reemplazan entre sí (no se acumulan) y el «Déjame
  // pensar…» se cambia por la respuesta. Al dormirse, el cuadro se vacía.
  const temporal = !!mensaje?.temporal;
  useLayoutEffect(() => {
    if (!texto || !modo || modo === "dormido") return;
    const esGuia = (c) => /^[pc]-/.test(c || "");
    setHilo((h) => {
      const i = h.findIndex((m) => m.clave === claveTexto);
      if (i >= 0) return h[i].texto === texto ? h : h.map((m, j) => (j === i ? { ...m, texto } : m));
      const base = h.filter((m) => !m.temporal && !(esGuia(claveTexto) && esGuia(m.clave)));
      return [...base, { id: `${claveTexto}-${Date.now()}`, de: "peje", texto, clave: claveTexto, temporal }].slice(-12);
    });
  }, [claveTexto, texto, modo, temporal]);
  useEffect(() => {
    if (modo === "dormido") setHilo([]);
  }, [modo]);
  const agregarYo = (t) => setHilo((h) => [...h.filter((m) => !m.temporal), { id: `yo-${Date.now()}`, de: "yo", texto: t }].slice(-12));

  // ---- Posiciones.
  // El robot (solo en la cabecera del chat). El aura se ubica en el render.
  const donPos = useMemo(
    () => (enChat ? { x: Math.round(anclaChat.x), y: Math.round(anclaChat.y + anclaChat.h - tamH) } : { x: 0, y: pantalla.h - tam }),
    [pantalla, tam, tamH, enChat, anclaChat]
  );

  // La pose de "observando", mirando hacia el marco (o, escondido, hacia la pantalla).
  const ladoObserva =
    tapado && modo !== "dormido"
      ? donPos.x + tam / 2 > pantalla.w / 2
        ? -1
        : 1
      : !enChat && trabajando && rect
        ? donPos.x + tam / 2 < rect.x + rect.w / 2
          ? 1
          : -1
        : 0;
  useEffect(() => {
    motor.current?.observar?.(ladoObserva);
  }, [ladoObserva]);

  // Mira hacia el objetivo (o, escondido, a lo que te muestra).
  const mirarA = rect || (tapado ? zona.foco : null);
  useEffect(() => {
    const m = motor.current;
    if (!m || enChat) return;
    if (!mirarA) {
      m.mirar(0, 0);
      return;
    }
    const cx = mirarA.x + mirarA.w / 2 - (donPos.x + tam / 2);
    const cy = mirarA.y + mirarA.h / 2 - (donPos.y + tamH * 0.4);
    m.mirar(cx / (pantalla.w / 2), cy / (pantalla.h / 2));
  }, [mirarA, donPos, pantalla, tam, tamH, enChat]);

  // ---- Acciones.
  // extra.confirmar = { etiqueta?, alConfirmar } → muestra el botón "Ok"
  // (solo cuando pide tu aprobación: descargar, exportar…). Sin él, en la
  // charla no hay botón: el mensaje queda hasta lo siguiente que digas.
  const finTimer = useRef(null);
  const decir = (texto2, extra = {}) => {
    clearTimeout(finTimer.current);
    setMensaje({ id: Date.now(), texto: texto2, ...extra });
  };
  // Lo concretó: lo dice, agradece y se esconde a dormir (si no le habla antes).
  const dormirLuego = (ms) => {
    clearTimeout(finTimer.current);
    finTimer.current = setTimeout(() => {
      if (chatAbiertoRef.current) return;
      setMensaje(null);
      setOido("");
      guardar({ dormido: true });
      setModo((m) => (m === "charla" ? "dormido" : m));
    }, ms);
  };
  const terminarYDormir = (texto2, extra = {}) => {
    decir(texto2, { emocion: "feliz", accion: "celebrar", ...extra });
    dormirLuego(2600 + texto2.length * 45);
  };
  useEffect(() => () => clearTimeout(finTimer.current), []);

  const dormir = useCallback(() => {
    setMensaje(null);
    setOido("");
    abrir({ cerrar: true });
    guardar({ dormido: true });
    setModo("dormido");
  }, [guardar]);
  const dormirRef = useRef(dormir);
  dormirRef.current = dormir;

  const avanzar = () => {
    despertarAudio();
    if (escribiendo) {
      setEscrito(texto);
      motor.current?.hablar(0);
      return;
    }
    if (mensaje) {
      // En la charla, tocar el texto ya no lo borra (ni vuelve al saludo).
      if (modo !== "guia" && !mensaje.confirmar) return;
      setMensaje(null);
      setOido("");
      return;
    }
    pasarPaso();
  };
  const confirmar = () => {
    despertarAudio();
    const c = mensaje?.confirmar;
    // Mientras lo hace ("Guardando…"), no vuelve al saludo.
    if (c?.espera) decir(c.espera, { emocion: "normal", accion: null });
    else setMensaje(null);
    setOido("");
    c?.alConfirmar?.();
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    pasarRef.current = pasarPaso;
  });
  // Siguiente paso de la guía (o el final: celebra y se duerme).
  const pasarPaso = () => {
    setMensaje(null);
    if (modo !== "guia") return;
    if (pasoSuelto) {
      terminarSuelto("¡Listo! Gracias 🙌");
      return;
    }
    if (indice >= pasos.length - 1) {
      guardar({ paso: null, terminada: true });
      motor.current?.hacer("celebrar");
      abrir({ cerrar: true });
      setTimeout(dormir, 1600);
      return;
    }
    // Los que ya quedaron hechos mientras tanto, se saltan.
    let j = indice + 1;
    while (j < pasos.length - 1 && estadoAhora && pasos[j].hecho?.(estadoAhora)) j += 1;
    guardar({ paso: pasos[j].id, terminada: false });
    setIndice(j);
  };

  // Fin de un paso suelto: de vuelta a la charla, sin tocar la guía.
  const terminarSuelto = (texto2) => {
    setPasoSuelto(null);
    abrir({ cerrar: true });
    setModo("charla");
    terminarYDormir(texto2, { accion: "asentir" });
  };
  // Abre una pantalla directo (Mis Pedidos, Mensajes, el perfil…): con su
  // "abrir" o tocando su botón. Si no se abre sola, le muestra ese paso.
  const abrirPantalla = async (id) => {
    const p = pasosRol.find((x) => x.id === id);
    if (!p) return;
    await cerrarVentanas();
    if (p.abrir) {
      abrir(p.abrir);
      dormirLuego(3200);
      return;
    }
    const el = p.pantalla && p.objetivo ? document.querySelector(p.objetivo) : null;
    const boton = el && (el.matches("button, a, [role=button]") ? el : el.querySelector("button, a, [role=button]"));
    if (boton) {
      boton.click();
      dormirLuego(3200);
    } else irAPaso(id, { suelto: true });
  };
  // "Llévame a mis pedidos", "abre mensajes"…: con las claves de cada paso,
  // aquí mismo (no gasta tokens).
  const pantallaLocal = (dicho) => {
    const t = normalizar(dicho);
    if (!t || t.split(" ").length > 8) return null;
    if (
      !/\b(llevame|lleva|llevar|ir|vamos|abre|abreme|abrir|muestrame|mostrar|ensename|ver|veo|donde|registra|registrar|registrame|cierra|cerrar|cierrame|configura|configurar|revisa|revisar|entra|entrar)\b/.test(t)
    )
      return null;
    const p = pasosRol.find((x) => (x.claves || []).some((c) => t.includes(c)));
    if (!p) return null;
    return { texto: `¡Vamos! Te llevo a ${p.nombre || "esa pantalla"}.`, accion: "senalar", emocion: "feliz", efecto: "abrir", paso: p.id };
  };
  // Un cambio preparado: con "Guardar" (Ok) o, si lo activó, directo.
  const guardarCambio = async (prep) => {
    const r = await prep.ejecutar();
    anotar({ de: "peje", texto: r.texto });
    // Lo que te muestra (p. ej. los stocks en el Gestor): se acomoda sin taparlo.
    if (r.foco) setFoco(r.foco);
    if (r.ok && !r.parcial) terminarYDormir(r.texto);
    else decir(r.texto, { emocion: r.ok ? "normal" : "triste", accion: r.ok ? "asentir" : "negar" });
  };
  const conAccion = (prep, base = {}) => {
    if (!prep) return null;
    if (prep.elegir) return { ...base, texto: base.texto || "¿Cuál de estos?", hacer: prep.elegir };
    // Nada que guardar (ya estaba así, o no se puede): solo lo dice.
    if (!prep.ejecutar) return { ...base, texto: prep.texto, emocion: "normal" };
    const sinOk = !!guia?.sinOk;
    const lista = prep.texto.includes("\n");
    const texto = `${base.texto ? `${base.texto}${lista ? "\n" : " "}` : ""}${prep.texto}${sinOk ? "" : lista ? "\n¿Lo guardo?" : " ¿Lo guardo?"}`;
    return sinOk
      ? { ...base, texto, hacer: () => guardarCambio(prep) }
      : { ...base, texto, confirmar: { etiqueta: "Guardar", espera: "Guardando…", alConfirmar: () => guardarCambio(prep) } };
  };

  // La IA pidió TODA la guía: primero pregunta (botón Ok), no arranca sola.
  const conOkGuia = (r) =>
    r?.efecto === "guia"
      ? {
          ...r,
          efecto: null,
          texto: `${r.texto ? `${r.texto} ` : ""}¿Te muestro toda la guía? Son unos 2 minutos.`,
          confirmar: { etiqueta: "Ver toda la guía", alConfirmar: () => cerrarVentanas().then(empezarGuia) },
        }
      : r;

  // Salió del paso sin hacerlo (cerró la pantalla): "te espero aquí" y a
  // dormir; al despertarlo retoma este mismo paso. Si era un paso que solo
  // muestra algo y lo acababa de tocar (p. ej. una categoría), ya lo hizo.
  const salirDelPaso = async () => {
    const p = paso;
    const e = await refrescarEstado();
    if (p?.hecho?.(e)) return; // lo celebra el efecto de abajo
    if (pasoSuelto) {
      terminarSuelto("Aquí te dejo. ¿Te ayudo con algo más?");
      return;
    }
    if (!p?.hecho && performance.now() - ultimaInteraccion.current < 2500) {
      pasarRef.current?.();
      return;
    }
    decir("Te espero aquí. Cuando quieras seguir, tócame y retomamos este paso.", { emocion: "normal", accion: "asentir" });
    setTimeout(() => dormirRef.current?.(), 2600);
  };
  useEffect(() => {
    salirRef.current = salirDelPaso;
  });

  // Paso hecho (lo guardó): lo celebra y sigue solo.
  const celebrado = useRef(null);
  const pasoIdRef = useRef(null);
  pasoIdRef.current = paso?.id || null;
  useEffect(() => {
    if (!paso?.hecho || !estadoAhora || celebrado.current === paso.id || !paso.hecho(estadoAhora)) return;
    celebrado.current = paso.id;
    const id = paso.id;
    setExpandido(false);
    decir(paso.listo || (pasoSuelto ? "¡Quedó genial!" : "¡Quedó genial! Sigamos."), { emocion: "feliz", accion: "celebrar" });
    setTimeout(() => {
      if (pasoIdRef.current === id) pasarRef.current?.();
    }, 1900);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoAhora, paso]);

  const empezarGuia = async () => {
    if (sinGuia) return;
    despertarAudio();
    setMensaje(null);
    setOido("");
    const e = await leerEstado(rol, negocioId);
    setEstado(e);
    setEstadoAhora(e);
    celebrado.current = null;
    setPasoSuelto(null);
    setIndice(0);
    guardar({ terminada: false, paso: null, dormido: false });
    setModo("guia");
  };

  const despertar = () => {
    despertarAudio();
    motor.current?.hacer("despertar");
    guardar({ dormido: false });
    elegirSaludo();
    setModo(sinGuia || guia?.terminada ? "charla" : "guia");
    // Lo pudo hacer mientras dormía: si ya está, lo celebra y sigue.
    if (!guia?.terminada) refrescarEstado();
  };

  // Desde Configuraciones: "Repetir la guía" y los sonidos.
  const empezarRef = useRef(empezarGuia);
  empezarRef.current = empezarGuia;
  useEffect(() => {
    const repetir = () => {
      setOculta(false);
      motor.current?.hacer("despertar");
      empezarRef.current();
    };
    const sonidoCambio = (e) => setSonido(!!e.detail?.on);
    // «Mejorar plan / membresía» desde el chat: se abre solo el modal de
    // recarga; Don Peje no abre su cuadro (se queda dormido en su esquina).
    const alMejorar = () => setTimeout(() => dormirRef.current?.(), 0);
    window.addEventListener(EVENTO_GUIA_REPETIR, repetir);
    window.addEventListener(EVENTO_SONIDO, sonidoCambio);
    window.addEventListener(EVENTO_MEJORAR_DONPEJE, alMejorar);
    return () => {
      window.removeEventListener(EVENTO_GUIA_REPETIR, repetir);
      window.removeEventListener(EVENTO_SONIDO, sonidoCambio);
      window.removeEventListener(EVENTO_MEJORAR_DONPEJE, alMejorar);
    };
  }, []);

  // En la charla, si nadie le hace caso, se vuelve a dormir.
  useEffect(() => {
    if (modo !== "charla" || mensaje || chatAbierto) return undefined;
    const t = setTimeout(dormir, 30000);
    return () => clearTimeout(t);
  }, [modo, mensaje, dormir, chatAbierto]);

  // ---- Lo que entiende (micrófono y chat). Hasta que llegue la IA: órdenes
  // simples. Devuelve la respuesta y, si hace falta, qué hacer después.
  const interpretar = (dicho, { imagen } = {}) => {
    if (imagen && !dicho)
      return ia?.activa
        ? { texto: "Ups, no pude ver bien tu foto ahora. ¿Me la mandas otra vez en un ratito?", emocion: "triste" }
        : {
            texto: "¡Buena foto! Todavía no puedo ver imágenes, pero muy pronto podré leerlas (por ejemplo tus boletas) y ayudarte con ellas.",
            accion: "sorpresa",
          };
    if (dicho === null) return { texto: "No pude usar el micrófono. Revisa que la app tenga permiso para escucharte.", emocion: "triste" };
    if (!dicho) return { texto: "No te escuché bien… ¿lo intentas otra vez?" };
    const orden = entenderOrden(dicho);
    if (onPedido && modo !== "guia" && (orden === "siguiente" || abreCarrito(dicho)))
      return { texto: "¡Listo! Aquí está tu pedido: revísalo y confírmalo.", accion: "asentir", emocion: "feliz", pedido: { abrir_carrito: true } };
    if (sinGuia && orden === "guia")
      return { texto: "Aquí solo conversamos 😊. La guía está en la pantalla principal; pregúntame lo que quieras.", accion: "asentir" };
    if (orden === "dormir") return { texto: "¡Hasta luego! Me echo una siestita. Tócame cuando me necesites.", emocion: "feliz", efecto: "dormir" };
    if (orden === "siguiente" || orden === "saltar")
      return modo === "guia" ? { texto: "¡Vamos con el siguiente paso!", accion: "asentir", efecto: "siguiente" } : { texto: "Ahora no estamos en la guía. Si quieres, te la muestro." };
    if (orden === "guia")
      return modo === "guia"
        ? { texto: "¡Ya estamos en la guía! Sigamos con este paso.", accion: "asentir" }
        : /guia|tutorial/.test(normalizar(dicho))
          ? { texto: "¡Claro! Empecemos la guía.", accion: "saludar", emocion: "feliz", efecto: "guia" }
          : {
              texto: "¿Te muestro toda la guía? Son unos 2 minutos. Si buscas algo puntual, dímelo y te llevo directo.",
              accion: "asentir",
              confirmar: { etiqueta: "Ver toda la guía", alConfirmar: () => cerrarVentanas().then(empezarGuia) },
            };
    if (orden === "quien")
      return { texto: "Soy Don Peje, tu robot asistente. Estoy aquí para ayudarte con todo lo que necesites en la app.", accion: "saludar", emocion: "feliz" };
    if (orden === "hola") return { texto: `¡Hola, ${primerNombre}! ¿En qué te ayudo?`, accion: "saludar", emocion: "feliz" };
    if (orden === "gracias") return { texto: "¡De nada! Para eso estoy.", accion: "asentir", emocion: "feliz" };
    if (ia?.activa) return { texto: "Se me cruzaron los cables 🤖 ¿Me lo repites en un ratito?", emocion: "triste" };
    return {
      texto: "Todavía estoy aprendiendo a entender todo lo que me dices. Muy pronto podré responderte y hacer cosas por ti. Por ahora puedo guiarte o echarme una siesta.",
      accion: "negar",
    };
  };

  // ---- IA (DeepSeek, por la Edge Function donpeje-ia). Las órdenes cortas
  // (dormir, siguiente, la guía) se hacen aquí mismo, sin gastar consultas.
  // Devuelve la respuesta, { fallo: true } (usa lo local) o null (no aplica).
  const ordenCorta = (dicho) =>
    (!!dicho && dicho.trim().split(/\s+/).length <= 3 && ["dormir", "siguiente", "saltar", "guia"].includes(entenderOrden(dicho))) ||
    abreCarrito(dicho);
  // En una tienda: "abre el carrito", "quiero pagar"… o "sí" cuando Don Peje
  // acaba de ofrecer mostrarlo. Se hace aquí mismo (no gasta tokens).
  const abreCarrito = (dicho) => {
    if (!onPedido || !dicho) return false;
    const t = dicho
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9ñ ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (t.split(" ").length > 7) return false;
    if (/\b(abre|abrir|abrelo|ver|veamos|muestra|muestrame|mostrar|ensename|revisar)\b.*\b(carrito|pedido|canasta)\b/.test(t)) return true;
    if (/^(quiero )?(pagar|confirmar|terminar|hacer)( (el|mi))?( pedido| compra)?$/.test(t)) return true;
    const ultimo = [...historialRef.current].reverse().find((m) => m.de === "peje")?.texto || "";
    const ofrecio = /(abr|ver|vem|veam|ve |revis|mostr|muestr|ensen)[a-z]*\s+(\S+\s+){0,3}(carrito|pedido)/i.test(
      ultimo.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    );
    return ofrecio && /^(si+|sip|claro|dale|ok|okey|okay|ya|bueno|de una|ya pues|por favor|porfa|abrelo|hazlo|perfecto|esta bien|eso|listo)( (si|claro|por favor|porfa|dale|abrelo|gracias|ya))*$/.test(t);
  };
  const contextoIA = (dicho) => {
    const e = estadoAhora || estado;
    let extra = null;
    try {
      const antes = historialRef.current
        .filter((m) => m.de === "yo" && m.texto)
        .slice(-4)
        .map((m) => m.texto);
      extra = contextoExtra ? contextoExtra(dicho || "", antes) : null;
    } catch {
      extra = null;
    }
    return {
      // El directorio manda { directorio }; la tienda, sus productos.
      ...(extra?.directorio || extra?.gestion ? extra : extra ? { tienda: extra } : {}),
      nombre: primerNombre,
      pantalla: window.location.pathname,
      modo,
      paso: paso?.id || null,
      pasos: pasosRol.map((p) => ({
        id: p.id,
        texto: (p.texto || "").replace("{nombre}", primerNombre),
        hecho: !!(e && p.hecho && p.hecho(e)),
        // Se puede abrir directo (efecto "abrir"), sin pasar por la guía.
        abre: !!(p.pantalla || p.abrir),
      })),
    };
  };
  const preguntarIA = async (dicho, { imagen, voz } = {}) => {
    if (!imagen && (!dicho || ordenCorta(dicho))) return null;
    let uso = ia;
    if (!uso?.activa && Date.now() - iaLeida.current > 10000) uso = await leerIa();
    if (!uso?.activa) return uso?.ia_global && uso.limite === 0 && uso.mejorar ? cupoIA(0, uso.mejorar) : null;
    if (uso.restantes <= 0) return cupoIA(uso.limite, uso.mejorar);
    const mensajes = [
      ...historialRef.current
        .filter((m) => m.texto)
        .slice(-11)
        .map((m) => ({ de: m.de, texto: m.texto })),
      { de: "yo", texto: dicho || "" },
    ];
    try {
      const body = { mensajes, imagen: imagen || null, voz: !!voz, contexto: contextoIA(dicho) };
      let { data, error } = await supabase.functions.invoke("donpeje-ia", { body });
      // 401: la sesión venció. Se renueva una vez y se vuelve a intentar; si
      // no se puede, se lo dice (en vez de "se me cruzaron los cables").
      if (error?.context?.status === 401) {
        const { error: errSesion } = await supabase.auth.refreshSession();
        if (!errSesion) ({ data, error } = await supabase.functions.invoke("donpeje-ia", { body }));
        if (errSesion || error?.context?.status === 401)
          return { texto: "Tu sesión se venció 🔒 Cierra sesión y vuelve a entrar para que pueda pensar contigo.", emocion: "triste", accion: "negar" };
      }
      if (error || !data) return { fallo: true };
      if (data.fuera === "cupo") {
        setIa((a) => a && { ...a, restantes: 0 });
        return cupoIA(data.limite, data.mejorar);
      }
      if (data.fuera) {
        if (data.fuera === "apagada") leerIa();
        return { fallo: true };
      }
      if (data.uso)
        setIa(
          (a) =>
            a &&
            (data.uso.tokens !== undefined
              ? { ...a, ...data.uso } // 0215: tokens del mes, restantes y ≈ consultas
              : { ...a, consultas: data.uso.consultas, restantes: Math.max(data.uso.limite - data.uso.consultas, 0) })
        );
      // Directorio: llevarlo a una tienda / categoría o mostrarle opciones.
      const dir = onDirectorio && (data.ir || data.opciones) ? { ir: data.ir || null, opciones: data.opciones || null } : null;
      // Cambios que pidió (admin): se muestran y se guardan con su Ok.
      const conAcciones = prepararAcciones && data.acciones?.length ? conAccion(prepararAcciones(data.acciones), data) : null;
      if (conAcciones) return conAcciones;
      // Invita a mejorar (botón en el chat) solo si el que paga es él.
      return {
        ...data,
        ...(dir ? { hacer: () => onDirectorio(dir) } : {}),
        mejorar: data.invitar_mejora && (data.mejorar === "plan" || data.mejorar === "membresia") ? data.mejorar : null,
      };
    } catch {
      return { fallo: true };
    }
  };
  // Sin consultas (o su plan no las trae): lo invita a mejorar.
  const cupoIA = (limite, mejorar) => {
    const como =
      mejorar === "plan"
        ? "Mejora tu plan"
        : mejorar === "membresia"
          ? "Mejora tu membresía"
          : mejorar === "admin"
            ? "Pídele a tu admin que mejore el plan"
            : "";
    const que = mejorar === "membresia" ? "membresía" : "plan";
    return {
      texto:
        limite > 0
          ? `Se acabaron tus consultas de este mes 🙈.${como ? ` ${como} y seguimos conversando de todo lo que necesites.` : ""} Mientras tanto entiendo órdenes simples: la guía, siguiente o dormir.`
          : `Tu ${que} todavía no incluye consultas conmigo.${como ? ` ${como} y te respondo todo lo que quieras.` : ""}`,
      emocion: "triste",
      cupo: true,
      mejorar: mejorar === "plan" || mejorar === "membresia" ? mejorar : null,
    };
  };
  // Sin IA (o sin consultas) en una tienda: busca los productos aquí mismo.
  const conBusquedaLocal = (r, dicho) => {
    if (!buscarLocal || !dicho || (r && !r.cupo) || entenderOrden(dicho) !== "otra" || abreCarrito(dicho)) return r;
    const loc = buscarLocal(dicho);
    if (!loc) return r;
    return r?.cupo
      ? { ...loc, mejorar: r.mejorar, texto: `${loc.texto} (Ya no te quedan consultas: te ayudo solo buscando en la tienda.)` }
      : loc;
  };

  // La IA lo manda a un paso de la guía: si ya lo hizo, solo abre esa
  // pantalla; si no, la guía sigue desde ese paso.
  // suelto: solo ESE paso (lo que pidió); al terminarlo, vuelve a la charla
  // en vez de seguir con toda la guía.
  const irAPaso = async (id, { suelto = false } = {}) => {
    const p = pasosRol.find((x) => x.id === id);
    if (!p) return;
    await cerrarVentanas();
    const e = await leerEstado(rol, negocioId);
    if (p.hecho?.(e)) {
      if (p.abrir) abrir(p.abrir);
      return;
    }
    if (suelto) {
      despertarAudio();
      setMensaje(null);
      setOido("");
      setEstado(e);
      setEstadoAhora(e);
      celebrado.current = null;
      const lista = pasosRol.filter((x) => !x.hecho || !x.hecho(e));
      setIndice(Math.max(0, lista.findIndex((x) => x.id === id)));
      setPasoSuelto(id);
      guardar({ dormido: false });
      setModo("guia");
      return;
    }
    setPasoSuelto(null);
    despertarAudio();
    setMensaje(null);
    setOido("");
    setEstado(e);
    setEstadoAhora(e);
    celebrado.current = null;
    const lista = pasosRol.filter((x) => !x.hecho || !x.hecho(e));
    setIndice(Math.max(0, lista.findIndex((x) => x.id === id)));
    guardar({ terminada: false, paso: id, dormido: false });
    setModo("guia");
  };

  // Todo lo conversado (globo o chat) queda en el historial.
  const anotar = (...mensajes) => {
    setHistorial((h) => {
      const nuevo = [...h, ...mensajes.map((m, i) => ({ id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`, t: Date.now(), ...m }))].slice(
        -MAX_HISTORIAL
      );
      if (claveHist.current) guardarHistorial(claveHist.current, nuevo);
      return nuevo;
    });
  };
  const borrarHistorial = () => {
    setHistorial([]);
    try {
      if (claveHist.current) localStorage.removeItem(claveHist.current);
    } catch {
      /* sin almacenamiento */
    }
  };

  const hacerEfecto = (efecto, pasoId) => {
    // Lo que pidió y nada más: el paso suelto, o la pantalla directo.
    if (efecto === "paso") irAPaso(pasoId, { suelto: true });
    if (efecto === "abrir") abrirPantalla(pasoId);
    if (efecto === "dormir") setTimeout(dormir, 2600);
    if (efecto === "siguiente") {
      setMensaje(null);
      setOido("");
      pasarPaso();
    }
    if (efecto === "guia") cerrarVentanas().then(empezarGuia);
  };

  // En el chat: piensa un momento, responde ahí y, si la orden lo pide,
  // sale del chat para hacerla.
  const chatAbiertoRef = useRef(false);
  chatAbiertoRef.current = chatAbierto;
  const cerrarChatRef = useRef(null);
  const responderEnChat = async (dicho, extra = {}) => {
    setPensando(true);
    const t0 = performance.now();
    // Lo que se resuelve aquí mismo (abrir una tienda, una pantalla) no gasta tokens.
    const local = dicho && !extra.imagen ? pantallaLocal(dicho) || resolverLocal?.(dicho) : null;
    const ai = local ? null : await preguntarIA(dicho, extra);
    const r = conOkGuia(local || conBusquedaLocal(ai && !ai.fallo ? ai : null, dicho) || interpretar(dicho, extra));
    // Lo local piensa un momento (para que se sienta natural); la IA ya tardó.
    setTimeout(() => {
      setPensando(false);
      anotar({ de: "peje", texto: r.texto, accion: r.accion, emocion: r.emocion, ...(r.mejorar ? { mejorar: r.mejorar } : {}) });
      // Le habló por voz: le responde con su voz (si no la apagó).
      if (extra.voz && sonidoRef.current) hablar(r.texto);
      // Algo que hacer fuera del chat (una tienda, opciones, aprobar la guía).
      // Una tarea pedida en plena guía (vender, cobrar…): la guía se pausa
      // (vuelve con «Ver la guía») para que su globo no diga «Seguir».
      if (r.hacer && modo === "guia") setModo("charla");
      if (r.hacer || r.confirmar) {
        setTimeout(() => {
          cerrarChatRef.current?.();
          setTimeout(() => {
            if (r.confirmar) decir(r.texto, { emocion: r.emocion || "normal", accion: r.accion, confirmar: r.confirmar });
            r.hacer?.();
          }, 450);
        }, 1300);
      }
      // Pedido en la tienda: lo que se agrega va directo; si hay que elegir o
      // ver el carrito, se sale del chat para mostrarlo.
      if (r.pedido && onPedido) {
        const mostrar = !!(r.pedido.preguntas?.length || r.pedido.abrir_carrito);
        if (!mostrar) onPedido(r.pedido);
        else
          setTimeout(() => {
            cerrarChatRef.current?.();
            setTimeout(() => onPedido(r.pedido), 450);
          }, 1300);
      }
      if (r.efecto) {
        setTimeout(() => {
          cerrarChatRef.current?.();
          setTimeout(() => (r.efecto === "dormir" ? dormir() : hacerEfecto(r.efecto, r.paso)), 700);
        }, 1400);
      }
    }, Math.max(0, 650 + Math.random() * 500 - (performance.now() - t0)));
  };
  const enviarChat = ({ texto: t, imagen, via }) => {
    despertarAudio();
    if (sonidoRef.current) desbloquearVoz(); // con la voz apagada no se toca (iPhone: dictado)
    anotar({ de: "yo", texto: t, imagen, ...(via ? { via } : {}) });
    responderEnChat(t, { imagen, ...(via === "voz" ? { voz: true } : {}) });
  };

  // ---- Micrófono.
  const alOir = async (dicho, motivo = "") => {
    // Sin dictado o sin permiso: se dice qué hacer (useEscucha.js).
    if (!dicho && motivo) {
      decir(motivo, { emocion: "triste", accion: null });
      return;
    }
    if (dicho) anotar({ de: "yo", texto: dicho, via: "voz" });
    if (chatAbiertoRef.current) {
      if (dicho) responderEnChat(dicho, { voz: true });
      return;
    }
    if (dicho) {
      setOido(dicho);
      agregarYo(dicho);
    }
    let r = dicho ? pantallaLocal(dicho) || resolverLocal?.(dicho) || null : null;
    const local = !!r;
    if (!r && dicho && !ordenCorta(dicho)) {
      if (ia?.activa) decir("Déjame pensar…", { emocion: "normal", accion: null, temporal: true });
      const ai = await preguntarIA(dicho, { voz: true });
      if (ai && !ai.fallo) r = ai;
    }
    if (!local && dicho && (!r || r.cupo)) r = conBusquedaLocal(r, dicho);
    const deIA = !!r;
    if (!r) r = interpretar(dicho);
    r = conOkGuia(r);
    if (r.hacer && modo === "guia" && !r.efecto) setModo("charla");
    if (r.efecto === "siguiente" || r.efecto === "guia" || r.efecto === "paso") {
      if (deIA) anotar({ de: "peje", texto: r.texto, ...(r.mejorar ? { mejorar: r.mejorar } : {}) });
      hacerEfecto(r.efecto, r.paso);
      return;
    }
    if (dicho) anotar({ de: "peje", texto: r.texto, ...(r.mejorar ? { mejorar: r.mejorar } : {}) });
    decir(r.texto, { emocion: r.emocion || "normal", accion: r.accion, ...(r.confirmar ? { confirmar: r.confirmar } : {}) });
    if (r.pedido && onPedido) onPedido(r.pedido);
    if (r.hacer) setTimeout(r.hacer, 700);
    if (r.efecto) hacerEfecto(r.efecto, r.paso);
  };
  const escucha = useEscucha(alOir);

  // ---- Su voz: lee lo que dice el cuadro (la guía y la charla). El botón
  // de sonido la apaga. Las pistas de «te observo…» no se repiten en voz.
  const [vozHablando, setVozHablando] = useState(false);
  const sonidoRef = useRef(sonido);
  sonidoRef.current = sonido;
  const cuadroVisible = !!(modo && modo !== "dormido" && !chatAbierto && !pausada && texto);
  useEffect(() => {
    if (!sonido || !cuadroVisible || escucha.escuchando) {
      if (!chatAbiertoRef.current) callar();
      setVozHablando(false);
      return;
    }
    if (trabajando && (texto === PISTA || texto === PISTA_VENTANA)) return;
    hablar(texto, { onInicio: () => setVozHablando(true), onFin: () => setVozHablando(false) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveTexto, cuadroVisible, sonido, escucha.escuchando]);
  useEffect(() => () => callar(), []);

  const abrirChat = () => {
    despertarAudio();
    if (escucha.escuchando) escucha.cancelar();
    setAnclaChat(null);
    setChatAbierto(true);
    leerIa();
  };
  // Desde otra pantalla: despierta, abre el chat y, si trae texto, lo pregunta.
  const desdeFuera = useRef(null);
  desdeFuera.current = (texto) => {
    if (modo === "dormido") {
      motor.current?.hacer("despertar");
      guardar({ dormido: false });
      setModo("charla");
    }
    abrirChat();
    if (texto) setTimeout(() => enviarChat({ texto }), 700);
  };
  useEffect(() => {
    const f = (e) => desdeFuera.current?.(e.detail?.texto || "");
    window.addEventListener(EVENTO_CHAT_DONPEJE, f);
    return () => window.removeEventListener(EVENTO_CHAT_DONPEJE, f);
  }, []);
  const decirFuera = useRef(null);
  decirFuera.current = ({ texto: texto0, yo, emocion = "feliz", accion = "asentir", cambio = null }) => {
    if (yo) anotar({ de: "yo", texto: yo });
    // Un cambio ya preparado (eligió el producto en el carrusel).
    const r = cambio ? conAccion(cambio, { texto: texto0 }) : null;
    const texto = r?.texto || texto0;
    if (!texto) return;
    anotar({ de: "peje", texto });
    if (chatAbiertoRef.current) return;
    const dormido = modo === "dormido";
    // Lo que avisa la app (lo agregado a la venta…) no es un paso de la guía.
    if (modo === "guia") setModo("charla");
    if (dormido) {
      motor.current?.hacer("despertar");
      guardar({ dormido: false });
      setModo("charla");
    }
    setTimeout(() => {
      decir(texto, { emocion, accion, ...(r?.confirmar ? { confirmar: r.confirmar } : {}) });
      r?.hacer?.();
    }, dormido ? 650 : 0);
  };
  useEffect(() => {
    const f = (e) => decirFuera.current?.(e.detail || {});
    window.addEventListener(EVENTO_DECIR_DONPEJE, f);
    return () => window.removeEventListener(EVENTO_DECIR_DONPEJE, f);
  }, []);
  // La conversación del cuadro baja sola hasta lo último.
  const hiloRef = useRef(null);
  useLayoutEffect(() => {
    const el = hiloRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [hilo, escrito, escucha.texto, escucha.escuchando]);
  useEffect(() => {
    motor.current?.mirar(0, escucha.escuchando ? -0.2 : 0);
    if (escucha.escuchando) motor.current?.emocion("normal");
  }, [escucha.escuchando]);

  // Velocidad de la voz (1x → 1,25x → 1,5x → 2x): si está hablando, lo
  // vuelve a decir ya con la nueva velocidad.
  useEffect(() => {
    const f = (e) => setVelocidad(e.detail?.velocidad || 1);
    window.addEventListener(EVENTO_VELOCIDAD_VOZ, f);
    return () => window.removeEventListener(EVENTO_VELOCIDAD_VOZ, f);
  }, []);
  const cambiarVelocidad = () => {
    if (sonidoRef.current) desbloquearVoz(); // con la voz apagada no se toca (iPhone: dictado)
    const v = guardarVelocidadVoz(siguienteVelocidad(velocidad));
    setVelocidad(v);
    if (vozHablando && sonido && texto) hablar(texto, { onInicio: () => setVozHablando(true), onFin: () => setVozHablando(false) });
  };

  const alternarSonido = () => {
    despertarAudio();
    if (!sonido) desbloquearVoz(); // solo al encenderla
    if (sonido) callar();
    setSonido((s) => {
      try {
        localStorage.setItem(CLAVE_SONIDO, s ? "0" : "1");
      } catch {
        /* sin almacenamiento */
      }
      return !s;
    });
  };

  // ---- El aura (fuera del chat): un toque abre o cierra el cuadro;
  // mantenerla presionada dicta directo (al soltar, se lo dice).
  const cerrarCuadro = () => {
    callar();
    setMensaje(null);
    setOido("");
    guardar({ dormido: true });
    setModo("dormido");
  };
  // Al dormir (la luna) o cerrar, la escucha se corta: si no, el aura
  // quedaba «escuchando» y no se podía volver a usar.
  useEffect(() => {
    if (modo === "dormido" && escucha.escuchando) escucha.cancelar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo]);
  function tocarAura() {
    // iPhone: tocar para hablar. Empieza a escuchar en el mismo toque (lo
    // único que Safari permite), sin audio encendido; otro toque lo corta y
    // lo envía, y un silencio lo envía solo. El cuadro se cierra con la luna.
    if (esIOS()) {
      if (escucha.escuchando) return escucha.cortar();
      // Igual que el micrófono del cuadro (que sí dictaba en iPhone).
      callar();
      despertarAudio();
      if (modo === "dormido") {
        guardar({ dormido: false });
        setModo("charla");
      }
      setOido("");
      escucha.iniciar();
      return;
    }
    despertarAudio();
    if (sonidoRef.current) desbloquearVoz(); // con la voz apagada no se toca (iPhone: dictado)
    if (escucha.escuchando) return escucha.cortar();
    if (modo === "dormido") return despertar();
    cerrarCuadro();
  }
  function mantenerAura() {
    callar();
    // iPhone: nada de audio antes de dictar (le quita el micrófono al dictado).
    if (esIOS()) pausarAudio();
    else {
      despertarAudio();
      if (sonidoRef.current) desbloquearVoz(); // con la voz apagada no se toca (iPhone: dictado)
    }
    if (modo === "dormido") {
      guardar({ dormido: false });
      setModo("charla");
    }
    setOido("");
    if (!escucha.escuchando) escucha.iniciar({ continuo: true });
  }
  // Al soltar: lo dicho se corta y se envía ya.
  function soltarAura() {
    if (escucha.escuchando) escucha.cortar();
  }

  if (!modo || oculta || !estado) return null;
  const hablando = cuadroVisible || (modo !== "dormido" && !chatAbierto && !pausada && escucha.escuchando);

  // ---- El cuadro (como un chat) con el aura adentro, en la esquina
  // inferior izquierda: arriba la conversación, abajo la fila del aura con
  // los botones al centro. Si tapa lo que la guía enfoca, sube a la esquina
  // de arriba (el aura va con él).
  const M = movil ? 6 : 12; // margen con el borde
  const R = movil ? 10 : 12; // relleno del cuadro
  const fila = Math.round(auraTam * 0.7); // la fila del aura
  const abajoG = (movil ? 8 : 18) + bordes.abajo;
  const arribaG = 8 + bordes.arriba;
  const anchoCuadro = trabajando
    ? Math.round(Math.max(fila + 2 * R + 170, Math.min(pantalla.w - 2 * M, movil ? 400 : 430, texto.length * 7.3 + fila + 2 * R + 56)))
    : Math.min(pantalla.w - 2 * M, 380);
  const altoCuadro = altoGlobo || (trabajando ? fila + 2 * R : 190);
  const tocaCuadro = (y0) => !!(rect && rect.x < M + anchoCuadro + 8 && rect.y < y0 + altoCuadro + 8 && rect.y + rect.h > y0 - 8);
  const cuadroArriba = !!(hablando && paso && rect && !mensaje && tocaCuadro(pantalla.h - abajoG - altoCuadro) && !tocaCuadro(arribaG));
  const estiloCuadro = cuadroArriba ? { left: M, top: arribaG, width: anchoCuadro } : { left: M, bottom: abajoG, width: anchoCuadro };
  // Sin cuadro y con una ventana encima: el aura se asoma por el borde.
  const auraAsomada = !!((hayVentana || pausada) && !enChat && !hablando);
  const centroY = cuadroArriba ? arribaG + altoCuadro - R - fila / 2 : pantalla.h - abajoG - R - fila / 2;
  const auraPos = {
    x: Math.round(auraAsomada ? -auraTam * 0.45 : M + R + fila / 2 - auraTam / 2),
    y: Math.round(centroY - auraTam / 2),
  };
  const puntos = altoGlobo ? puntosCuadro(anchoCuadro, altoGlobo) : null;
  let ultimoPeje = null;
  for (let i = hilo.length - 1; i >= 0 && !ultimoPeje; i -= 1) if (hilo[i].de === "peje") ultimoPeje = hilo[i].id;

  return (
    <>
      {paso && rect && !mensaje && !perdido && !chatAbierto &&
        createPortal(
          <div
            className="tz-guia-foco tz-portal"
            style={{ left: rect.x - 8, top: rect.y - 8, width: rect.w + 16, height: rect.h + 16 }}
            aria-hidden="true"
          />,
          document.body
        )}
      {enChat ? (
        // El robot 3D solo vive en su chat (se carga al abrirlo).
        <DonPeje
          pos={donPos}
          tam={tam}
          onListo={(m) => {
            motor.current = m;
            m?.tema?.(temaDe(temaEnUso));
          }}
          etiqueta="Don Peje"
        />
      ) : (
        <AuraDonPeje
          pos={auraPos}
          tam={auraTam}
          dormido={modo === "dormido"}
          tapado={auraAsomada}
          escuchando={escucha.escuchando}
          hablando={vozHablando}
          analizador={escucha.analizador}
          pulso={escucha.pulso}
          onTocar={tocarAura}
          soloToque={esIOS()}
          onMantener={mantenerAura}
          onSoltar={soltarAura}
          onCancelar={() => escucha.cancelar()}
        />
      )}
      {hablando &&
        createPortal(
          <div
            className={`tz-guia-globo tz-portal is-cuadro is-chat ${movil ? "is-movil" : ""} ${puntos ? "con-svg" : ""} ${trabajando ? "is-compacto" : ""}`}
            style={{ ...estiloCuadro, transformOrigin: `${R + fila / 2}px calc(100% - ${R + fila / 2}px)` }}
            ref={globoRef}
            role="dialog"
            aria-label="Don Peje"
          >
            {puntos && <NubeSvg ancho={anchoCuadro} alto={altoGlobo} puntos={puntos} />}
            <div className="tz-guia-forma" style={{ clipPath: FORMA_CUADRO, padding: R }}>
              {trabajando ? (
                // Mientras lo hace: una línea con la pista (tocarla muestra
                // todo) y seguir / saltar el paso; el aura a la izquierda.
                <div className="tz-guia-compacto" style={{ minHeight: fila, paddingLeft: fila + 6 }}>
                  <p className="tz-guia-pista" onClick={() => setExpandido(true)} title="Ver todo">
                    <span className="tz-guia-glitch" data-texto={escrito}>
                      {escrito}
                    </span>
                    {escribiendo && <span className="tz-guia-cursor" />}
                  </p>
                  <button
                    type="button"
                    className="tz-guia-icono"
                    onClick={pasarPaso}
                    aria-label={paso.hecho ? "Saltar este paso" : "Siguiente"}
                    title={paso.hecho ? "Saltar este paso" : "Siguiente"}
                  >
                    {paso.hecho ? <SkipForward size={14} /> : <ChevronRight size={15} />}
                  </button>
                </div>
              ) : (
                <>
                  <div className="tz-guia-globo-cabeza">
                    <strong className="tz-guia-glitch" data-texto="DON PEJE">
                      DON PEJE
                    </strong>
                    {paso && !mensaje && !pasoSuelto && paso.id !== "hola" && paso.id !== "fin" && (
                      <span className="tz-guia-progreso">
                        {pasos.map((p, i) => (
                          <i key={p.id} className={i < indice ? "is-hecho" : i === indice ? "is-actual" : ""} />
                        ))}
                      </span>
                    )}
                    <button type="button" className="tz-guia-icono" onClick={abrirChat} aria-label="Chatear con Don Peje" title="Chat">
                      <MessageCircle size={15} />
                    </button>
                    <button
                      type="button"
                      className="tz-guia-icono tz-guia-vel"
                      onClick={cambiarVelocidad}
                      aria-label={`Velocidad de la voz: ${textoVelocidad(velocidad)}`}
                      title="Velocidad de la voz"
                    >
                      {textoVelocidad(velocidad)}
                    </button>
                    <button
                      type="button"
                      className="tz-guia-icono"
                      onClick={alternarSonido}
                      aria-label={sonido ? "Apagar la voz" : "Encender la voz"}
                      title={sonido ? "Apagar la voz" : "Encender la voz"}
                    >
                      {sonido ? <Volume2 size={15} /> : <VolumeX size={15} />}
                    </button>
                    <button type="button" className="tz-guia-icono" onClick={dormir} aria-label="Dormir a Don Peje" title="A dormir">
                      <Moon size={15} />
                    </button>
                  </div>

                  <div className="tz-guia-hilo" ref={hiloRef}>
                    {hilo.map((m) => {
                      const actual = m.id === ultimoPeje && m.clave === claveTexto;
                      const t = actual ? escrito : m.texto;
                      return (
                        <div
                          key={m.id}
                          className={`tz-guia-msj is-${m.de} ${actual ? "is-actual" : ""}`}
                          onClick={actual && !escucha.escuchando ? avanzar : undefined}
                        >
                          {m.de === "peje" ? (
                            <span className="tz-guia-glitch" data-texto={t}>
                              {t}
                            </span>
                          ) : (
                            t
                          )}
                          {actual && escribiendo && <span className="tz-guia-cursor" />}
                        </div>
                      );
                    })}
                    {escucha.escuchando && (
                      <div className="tz-guia-msj is-yo is-vivo" aria-live="polite">
                        {escucha.texto ? recorteTranscripcion(escucha.texto, 160) : ETAPA_ESCUCHA[escucha.etapa] || "Te escucho…"}
                      </div>
                    )}
                  </div>

                  {/* La fila del aura: el aura a la izquierda y los botones al centro. */}
                  <div className="tz-guia-acciones" style={{ minHeight: fila, paddingLeft: fila + 6, paddingRight: fila + 6 }}>
                    {!escucha.escuchando &&
                      (mensaje ? (
                        mensaje.confirmar ? (
                          <button type="button" className="tz-guia-btn is-principal" onClick={confirmar}>
                            {mensaje.confirmar.etiqueta || "Ok"} <ChevronRight size={15} />
                          </button>
                        ) : modo === "guia" ? (
                          <button type="button" className="tz-guia-btn is-principal" onClick={avanzar}>
                            Seguir <ChevronRight size={15} />
                          </button>
                        ) : null
                      ) : modo === "charla" && !sinGuia && !guia?.terminada ? (
                        <button type="button" className="tz-guia-btn is-principal" onClick={empezarGuia}>
                          <Play size={14} /> Ver la guía
                        </button>
                      ) : (
                        paso && (
                          <>
                            <button type="button" className="tz-guia-btn is-principal" onClick={avanzar}>
                              {pasoSuelto ? "Listo" : paso.boton || "Siguiente"} <ChevronRight size={15} />
                            </button>
                            {!pasoSuelto && paso.id !== "hola" && paso.id !== "fin" && (
                              <button type="button" className="tz-guia-btn" onClick={avanzar}>
                                <SkipForward size={14} /> Saltar
                              </button>
                            )}
                          </>
                        )
                      ))}
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
      {chatAbierto && (
        <ChatDonPeje
          historial={historial}
          pensando={pensando}
          onEnviar={enviarChat}
          onCerrar={() => {
            motor.current = null; // el robot se va con el chat
            callar();
            setChatAbierto(false);
            setAnclaChat(null);
          }}
          onAncla={setAnclaChat}
          motor={motor}
          onBorrar={borrarHistorial}
          sonido={sonido}
          onSonido={alternarSonido}
          sinOk={prepararAcciones ? !!guia?.sinOk : null}
          onSinOk={prepararAcciones ? () => guardar({ sinOk: !guia?.sinOk }) : null}
          escucha={escucha}
          ia={ia}
          onLeerIa={leerIa}
          tema={temaEnUso}
          onTema={elegirTema}
          registrarCerrar={(f) => (cerrarChatRef.current = f)}
        />
      )}
    </>
  );
}
