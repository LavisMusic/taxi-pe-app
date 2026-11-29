import { useEffect, useRef, useState } from "react";
import IconoGema from "./IconoGema";

// Canje de gemas cobradas al renovar — MISMO archivo en Caja y Taxi-PE
// (src/components/CanjeGemas.jsx): mantener iguales.
//   - Negocio (Caja): celestes al renovar su plan.
//   - Conductor (Taxi): verdes al comprar membresía (él, el admin o el
//     recolector). Recolector: las suyas al renovar su membresía.
// Encendido por defecto; apagado, guarda sus gemas para después.
//
// Tramos (gemas, fase 2): `canje.tramos` = [{ indice, gemas, valor,
// alcanzable, falta, n, monto, final, topado }] (la base los calcula, con el
// precio mínimo). Con `onTramo`, una píldora deslizable elige el tramo; sin
// él (venta del admin o del recolector), se usa el que eligió la base
// (`canje.n`, `canje.monto`). El precio baja con un contador animado y las
// gemas vuelan hacia él al cambiar.

// Lo que se canjea con el tramo elegido (para el monto a pagar del padre).
export function canjeElegido(canje, tramo) {
  const lista = Array.isArray(canje?.tramos) ? canje.tramos : [];
  const t = tramo != null ? lista.find((x) => x.indice === tramo && x.alcanzable) : null;
  if (t) return { n: Number(t.n) || 0, monto: Number(t.monto) || 0, indice: t.indice };
  return { n: Number(canje?.n) || 0, monto: Number(canje?.monto) || 0, indice: canje?.tramo ?? null };
}

