import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Inbox, Loader2, Store, User, X } from "lucide-react";
import { useContratosReparto } from "./ContratosReparto";
import { responderSolicitud } from "../../lib/amigos";

// Botón de abajo a la derecha del conductor con sus solicitudes: las
// invitaciones de negocios para repartir con ellos (firmas) y las de
// pasajeros para ser su cliente frecuente (amigos). Tocarlo difumina la
// pantalla y las muestra; tocarlo otra vez lo cierra. Al aceptar, la
// firma pasa a «Repartes para» y el pasajero a «Clientes frecuentes».
export default function SolicitudesFlotantes({ conductorId, amigos = [] }) {
  const contratos = useContratosReparto(conductorId);
  const amistades = amigos.filter((a) => a.estado === "pendiente" && !a.yo_envie);
  const total = contratos.pendientes.length + amistades.length;
  const [abierto, setAbierto] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");

  // Llega una solicitud nueva: el botón tiembla y el celular vibra.
  const previo = useRef(total);
  const [nueva, setNueva] = useState(0);
  useEffect(() => {
    if (total > previo.current) {
      setNueva((n) => n + 1);
      try {
        navigator.vibrate?.([80, 50, 80]);
      } catch {
        /* sin vibración */
      }
    }
    previo.current = total;
  }, [total]);

  // Sin solicitudes, se cierra solo.
  useEffect(() => {
    if (total === 0) setAbierto(false);
  }, [total]);

  if (total === 0 && !abierto) return null;

  const responderAmistad = async (id, aceptar) => {
    setBusy(id);
    setError("");
    const r = await responderSolicitud(id, aceptar);
    setBusy(null);
    if (r.error) setError(r.error);
  };

  return createPortal(
    <>
      {abierto && <div className="tz-solflot-fondo" onClick={() => setAbierto(false)} aria-hidden="true" />}
      {abierto && (
        <div className="tz-solflot-panel" role="dialog" aria-label="Solicitudes">
          <p className="tz-solflot-titulo">Solicitudes</p>
          {contratos.pendientes.map((c, i) => (
            <div key={`c-${c.id}`} className="tz-solflot-item" style={{ "--i": i }}>
              <span className="tz-solflot-foto is-negocio">
                {c.negocio_logo ? <img src={c.negocio_logo} alt="" /> : <Store size={18} />}
              </span>
              <span className="tz-solflot-info">
                <b>{c.negocio_nombre || "Un negocio"}</b>
                <small>Te invita a ser su repartidor: verás sus pedidos primero y te paga el envío al recoger.</small>
              </span>
              <span className="tz-solflot-acc">
                <button type="button" className="tz-solflot-no" disabled={contratos.busyId === c.id} onClick={() => contratos.responder(c.id, false)} aria-label="Rechazar">
                  <X size={15} />
                </button>
                <button type="button" className="tz-solflot-si" disabled={contratos.busyId === c.id} onClick={() => contratos.responder(c.id, true)} aria-label="Aceptar">
                  {contratos.busyId === c.id ? <Loader2 size={15} className="tz-spin" /> : <Check size={15} />}
                </button>
              </span>
            </div>
          ))}
          {amistades.map((a, i) => (
            <div key={`a-${a.id}`} className="tz-solflot-item" style={{ "--i": contratos.pendientes.length + i }}>
              <span className="tz-solflot-foto">{a.foto_url ? <img src={a.foto_url} alt="" /> : <User size={18} />}</span>
              <span className="tz-solflot-info">
                <b>{a.nombre || a.nombre_usuario || "Pasajero"}</b>
                <small>Quiere ser tu cliente frecuente.</small>
              </span>
              <span className="tz-solflot-acc">
                <button type="button" className="tz-solflot-no" disabled={busy === a.id} onClick={() => responderAmistad(a.id, false)} aria-label="Rechazar">
                  <X size={15} />
                </button>
                <button type="button" className="tz-solflot-si" disabled={busy === a.id} onClick={() => responderAmistad(a.id, true)} aria-label="Aceptar">
                  {busy === a.id ? <Loader2 size={15} className="tz-spin" /> : <Check size={15} />}
                </button>
              </span>
            </div>
          ))}
          {(error || contratos.error) && <p className="tz-error">{error || contratos.error}</p>}
        </div>
      )}
      <button
        key={`b-${nueva}`}
        type="button"
        className={`tz-solflot-btn ${abierto ? "is-abierto" : ""} ${nueva ? "is-nueva" : ""}`}
        onClick={() => {
          try {
            navigator.vibrate?.(35);
          } catch {
            /* sin vibración */
          }
          setAbierto((v) => !v);
        }}
        aria-expanded={abierto}
        aria-label={abierto ? "Cerrar solicitudes" : `Solicitudes (${total})`}
        title={abierto ? "Cerrar" : "Solicitudes"}
      >
        {abierto ? <X size={22} /> : <Inbox size={22} />}
        {!abierto && total > 0 && <b className="tz-solflot-n">{total}</b>}
      </button>
    </>,
    document.body
  );
}
