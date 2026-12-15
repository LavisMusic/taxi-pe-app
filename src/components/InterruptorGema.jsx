import { Minus, Plus } from "lucide-react";
import IconoGema from "./IconoGema";

// "Usar gemas verdes": solo si tiene saldo; deshabilitado con su motivo si
// la tarifa es menor a S/ 1 o el conductor ya llenó su tope. Lo usan la
// solicitud de viaje (SolicitudViaje.jsx) y las ofertas viejas del chat.
// `gema`: lo que devuelve taxi_gema_para_oferta (activo, saldo, valor,
// max, lleno).
export default function InterruptorGema({ gema, tarifa, activo, onCambiar, cantidad = 1, onCantidad }) {
  const valor = Number(gema.valor) || 0.1;
  // Hasta cuántas: lo que permite la base (saldo, por viaje, por día, cupo
  // del conductor) y sin pagar más que la tarifa (fase 1b).
  const max = Math.max(0, Math.min(gema.max ?? 1, tarifa != null ? Math.floor(tarifa / valor + 1e-9) : 1));
  const n = Math.max(1, Math.min(cantidad, max || 1));
  const motivo =
    gema.saldo < 1
      ? null
      : tarifa != null && tarifa < 1
        ? "La gema se usa en viajes de S/ 1 o más."
        : gema.lleno
          ? "Este conductor ya completó su tope de gemas."
          : max < 1
            ? "Ya usaste las gemas que se permiten por hoy."
            : "";
  if (motivo === null) return null;
  const bloqueado = motivo !== "";
  const encendido = activo && !bloqueado;
  return (
    <div className={`tz-chat-gema-toggle ${encendido ? "is-on" : ""} ${bloqueado ? "is-bloqueado" : ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={encendido}
        disabled={bloqueado}
        onClick={() => onCambiar(!activo)}
      >
        <span className="tz-chat-gema-ico">
          <IconoGema color="verde" size={18} />
        </span>
        <span className="tz-chat-gema-textos">
          <strong>
            {encendido
              ? `Usar ${n} ${n === 1 ? "gema verde" : "gemas verdes"} (−S/ ${(valor * n).toFixed(2)})`
              : `Usar gemas verdes (S/ ${valor.toFixed(2)} c/u)`}
          </strong>
          <small>
            {bloqueado
              ? motivo
              : encendido && tarifa != null
                ? `Pagas S/ ${Math.max(tarifa - valor * n, 0).toFixed(2)} · te quedan ${gema.saldo - n}`
                : `Tienes ${gema.saldo} ${gema.saldo === 1 ? "gema" : "gemas"}`}
          </small>
        </span>
        <span className={`tz-gemas-switch${encendido ? " tz-gemas-switch-on" : ""}`} aria-hidden="true">
          <span className="tz-gemas-switch-bola" />
        </span>
      </button>
      {encendido && max > 1 && onCantidad && (
        <div className="tz-usar-gema-cantidad">
          <span>¿Cuántas?</span>
          <div className="tz-ajustes-contador">
            <button type="button" onClick={() => onCantidad(Math.max(1, n - 1))} disabled={n <= 1} aria-label="Menos gemas">
              <Minus size={14} />
            </button>
            <strong key={n}>{n}</strong>
            <button type="button" onClick={() => onCantidad(Math.min(max, n + 1))} disabled={n >= max} aria-label="Más gemas">
              <Plus size={14} />
            </button>
          </div>
          <small>de {max} que puedes usar ahora</small>
        </div>
      )}
    </div>
  );
}

// Cuántas gemas se usan de verdad (lo mismo que muestra el interruptor).
export function gemasEfectivas(gema, tarifa, activo, cantidad) {
  if (!gema || !activo || gema.saldo < 1 || gema.lleno) return 0;
  const valor = Number(gema.valor) || 0.1;
  if (tarifa != null && tarifa < 1) return 0;
  const max = Math.max(0, Math.min(gema.max ?? 1, tarifa != null ? Math.floor(tarifa / valor + 1e-9) : 1));
  if (max < 1) return 0;
  return Math.max(1, Math.min(cantidad, max));
}
