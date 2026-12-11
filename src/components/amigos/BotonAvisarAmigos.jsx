import { useEffect, useState } from "react";
import { Megaphone, Loader2 } from "lucide-react";
import { avisarAmigos } from "../../lib/amigos";

// Botón de la cabecera de Mensajes (a la izquierda del título): avisa por
// push a todos tus amigos — pasajero: «Necesito movilidad ahora, ¿alguien
// disponible?»; conductor (en Activo): «Estoy activo». Pide confirmar y se
// puede usar una vez cada 30 minutos (lo controla la base).
export default function BotonAvisarAmigos({ rol, cantidad = 0 }) {
  const [paso, setPaso] = useState(null); // null | 'confirmar' | 'enviando'
  const [aviso, setAviso] = useState(null); // { texto, ok }

  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), 4200);
    return () => clearTimeout(t);
  }, [aviso]);

  // Vibración del celular (donde el navegador lo permite).
  const vibrar = (patron) => {
    try {
      navigator.vibrate?.(patron);
    } catch {
      /* sin vibración */
    }
  };

  if (cantidad <= 0) return null;
  const texto = rol === "conductor" ? "¿Avisas a tus amigos que estás activo?" : "¿Avisas a tus amigos que necesitas movilidad ahora?";

  const enviar = async () => {
    vibrar([70, 40, 70, 40, 140]);
    setPaso("enviando");
    const r = await avisarAmigos();
    setPaso(null);
    setAviso(r.error ? { texto: r.error, ok: false } : { texto: r.texto, ok: true });
  };

  return (
    <span className="tz-avisar-amigos">
      <button
        type="button"
        className={`tz-avisar-amigos-btn ${paso ? "is-abierto" : ""}`}
        onClick={() => {
          vibrar(45);
          setPaso((p) => (p ? null : "confirmar"));
        }}
        aria-label={rol === "conductor" ? "Avisar a mis amigos que estoy activo" : "Pedir movilidad a mis amigos"}
        title={rol === "conductor" ? "Avisar a mis amigos que estoy activo" : "Pedir movilidad a mis amigos"}
      >
        {paso === "enviando" ? (
          <Loader2 size={16} className="tz-spin" />
        ) : (
          <span className="tz-bocina" aria-hidden="true">
            <Megaphone size={16} />
            <i className="tz-bocina-onda is-1" />
            <i className="tz-bocina-onda is-2" />
          </span>
        )}
      </button>
      {paso === "confirmar" && (
        <span className="tz-avisar-amigos-pop" role="dialog">
          <span>{texto}</span>
          <small>
            Les llega una notificación a tus {cantidad} amigo{cantidad === 1 ? "" : "s"}.
          </small>
          <span className="tz-amistad-fila">
            <button type="button" className="tz-amistad-btn is-sutil" onClick={() => setPaso(null)}>
              Cancelar
            </button>
            <button type="button" className="tz-amistad-btn is-enviar" onClick={enviar}>
              <Megaphone size={13} /> Avisar
            </button>
          </span>
        </span>
      )}
      {aviso && (
        <span className={`tz-avisar-amigos-pop is-aviso ${aviso.ok ? "is-ok" : ""}`} key={aviso.texto}>
          {aviso.texto}
        </span>
      )}
    </span>
  );
}
