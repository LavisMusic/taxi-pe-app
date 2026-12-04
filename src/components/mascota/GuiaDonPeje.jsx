import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Volume2, VolumeX, ChevronRight, SkipForward, Play, Moon, Mic } from "lucide-react";
import { supabase } from "../../supabaseClient";
import DonPeje from "./DonPeje";
import AuraVoz from "../chat/AuraVoz";
import { PASOS, leerEstado } from "./pasosGuia";
import { useEscucha, entenderOrden } from "./useEscucha";

// Don Peje (fase 1, sin IA).
//   * Despierto (el doble de grande; en el celular con un 12 % fuera de la
//     pantalla para no tapar tanto) guía paso a paso: abre la pantalla que
//     hace falta, pone el foco de luz en el campo, se para a su lado, lo mira
//     y le habla en un globo con el estilo glitch de la nube "Hacer cliente".
//   * Dormido: asomado en la esquina, con "Zzz". Tocarlo lo despierta: sigue
//     la guía si falta, o pregunta "¿Qué necesitas?".
//   * Micrófono (como el del chat, con su aura): entiende órdenes simples
//     ("siguiente", "a dormir", "la guía"…) hasta que llegue la IA.
//   * Se muestra u oculta desde Configuraciones (EVENTO_MASCOTA).
// El progreso va en la cuenta (0186, profiles.guia_don_peje).

export const EVENTO_GUIA_ABRIR = "tz-guia-abrir";
export const EVENTO_MASCOTA = "tz-mascota-visible";
// Desde Configuraciones: repetir la guía desde el inicio, y prender o apagar
// sus sonidos ({ detail: { on } }).
export const EVENTO_GUIA_REPETIR = "tz-guia-repetir";
export const EVENTO_SONIDO = "tz-donpeje-sonido-cambio";
export const CLAVE_SONIDO_DONPEJE = "tz-donpeje-sonido";
const abrir = (detalle) => window.dispatchEvent(new CustomEvent(EVENTO_GUIA_ABRIR, { detail: detalle }));

const CLAVE_SONIDO = CLAVE_SONIDO_DONPEJE;
const leerSonido = () => {
  try {
    return localStorage.getItem(CLAVE_SONIDO) !== "0";
  } catch {
    return true;
  }
};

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
  return { despertar, pitido };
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

