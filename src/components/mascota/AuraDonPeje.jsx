import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Mic } from "lucide-react";
import AuraVoz from "../chat/AuraVoz";

// Don Peje fuera del chat: el aura (la misma esfera de luz del micrófono)
// en reposo en la esquina inferior izquierda. El robot 3D vive solo dentro
// de su chat.
//   * Un toque: abre (o cierra) su cuadro de diálogo.
//   * Mantener presionada: dicta directo (al soltar, lo dicho se le dice);
//     si al soltar el dedo está lejos del aura, se cancela.
//   * Con una ventana encima se asoma por el borde para no estorbar.
// Brilla con la voz real al dictar y, mientras Don Peje habla, con un
// "falso" analizador que imita una voz (AuraVoz solo lee sus números).

const MANTENER_MS = 380;
const CANCELAR_PX = 90;

function analizadorFalso(nivelRef) {
  const bins = 256;
  const t0 = performance.now();
  return {
    frequencyBinCount: bins,
    fftSize: 512,
    getByteFrequencyData(arr) {
      const n = nivelRef.current;
      for (let i = 0; i < arr.length; i++) {
        const caida = Math.max(0, 1 - i / (arr.length * 0.6));
        arr[i] = Math.min(255, Math.round(255 * n * caida * (0.55 + Math.random() * 0.45)));
      }
    },
    getByteTimeDomainData(arr) {
      const n = nivelRef.current;
      const t = (performance.now() - t0) / 1000;
      const amp = n * 0.442 * 127;
      for (let i = 0; i < arr.length; i++) arr[i] = Math.round(128 + Math.sin(i * 0.3 + t * 9) * amp);
    },
  };
}

export default function AuraDonPeje({
  pos,
  tam = 104,
  dormido = false,
  tapado = false,
  escuchando = false,
  hablando = false,
  analizador = null, // el del micrófono al dictar (o null en iPhone)
  pulso = null, // () => cuándo oyó voz el dictado (iPhone: el aura salta con eso)
  onTocar,
  onMantener,
  soloToque = false, // iPhone: tocar para hablar (sin mantener)
  onSoltar,
  onCancelar,
}) {
  // Nivel de la luz: respira en reposo, salta con la voz de Don Peje.
  const nivel = useRef(0.05);
  const estado = useRef({ dormido, hablando, escuchando, pulso });
  estado.current = { dormido, hablando, escuchando, pulso };
  useEffect(() => {
    let raf;
    let prox = 0;
    const paso = (t) => {
      const e = estado.current;
      if (e.hablando) {
        if (t > prox) {
          nivel.current = 0.3 + Math.random() * 0.55;
          prox = t + 70 + Math.random() * 90;
        }
      } else if (e.escuchando) {
        const oyo = e.pulso?.() || 0;
        if (oyo && t - oyo < 450) {
          if (t > prox) {
            nivel.current = 0.32 + Math.random() * 0.5;
            prox = t + 60 + Math.random() * 80;
          }
        } else nivel.current = 0.12 + Math.sin(t / 260) * 0.06;
      }
      else nivel.current = e.dormido ? 0.015 : 0.05 + (Math.sin(t / 700) + 1) * 0.04;
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, []);
  const falso = useRef(null);
  if (!falso.current) falso.current = analizadorFalso(nivel);
  const leer = useCallback(() => (escuchando && analizador?.()) || falso.current, [escuchando, analizador]);

  // Toque o mantener.
  const gesto = useRef(null);
  const toqueValido = useRef(false);
  const abajo = (e) => {
    if (e.button != null && e.button !== 0) return;
    // iPhone: sin capturar el dedo (Safari no abre el micrófono si el toque
    // no termina en un click normal).
    if (!soloToque) {
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* sin captura: igual funciona */
      }
    }
    const g = { x: e.clientX, y: e.clientY, mantenido: false, t: 0 };
    // iPhone: Safari solo deja empezar a dictar en el mismo toque (al
    // levantar el dedo), no un rato después: ahí todo es un toque.
    if (!soloToque) g.t = setTimeout(() => {
      g.mantenido = true;
      navigator.vibrate?.(18);
      onMantener?.();
    }, MANTENER_MS);
    gesto.current = g;
  };
  const arriba = (e) => {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return;
    clearTimeout(g.t);
    const lejos = Math.hypot(e.clientX - g.x, e.clientY - g.y) > CANCELAR_PX;
    // iPhone: el dictado se arranca en el click (como el micrófono del cuadro,
    // que sí funcionaba): Safari no siempre da el micrófono desde pointerup.
    if (soloToque) {
      toqueValido.current = !lejos;
      return;
    }
    if (g.mantenido) (lejos ? onCancelar : onSoltar)?.();
    else if (!lejos) onTocar?.();
  };
  const cancelar = () => {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return;
    clearTimeout(g.t);
    if (g.mantenido) onCancelar?.();
  };
  useEffect(() => () => clearTimeout(gesto.current?.t), []);

  // AuraVoz mide 240: se escala al tamaño del aura (más grande al dictar).
  const escala = (tam / 240) * (escuchando ? 1.35 : 1);
  return createPortal(
    <div
      className={`tz-aura-dp ${dormido ? "is-dormida" : ""} ${tapado ? "is-tapada" : ""} ${escuchando ? "is-escuchando" : ""} ${
        hablando ? "is-hablando" : ""
      }`}
      style={{ left: pos?.x ?? 8, top: pos?.y ?? -600, width: tam, height: tam }}
    >
      <div className="tz-aura-dp-escala" style={{ transform: `translate(-50%, -50%) scale(${escala})` }}>
        <AuraVoz analizador={leer}>{escuchando ? <Mic size={34} /> : null}</AuraVoz>
      </div>
      {dormido && (
        <span className="tz-aura-dp-zzz" aria-hidden="true">
          <i>Z</i>
          <i>z</i>
          <i>z</i>
        </span>
      )}
      <button
        type="button"
        className="tz-aura-dp-toque"
        aria-label={
          soloToque
            ? escuchando
              ? "Enviar lo que dijiste a Don Peje"
              : "Toca para hablarle a Don Peje"
            : dormido
              ? "Despertar a Don Peje"
              : "Don Peje: toca para hablar con él, mantén presionado para dictarle"
        }
        onPointerDown={abajo}
        onPointerUp={arriba}
        onPointerCancel={cancelar}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (e.detail === 0) return onTocar?.(); // teclado
          if (soloToque && toqueValido.current) {
            toqueValido.current = false;
            onTocar?.();
          }
        }}
      />
    </div>,
    document.body
  );
}
