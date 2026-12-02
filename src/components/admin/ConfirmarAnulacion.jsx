import { useEffect, useRef, useState } from "react";
import { Ban, Loader2, KeyRound, X } from "lucide-react";

// Confirmar una anulación (20261226100000): siempre con MOTIVO, y con el
// PIN de quien anula cuando la base lo pide (recolector, venta de más de
// S/ 25). Lo usan el Historial de ventas y el gestor ⚡ del conductor.
//   onConfirmar({ motivo, pin }) → Promise<{ estado?, message? }>: si la
//   base pide el PIN (estado "pide_pin") se despliega el campo.
//   pedirPin: mostrarlo de entrada (el recolector ya sabe que pasa el límite).
export default function ConfirmarAnulacion({ texto = "¿Anular esta venta?", pedirPin = false, busy = false, onConfirmar, onCancelar }) {
  const [motivo, setMotivo] = useState("");
  const [pin, setPin] = useState("");
  const [conPin, setConPin] = useState(pedirPin);
  const [error, setError] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  const enviar = async () => {
    setError("");
    if (motivo.trim().length < 3) return setError("Escribe el motivo de la anulación.");
    if (conPin && !/^\d{6}$/.test(pin)) return setError("Escribe tu PIN de 6 dígitos.");
    const r = (await onConfirmar({ motivo: motivo.trim(), pin: conPin ? pin : null })) || {};
    if (r.estado === "pide_pin") {
      setConPin(true);
      setError("Esta venta pasa el límite: confírmala con tu PIN.");
    } else if (r.message) {
      setError(r.message);
      if (r.estado === "pin_incorrecto") setPin("");
    }
  };

  return (
    <div className="tz-anular-confirmar">
      <style>{ESTILO}</style>
      <p className="tz-anular-titulo">
        <Ban size={14} /> {texto}
      </p>
      <input
        ref={ref}
        className="tz-text-input"
        placeholder="Motivo (obligatorio)"
        maxLength={160}
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && !busy && enviar()}
      />
      <div className={`tz-anular-pin${conPin ? " is-abierto" : ""}`}>
        <div>
          <label className="tz-anular-pin-campo">
            <KeyRound size={14} />
            <input
              className="tz-text-input"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Tu PIN"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && !busy && enviar()}
              tabIndex={conPin ? 0 : -1}
            />
          </label>
        </div>
      </div>
      {error && <p className="tz-anular-error">{error}</p>}
      <div className="tz-anular-botones">
        <button type="button" className="tz-cliente-action-btn tz-cliente-action-deuda" disabled={busy} onClick={enviar}>
          {busy ? <Loader2 size={13} className="tz-spin" /> : <Ban size={13} />} Anular
        </button>
        <button type="button" className="tz-cliente-action-btn" onClick={onCancelar} disabled={busy}>
          <X size={13} /> Cancelar
        </button>
      </div>
    </div>
  );
}

const ESTILO = `
.tz-anular-confirmar { margin-top: 10px; display: flex; flex-direction: column; gap: 8px; padding: 10px; border-radius: 12px;
  border: 1px solid rgba(255,77,109,.4); background: rgba(255,77,109,.06); box-shadow: 0 0 16px rgba(255,77,109,.15);
  animation: tz-anular-in .4s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-anular-in { from { opacity: 0; transform: translateY(-6px) scale(.97); } to { opacity: 1; transform: none; } }
.tz-anular-titulo { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 0; font-size: 12.5px; font-weight: 800; color: #ff8fa3; }
.tz-anular-pin { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .4s cubic-bezier(.34,1.3,.64,1), opacity .3s ease; }
.tz-anular-pin > div { overflow: hidden; min-height: 0; }
.tz-anular-pin.is-abierto { grid-template-rows: 1fr; opacity: 1; }
.tz-anular-pin-campo { display: flex; align-items: center; gap: 8px; color: var(--yellow, #ffd23f); }
.tz-anular-pin-campo input { flex: 1; letter-spacing: .3em; text-align: center; }
.tz-anular-error { margin: 0; font-size: 12px; text-align: center; color: #ff8fa3; animation: tz-anular-in .35s ease both; }
.tz-anular-botones { display: flex; justify-content: center; gap: 8px; }
`;
