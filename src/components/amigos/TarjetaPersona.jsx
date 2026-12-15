import { useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { X, UserRound, ExternalLink } from "lucide-react";
import ReputacionDe from "../ReputacionDe";
import BotonAmistad from "./BotonAmistad";
import { FichaPasajero } from "../FichaPasajero";

// Tarjeta simple de la otra persona (al tocar su nombre en el chat):
// foto, nombre, estrellas y el botón de amistad. Del conductor, además,
// «Ver perfil». `tipo`: 'conductor' | 'pasajero' (quién es la persona).
export default function TarjetaPersona({ tipo, id, nombre, nombreUsuario = null, foto = null, detalle = null, enLinea = false, usuarioId, onClose }) {
  const navigate = useNavigate();
  const [ficha, setFicha] = useState(false);
  return createPortal(
    <div className="tz-modal-backdrop tz-tarjeta-persona-fondo" onClick={onClose}>
      <div className="tz-tarjeta-persona" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button type="button" className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <span className={`tz-tarjeta-persona-foto ${enLinea ? "is-en-linea" : ""}`}>
          {foto ? <img src={foto} alt="" /> : <UserRound size={34} />}
          {enLinea && <i className="tz-punto-activo" aria-label="Activo ahora" />}
        </span>
        <strong className="tz-tarjeta-persona-nombre">{nombre}</strong>
        {nombreUsuario && <small className="tz-tarjeta-persona-usuario">@{nombreUsuario}</small>}
        {detalle && <small className="tz-tarjeta-persona-detalle">{detalle}</small>}
        <span className="tz-tarjeta-persona-rep">
          <ReputacionDe tipo={tipo} id={id} tamano="chico" mostrar="estrellas" />
          <ReputacionDe tipo={tipo} id={id} tamano="chico" mostrar="etiquetas" />
        </span>
        <BotonAmistad usuarioId={usuarioId} otroId={id} />
        {tipo === "conductor" && (
          <button
            type="button"
            className="tz-amistad-btn is-sutil tz-tarjeta-persona-perfil"
            onClick={() => {
              onClose?.();
              navigate(`/conductores/${id}`);
            }}
          >
            <ExternalLink size={13} /> Ver perfil
          </button>
        )}
        {/* Del pasajero: su ficha con la historia de viajes (como en Caja). */}
        {tipo === "pasajero" && (
          <button type="button" className="tz-amistad-btn is-sutil tz-tarjeta-persona-perfil" onClick={() => setFicha(true)}>
            <ExternalLink size={13} /> Ver su perfil
          </button>
        )}
        {ficha && <FichaPasajero pasajeroId={id} nombre={nombre} onClose={() => setFicha(false)} />}
      </div>
    </div>,
    document.body
  );
}
