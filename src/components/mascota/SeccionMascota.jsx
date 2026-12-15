import { useEffect, useState } from "react";
import { Bot, Volume2, VolumeX, RotateCcw, Gauge } from "lucide-react";
import { EVENTO_GUIA_REPETIR, EVENTO_SONIDO, CLAVE_SONIDO_DONPEJE } from "./GuiaDonPeje";
import { EVENTO_VELOCIDAD_VOZ, velocidadVoz, guardarVelocidadVoz, siguienteVelocidad, textoVelocidad } from "./vozDonPeje";

const leerSonido = () => {
  try {
    return localStorage.getItem(CLAVE_SONIDO_DONPEJE) === "1"; // apagada hasta que la encienda
  } catch {
    return false;
  }
};

// Sección de "Configuraciones y permisos": la voz de Don Peje y repetir su
// guía. Ya no se oculta: fuera del chat es el aura de la esquina.
// `onRepetir`: al repetir la guía (p. ej. cerrar el modal para verla).
export default function SeccionMascota({ onRepetir }) {
  const [sonido, setSonido] = useState(leerSonido);
  const [velocidad, setVelocidad] = useState(velocidadVoz);
  useEffect(() => {
    const f = (e) => setVelocidad(e.detail?.velocidad || 1);
    window.addEventListener(EVENTO_VELOCIDAD_VOZ, f);
    return () => window.removeEventListener(EVENTO_VELOCIDAD_VOZ, f);
  }, []);

  const cambiarSonido = () => {
    const on = !sonido;
    setSonido(on);
    try {
      localStorage.setItem(CLAVE_SONIDO_DONPEJE, on ? "1" : "0");
    } catch {
      /* sin almacenamiento */
    }
    window.dispatchEvent(new CustomEvent(EVENTO_SONIDO, { detail: { on } }));
  };

  const repetir = () => {
    onRepetir?.();
    // Un respiro para que el modal se cierre antes de que empiece.
    setTimeout(() => window.dispatchEvent(new CustomEvent(EVENTO_GUIA_REPETIR)), 250);
  };

  return (
    <section className="tz-config-seccion">
      <h3>
        <Bot size={15} /> Don Peje
      </h3>
      <p className="tz-config-nota">
        Tu asistente: el aura de la esquina. Mantenla presionada para dictarle (en iPhone: tócala para hablar y otra vez para enviar).
      </p>
      {/* Mismo botón que "Avisos activados" de este modal. */}
      <div className="tz-chatfijo-avisos-fila tz-mascota-opciones">
        <button
          type="button"
          className={`tz-chatfijo-avisos ${sonido ? "is-activo" : ""}`}
          onClick={cambiarSonido}
          aria-pressed={sonido}
        >
          {sonido ? <Volume2 size={13} /> : <VolumeX size={13} />}
          {sonido ? "Con voz" : "Sin voz"}
        </button>
        <button type="button" className="tz-chatfijo-avisos tz-mascota-accion" onClick={repetir}>
          <RotateCcw size={13} /> Repetir la guía
        </button>
      </div>
      {/* Velocidad de su voz: un solo botón con el número; cada toque la cambia. */}
      <div className="tz-chatfijo-avisos-fila tz-mascota-opciones">
        <span className="tz-config-nota" style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 5 }}>
          <Gauge size={13} /> Velocidad de la voz
        </span>
        <button
          type="button"
          className="tz-chatfijo-avisos is-activo tz-mascota-vel"
          onClick={() => setVelocidad(guardarVelocidadVoz(siguienteVelocidad(velocidad)))}
          aria-label={`Velocidad de la voz: ${textoVelocidad(velocidad)}. Toca para cambiarla`}
        >
          <span key={velocidad}>{textoVelocidad(velocidad)}</span>
        </button>
      </div>
    </section>
  );
}
