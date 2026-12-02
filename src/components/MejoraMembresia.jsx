import { useEffect, useState } from "react";
import { Loader2, Rocket } from "lucide-react";
import { supabase } from "../supabaseClient";
import { formatSoles, formatDate } from "../utils/format";

// Cotización de "Mejorar membresía" (taxi_cotizar_mejora) y su desglose:
// precio de la nueva − crédito de los días no usados = lo que paga.
export function useCotizacionMejora(rol, paqueteId, activo = true) {
  const [cot, setCot] = useState(null);
  const [cargando, setCargando] = useState(false);
  useEffect(() => {
    setCot(null);
    if (!activo || !paqueteId) return undefined;
    let vigente = true;
    setCargando(true);
    supabase.rpc("taxi_cotizar_mejora", { p_rol: rol, p_paquete_id: String(paqueteId) }).then(({ data, error }) => {
      if (!vigente) return;
      setCargando(false);
      setCot(
        error
          ? { error: /schema cache|taxi_cotizar_mejora/.test(error.message || "") ? "Falta correr la migración 20261220100000." : error.message }
          : data
      );
    });
    return () => {
      vigente = false;
    };
  }, [rol, paqueteId, activo]);
  return { cot, cargando };
}

export function DesgloseMejora({ cot, cargando, actualNombre }) {
  if (cargando || !cot) {
    return (
      <p className="tz-method-history-empty">
        <Loader2 size={14} className="tz-spin" /> Calculando tu mejora…
      </p>
    );
  }
  if (cot.error) return <p className="tz-error">{cot.error}</p>;
  return (
    <div className="tz-mejora-desglose">
      <p className="tz-mejora-desglose-titulo">
        <Rocket size={14} /> Pasas {actualNombre ? `de ${actualNombre} ` : ""}a <b>{cot.nombre}</b> desde que se apruebe tu pago.
      </p>
      <div className="tz-mejora-fila">
        <span>
          {cot.nombre} ({cot.dias_nuevo} días)
        </span>
        <b>{formatSoles(cot.precio_nuevo)}</b>
      </div>
      {Number(cot.credito) > 0 && (
        <div className="tz-mejora-fila is-credito">
          <span>
            Crédito: {cot.dias} días sin usar de tu membresía
            <small>
              Pagaste {formatSoles(cot.pagado)} por {cot.dias_periodo} días ({formatSoles(Number(cot.pagado) / Math.max(Number(cot.dias_periodo), 1))} por día)
            </small>
          </span>
          <b>−{formatSoles(cot.credito)}</b>
        </div>
      )}
      <div className="tz-mejora-fila is-total">
        <span>Pagas</span>
        <b key={cot.monto}>{formatSoles(cot.monto)}</b>
      </div>
      <p className="tz-mejora-nota">
        Tu membresía nueva empieza el día que se aprueba el pago y dura {cot.dias_nuevo} días completos (si se aprueba hoy, vence el{" "}
        {formatDate(cot.vence_nuevo)}). En la mejora no se canjean gemas: guárdalas para tu renovación.
      </p>
      <style>{ESTILO}</style>
    </div>
  );
}

const ESTILO = `
.tz-mejora-desglose { margin-top: 12px; padding: 12px 14px; border-radius: 16px; border: 1px solid rgba(var(--cyan-rgb), .35);
  background: linear-gradient(135deg, rgba(var(--cyan-rgb), .08), rgba(var(--pink-rgb), .05)); box-shadow: 0 0 18px rgba(var(--cyan-rgb), .12);
  animation: tz-mejora-in .5s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-mejora-in { from { opacity: 0; transform: translateY(8px) scale(.97); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
.tz-mejora-desglose-titulo { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 0 0 10px; text-align: center;
  font-size: 13px; color: var(--text); }
.tz-mejora-desglose-titulo b { color: var(--cyan); }
.tz-mejora-fila { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; font-size: 13px;
  border-bottom: 1px dashed rgba(var(--fg-rgb), .12); }
.tz-mejora-fila span { display: flex; flex-direction: column; gap: 2px; color: var(--text-dim); }
.tz-mejora-fila small { font-size: 11px; color: var(--text-dim); opacity: .8; }
.tz-mejora-fila b { color: var(--text); white-space: nowrap; }
.tz-mejora-fila.is-credito b { color: #39ffb0; }
.tz-mejora-fila.is-total { border-bottom: 0; padding-top: 10px; }
.tz-mejora-fila.is-total span { color: var(--text); font-weight: 800; font-size: 14px; }
.tz-mejora-fila.is-total b { font-size: 20px; color: var(--cyan); text-shadow: 0 0 12px rgba(var(--cyan-rgb), .6);
  animation: tz-mejora-in .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-mejora-nota { margin: 8px 0 0; font-size: 11.5px; color: var(--text-dim); text-align: center; }
.tz-mejora-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin: 12px auto 0; padding: 10px 18px;
  border-radius: 999px; border: 0; cursor: pointer; font-family: inherit; font-weight: 900; font-size: 14px; color: #03141a;
  background: linear-gradient(110deg, #ff2f9e, #2be8ff); box-shadow: 0 0 20px rgba(255,47,158,.45);
  transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
.tz-mejora-btn:hover { transform: translateY(-2px) scale(1.03); box-shadow: 0 0 28px rgba(255,47,158,.6); }
.tz-mejora-motivo { margin: -4px 0 10px; text-align: center; font-size: 12.5px; color: var(--yellow); font-weight: 700; }
`;

export const ESTILO_MEJORA = ESTILO;
