import IconoGema from "./IconoGema";

// Tarjetas de los tramos de gemas — MISMO archivo en Caja y Taxi-PE
// (src/components/TarjetasTramos.jsx): mantener iguales.
//
// Una tarjeta por tramo, en fila; si no entran, se acomodan centradas (dos
// arriba y una abajo). La elegida brilla; las bloqueadas se ven apagadas.
// Props:
//   color: "celeste" | "verde"
//   tramos: [{ indice, gemas, monto, sub, marca, bloqueado }]
//     sub: línea de abajo ("Pagas S/ 20.00", "Te faltan 4"...)
//     marca: etiqueta arriba ("Tu meta")
//   elegido: indice elegido · onElegir(indice)
export default function TarjetasTramos({ color = "celeste", tramos = [], elegido = null, onElegir }) {
  return (
    <div className={`tz-ttram tz-ttram-${color}`} role="radiogroup">
      <style>{ESTILO}</style>
      {tramos.map((t, i) => {
        const activa = t.indice === elegido;
        return (
          <button
            key={t.indice}
            type="button"
            role="radio"
            aria-checked={activa}
            disabled={t.bloqueado || !onElegir}
            className={`tz-ttram-card${activa ? " is-elegida" : ""}${t.bloqueado ? " is-bloqueada" : ""}${t.marca ? " is-marcada" : ""}`}
            style={{ animationDelay: `${i * 0.07}s` }}
            onClick={() => onElegir && !t.bloqueado && onElegir(t.indice)}
          >
            {t.marca && <span className="tz-ttram-marca">{t.marca}</span>}
            <span className="tz-ttram-n">Tramo {t.indice}</span>
            <span className="tz-ttram-gemas">
              <IconoGema color={color} size={16} />
              <b>{t.gemas}</b>
            </span>
            <span className="tz-ttram-monto">−S/ {Number(t.monto || 0).toFixed(2)}</span>
            {t.sub && <span className="tz-ttram-sub">{t.sub}</span>}
          </button>
        );
      })}
    </div>
  );
}

const ESTILO = `
.tz-ttram { --tt: #2be8ff; --tt-rgb: 43,232,255; display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin: 10px 0 2px; }
.tz-ttram-verde { --tt: #39ffb0; --tt-rgb: 57,255,176; }
.tz-ttram-card { position: relative; flex: 0 1 118px; min-width: 104px; display: flex; flex-direction: column; align-items: center; gap: 3px;
  padding: 14px 8px 10px; border-radius: 16px; cursor: pointer; color: inherit; font-family: inherit; box-sizing: border-box;
  border: 1px solid rgba(var(--tt-rgb), .3); background: rgba(var(--tt-rgb), .05);
  transition: transform .35s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, border-color .3s ease, background .3s ease, opacity .3s ease;
  animation: tz-ttram-in .5s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-ttram-in { from { opacity: 0; transform: translateY(12px) scale(.9); } to { opacity: 1; transform: none; } }
.tz-ttram-card:hover:not(:disabled) { border-color: rgba(var(--tt-rgb), .7); box-shadow: 0 0 14px rgba(var(--tt-rgb), .25); }
.tz-ttram-card:active:not(:disabled) { transform: scale(.96); }
.tz-ttram-card.is-elegida { transform: translateY(-4px) scale(1.04); border-color: var(--tt);
  background: linear-gradient(160deg, rgba(var(--tt-rgb), .26), rgba(var(--tt-rgb), .06));
  box-shadow: 0 0 22px rgba(var(--tt-rgb), .45), inset 0 0 12px rgba(var(--tt-rgb), .15); }
.tz-ttram-card.is-marcada { border-style: solid; border-color: rgba(var(--tt-rgb), .6); }
.tz-ttram-card:disabled { cursor: default; }
.tz-ttram-card.is-bloqueada { opacity: .42; border-style: dashed; }
.tz-ttram-marca { position: absolute; top: -9px; left: 50%; transform: translateX(-50%); white-space: nowrap; padding: 2px 8px; border-radius: 999px;
  font-size: 10px; font-weight: 900; color: #05141a; background: var(--tt); box-shadow: 0 0 10px rgba(var(--tt-rgb), .6); }
.tz-ttram-n { font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase; opacity: .7; }
.tz-ttram-gemas { display: inline-flex; align-items: center; gap: 5px; }
.tz-ttram-gemas b { font-size: 22px; line-height: 1; color: var(--tt); text-shadow: 0 0 10px rgba(var(--tt-rgb), .5); }
.tz-ttram-monto { font-size: 13.5px; font-weight: 900; }
.tz-ttram-sub { font-size: 10.5px; opacity: .75; text-align: center; }
.tz-ttram-card.is-elegida .tz-ttram-sub { opacity: 1; color: var(--tt); font-weight: 700; }
`;
