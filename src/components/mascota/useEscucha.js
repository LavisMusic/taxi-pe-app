import { useCallback, useEffect, useRef, useState } from "react";
import { esIOS } from "../../lib/push";

// Micrófono de Don Peje: abre el micrófono para el aura (AnalyserNode, la
// misma esfera de luz del chat) y, si el navegador lo tiene, el
// reconocimiento de voz para entender lo que se dice (texto parcial en vivo
// y el final). Un silencio lo termina y entrega lo dicho (`alTerminar(texto)`);
// `cancelar()` (tocar el micrófono de nuevo) lo corta sin enviar nada.
//
// iPhone: el reconocimiento arranca en el MISMO toque (Safari no lo deja
// arrancar después de esperar otra cosa) y sin abrir el micrófono aparte
// para el aura (con el micrófono tomado, el dictado no oía nada: «te
// escucho» y no transcribía). El aura gira sola. Sin dictado en el
// navegador o sin permiso: `error` con lo que hay que hacer.
// Mantener presionado (el aura): `iniciar({ continuo: true })` no se corta
// con las pausas, y `cortar()` al soltar entrega YA lo que se ve transcrito
// (sin esperar al reconocedor).
// iPhone: Safari no transcribe con `continuous` (se queda en «te escucho»
// sin texto): ahí va sin él y, si el dictado se corta solo por una pausa
// mientras el aura sigue presionada, se vuelve a encender y lo dicho se
// suma; al soltar se entrega todo.
const MENSAJE_ERROR = {
  "sin-dictado":
    "Este navegador no transcribe la voz. En iPhone usa Safari (sin navegación privada) con Dictado activado (Ajustes › General › Teclado).",
  "not-allowed": "No hay permiso para el micrófono o el dictado. Actívalo en los ajustes del navegador e intenta de nuevo.",
  "service-not-allowed":
    "El iPhone tiene bloqueado el Reconocimiento de voz para Safari. Revisa: Ajustes › Privacidad y seguridad › Reconocimiento de voz (Safari activado); Ajustes › General › Teclado › Activar Dictado; y en Tiempo en pantalla › Restricciones › Apps permitidas: Siri y Dictado.",
  "audio-capture": "No se pudo usar el micrófono. Cierra otras apps que lo estén usando e intenta de nuevo.",
  "no-speech": "No te escuché. Toca el micrófono y habla cerca del teléfono.",
  network: "El dictado necesita internet. Revisa tu conexión e intenta de nuevo.",
};
// Idioma del dictado. iPhone rechaza al instante («service-not-allowed» o
// «language-not-supported») un idioma que su reconocedor no tiene (es-PE
// puede no estar): se prueban otros de español y el que funciona se guarda.
const CLAVE_IDIOMA = "tz-dictado-idioma";
const ERRORES_IDIOMA = new Set(["service-not-allowed", "language-not-supported"]);
export function idiomasDictado() {
  let guardado = "";
  try {
    guardado = localStorage.getItem(CLAVE_IDIOMA) || "";
  } catch {
    /* sin almacenamiento */
  }
  const nav = typeof navigator !== "undefined" && /^es/i.test(navigator.language || "") ? navigator.language : "";
  return [...new Set([guardado, "es-PE", nav, "es-MX", "es-US", "es-ES", "es-419"].filter(Boolean))];
}
export function recordarIdiomaDictado(l) {
  try {
    localStorage.setItem(CLAVE_IDIOMA, l);
  } catch {
    /* sin almacenamiento */
  }
}
// Solo cuando es el idioma: «permission check has failed» es el permiso
// de Reconocimiento de voz del iPhone (otro idioma no lo arregla).
export const esErrorDeIdioma = (codigo, mensaje = "") =>
  codigo === "language-not-supported" || (ERRORES_IDIOMA.has(codigo) && /not available|not supported/i.test(mensaje));
export const AYUDA_RECONOCIMIENTO = "El iPhone tiene bloqueado el Reconocimiento de voz para Safari. Revisa: Ajustes › Privacidad y seguridad › Reconocimiento de voz (Safari activado); Ajustes › General › Teclado › Activar Dictado; y en Tiempo en pantalla › Restricciones › Apps permitidas: Siri y Dictado.";

