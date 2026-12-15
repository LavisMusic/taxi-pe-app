import { useCallback, useEffect, useState } from "react";
import { Gift, Loader2, Check, CalendarDays } from "lucide-react";

/* ---- Tarjeta del bono de bienvenida — MISMO archivo en Taxi-PE y Caja
   (src/components/TarjetaBono.jsx). Sale primero en la lista de
   membresías/planes de la cuenta que recibió un bono, hasta su primera
   compra (la base devuelve null desde entonces). Muestra su plan actual,
   hasta cuándo le dura y, si el bono tiene meta de gemas, el avance hacia
   su mes siguiente gratis con el botón para canjearlo.
   `cargar()` → { nombre, plan, dias, vence, meta, tiene, mes_gratis_at,
   puede_canjear } | null  ·  `canjear()` → { vence } (lanza Error). ---- */

const fecha = (iso) => new Date(iso).toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });

export default function TarjetaBono({ cargar, canjear, onCanjeado }) {
  const [bono, setBono] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(null);

  const leer = useCallback(() => {
    cargar()
      .then((b) => setBono(b || null))
      .catch(() => setBono(null));
  }, [cargar]);
  useEffect(() => {
    leer();
  }, [leer]);

  if (!bono) return null;
  const meta = Number(bono.meta || 0);
  const tiene = Number(bono.tiene || 0);
  const pct = meta > 0 ? Math.min(100, Math.round((tiene / meta) * 100)) : 0;
  const quedan = bono.vence ? Math.ceil((new Date(bono.vence).getTime() - Date.now()) / 86400000) : null;

  const alCanjear = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await canjear();
      setListo(r?.vence || true);
      onCanjeado?.(r);
      leer();
    } catch (e) {
      setError(e?.message || "No se pudo canjear. Intenta de nuevo.");
    }
    setBusy(false);
  };

  return (
    <div className={`tz-bono-tarjeta ${bono.puede_canjear ? "is-meta" : ""}`}>
      <span className="tz-bono-tarjeta-badge">
        <Gift size={12} /> Bono de bienvenida
      </span>
      <span className="tz-bono-tarjeta-titulo">Tu plan actual: {bono.plan || bono.nombre}</span>
      <span className="tz-bono-tarjeta-sub">
        <CalendarDays size={12} />
        {bono.vence
          ? quedan > 0
            ? `${quedan} ${quedan === 1 ? "día" : "días"} gratis más · hasta el ${fecha(bono.vence)}`
            : `Venció el ${fecha(bono.vence)}`
          : `${bono.dias} días gratis`}
      </span>
      {meta > 0 && !bono.mes_gratis_at && !listo && (
        <>
          <span className="tz-bono-tarjeta-meta">
            Junta {meta} gemas y tu mes siguiente es gratis: llevas <b>{Math.min(tiene, meta)}</b>/{meta}
          </span>
          <span className="tz-bono-barra" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </span>
          {bono.puede_canjear && (
            <button type="button" className="tz-scan-btn tz-payment-save tz-bono-canjear" onClick={alCanjear} disabled={busy}>
              {busy ? <Loader2 size={14} className="tz-spin" /> : <Gift size={14} />} Canjear mi mes gratis
            </button>
          )}
        </>
      )}
      {(bono.mes_gratis_at || listo) && (
        <span className="tz-bono-tarjeta-ok">
          <Check size={13} /> Mes gratis canjeado{typeof listo === "string" ? ` · ahora vence el ${fecha(listo)}` : ""}
        </span>
      )}
      {error && <span className="tz-error" style={{ margin: 0 }}>{error}</span>}
    </div>
  );
}