// Número que se desliza hasta su valor nuevo.
function useContador(valor, ms = 700) {
  const [mostrado, setMostrado] = useState(valor);
  const desde = useRef(valor);
  useEffect(() => {
    const inicio = performance.now();
    const de = desde.current;
    let cuadro = 0;
    const paso = (t) => {
      const p = Math.min((t - inicio) / ms, 1);
      const e = 1 - Math.pow(1 - p, 3);
      const v = de + (valor - de) * e;
      setMostrado(v);
      desde.current = v;
      if (p < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [valor, ms]);
  return mostrado;
}

export default function CanjeGemas({ color = "celeste", canje, precio, activo, onCambiar, quien = "tus", tramo = null, onTramo }) {
  const lista = Array.isArray(canje?.tramos) ? canje.tramos : [];
  const elegido = canjeElegido(canje, tramo);
  const n = elegido.n;
  const monto = elegido.monto;
  const base = Number(precio || 0);
  const pagar = Math.max(base - (activo ? monto : 0), 0);
  const mostrado = useContador(pagar);
  const [vuelo, setVuelo] = useState(0);
  const pista = useRef(null);
  const colorTxt = color === "verde" ? "verdes" : "celestes";

  // Sin ningún tramo alcanzable: cuánto le falta para el primero.
  if (n < 1) {
    const primero = lista[0];
    const tiene = Number(canje?.tiene) || 0;
    if (!primero || tiene < 1) return null;
    return (
      <div className={`tz-canje-gemas tz-canje-${color} is-falta`}>
        <style>{ESTILO}</style>
        <div className="tz-canje-falta">
          <IconoGema color={color} size={18} />
          <span>
            Tienes {tiene} de {primero.gemas} gemas {colorTxt} para tu primer canje (−S/ {Number(primero.monto || primero.gemas * primero.valor).toFixed(2)}).
          </span>
        </div>
        <div className="tz-canje-barra">
          <span style={{ width: `${Math.min(100, (tiene / primero.gemas) * 100)}%` }} />
        </div>
      </div>
    );
  }

  const elegir = (t) => {
    if (!t?.alcanzable || !onTramo || t.indice === elegido.indice) return;
    onTramo(t.indice);
    setVuelo((v) => v + 1);
  };
  // Arrastrar por la pista: el tramo alcanzable más cercano.
  const alArrastrar = (e) => {
    if (!pista.current || !(e.buttons & 1) && e.type === "pointermove") return;
    const r = pista.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const pasos = lista.length - 1 || 1;
    let mejor = null;
    lista.forEach((t, i) => {
      if (!t.alcanzable) return;
      const d = Math.abs(i / pasos - x);
      if (!mejor || d < mejor.d) mejor = { d, t };
    });
    if (mejor) elegir(mejor.t);
  };
  const idx = Math.max(0, lista.findIndex((t) => t.indice === elegido.indice));
  const conPildora = activo && onTramo && lista.length > 1;
  const tramoActual = lista[idx];

  return (
    <div className={`tz-canje-gemas tz-canje-${color} ${activo ? "is-on" : ""}`}>
      <style>{ESTILO}</style>
      <button type="button" role="switch" aria-checked={activo} onClick={() => onCambiar(!activo)}>
        <span className="tz-canje-ico">
          <IconoGema color={color} size={20} />
          <b key={n}>{n}</b>
        </span>
        <span className="tz-canje-textos">
          <strong>
            Canjear {quien} {n} {n === 1 ? "gema" : "gemas"} {colorTxt} (−S/ {monto.toFixed(2)})
          </strong>
          <small>
            {activo ? (
              <>
                Pagas <b className="tz-canje-precio">S/ {mostrado.toFixed(2)}</b> en vez de S/ {base.toFixed(2)}
              </>
            ) : (
              "Apagado: las gemas se guardan para después"
            )}
          </small>
        </span>
        <span className={`tz-canje-switch ${activo ? "is-on" : ""}`} aria-hidden="true">
          <span />
        </span>
      </button>

      {conPildora && (
        <div className="tz-canje-tramos">
          <div
            className="tz-canje-pista"
            ref={pista}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              alArrastrar(e);
            }}
            onPointerMove={alArrastrar}
          >
            <span className="tz-canje-riel" />
            <span
              className="tz-canje-pildora"
              style={{ left: `${(idx / Math.max(lista.length - 1, 1)) * 100}%` }}
              aria-hidden="true"
            >
              <IconoGema color={color} size={14} /> {tramoActual?.gemas}
            </span>
            {lista.map((t, i) => (
              <button
                key={t.indice}
                type="button"
                className={`tz-canje-parada ${t.alcanzable ? "" : "is-lejos"} ${t.indice === elegido.indice ? "is-elegida" : ""}`}
                style={{ left: `${(i / Math.max(lista.length - 1, 1)) * 100}%` }}
                onClick={() => elegir(t)}
                disabled={!t.alcanzable}
                aria-label={`${t.gemas} gemas`}
              />
            ))}
          </div>
          <div className="tz-canje-etiquetas">
            {lista.map((t) => (
              <span key={t.indice} className={`${t.alcanzable ? "" : "is-lejos"} ${t.indice === elegido.indice ? "is-elegida" : ""}`}>
                <b>{t.gemas} gemas</b>
                {t.alcanzable ? `−S/ ${Number(t.monto).toFixed(2)}` : `te faltan ${t.falta}`}
              </span>
            ))}
          </div>
          {tramoActual?.topado && (
            <p className="tz-canje-nota">Descuento máximo alcanzado: solo usas {tramoActual.n} gemas, las demás quedan para después.</p>
          )}
          <span key={vuelo} className="tz-canje-vuelo" aria-hidden="true">
            {vuelo > 0 && [0, 1, 2].map((k) => <IconoGema key={k} color={color} size={12} />)}
          </span>
        </div>
      )}
    </div>
  );
}

const ESTILO = `
.tz-canje-gemas { margin: 12px 0 6px; position: relative; }
.tz-canje-gemas { --cg: #2be8ff; --cg-rgb: 43,232,255; }
.tz-canje-gemas.tz-canje-verde { --cg: #39ffb0; --cg-rgb: 57,255,176; }
.tz-canje-gemas > button {
  width: 100%; display: flex; align-items: center; gap: 12px; text-align: left; cursor: pointer;
  padding: 11px 13px; border-radius: 16px; color: inherit;
  border: 1px solid rgba(var(--cg-rgb), 0.35); background: rgba(var(--cg-rgb), 0.06);
  transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease, transform 0.25s cubic-bezier(.34,1.56,.64,1);
  animation: tz-canje-in 0.5s cubic-bezier(.34,1.56,.64,1) both;
}
@keyframes tz-canje-in { from { opacity: 0; transform: translateY(6px) scale(0.97); filter: blur(2px); } to { opacity: 1; transform: none; filter: none; } }
.tz-canje-gemas > button:active { transform: scale(0.98); }
.tz-canje-gemas.is-on > button {
  border-color: var(--cg);
  background: linear-gradient(110deg, rgba(var(--cg-rgb), 0.2), rgba(var(--cg-rgb), 0.05));
  box-shadow: 0 0 20px rgba(var(--cg-rgb), 0.35), inset 0 0 14px rgba(var(--cg-rgb), 0.12);
}
.tz-canje-ico { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; }
.tz-canje-gemas.is-on .tz-canje-ico svg { animation: tz-canje-late 1.5s ease-in-out infinite; }
@keyframes tz-canje-late { 0%, 100% { transform: scale(1) rotate(0); } 50% { transform: scale(1.18) rotate(-8deg); } }
.tz-canje-ico b {
  position: absolute; right: -4px; bottom: -3px; min-width: 18px; padding: 0 4px; border-radius: 999px;
  font-size: 10px; line-height: 16px; text-align: center; color: #05141a; background: var(--cg);
  box-shadow: 0 0 8px rgba(var(--cg-rgb), 0.8); animation: tz-canje-pop 0.45s cubic-bezier(.34,1.56,.64,1);
}
@keyframes tz-canje-pop { from { transform: scale(1.6); } to { transform: none; } }
.tz-canje-textos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.tz-canje-textos strong { font-size: 13px; }
.tz-canje-textos small { font-size: 11.5px; opacity: 0.75; }
.tz-canje-gemas.is-on .tz-canje-textos small { color: var(--cg); opacity: 1; font-weight: 700; }
.tz-canje-precio { font-size: 13px; text-shadow: 0 0 10px rgba(var(--cg-rgb), 0.8); }
.tz-canje-switch {
  position: relative; flex-shrink: 0; width: 46px; height: 26px; border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
  transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
}
.tz-canje-switch > span {
  position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: rgba(255,255,255,0.55);
  transition: transform 0.45s cubic-bezier(0.2, 1.6, 0.4, 1), background 0.3s ease, box-shadow 0.3s ease;
}
.tz-canje-switch.is-on { background: linear-gradient(110deg, rgba(var(--cg-rgb), 0.45), rgba(var(--cg-rgb), 0.2)); border-color: var(--cg); box-shadow: 0 0 12px rgba(var(--cg-rgb), 0.5); }
.tz-canje-switch.is-on > span { transform: translateX(20px); background: #fff; box-shadow: 0 0 10px var(--cg); }

/* Píldora de tramos */
.tz-canje-tramos { position: relative; margin: 10px 4px 2px; padding: 4px 14px 0; animation: tz-canje-in 0.45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-canje-pista { position: relative; height: 34px; touch-action: none; cursor: pointer; }
.tz-canje-riel { position: absolute; left: 0; right: 0; top: 50%; height: 4px; margin-top: -2px; border-radius: 999px;
  background: linear-gradient(90deg, rgba(var(--cg-rgb), 0.5), rgba(var(--cg-rgb), 0.15)); }
.tz-canje-parada { position: absolute; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px; padding: 0; border-radius: 50%;
  border: 2px solid var(--cg); background: #0b0818; cursor: pointer; transition: transform .3s ease, opacity .3s ease; }
.tz-canje-parada.is-lejos { opacity: 0.35; border-style: dashed; cursor: not-allowed; }
.tz-canje-pildora { position: absolute; top: 50%; z-index: 1; display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px;
  border-radius: 999px; transform: translate(-50%, -50%); pointer-events: none; font-size: 12px; font-weight: 800; color: #05141a;
  background: var(--cg); box-shadow: 0 0 16px rgba(var(--cg-rgb), 0.8);
  transition: left 0.55s cubic-bezier(.34,1.56,.64,1); }
.tz-canje-etiquetas { position: relative; display: flex; justify-content: space-between; margin: 4px -14px 0; font-size: 10.5px; color: var(--text-dim, #9aa); }
.tz-canje-etiquetas span { flex: 1; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 1px; transition: color .3s ease, opacity .3s ease; }
.tz-canje-etiquetas span:first-child { align-items: flex-start; text-align: left; }
.tz-canje-etiquetas span:last-child { align-items: flex-end; text-align: right; }
.tz-canje-etiquetas b { font-size: 11px; color: inherit; }
.tz-canje-etiquetas .is-elegida { color: var(--cg); font-weight: 700; }
.tz-canje-etiquetas .is-lejos { opacity: 0.5; }
.tz-canje-nota { margin: 6px 0 0; font-size: 11px; color: var(--cg); }
.tz-canje-vuelo { position: absolute; left: 50%; top: 0; pointer-events: none; }
.tz-canje-vuelo svg { position: absolute; animation: tz-canje-vuela 0.8s cubic-bezier(.2,.8,.3,1) both; }
.tz-canje-vuelo svg:nth-child(2) { animation-delay: .08s; left: -14px; }
.tz-canje-vuelo svg:nth-child(3) { animation-delay: .16s; left: 14px; }
@keyframes tz-canje-vuela { 0% { opacity: 0; transform: translateY(10px) scale(.5); } 30% { opacity: 1; } 100% { opacity: 0; transform: translateY(-70px) scale(1.2) rotate(25deg); } }

/* Sin tramo alcanzable todavía */
.tz-canje-falta { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 14px; font-size: 12px;
  border: 1px dashed rgba(var(--cg-rgb), 0.4); background: rgba(var(--cg-rgb), 0.04); }
.tz-canje-barra { height: 4px; margin: 6px 4px 0; border-radius: 999px; background: rgba(var(--cg-rgb), 0.12); overflow: hidden; }
.tz-canje-barra span { display: block; height: 100%; background: var(--cg); box-shadow: 0 0 8px var(--cg); transition: width .8s cubic-bezier(.2,.9,.3,1); }
`;