export function useEscucha(alTerminar) {
  const [escuchando, setEscuchando] = useState(false);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  // Qué va pasando con el dictado (iPhone no da el micrófono al aura: así se
  // ve que sí oye): "abriendo" | "microfono" | "sonido" | "voz" | "".
  const [etapa, setEtapa] = useState("");
  const ultimaVoz = useRef(0); // cuándo oyó voz por última vez (performance.now)
  const pulso = useCallback(() => ultimaVoz.current, []);
  const errorRef = useRef("");
  const fallar = (m) => {
    errorRef.current = m;
    setError(m);
  };
  const rec = useRef(null);
  const audio = useRef(null); // { stream, ctx, analyser }
  const final = useRef("");
  const visible = useRef(""); // lo transcrito que se ve (final + parcial)
  const cancelado = useRef(false);
  const sostenido = useRef(false); // el aura sigue presionada (modo continuo)
  const fin = useRef(alTerminar);
  fin.current = alTerminar;

  const analizador = useCallback(() => audio.current?.analyser ?? null, []);

  const cerrarAudio = () => {
    const a = audio.current;
    audio.current = null;
    a?.stream?.getTracks().forEach((t) => t.stop());
    a?.ctx?.close?.().catch(() => {});
  };

  const detener = useCallback(() => {
    sostenido.current = false;
    if (rec.current) {
      const r = rec.current;
      try {
        r.stop();
      } catch {
        /* ya detenido */
      }
      // El texto final llega en onend; si Safari no lo manda, se termina igual
      // (si no, el aura quedaba «escuchando» y no se podía volver a usar).
      setTimeout(() => r.__acabar?.(), 1800);
      return;
    }
    cerrarAudio();
    setEscuchando(false);
    fin.current?.(final.current.trim());
  }, []);

  // Soltó el aura: entrega lo que ya se ve transcrito, sin esperar. Si
  // todavía no hay nada, espera el resultado como `detener()`.
  const cortar = useCallback(() => {
    sostenido.current = false;
    const dicho = visible.current.trim();
    if (!dicho) {
      detener();
      return;
    }
    cancelado.current = true;
    const r = rec.current;
    rec.current = null;
    try {
      r?.abort();
    } catch {
      /* ya detenido */
    }
    cerrarAudio();
    setEscuchando(false);
    setEtapa("");
    setTexto("");
    visible.current = "";
    fin.current?.(dicho, "");
  }, [detener]);

  // Corta la escucha sin enviar lo dicho.
  const cancelar = useCallback(() => {
    sostenido.current = false;
    cancelado.current = true;
    const r = rec.current;
    rec.current = null;
    try {
      r?.abort();
    } catch {
      /* ya detenido */
    }
    cerrarAudio();
    setEscuchando(false);
    setEtapa("");
    setTexto("");
  }, []);

  const iniciar = useCallback(async (opciones) => {
    if (escuchando) return;
    const continuo = !!(opciones && opciones.continuo === true);
    const enIOS = esIOS();
    sostenido.current = continuo;
    cancelado.current = false;
    final.current = "";
    visible.current = "";
    setTexto("");
    fallar("");
    const Reconocer = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Reconocer) {
      fallar(MENSAJE_ERROR["sin-dictado"]);
      fin.current?.(null, MENSAJE_ERROR["sin-dictado"]);
      return;
    }
    // Primero el dictado, en el mismo toque.
    const r = new Reconocer();
    const idiomas = idiomasDictado();
    let iIdioma = 0;
    let otroIdioma = false;
    let oyo = false;
    r.lang = idiomas[0];
    r.interimResults = true;
    r.continuous = continuo && !enIOS;
    setEtapa("abriendo");
    r.onaudiostart = () => {
      oyo = true;
      recordarIdiomaDictado(r.lang);
      setEtapa("microfono");
    };
    r.onsoundstart = () => {
      ultimaVoz.current = performance.now();
      setEtapa("sonido");
    };
    r.onspeechstart = () => {
      ultimaVoz.current = performance.now();
      setEtapa("voz");
    };
    r.onresult = (e) => {
      ultimaVoz.current = performance.now();
      setEtapa("voz");
      let parcial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final.current += t;
        else parcial += t;
      }
      visible.current = (final.current + " " + parcial).trim();
      setTexto(visible.current);
    };
    r.onerror = (e) => {
      const codigo = e?.error || "";
      if (codigo === "aborted") return;
      // Idioma que el teléfono no tiene: se prueba el siguiente (en onend,
      // o enseguida si Safari no manda onend tras el error).
      if (esErrorDeIdioma(codigo, e?.message) && !oyo && iIdioma < idiomas.length - 1) {
        otroIdioma = true;
        setTimeout(otroIntento, 250);
        return;
      }
      fallar(MENSAJE_ERROR[codigo] || "No se pudo transcribir. Intenta de nuevo.");
      // Tras un error Safari a veces no manda onend: se termina igual (si no,
      // el aura quedaba «escuchando» y no se podía volver a usar).
      setTimeout(() => r.__acabar?.(), 400);
    };
    const otroIntento = () => {
      if (!otroIdioma || cancelado.current || rec.current !== r) return false;
      otroIdioma = false;
      iIdioma += 1;
      r.lang = idiomas[iIdioma];
      try {
        r.start();
        return true;
      } catch {
        fallar(MENSAJE_ERROR["service-not-allowed"]);
        r.__acabar?.();
        return true;
      }
    };
    r.onend = () => {
      if (otroIntento()) return;
      // iPhone, aura todavía presionada: se vuelve a encender (lo dicho queda).
      if (enIOS && sostenido.current && !cancelado.current && !errorRef.current && rec.current === r) {
        final.current = visible.current ? visible.current + " " : final.current;
        try {
          r.start();
          return;
        } catch {
          /* no se pudo: se entrega lo que hay */
        }
      }
      r.__acabar();
    };
    // Termina una sola vez (onend o la red de seguridad de detener()).
    let acabado = false;
    r.__acabar = () => {
      if (acabado) return;
      acabado = true;
      if (rec.current === r) rec.current = null;
      cerrarAudio();
      setEscuchando(false);
      setEtapa("");
      if (!cancelado.current) fin.current?.(final.current.trim(), errorRef.current);
    };
    rec.current = r;
    try {
      r.start();
    } catch {
      rec.current = null;
      fallar(MENSAJE_ERROR["sin-dictado"]);
      fin.current?.(null, MENSAJE_ERROR["sin-dictado"]);
      return;
    }
    setEscuchando(true);
    // El aura con la voz real (no en iPhone: le quitaría el micrófono al dictado).
    if (esIOS()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelado.current || !rec.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audio.current = { stream, ctx, analyser };
    } catch {
      /* sin el aura con la voz: el dictado sigue igual */
    }
  }, [escuchando]);

  useEffect(
    () => () => {
      try {
        rec.current?.abort();
      } catch {
        /* nada */
      }
      cerrarAudio();
    },
    []
  );

  return { escuchando, texto, error, etapa, pulso, analizador, iniciar, detener, cortar, cancelar };
}

// Órdenes simples (sin IA todavía): qué quiso decir.
const sinTildes = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

export function entenderOrden(texto) {
  const t = sinTildes(texto);
  if (!t) return "nada";
  if (/(duerm|dormir|descansa|chau|adios|hasta luego)/.test(t)) return "dormir";
  if (/(siguiente|listo|ya esta|continua|sigue|avanza)/.test(t)) return "siguiente";
  if (/(salta|omit|despues)/.test(t)) return "saltar";
  if (/(guia|ayuda|configur|empez|ensena)/.test(t)) return "guia";
  if (/(quien eres|como te llamas|tu nombre)/.test(t)) return "quien";
  if (/(hola|buen(os|as) (dias|tardes|noches)|que tal)/.test(t)) return "hola";
  if (/(gracias)/.test(t)) return "gracias";
  return "otra";
}
