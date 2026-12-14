import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Don Peje en pantalla: un lienzo fijo (sin fondo) con el robot 3D. El
// motor (three.js + el modelo) se carga recién acá, con import dinámico.
// `pos`: { x, y } en px (esquina superior izquierda del lienzo; puede quedar
// en parte fuera de la pantalla). Despierto, al moverse lejos salta y gira
// hacia donde va. `dormido`: se echa a dormir (con "Zzz") y se desliza sin
// saltar. `onListo(motor)`: entrega el motor (hacer, mirar, girar, hablar,
// emocion, dormir). `onClick`: qué hacer al tocarlo dormido (despertarlo).
// `oculto`: se esconde (p. ej. mientras está "adentro" de su chat).
// `ahorro`: dormido o hecho a un lado (modal abierto): se dibuja a menos
// cuadros por segundo (ahorra memoria y batería, sobre todo en iPhone).
export default function DonPeje({ pos, tam = 336, dormido = false, oculto = false, ahorro = false, onListo, onClick, etiqueta = "Don Peje" }) {
  const lienzo = useRef(null);
  const motor = useRef(null);
  const [listo, setListo] = useState(false);
  const anterior = useRef(null);
  const gesto = useRef(null);
  const alto = Math.round(tam * 1.15);

  // Dormido, cualquier toque lo despierta (`onClick`). Despierto: tocarlo lo
  // incomoda (se queja y sacude la cabeza); deslizar el dedo hacia arriba
  // sobre él lo hace impulsarse con las ruedas y dar una voltereta.
  const alTocar = () => {
    if (dormido) onClick?.();
    else motor.current?.hacer("molesto");
  };
  const alDeslizarArriba = () => {
    if (dormido) onClick?.();
    else motor.current?.hacer("voltereta");
  };

  // Generación del lienzo: si el navegador suelta la memoria de gráficos
  // (iPhone con la cámara o fotos grandes, Safari al volver de otra
  // pestaña o del modo privado), el robot se arma de nuevo en un lienzo
  // nuevo; si no, quedaba con la textura dañada y los LEDs apagados.
  const [gen, setGen] = useState(0);
  const reconstrucciones = useRef([]);
  const reconstruir = () => {
    const ahora = Date.now();
    reconstrucciones.current = reconstrucciones.current.filter((t) => ahora - t < 60000);
    if (reconstrucciones.current.length >= 4) return; // sin bucles si el equipo no da más
    reconstrucciones.current.push(ahora);
    setGen((g) => g + 1);
  };
  useEffect(() => {
    // Página devuelta desde la caché de Safari (atrás/adelante, volver a
    // la pestaña): sus gráficos pueden venir rotos.
    const alMostrar = (e) => {
      if (e.persisted) reconstruir();
    };
    window.addEventListener("pageshow", alMostrar);
    return () => window.removeEventListener("pageshow", alMostrar);
  }, []);

  useEffect(() => {
    let vivo = true;
    let m = null;
    if (gen > 0) setListo(false); // vuelve a aparecer con su animación
    import("./motorDonPeje.js")
      .then((mod) =>
        mod.crearDonPeje(lienzo.current, {
          // Primero se espera a que el navegador devuelva el contexto solo
          // (el motor se repara); rearmarlo al toque, con el iPhone sin
          // memoria, creaba otro contexto y podía tirar la pestaña.
          onPerdido: () => {
            const revisar = () => {
              if (!vivo) return;
              if (document.hidden) return void setTimeout(revisar, 3000);
              if (m?.contextoPerdido?.()) reconstruir();
            };
            setTimeout(revisar, 3000);
          },
        })
      )
      .then((creado) => {
        if (!vivo) {
          creado.destruir();
          return;
        }
        m = creado;
        motor.current = creado;
        creado.dormir(dormido);
        setListo(true);
        onListo?.(creado);
      })
      .catch(() => {
        /* sin WebGL o sin red: la guía sigue con el globo de texto */
        onListo?.(null);
      });
    return () => {
      vivo = false;
      m?.destruir();
      motor.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gen]);

  useEffect(() => {
    motor.current?.redimensionar(tam, alto);
  }, [tam, alto, listo]);

  // Escondido dentro de su chat no se dibuja; en ahorro, a 20 cuadros por
  // segundo recién cuando terminó de acomodarse (dormirse, irse al borde).
  useEffect(() => {
    const m = motor.current;
    if (!m?.ritmo) return undefined;
    if (!ahorro && !oculto) {
      m.ritmo(0);
      return undefined;
    }
    const t = setTimeout(() => m.ritmo(oculto ? 2 : 20), 2500);
    return () => clearTimeout(t);
  }, [ahorro, oculto, listo, gen]);

  useEffect(() => {
    motor.current?.dormir(dormido);
    // Dormido mira siempre al frente (hacia la derecha), nunca de costado.
    if (dormido) motor.current?.girar(0.35);
  }, [dormido, listo]);

  // Despierto: se mueve saltando y mirando hacia donde va.
  useEffect(() => {
    const m = motor.current;
    const a = anterior.current;
    anterior.current = pos;
    if (!m || !a || !pos || dormido) return;
    const dx = pos.x - a.x;
    const dy = pos.y - a.y;
    if (Math.hypot(dx, dy) > 60) {
      m.girar(dx > 0 ? 1.2 : dx < 0 ? -1.2 : 0.35);
      m.hacer("saltar", () => m.girar(0.35));
    }
  }, [pos?.x, pos?.y, listo]); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div
      className={`tz-donpeje ${listo ? "is-listo" : ""} ${dormido ? "is-dormido" : ""} ${oculto ? "is-oculto" : ""}`}
      style={{ left: pos?.x ?? -600, top: pos?.y ?? -600, width: tam, height: alto }}
    >
      <canvas key={gen} ref={lienzo} className="tz-donpeje-lienzo" />
      <span className="tz-donpeje-sombra" aria-hidden="true" />
      {dormido && (
        <span className="tz-donpeje-zzz" aria-hidden="true">
          <i>Z</i>
          <i>z</i>
          <i>z</i>
        </span>
      )}
      <button
        type="button"
        className="tz-donpeje-toque"
        aria-label={etiqueta}
        onPointerDown={(e) => {
          gesto.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerUp={(e) => {
          const g = gesto.current;
          gesto.current = null;
          if (!g) return;
          const dx = e.clientX - g.x;
          const dy = e.clientY - g.y;
          if (dy < -40 && -dy > Math.abs(dx)) alDeslizarArriba();
          else if (Math.hypot(dx, dy) < 16) alTocar();
        }}
        onPointerCancel={() => (gesto.current = null)}
        onClick={(e) => {
          // Solo teclado (Enter/Espacio): con dedo o mouse ya lo hizo pointerup.
          if (e.detail === 0) alTocar();
        }}
      />
    </div>,
    document.body
  );
}
