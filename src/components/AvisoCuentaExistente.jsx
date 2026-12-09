import { createPortal } from "react-dom";
import { LifeBuoy, LogIn, ShieldAlert, UserCheck, X } from "lucide-react";

// Aviso del registro cuando el número ya tiene cuenta (taxi_registrar_temporal,
// migración 20261230100000). Nunca se crea ni se renombra una cuenta encima:
//   * 'duplicado': «Ingresar» lleva al login con el número ya escrito.
//   * 'bloqueado': la cuenta del número está bloqueada; solo Soporte.
//   * 'cuenta_previa': hay una ficha de conductor sin cuenta para entrar;
//     se recupera desde Soporte → «Recuperar cuenta».
const ROL = { pasajero: "pasajero", conductor: "conductor", recolector: "recolector", admin: "administrador" };

export default function AvisoCuentaExistente({ aviso, onIngresar, onCerrar }) {
  if (!aviso) return null;
  const { estado, rol, telefono } = aviso;
  const bloqueado = estado === "bloqueado";
  const previa = estado === "cuenta_previa";
  const Icono = bloqueado ? ShieldAlert : previa ? LifeBuoy : UserCheck;
  return createPortal(
    <div className="tz-modal-backdrop tz-aviso-cuenta-fondo" onClick={onCerrar}>
      <div className={`tz-aviso-cuenta ${bloqueado ? "is-bloqueado" : ""}`} onClick={(e) => e.stopPropagation()} role="alertdialog">
        <button type="button" className="tz-modal-close" onClick={onCerrar} aria-label="Cerrar">
          <X size={18} />
        </button>
        <span className="tz-aviso-cuenta-icono">
          <Icono size={30} />
        </span>
        {bloqueado ? (
          <>
            <h3>Este número está bloqueado</h3>
            <p>
              La cuenta del <b>{telefono}</b> está bloqueada y no se puede registrar otra con él. Si es tuya, escríbenos desde
              Soporte → «Recuperar cuenta».
            </p>
          </>
        ) : previa ? (
          <>
            <h3>Este número ya tuvo una cuenta</h3>
            <p>
              El <b>{telefono}</b> ya tiene una ficha de conductor. Para no perder tu historial, recupera tu cuenta desde Soporte →
              «Recuperar cuenta».
            </p>
          </>
        ) : (
          <>
            <h3>Ya tienes una cuenta</h3>
            <p>
              El <b>{telefono}</b> ya está registrado{rol && ROL[rol] ? ` como ${ROL[rol]}` : ""}. Ingresa con tu PIN: no hace falta
              crear otra cuenta.
            </p>
            <button type="button" className="tz-scan-btn tz-payment-save tz-aviso-cuenta-btn" onClick={() => onIngresar(telefono)}>
              <LogIn size={16} /> Ingresar
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
