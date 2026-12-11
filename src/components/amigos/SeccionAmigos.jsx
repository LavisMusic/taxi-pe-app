import { useState } from "react";
import { Car, UserRound, Trash2, Loader2, Check, X, UserPlus } from "lucide-react";
import FilaChat from "../mensajes/FilaChat";
import { responderSolicitud, eliminarAmistad } from "../../lib/amigos";

// En Mensajes (Carreras): las solicitudes de amistad que te llegaron y tus
// amigos, siempre en la bandeja (sus mensajes se borran igual según el
// ajuste de borrado). Punto verde en la foto si está activo ahora. Eliminar
// un amigo borra también la solicitud.
//   amigos: lista de useAmigos; tipoOtro: 'conductor' | 'pasajero';
//   datosDe(otroId) → { preview, hora, noLeidos, enCurso } del chat;
//   activoDe(amigo) → bool; onAbrir(otroId).
export default function SeccionAmigos({ amigos, tipoOtro, datosDe = () => ({}), activoDe = (a) => !!a.activo, onAbrir, pulso = false }) {
  const recibidas = amigos.filter((a) => a.estado === "pendiente" && !a.yo_envie);
  const aceptados = amigos.filter((a) => a.estado === "aceptada");
  const [ocupado, setOcupado] = useState(null);
  const [borrar, setBorrar] = useState(null);
  const icono = tipoOtro === "conductor" ? Car : UserRound;
  const nombreDe = (a) => (a.nombre_usuario ? `@${a.nombre_usuario}` : a.nombre);

  const hacer = async (clave, fn) => {
    setOcupado(clave);
    await fn();
    setOcupado(null);
    setBorrar(null);
  };

  if (!recibidas.length && !aceptados.length) return null;
  return (
    <>
      {recibidas.length > 0 && (
        <>
          <li className="tz-chatneg-seccion">
            <UserPlus size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            Solicitudes de amistad
          </li>
          {recibidas.map((a) => (
            <li key={a.id} className="tz-history-row tz-chatfijo-row tz-amistad-solicitud">
              <span className="tz-fila-chat-foto">
                {a.foto_url ? <img src={a.foto_url} alt="" className="tz-chat-cara" /> : <span className="tz-chat-sticker">{icono === Car ? <Car size={26} /> : <UserRound size={26} />}</span>}
              </span>
              <span className="tz-chatfijo-texto">
                <span className="tz-chatfijo-nombre">{nombreDe(a)}</span>
                <span className="tz-chatfijo-preview">Quiere agregarte a sus amigos</span>
              </span>
              <span className="tz-amistad-fila">
                <button type="button" className="tz-amistad-btn is-sutil is-icono" disabled={!!ocupado} onClick={() => hacer(a.id, () => responderSolicitud(a.id, false))} aria-label="Rechazar">
                  <X size={14} />
                </button>
                <button type="button" className="tz-amistad-btn is-enviar" disabled={!!ocupado} onClick={() => hacer(a.id, () => responderSolicitud(a.id, true))}>
                  {ocupado === a.id ? <Loader2 size={14} className="tz-spin" /> : <Check size={14} />} Aceptar
                </button>
              </span>
            </li>
          ))}
        </>
      )}
      {aceptados.length > 0 && (
        <>
          <li className="tz-chatneg-seccion">{aceptados.length === 1 ? "Tu amigo" : "Tus amigos"}</li>
          {aceptados.map((a) => {
            const d = datosDe(a.otro_id) || {};
            const activo = activoDe(a);
            return (
              <FilaChat
                key={a.id}
                foto={a.foto_url}
                icono={icono}
                nombre={nombreDe(a)}
                puntoVerde={activo}
                estado={d.enCurso ? { texto: "Viaje en curso", enLinea: true } : activo ? { texto: tipoOtro === "conductor" ? "Activo" : "En línea", enLinea: true } : null}
                preview={d.preview || "Toca para escribirle"}
                hora={d.hora || null}
                noLeidos={d.noLeidos || 0}
                activo={!!d.enCurso}
                pulso={pulso && (d.enCurso || d.noLeidos > 0)}
                onClick={() => onAbrir?.(a.otro_id)}
                accion={
                  borrar === a.id ? (
                    <span className="tz-amistad-fila tz-amistad-borrar-confirmar">
                      <button type="button" className="tz-amistad-btn is-sutil" onClick={() => setBorrar(null)}>
                        No
                      </button>
                      <button type="button" className="tz-amistad-btn is-peligro" disabled={!!ocupado} onClick={() => hacer(a.id, () => eliminarAmistad(a.otro_id))}>
                        {ocupado === a.id ? <Loader2 size={13} className="tz-spin" /> : <Trash2 size={13} />} Eliminar
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="tz-amistad-quitar" onClick={() => setBorrar(a.id)} aria-label="Eliminar de mis amigos" title="Eliminar de mis amigos">
                      <Trash2 size={14} />
                    </button>
                  )
                }
              />
            );
          })}
        </>
      )}
    </>
  );
}
