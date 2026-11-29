import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import IconoGema from "./IconoGema";
import GraficoTramos from "./GraficoTramos";

// Meta de gemas — MISMO archivo en Caja y Taxi-PE
// (src/components/MetaGemasModal.jsx): mantener iguales.
//
// Explica la meta (la primera vez que entra, con `intro`), muestra el
// gráfico de tramos con lo que tiene y su meta, y deja SUBIR la meta una vez
// por periodo (nunca bajarla).
// Props:
//   color: "celeste" (negocio) | "verde" (conductor, recolector)
//   periodo: "plan" | "membresía" (para los textos)
//   cargar(): Promise<{ meta, tiene, valor, tramos:[{indice,gemas,valor,monto}], puede_cambiar, vence }>
//   subir(gemas): Promise (lanza Error con el mensaje)
//   intro: explicación completa (primera vez)
//   onClose()
export default function MetaGemasModal({ color = "celeste", periodo = "plan", cargar, subir, intro = false, onClose }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [elegido, setElegido] = useState(null);
  const [confirmar, setConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(0);
  const colorTxt = color === "verde" ? "verdes" : "celestes";

  const leer = async () => {
    try {
      const d = await cargar();
      setDatos(d);
    } catch (e) {
      setError(e?.message || "No se pudo leer tu meta.");
    }
  };
  useEffect(() => {
    leer();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tramos = Array.isArray(datos?.tramos) ? datos.tramos : [];
  const meta = Number(datos?.meta) || 0;
  const tiene = Number(datos?.tiene) || 0;
  const tramoMeta = tramos.find((t) => t.gemas === meta);
  const nuevo = tramos.find((t) => t.indice === elegido) || null;
  const llego = tiene >= meta;
  const masAlta = tramos.length > 0 && meta >= Math.max(...tramos.map((t) => t.gemas));

  const guardar = async () => {
    if (!nuevo) return;
    setGuardando(true);
    setError("");
    try {
      await subir(nuevo.gemas);
      setListo(nuevo.gemas);
      setConfirmar(false);
      setElegido(null);
      await leer();
    } catch (e) {
      setError(e?.message || "No se pudo subir tu meta.");
    } finally {
      setGuardando(false);
    }
  };

  return createPortal(
    <div className={`tz-metag-fondo tz-metag-${color}`} onClick={onClose}>
      <style>{ESTILO}</style>
      <div className="tz-metag" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button type="button" className="tz-metag-x" onClick={onClose} aria-label="Cerrar">
          ×
        </button>
        <div className="tz-metag-cab">
          <span className="tz-metag-gema">
            <IconoGema color={color} size={26} />
          </span>
          <div>
            <h2>{intro ? "¡Gana más descuento con tus gemas!" : "Tu meta de gemas"}</h2>
            <p>
              Cada gema {colorTxt} que cobras vale descuento en tu {periodo}.
            </p>
          </div>
        </div>

        {intro && (
          <ol className="tz-metag-pasos">
            <li>
              <b>Junta gemas hasta tu meta.</b> Empiezas con la primera meta ({tramos[0]?.gemas ?? 10} gemas).
            </li>
            <li>
              <b>Al renovar tu {periodo}, si llegaste, canjeas</b> el descuento que quieras hasta tu meta.
            </li>
            <li>
              <b>¿Quieres más descuento?</b> Sube tu meta una vez por periodo. Si al renovar no llegas, pagas completo y tus gemas
              se guardan para el siguiente.
            </li>
          </ol>
        )}

        {!datos && !error && <div className="tz-metag-cargando" />}

        {datos && (
          <>
            <div className="tz-metag-estado">
              <span>
                Meta <b>{meta}</b> gemas · −S/ {Number(tramoMeta?.monto ?? 0).toFixed(2)}
              </span>
              <span className={llego ? "is-llego" : ""}>{llego ? "¡Llegaste! Canjéalas al renovar" : `Tienes ${tiene} · te faltan ${meta - tiene}`}</span>
            </div>
            <div className="tz-metag-barra">
              <span style={{ width: `${Math.min(100, meta > 0 ? (tiene / meta) * 100 : 0)}%` }} />
            </div>

            <GraficoTramos
              modo="meta"
              color={color}
              tramos={tramos}
              tiene={tiene}
              meta={meta}
              elegido={elegido}
              onElegir={datos.puede_cambiar ? (i) => { setElegido(i); setConfirmar(false); setListo(0); } : undefined}
            />

            {listo > 0 && <p className="tz-metag-ok">¡Listo! Tu meta ahora es {listo} gemas.</p>}

            {datos.puede_cambiar ? (
              !nuevo ? (
                <p className="tz-metag-nota">Toca un punto más alto del gráfico para subir tu meta.</p>
              ) : !confirmar ? (
                <button type="button" className="tz-metag-btn" onClick={() => setConfirmar(true)}>
                  Subir mi meta a {nuevo.gemas} gemas (−S/ {Number(nuevo.monto).toFixed(2)})
                </button>
              ) : (
                <div className="tz-metag-confirma">
                  <p>
                    Con meta de <b>{nuevo.gemas} gemas</b>, al renovar tu {periodo} solo canjeas si llegas a {nuevo.gemas}. Si no
                    llegas, pagas completo y tus gemas se guardan. <b>Es tu único cambio de este periodo y no se puede bajar.</b>
                  </p>
                  <div className="tz-metag-acc">
                    <button type="button" className="tz-metag-btn-sec" onClick={() => setConfirmar(false)} disabled={guardando}>
                      Volver
                    </button>
                    <button type="button" className="tz-metag-btn" onClick={guardar} disabled={guardando}>
                      {guardando ? "Guardando…" : "Sí, subir mi meta"}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <p className="tz-metag-nota">
                {masAlta
                  ? "Ya tienes la meta más alta."
                  : `Ya cambiaste tu meta en este periodo: podrás subirla otra vez cuando renueves tu ${periodo}.`}
              </p>
            )}
          </>
        )}

        {error && <p className="tz-metag-error">{error}</p>}

        {intro && (
          <button type="button" className="tz-metag-btn-sec tz-metag-entendido" onClick={onClose}>
            Entendido
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}

const ESTILO = `
.tz-metag-fondo { position: fixed; inset: 0; z-index: 3900; display: flex; align-items: center; justify-content: center; padding: 14px;
  background: rgba(5, 3, 12, .72); backdrop-filter: blur(5px); animation: tz-metag-fade .3s ease both; box-sizing: border-box; }
.tz-metag-fondo * { box-sizing: border-box; }
.tz-metag-celeste { --mg: #2be8ff; --mg-rgb: 43,232,255; }
.tz-metag-verde { --mg: #39ffb0; --mg-rgb: 57,255,176; }
@keyframes tz-metag-fade { from { opacity: 0; } to { opacity: 1; } }
.tz-metag { position: relative; width: 100%; max-width: 440px; max-height: 92vh; overflow-y: auto; overflow-x: hidden; padding: 20px 18px 18px;
  border-radius: 20px; color: var(--text, #eef); font-family: inherit;
  background: linear-gradient(160deg, rgba(var(--mg-rgb), .12), rgba(var(--mg-rgb), .02)), #120c24;
  border: 1px solid rgba(var(--mg-rgb), .45); box-shadow: 0 20px 60px rgba(0,0,0,.55), 0 0 30px rgba(var(--mg-rgb), .25);
  animation: tz-metag-entra .5s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-metag-entra { from { opacity: 0; transform: translateY(16px) scale(.94); } to { opacity: 1; transform: none; } }
.tz-metag-x { position: absolute; top: 10px; right: 12px; width: 32px; height: 32px; border-radius: 50%; border: 1px solid rgba(255,255,255,.15);
  background: rgba(255,255,255,.05); color: inherit; font-size: 20px; line-height: 1; cursor: pointer; }
.tz-metag-cab { display: flex; gap: 12px; align-items: center; padding-right: 30px; }
.tz-metag-gema { flex: 0 0 auto; width: 46px; height: 46px; border-radius: 14px; display: flex; align-items: center; justify-content: center;
  background: rgba(var(--mg-rgb), .14); box-shadow: 0 0 18px rgba(var(--mg-rgb), .4); animation: tz-metag-late 2s ease-in-out infinite; }
@keyframes tz-metag-late { 0%,100% { transform: scale(1) rotate(0); } 50% { transform: scale(1.08) rotate(-6deg); } }
.tz-metag h2 { margin: 0; font-size: 18px; color: var(--mg); text-shadow: 0 0 12px rgba(var(--mg-rgb), .5); }
.tz-metag-cab p { margin: 2px 0 0; font-size: 13px; opacity: .8; }
.tz-metag-pasos { margin: 14px 0 6px; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.4; }
.tz-metag-pasos li { animation: tz-metag-fila .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-metag-pasos li:nth-child(2) { animation-delay: .08s; }
.tz-metag-pasos li:nth-child(3) { animation-delay: .16s; }
@keyframes tz-metag-fila { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: none; } }
.tz-metag-pasos b { color: var(--mg); }
.tz-metag-cargando { height: 120px; margin: 12px 0; border-radius: 14px; background: linear-gradient(90deg, rgba(255,255,255,.04), rgba(var(--mg-rgb), .12), rgba(255,255,255,.04));
  background-size: 200% 100%; animation: tz-metag-brillo 1.2s linear infinite; }
@keyframes tz-metag-brillo { from { background-position: 200% 0; } to { background-position: 0 0; } }
.tz-metag-estado { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 14px; font-size: 13px; }
.tz-metag-estado b { color: var(--mg); font-size: 15px; }
.tz-metag-estado .is-llego { color: var(--mg); font-weight: 800; }
.tz-metag-barra { height: 8px; margin: 6px 0 4px; border-radius: 999px; background: rgba(var(--mg-rgb), .12); overflow: hidden; }
.tz-metag-barra span { display: block; height: 100%; border-radius: 999px; background: var(--mg); box-shadow: 0 0 10px var(--mg);
  transition: width 1s cubic-bezier(.2,.9,.3,1); }
.tz-metag-nota { margin: 8px 0 0; font-size: 12.5px; opacity: .8; text-align: center; }
.tz-metag-ok { margin: 8px 0 0; font-size: 13px; font-weight: 800; color: var(--mg); text-align: center; animation: tz-metag-fila .45s ease both; }
.tz-metag-error { margin: 8px 0 0; font-size: 13px; font-weight: 700; color: #ff5c7a; text-align: center; }
.tz-metag-btn, .tz-metag-btn-sec { display: block; width: 100%; margin-top: 10px; padding: 11px 14px; border-radius: 999px; font-family: inherit;
  font-size: 14px; font-weight: 800; cursor: pointer; transition: transform .2s cubic-bezier(.34,1.56,.64,1), box-shadow .25s; }
.tz-metag-btn { border: 1px solid var(--mg); color: #05141a; background: var(--mg); box-shadow: 0 0 18px rgba(var(--mg-rgb), .5);
  animation: tz-metag-fila .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-metag-btn:active, .tz-metag-btn-sec:active { transform: scale(.97); }
.tz-metag-btn-sec { border: 1px solid rgba(255,255,255,.2); color: inherit; background: rgba(255,255,255,.05); }
.tz-metag-confirma { margin-top: 10px; padding: 12px; border-radius: 14px; border: 1px solid rgba(255,190,80,.5); background: rgba(255,190,80,.08);
  font-size: 13px; line-height: 1.45; animation: tz-metag-entra .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-metag-confirma p { margin: 0; }
.tz-metag-confirma b { color: #ffbe50; }
.tz-metag-acc { display: flex; gap: 8px; }
.tz-metag-acc > * { flex: 1; }
.tz-metag-entendido { margin-top: 14px; }
`;
