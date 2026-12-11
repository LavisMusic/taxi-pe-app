import { useState } from "react";
import { UserPlus, UserCheck, Clock, Loader2, Check, X, UserMinus } from "lucide-react";
import { useAmigos, relacionCon, enviarSolicitud, responderSolicitud, eliminarAmistad } from "../../lib/amigos";

// Botón de amistad con otra persona (pasajero ↔ conductor), según cómo
// están: enviar la solicitud, ya enviada (retirar), recibida (aceptar o
// rechazar) o ya son amigos (eliminar, con confirmación).
// `usuarioId`: el que mira (para la lista compartida); `otroId`: el
// conductor (si mira un pasajero) o el pasajero (si mira un conductor).
export default function BotonAmistad({ usuarioId, otroId, compacto = false, onCambio = null }) {
  const amigos = useAmigos(usuarioId);
  const { estado, fila } = relacionCon(amigos, otroId);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [confirmar, setConfirmar] = useState(false);

  const hacer = async (fn, ok = "") => {
    if (ocupado) return;
    setOcupado(true);
    setAviso("");
    const r = await fn();
    setOcupado(false);
    setConfirmar(false);
    if (r?.error) setAviso(r.error);
    else {
      if (ok) setAviso(ok);
      onCambio?.();
    }
  };

  if (!usuarioId || !otroId) return null;
  const spin = <Loader2 size={14} className="tz-spin" />;

  return (
    <div className={`tz-amistad ${compacto ? "is-compacto" : ""}`} onClick={(e) => e.stopPropagation()}>
      {estado === "ninguna" && (
        <button
          type="button"
          className="tz-amistad-btn is-enviar"
          disabled={ocupado}
          onClick={() => hacer(() => enviarSolicitud(otroId), "¡Solicitud enviada!")}
        >
          {ocupado ? spin : <UserPlus size={15} />} Enviar solicitud de amistad
        </button>
      )}
      {estado === "enviada" && (
        <span className="tz-amistad-fila">
          <span className="tz-amistad-chip">
            <Clock size={13} /> Solicitud enviada
          </span>
          <button type="button" className="tz-amistad-btn is-sutil" disabled={ocupado} onClick={() => hacer(() => eliminarAmistad(otroId))}>
            {ocupado ? spin : <X size={13} />} Retirar
          </button>
        </span>
      )}
      {estado === "recibida" && (
        <span className="tz-amistad-fila">
          <button type="button" className="tz-amistad-btn is-sutil" disabled={ocupado} onClick={() => hacer(() => responderSolicitud(fila.id, false))}>
            <X size={13} /> Rechazar
          </button>
          <button
            type="button"
            className="tz-amistad-btn is-enviar"
            disabled={ocupado}
            onClick={() => hacer(() => responderSolicitud(fila.id, true), "¡Ahora son amigos!")}
          >
            {ocupado ? spin : <Check size={14} />} Aceptar solicitud
          </button>
        </span>
      )}
      {estado === "amigos" &&
        (confirmar ? (
          <span className="tz-amistad-fila">
            <button type="button" className="tz-amistad-btn is-sutil" disabled={ocupado} onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
            <button type="button" className="tz-amistad-btn is-peligro" disabled={ocupado} onClick={() => hacer(() => eliminarAmistad(otroId))}>
              {ocupado ? spin : <UserMinus size={14} />} Sí, eliminar
            </button>
          </span>
        ) : (
          <span className="tz-amistad-fila">
            <span className="tz-amistad-chip is-amigos">
              <UserCheck size={13} /> Son amigos
            </span>
            <button type="button" className="tz-amistad-btn is-sutil" onClick={() => setConfirmar(true)}>
              <UserMinus size={13} /> Eliminar
            </button>
          </span>
        ))}
      {aviso && (
        <p className={`tz-amistad-aviso ${/^¡/.test(aviso) ? "is-ok" : ""}`} key={aviso}>
          {aviso}
        </p>
      )}
    </div>
  );
}