export default function GuiaDonPeje({ rol = "admin", negocioId, nombre = "", pausada = false }) {
  const pasosRol = PASOS[rol] || [];
  const pantalla = usePantalla();
  const movil = pantalla.w < 640;
  const despierto = { tam: movil ? 236 : 336 };
  const dormidoTam = movil ? 170 : 230;

  const [guia, setGuia] = useState(null); // { paso, terminada, dormido }
  const [oculta, setOculta] = useState(false);
  const [estado, setEstado] = useState(null);
  const [modo, setModo] = useState(null); // 'guia' | 'charla' | 'dormido'
  const [indice, setIndice] = useState(0);
  const [rect, setRect] = useState(null);
  const [mensaje, setMensaje] = useState(null); // { texto, emocion } (respuesta libre)
  const [oido, setOido] = useState(""); // lo que entendió del micrófono
  const [escrito, setEscrito] = useState("");
  const [sonido, setSonido] = useState(leerSonido);
  const motor = useRef(null);
  const { despertar: despertarAudio, pitido } = usePitidos(sonido);
  const primerNombre = (nombre || "").split(" ")[0] || "amigo";

  const pasos = useMemo(() => (estado ? pasosRol.filter((p) => !p.hecho || !p.hecho(estado)) : []), [pasosRol, estado]);
  const paso = modo === "guia" ? pasos[indice] : null;
  const tam = modo === "dormido" ? dormidoTam : despierto.tam;
  const tamH = Math.round(tam * 1.15);

  // ---- Cargar progreso, si se muestra y lo que ya tiene el negocio.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [g, e] = await Promise.all([
        supabase.rpc("mi_guia_leer").then(({ data, error }) => (error ? {} : data || {})),
        leerEstado(rol, negocioId),
      ]);
      if (!vivo) return;
      const mio = g?.[rol] || {};
      setGuia(mio);
      setOculta(!!g?.mascota?.oculta);
      setEstado(e);
      setModo(mio.terminada || mio.dormido ? "dormido" : "guia");
    })();
    return () => {
      vivo = false;
    };
  }, [rol, negocioId]);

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
        supabase.rpc("mi_guia_guardar", { p_rol: rol, p_estado: nuevo }).then(() => {});
        return nuevo;
      });
    },
    [rol]
  );

  // ---- Cada paso: abre lo que hace falta, busca el objetivo y lo sigue.
  // Si lo que señala no existe en esta pantalla (p. ej. las gemas sin saldo),
  // ese paso se salta solo.
  const pasarRef = useRef(null);
  useEffect(() => {
    if (!paso) {
      setRect(null);
      return undefined;
    }
    let vivo = true;
    let cuadro = 0;
    if (paso.abrir) abrir(paso.abrir);
    setRect(null);
    const inicio = performance.now();
    let el = null;
    let ultimaBusqueda = 0;
    let vistoAlguna = false;
    const seguir = () => {
      if (!vivo) return;
      if (!el && !vistoAlguna && !paso.abrir && performance.now() - inicio > 2600) {
        pasarRef.current?.();
        return;
      }
      // Busca el objetivo (al principio cada cuadro; después, si se cerró la
      // pantalla, cada medio segundo por si la vuelve a abrir).
      if (!el && paso.objetivo && (performance.now() - inicio < 3500 || performance.now() - ultimaBusqueda > 500)) {
        ultimaBusqueda = performance.now();
        el = document.querySelector(paso.objetivo);
        if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      if (el && el.isConnected) {
        vistoAlguna = true;
        const r = el.getBoundingClientRect();
        setRect((prev) =>
          prev && Math.abs(prev.x - r.x) < 1 && Math.abs(prev.y - r.y) < 1 && Math.abs(prev.w - r.width) < 1 && Math.abs(prev.h - r.height) < 1
            ? prev
            : { x: r.x, y: r.y, w: r.width, h: r.height }
        );
      } else if (el && !el.isConnected) {
        // Se cerró la pantalla (p. ej. el Perfil): el foco se quita.
        el = null;
        setRect(null);
      }
      cuadro = requestAnimationFrame(seguir);
    };
    if (paso.objetivo) cuadro = requestAnimationFrame(seguir);
    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
    };
  }, [paso]);

  // ---- Lo que dice ahora: una respuesta libre, el paso o el "¿qué necesitas?".
  const texto = useMemo(() => {
    if (mensaje) return mensaje.texto;
    if (paso) return paso.texto.replace("{nombre}", primerNombre);
    if (modo === "charla") return `¡Hola de nuevo, ${primerNombre}! ¿Qué necesitas?`;
    return "";
  }, [mensaje, paso, modo, primerNombre]);
  const claveTexto = mensaje ? `m-${mensaje.id}` : paso ? `p-${paso.id}` : modo;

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
      if (paso.accion) m?.hacer(paso.accion);
      else if (paso.objetivo) m?.hacer("senalar");
    } else {
      m?.emocion("feliz");
    }
    const t = setInterval(() => {
      i += 1;
      setEscrito(texto.slice(0, i));
      if (i % 2 === 0) {
        pitido();
        motor.current?.hablar(0.35 + Math.random() * 0.6);
      }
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

  // ---- Posiciones.
  const donPos = useMemo(() => {
    const { w, h } = pantalla;
    if (modo === "dormido") return { x: Math.round(-tam * 0.28), y: Math.round(h - tamH * (SAFARI_IOS ? 0.94 : 0.74)) };
    const corte = movil ? 0.12 : 0; // en el celular, un poco fuera de la pantalla
    const corteAbajo = SAFARI_IOS ? 0 : corte; // en Safari, entero sobre la barra
    const margen = movil ? 0 : 8;
    const esquina = (der, arriba) => ({
      x: Math.round(der ? w - tam * (1 - corte) - margen : -tam * corte + margen),
      y: Math.round(arriba ? margen : h - tamH * (1 - corteAbajo) - margen),
    });
    if (!rect) return esquina(false, false);
    if (!movil) {
      const y = Math.max(8, Math.min(h - tamH - 8, rect.y + rect.h / 2 - tamH * 0.6));
      if (rect.x + rect.w + 14 + tam <= w - 8) return { x: Math.round(rect.x + rect.w + 14), y: Math.round(y) };
      if (rect.x - tam - 14 >= 8) return { x: Math.round(rect.x - tam - 14), y: Math.round(y) };
    }
    const der = rect.x + rect.w / 2 < w / 2;
    const arriba = rect.y + rect.h > h - tamH * 0.85;
    return esquina(der, arriba);
  }, [pantalla, rect, modo, movil, tam, tamH]);

  // Mira hacia el objetivo.
  useEffect(() => {
    const m = motor.current;
    if (!m) return;
    if (!rect) {
      m.mirar(0, 0);
      return;
    }
    const cx = rect.x + rect.w / 2 - (donPos.x + tam / 2);
    const cy = rect.y + rect.h / 2 - (donPos.y + tamH * 0.4);
    m.mirar(cx / (pantalla.w / 2), cy / (pantalla.h / 2));
  }, [rect, donPos, pantalla, tam, tamH]);

  // Globo: sobre su cabeza (o debajo si no cabe), con la cola hacia él.
  // Celular: lo justo para que Siguiente, Saltar y el micrófono vayan en una fila.
  const anchoGlobo = movil ? Math.min(pantalla.w - 16, 340) : 360;
  // Alto real del globo (para no salirse por arriba de la pantalla).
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
  const globo = useMemo(() => {
    const cabezaX = donPos.x + tam * 0.5;
    // El cuadro se corre hacia el lado libre y la cola apunta a la cabeza.
    const haciaIzq = cabezaX > pantalla.w / 2;
    const deseado = cabezaX - anchoGlobo * (haciaIzq ? 0.72 : 0.28);
    const left = Math.max(8, Math.min(pantalla.w - anchoGlobo - 8, deseado));
    const colaX = Math.max(26, Math.min(anchoGlobo - 26, cabezaX - left));
    const topeCabeza = donPos.y + tamH * 0.2;
    const arriba = topeCabeza > 240;
    let estilo = arriba
      ? { left, width: anchoGlobo, bottom: Math.round(pantalla.h - topeCabeza + 2) }
      : { left, width: anchoGlobo, top: Math.round(donPos.y + tamH * 0.92) };
    // No cabe encima: se pega arriba (sin salirse de la pantalla).
    if (arriba && altoGlobo && topeCabeza - altoGlobo < 8) estilo = { left, width: anchoGlobo, top: 8 };
    return {
      estilo,
      forma: formaNube(colaX, arriba),
      arriba,
      puntos: altoGlobo ? puntosNube(anchoGlobo, altoGlobo, colaX, arriba) : null,
    };
  }, [donPos, tam, tamH, pantalla, anchoGlobo, altoGlobo]);

  // ---- Acciones.
  const decir = (texto2, extra = {}) => setMensaje({ id: Date.now(), texto: texto2, ...extra });

  const dormir = useCallback(() => {
    setMensaje(null);
    setOido("");
    abrir({ cerrar: true });
    guardar({ dormido: true });
    setModo("dormido");
  }, [guardar]);

  const avanzar = () => {
    despertarAudio();
    if (escribiendo) {
      setEscrito(texto);
      motor.current?.hablar(0);
      return;
    }
    if (mensaje) {
      setMensaje(null);
      setOido("");
      return;
    }
    pasarPaso();
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    pasarRef.current = pasarPaso;
  });
  // Siguiente paso de la guía (o el final: celebra y se duerme).
  const pasarPaso = () => {
    setMensaje(null);
    if (modo !== "guia") return;
    if (indice >= pasos.length - 1) {
      guardar({ paso: null, terminada: true });
      motor.current?.hacer("celebrar");
      abrir({ cerrar: true });
      setTimeout(dormir, 1600);
      return;
    }
    const sig = pasos[indice + 1];
    guardar({ paso: sig.id, terminada: false });
    setIndice(indice + 1);
  };

  const empezarGuia = async () => {
    despertarAudio();
    setMensaje(null);
    setOido("");
    const e = await leerEstado(rol, negocioId);
    setEstado(e);
    setIndice(0);
    guardar({ terminada: false, paso: null, dormido: false });
    setModo("guia");
  };

  const despertar = () => {
    despertarAudio();
    motor.current?.hacer("despertar");
    guardar({ dormido: false });
    setModo(guia?.terminada ? "charla" : "guia");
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
    window.addEventListener(EVENTO_GUIA_REPETIR, repetir);
    window.addEventListener(EVENTO_SONIDO, sonidoCambio);
    return () => {
      window.removeEventListener(EVENTO_GUIA_REPETIR, repetir);
      window.removeEventListener(EVENTO_SONIDO, sonidoCambio);
    };
  }, []);

  // En la charla, si nadie le hace caso, se vuelve a dormir.
  useEffect(() => {
    if (modo !== "charla" || mensaje) return undefined;
    const t = setTimeout(dormir, 30000);
    return () => clearTimeout(t);
  }, [modo, mensaje, dormir]);

  // ---- Micrófono.
  const alOir = (dicho) => {
    if (dicho === null) {
      decir("No pude usar el micrófono. Revisa que la app tenga permiso para escucharte.", { emocion: "triste" });
      return;
    }
    if (!dicho) {
      decir("No te escuché bien… ¿lo intentas otra vez?", { emocion: "normal" });
      return;
    }
    setOido(dicho);
    const orden = entenderOrden(dicho);
    if (orden === "dormir") {
      decir("¡Hasta luego! Me echo una siestita. Tócame cuando me necesites.", { emocion: "feliz" });
      setTimeout(dormir, 2600);
    } else if (orden === "siguiente" || orden === "saltar") {
      if (modo === "guia") {
        setMensaje(null);
        setOido("");
        pasarPaso();
      } else decir("Ahora no estamos en la guía. Si quieres, te la muestro.", {});
    } else if (orden === "guia") {
      if (modo === "guia") decir("¡Ya estamos en la guía! Sigamos con este paso.", { accion: "asentir" });
      else empezarGuia();
    } else if (orden === "quien") {
      decir("Soy Don Peje, tu robot asistente. Estoy aquí para ayudarte con todo lo que necesites en la app.", { accion: "saludar", emocion: "feliz" });
    } else if (orden === "hola") {
      decir(`¡Hola, ${primerNombre}! ¿En qué te ayudo?`, { accion: "saludar", emocion: "feliz" });
    } else if (orden === "gracias") {
      decir("¡De nada! Para eso estoy.", { accion: "asentir", emocion: "feliz" });
    } else {
      decir(
        "Todavía estoy aprendiendo a entender todo lo que me dices. Muy pronto podré responderte y hacer cosas por ti. Por ahora puedo guiarte o echarme una siesta.",
        { accion: "negar" }
      );
    }
  };
  const escucha = useEscucha(alOir);
  // El aura sale justo donde estaba el texto de la guía, del tamaño de ese
  // espacio (el globo NO cambia de tamaño al escuchar).
  const cuerpoRef = useRef(null);
  const [altoCuerpo, setAltoCuerpo] = useState(60);
  useLayoutEffect(() => {
    if (escucha.escuchando && cuerpoRef.current) setAltoCuerpo(cuerpoRef.current.offsetHeight);
  }, [escucha.escuchando]);
  // La mancha del aura mide ~130 px a escala 1 (lienzo de 240).
  const escalaAura = Math.max(0.42, Math.min(1.3, (altoCuerpo + 34) / 130));
  // Transcripción en vivo: 2 líneas que se llenan de arriba hacia abajo;
  // si no cabe, lo más antiguo pasa a "…" (se ajusta midiendo).
  const transRef = useRef(null);
  const [tope, setTope] = useState(90);
  useLayoutEffect(() => {
    if (!escucha.escuchando) return;
    const el = transRef.current;
    if (el) setTope(Math.max(24, Math.floor(el.clientWidth / 6.1) * 2));
  }, [escucha.escuchando]);
  useLayoutEffect(() => {
    const el = transRef.current;
    if (el && el.scrollHeight > el.clientHeight + 1 && tope > 24) setTope((t) => t - 6);
  });
  const alternarMic = () => {
    despertarAudio();
    // Tocar de nuevo cancela (no se envía lo dicho).
    if (escucha.escuchando) escucha.cancelar();
    else {
      setOido("");
      escucha.iniciar();
    }
  };
  useEffect(() => {
    motor.current?.mirar(0, escucha.escuchando ? -0.2 : 0);
    if (escucha.escuchando) motor.current?.emocion("normal");
  }, [escucha.escuchando]);

  const alternarSonido = () => {
    despertarAudio();
    setSonido((s) => {
      try {
        localStorage.setItem(CLAVE_SONIDO, s ? "0" : "1");
      } catch {
        /* sin almacenamiento */
      }
      return !s;
    });
  };

  if (!modo || oculta || !estado || pausada) return null;
  const hablando = modo !== "dormido" && (texto || escucha.escuchando);

  return (
    <>
      {paso && rect && !mensaje &&
        createPortal(
          <div
            className="tz-guia-foco tz-portal"
            style={{ left: rect.x - 8, top: rect.y - 8, width: rect.w + 16, height: rect.h + 16 }}
            aria-hidden="true"
          />,
          document.body
        )}
      <DonPeje
        pos={donPos}
        tam={tam}
        dormido={modo === "dormido"}
        onListo={(m) => {
          motor.current = m;
          if (m && paso?.accion) m.hacer(paso.accion);
        }}
        onClick={modo === "dormido" ? despertar : undefined}
        etiqueta={modo === "dormido" ? "Despertar a Don Peje" : "Don Peje"}
      />
      {hablando &&
        createPortal(
          <div
            className={`tz-guia-globo tz-portal ${globo.arriba ? "is-arriba" : "is-abajo"} ${movil ? "is-movil" : ""} ${globo.puntos ? "con-svg" : ""}`}
            style={globo.estilo}
            ref={globoRef}
            key={claveTexto}
            role="dialog"
            aria-label="Don Peje"
          >
            {globo.puntos && <NubeSvg ancho={anchoGlobo} alto={altoGlobo} puntos={globo.puntos} />}
            <div className="tz-guia-forma" style={{ clipPath: globo.forma }}>
              <div className="tz-guia-globo-cabeza">
                <strong className="tz-guia-glitch" data-texto="DON PEJE">
                  DON PEJE
                </strong>
                {paso && !mensaje && paso.id !== "hola" && paso.id !== "fin" && (
                  <span className="tz-guia-progreso">
                    {pasos.map((p, i) => (
                      <i key={p.id} className={i < indice ? "is-hecho" : i === indice ? "is-actual" : ""} />
                    ))}
                  </span>
                )}
                <button type="button" className="tz-guia-icono" onClick={alternarSonido} aria-label={sonido ? "Silenciar" : "Activar sonido"}>
                  {sonido ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
                <button type="button" className="tz-guia-icono" onClick={dormir} aria-label="Dormir a Don Peje" title="A dormir">
                  <Moon size={15} />
                </button>
              </div>

              <div className={`tz-guia-cuerpo ${escucha.escuchando ? "is-escuchando" : ""}`} ref={cuerpoRef}>
                {oido && <p className="tz-guia-oido">Dijiste: «{oido}»</p>}
                <p className="tz-guia-texto" onClick={escucha.escuchando ? undefined : avanzar}>
                  <span className="tz-guia-glitch" data-texto={escrito}>
                    {escrito}
                  </span>
                  {escribiendo && <span className="tz-guia-cursor" />}
                </p>
                {escucha.escuchando && (
                  <div className="tz-guia-aura" aria-hidden="true">
                    <div className="tz-guia-aura-escala" style={{ transform: `translate(-50%, -50%) scale(${escalaAura})` }}>
                      <AuraVoz analizador={escucha.analizador} />
                    </div>
                    <span className="tz-guia-escucha-texto">Te escucho…</span>
                  </div>
                )}
              </div>

              <div className={`tz-guia-acciones ${escucha.escuchando ? "is-escuchando" : ""}`}>
                {escucha.escuchando && (
                  // A la izquierda del micrófono (en su mismo lugar), crece
                  // hacia arriba; con tope para no llegar al aura.
                  <p className="tz-guia-transcripcion" aria-live="polite" ref={transRef}>
                    {escucha.texto ? recorteTranscripcion(escucha.texto, tope) : ""}
                  </p>
                )}
                {!escucha.escuchando && (
                  <>
                    {mensaje ? (
                      <button type="button" className="tz-guia-btn is-principal" onClick={avanzar}>
                        {modo === "guia" ? "Seguir" : "Ok"} <ChevronRight size={15} />
                      </button>
                    ) : modo === "charla" ? (
                      <button type="button" className="tz-guia-btn is-principal" onClick={empezarGuia}>
                        <Play size={14} /> Ver la guía otra vez
                      </button>
                    ) : (
                      paso && (
                        <>
                          <button type="button" className="tz-guia-btn is-principal" onClick={avanzar}>
                            {paso.boton || "Siguiente"} <ChevronRight size={15} />
                          </button>
                          {paso.id !== "hola" && paso.id !== "fin" && (
                            <button type="button" className="tz-guia-btn" onClick={avanzar}>
                              <SkipForward size={14} /> Saltar
                            </button>
                          )}
                        </>
                      )
                    )}
                  </>
                )}
                <button
                  type="button"
                  className={`tz-entrada-accion is-mic tz-guia-mic ${escucha.escuchando ? "is-grabando" : ""}`}
                  onClick={alternarMic}
                  aria-label={escucha.escuchando ? "Dejar de escuchar" : "Hablarle a Don Peje"}
                  title={escucha.escuchando ? "Dejar de escuchar" : "Háblale"}
                >
                  <Mic size={19} />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
