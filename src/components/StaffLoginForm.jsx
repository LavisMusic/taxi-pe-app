import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogIn, ShieldCheck, KeyRound } from "lucide-react";
import { useTaxiAuth } from "../contexts/TaxiAuthContext";
import { useAvisoTop } from "../hooks/useAvisoTop";
import AvisoTop from "./AvisoTop";
import { loginConPin, crearPin, mensajeCrearPin, MENSAJE_BLOQUEADO, MENSAJE_CUENTA_BLOQUEADA } from "../lib/pinAuth";
import CampoCodigoActivacion, { codigoCompleto } from "./CampoCodigoActivacion";
import { esTelefonoValido, ESTADO_CUENTA_PENDIENTE } from "../lib/taxiEnums";
import { routeForRole } from "../lib/taxiAuth";

// Bug reportado: mismo aviso chico arriba de la pantalla que
// PasajeroAuthForm.jsx — ver ese comentario para el porqué del delay.
const ENTRAR_DELAY_MS = 700;

// Login de Conductor/Recolector — Teléfono+PIN nomás, sin DNI: se busca
// la cuenta SOLO por teléfono (acotado a rol conductor/recolector, para
// que un pasajero no pueda "loguearse" por acá con su mismo número) y
// el propio `usuarios.rol` que devuelve la fila decide a dónde
// redirigir (`routeForRole`) — no importa si este form se abrió desde
// el botón "Conductores" o "Recolectores" de la Home, el resultado es
// el mismo: entra a donde le corresponde de verdad. Reusado en
// AccesoConductorModal.jsx, AccesoRecolectorModal.jsx y en /login.
//
// Primer login sin PIN (alta manual del Admin/Recolector, o una cuenta
// exprés de antes de que el registro pidiera PIN): solo se crea el PIN y
// entra. La verificación de una cuenta temporal se hace desde su panel,
// nunca para poder entrar.
export default function StaffLoginForm({ onSuccess, telefonoInicial = "" }) {
  const { loginUsuario } = useTaxiAuth();
  const navigate = useNavigate();
  const { aviso, mostrar } = useAvisoTop();
  const [telefono, setTelefono] = useState(telefonoInicial);
  const [pin, setPin] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [usuarioSinPin, setUsuarioSinPin] = useState(null);
  const [nuevoPin, setNuevoPin] = useState("");
  const [confirmarNuevoPin, setConfirmarNuevoPin] = useState("");
  const [creandoPin, setCreandoPin] = useState(false);
  // Código de activación de un solo uso: sin él no se crea el primer PIN.
  const [codigo, setCodigo] = useState("");
  // Recolector que ya verificó su cuenta y espera la aprobación del Admin:
  // no entra a la app, se le avisa acá.
  const [enRevision, setEnRevision] = useState(false);

  const entrar = (usuario, mensaje = "✓ Sesión iniciada correctamente") => {
    if (usuario.rol === "recolector" && usuario.estado_cuenta === ESTADO_CUENTA_PENDIENTE) {
      setUsuarioSinPin(null);
      setEnRevision(true);
      return;
    }
    mostrar(mensaje, "exito");
    setTimeout(() => {
      loginUsuario(usuario, rememberMe);
      onSuccess?.();
      navigate(routeForRole(usuario.rol), { replace: true });
    }, ENTRAR_DELAY_MS);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const telefonoTrim = telefono.trim();
    if (!esTelefonoValido(telefonoTrim)) {
      setError("Ingresa un celular válido: 9 dígitos, empieza con 9 (ej. 987654321).");
      return;
    }

    // El PIN se compara en la base (taxi_login): el hash nunca llega acá.
    setSubmitting(true);
    let resultado;
    try {
      resultado = await loginConPin(telefonoTrim, pin, ["conductor", "recolector"]);
    } catch {
      setSubmitting(false);
      setError("No se pudo verificar tus datos. Intenta de nuevo.");
      mostrar("No se pudo verificar tus datos.", "error");
      return;
    }
    setSubmitting(false);

    if (resultado?.estado === "sin_pin") {
      setUsuarioSinPin(resultado.usuario);
      return;
    }
    if (resultado?.estado === "bloqueado") {
      setError(MENSAJE_BLOQUEADO);
      mostrar(MENSAJE_BLOQUEADO, "error");
      return;
    }
    if (resultado?.estado === "bloqueada") {
      setError(MENSAJE_CUENTA_BLOQUEADA);
      mostrar("Cuenta bloqueada por seguridad.", "error");
      return;
    }
    if (resultado?.estado !== "ok") {
      setError("Teléfono o PIN incorrectos.");
      mostrar("Teléfono o PIN incorrectos.", "error");
      return;
    }

    entrar(resultado.usuario);
  };

  const handleCrearPin = async (e) => {
    e.preventDefault();
    setError("");
    if (!codigoCompleto(codigo)) {
      setError("Escribe el código de activación de 6 caracteres que te dieron.");
      return;
    }
    if (!/^\d{6}$/.test(nuevoPin)) {
      setError("El PIN debe tener 6 dígitos.");
      return;
    }
    if (nuevoPin !== confirmarNuevoPin) {
      setError("Los PIN no coinciden.");
      return;
    }

    setCreandoPin(true);
    let resultado;
    try {
      resultado = await crearPin(usuarioSinPin.id, nuevoPin, null, codigo);
    } catch {
      resultado = null;
    }
    setCreandoPin(false);
    if (resultado?.estado !== "ok") {
      const mensaje = mensajeCrearPin(resultado?.estado);
      setError(mensaje);
      mostrar(mensaje, "error");
      return;
    }

    entrar(resultado.usuario);
  };

  if (enRevision) {
    return (
      <>
        <AvisoTop aviso={aviso} />
        <p className="tz-success">
          ✓ Tu cuenta de recolector está en revisión. Podrás entrar cuando el Admin la apruebe en el Centro de
          Peticiones.
        </p>
        <button type="button" className="tz-camera-cancel" style={{ width: "100%" }} onClick={() => setEnRevision(false)}>
          Volver
        </button>
      </>
    );
  }

  if (usuarioSinPin) {
    return (
      <form onSubmit={handleCrearPin}>
        <AvisoTop aviso={aviso} />
        <p className="tz-stock-editor-sub">
          Es tu primer ingreso, {usuarioSinPin.nombre} — crea tu PIN de acceso para las próximas veces.
        </p>
        <CampoCodigoActivacion value={codigo} onChange={setCodigo} autoFocus />
        <div className="tz-login-field">
          <label className="tz-field-label" htmlFor="staff-nuevo-pin">
            Nuevo PIN (6 dígitos)
          </label>
          <input
            id="staff-nuevo-pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            className="tz-text-input"
            value={nuevoPin}
            onChange={(e) => setNuevoPin(e.target.value)}
            placeholder="••••••"
          />
        </div>
        <div className="tz-login-field">
          <label className="tz-field-label" htmlFor="staff-confirmar-pin">
            Confirma el PIN
          </label>
          <input
            id="staff-confirmar-pin"
            type="password"
            inputMode="numeric"
            maxLength={6}
            className="tz-text-input"
            value={confirmarNuevoPin}
            onChange={(e) => setConfirmarNuevoPin(e.target.value)}
            placeholder="••••••"
          />
        </div>
        {error && <p className="tz-error">{error}</p>}
        <button type="submit" className="tz-scan-btn tz-payment-save" disabled={creandoPin}>
          <ShieldCheck size={16} />
          {creandoPin ? "Guardando…" : "Crear PIN e ingresar"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <AvisoTop aviso={aviso} />
      <div className="tz-login-field">
        <label className="tz-field-label" htmlFor="staff-telefono">
          Teléfono
        </label>
        <input
          id="staff-telefono"
          type="tel"
          inputMode="numeric"
          maxLength={9}
          autoFocus
          className="tz-text-input"
          value={telefono}
          onChange={(e) => setTelefono(e.target.value)}
          placeholder="987654321"
        />
      </div>

      <div className="tz-login-field">
        <label className="tz-field-label" htmlFor="staff-pin">
          PIN
        </label>
        <input
          id="staff-pin"
          type="password"
          inputMode="numeric"
          maxLength={6}
          className="tz-text-input"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="••••••"
        />
        <p className="tz-camera-note" style={{ margin: "4px 0 0" }}>
          ¿Primera vez? Deja el PIN vacío — lo creamos después de verificar tu teléfono.
        </p>
      </div>

      <label className="tz-checkbox-row">
        <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
        Mantener sesión iniciada
      </label>

      {error && <p className="tz-error">{error}</p>}
      <button type="submit" className="tz-scan-btn tz-payment-save" disabled={submitting}>
        <LogIn size={16} />
        {submitting ? "Ingresando..." : "Ingresar"}
      </button>

      <button
        type="button"
        className="tz-metodo-pago-change"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", margin: "10px 0 0" }}
        onClick={() => navigate("/recuperar-pin", { state: { telefono: telefono.trim() } })}
      >
        <KeyRound size={13} /> Olvidé mi PIN
      </button>
    </form>
  );
}
