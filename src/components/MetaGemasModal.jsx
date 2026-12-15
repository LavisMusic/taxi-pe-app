import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import IconoGema from "./IconoGema";
import GraficoMeta from "./GraficoMeta";
import TarjetasTramos from "./TarjetasTramos";

// Meta de gemas — MISMO archivo en Caja y Taxi-PE
// (src/components/MetaGemasModal.jsx): mantener iguales.
//
// intro (la primera vez): un aviso corto ("Recolecta 10 gemas y paga S/ 5
// menos…") con "Ver condiciones".
// Normal: solo el gráfico (GraficoMeta), su meta actual con lo que vale y
// "Cambiar meta": se despliegan las tarjetas de los tramos; al tocar uno más
// alto el gráfico se estira para la meta nueva y pide confirmar. Cancelar
// devuelve el gráfico a como estaba. Se sube una vez por periodo y nunca
// baja.
// Props:
//   color: "celeste" (negocio) | "verde" (conductor, recolector)
//   periodo: "plan" | "membresía"
//   cargar(): Promise<{ meta, tiene, tramos:[{indice,gemas,valor,monto}], puede_cambiar, vence, desde, inicio, serie }>
//   subir(gemas): Promise (lanza Error con el mensaje)
//   intro: aviso de la primera vez
//   onCanjear(): si llegó a su meta y su plan vence en `diasCanje` días o
//     menos (o ya venció y está en días de gracia), botón "Canjear mis
//     gemas" que lleva a renovar con el descuento.
//   onClose()
// onEntendido: «Entendido» de la explicación (no vuelve a salir para esa
// cuenta, lib/avisoVisto.js); sin él, «Entendido» solo cierra.
export default function MetaGemasModal({ color = "celeste", periodo = "plan", cargar, subir, intro = false, onCanjear, diasCanje = 3, onClose, onEntendido }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [verIntro, setVerIntro] = useState(intro);
  const [condiciones, setCondiciones] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [elegido, setElegido] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);
  const proximo = periodo === "plan" ? "tu próximo plan" : "tu próxima membresía";

  const leer = async () => {
    try {
      setDatos(await cargar());
    } catch (e) {
      setError(e?.message || "No se pudo leer tu meta.");
    }
  };
  useEffect(() => {
    leer();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tramos = Array.isArray(datos?.tramos) ? datos.tramos : [];
  const meta = Number(datos?.meta) || tramos[0]?.gemas || 0;
  const tiene = Number(datos?.tiene) || 0;
  const tramoMeta = tramos.find((t) => t.gemas === meta) || tramos[0];
  const nuevo = tramos.find((t) => t.indice === elegido && t.gemas > meta) || null;
  const diasParaVencer = datos?.vence ? (new Date(datos.vence).getTime() - Date.now()) / 86400000 : null;
  const puedeCanjear = !!onCanjear && meta > 0 && tiene >= meta && diasParaVencer != null && diasParaVencer <= Math.max(0, diasCanje);

  const cancelar = () => {
    setElegido(null);
    setCambiando(false);
  };
  const guardar = async () => {
    if (!nuevo) return;
    setGuardando(true);
    setError("");
    try {
      await subir(nuevo.gemas);
      await leer();
      setListo(true);
      setElegido(null);
      setCambiando(false);
    } catch (e) {
      setError(e?.message || "No se pudo subir tu meta.");
    } finally {
      setGuardando(false);
    }
  };

  return createPortal(
    <div className={`tz-metag-fondo tz-metag-${color}`} onClick={onClose}>
      <style>{ESTILO}</style>
      <div className={`tz-metag${verIntro ? " is-intro" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button type="button" className="tz-metag-x" onClick={onClose} aria-label="Cerrar">
          ×
        </button>

        {verIntro ? (
          <div className="tz-metag-aviso">
            <span className="tz-metag-gema">
              <IconoGema color={color} size={30} />
            </span>
            {datos ? (
              <h2>
                Recolecta <b>{tramoMeta?.gemas ?? 10} gemas</b> y paga <b>S/ {Number(tramoMeta?.monto ?? 0).toFixed(2)} menos</b> en {proximo}.
              </h2>
            ) : (
              !error && <div className="tz-metag-cargando" style={{ height: 52, width: "100%", margin: 0 }} />
            )}
            <button type="button" className="tz-metag-link" onClick={() => setCondiciones((c) => !c)} aria-expanded={condiciones}>
              {condiciones ? "Ocultar condiciones" : "Ver condiciones"}
            </button>
            <div className={`tz-metag-despliega${condiciones ? " is-abierta" : ""}`}>
              <ul className="tz-metag-cond">
                <li>Tus gemas se juntan hasta tu meta.</li>
                <li>Al renovar, si llegaste, canjeas el descuento.</li>
                <li>Si no llegas, pagas completo y tus gemas se guardan.</li>
                <li>Puedes subir tu meta una vez por periodo; no se puede bajar.</li>
              </ul>
            </div>
            <div className="tz-metag-acc">
              <button type="button" className="tz-metag-btn-sec" onClick={() => setVerIntro(false)}>
                Ver mi meta
              </button>
              <button type="button" className="tz-metag-btn" onClick={onEntendido || onClose}>
                Entendido
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2 className="tz-metag-titulo">
              <IconoGema color={color} size={18} /> Tu meta de gemas
            </h2>

            {!datos && !error && <div className="tz-metag-cargando" />}

            {datos && (
              <>
                <GraficoMeta
                  color={color}
                  desde={datos.desde}
                  vence={datos.vence}
                  inicio={datos.inicio}
                  serie={datos.serie}
                  tiene={tiene}
                  meta={meta}
                  metaVista={nuevo ? nuevo.gemas : null}
                />

                <div className={`tz-metag-indicador${nuevo ? " is-sube" : ""}`}>
                  <div>
                    <small>{nuevo ? "Meta nueva" : "Tu meta actual"}</small>
                    <b key={nuevo?.gemas ?? meta}>{nuevo ? nuevo.gemas : meta} gemas</b>
                  </div>
                  <div className="tz-metag-vale">
                    <small>Equivale a</small>
                    <b key={`m${nuevo?.monto ?? tramoMeta?.monto}`}>−S/ {Number((nuevo || tramoMeta)?.monto ?? 0).toFixed(2)}</b>
                  </div>
                </div>

                {listo && !cambiando && <p className="tz-metag-ok">¡Listo! Tu meta ahora es {meta} gemas.</p>}

                {puedeCanjear && !cambiando && (
                  <button type="button" className="tz-metag-btn tz-metag-canjear" onClick={onCanjear}>
                    <IconoGema color={color} size={16} /> Canjear mis gemas · −S/ {Number(tramoMeta?.monto ?? 0).toFixed(2)}
                  </button>
                )}
                {!cambiando ? (
                  <>
                    <button
                      type="button"
                      className={puedeCanjear ? "tz-metag-btn-sec" : "tz-metag-btn"}
                      disabled={!datos.puede_cambiar}
                      onClick={() => {
                        setListo(false);
                        setCambiando(true);
                      }}
                    >
                      Cambiar meta
                    </button>
                    {!datos.puede_cambiar && (
                      <p className="tz-metag-nota">
                        {tramos.every((t) => t.gemas <= meta) ? "Ya tienes la meta más alta." : `Ya la cambiaste este periodo. Podrás subirla al renovar tu ${periodo}.`}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="tz-metag-cambio">
                    <TarjetasTramos
                      color={color}
                      elegido={nuevo ? nuevo.indice : tramoMeta?.indice}
                      onElegir={(i) => setElegido(tramos.find((t) => t.indice === i)?.gemas > meta ? i : null)}
                      tramos={tramos.map((t) => ({
                        indice: t.indice,
                        gemas: t.gemas,
                        monto: t.monto,
                        marca: t.gemas === meta ? "Tu meta" : null,
                        bloqueado: t.gemas < meta,
                        sub: t.gemas < meta ? "No se puede bajar" : t.gemas === meta ? `Tienes ${tiene}` : `Te faltarían ${Math.max(0, t.gemas - tiene)}`,
                      }))}
                    />
                    {nuevo ? (
                      <div className="tz-metag-confirma" key={nuevo.indice}>
                        <p>Si al renovar no llegas a {nuevo.gemas}, pagas completo. Es tu único cambio de este periodo.</p>
                        <div className="tz-metag-acc">
                          <button type="button" className="tz-metag-btn-sec" onClick={cancelar} disabled={guardando}>
                            Cancelar
                          </button>
                          <button type="button" className="tz-metag-btn" onClick={guardar} disabled={guardando}>
                            {guardando ? "Guardando…" : "Confirmar"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" className="tz-metag-btn-sec" onClick={cancelar}>
                        Cancelar
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {error && <p className="tz-metag-error">{error}</p>}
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
.tz-metag { position: relative; width: 100%; max-width: 420px; max-height: 92vh; overflow-y: auto; overflow-x: hidden; padding: 18px 16px 16px;
  border-radius: 20px; color: var(--text, #eef); font-family: inherit;
  background: linear-gradient(160deg, rgba(var(--mg-rgb), .12), rgba(var(--mg-rgb), .02)), #120c24;
  border: 1px solid rgba(var(--mg-rgb), .45); box-shadow: 0 20px 60px rgba(0,0,0,.55), 0 0 30px rgba(var(--mg-rgb), .25);
  animation: tz-metag-entra .5s cubic-bezier(.34,1.56,.64,1) both; }
.tz-metag.is-intro { max-width: 360px; }
@keyframes tz-metag-entra { from { opacity: 0; transform: translateY(16px) scale(.94); } to { opacity: 1; transform: none; } }
.tz-metag-x { position: absolute; top: 10px; right: 12px; width: 32px; height: 32px; border-radius: 50%; border: 1px solid rgba(255,255,255,.15);
  background: rgba(255,255,255,.05); color: inherit; font-size: 20px; line-height: 1; cursor: pointer; z-index: 1; }
.tz-metag-titulo { display: flex; align-items: center; gap: 8px; margin: 2px 40px 0 2px; font-size: 16px; color: var(--mg);
  text-shadow: 0 0 12px rgba(var(--mg-rgb), .5); }

/* Aviso de la primera vez */
.tz-metag-aviso { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding: 6px 4px 0; }
.tz-metag-gema { width: 58px; height: 58px; border-radius: 18px; display: flex; align-items: center; justify-content: center;
  background: rgba(var(--mg-rgb), .14); box-shadow: 0 0 22px rgba(var(--mg-rgb), .45); animation: tz-metag-late 2s ease-in-out infinite; }
@keyframes tz-metag-late { 0%,100% { transform: scale(1) rotate(0); } 50% { transform: scale(1.08) rotate(-6deg); } }
.tz-metag-aviso h2 { margin: 0; font-size: 17px; line-height: 1.35; font-weight: 700; }
.tz-metag-aviso h2 b { color: var(--mg); text-shadow: 0 0 10px rgba(var(--mg-rgb), .5); }
.tz-metag-link { padding: 4px 10px; border: 0; background: none; color: var(--mg); font: inherit; font-size: 13px; font-weight: 800;
  text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.tz-metag-despliega { display: grid; grid-template-rows: 0fr; width: 100%; opacity: 0;
  transition: grid-template-rows .45s cubic-bezier(.34,1.3,.64,1), opacity .35s ease; }
.tz-metag-despliega.is-abierta { grid-template-rows: 1fr; opacity: 1; }
.tz-metag-despliega > * { overflow: hidden; }
.tz-metag-cond { margin: 0; padding: 10px 12px 10px 28px; text-align: left; font-size: 12.5px; line-height: 1.45; border-radius: 14px;
  background: rgba(var(--mg-rgb), .06); border: 1px solid rgba(var(--mg-rgb), .2); }
.tz-metag-acc { display: flex; gap: 8px; width: 100%; }
.tz-metag-acc > * { flex: 1; }

.tz-metag-cargando { height: 180px; margin: 12px 0; border-radius: 16px; background: linear-gradient(90deg, rgba(255,255,255,.04), rgba(var(--mg-rgb), .12), rgba(255,255,255,.04));
  background-size: 200% 100%; animation: tz-metag-brillo 1.2s linear infinite; }
@keyframes tz-metag-brillo { from { background-position: 200% 0; } to { background-position: 0 0; } }

/* Indicador de la meta */
.tz-metag-indicador { display: flex; justify-content: space-between; gap: 10px; margin-top: 8px; padding: 10px 14px; border-radius: 14px;
  background: rgba(var(--mg-rgb), .07); border: 1px solid rgba(var(--mg-rgb), .25); transition: border-color .35s ease, background .35s ease; }
.tz-metag-indicador.is-sube { border-color: rgba(255,190,80,.6); background: rgba(255,190,80,.08); }
.tz-metag-indicador > div { display: flex; flex-direction: column; gap: 1px; }
.tz-metag-indicador small { font-size: 11px; opacity: .7; }
.tz-metag-indicador b { font-size: 17px; color: var(--mg); animation: tz-metag-pop .45s cubic-bezier(.34,1.56,.64,1); }
.tz-metag-indicador.is-sube b { color: #ffbe50; }
.tz-metag-vale { align-items: flex-end; text-align: right; }
@keyframes tz-metag-pop { from { transform: scale(1.25); opacity: .4; } to { transform: none; opacity: 1; } }

.tz-metag-cambio { animation: tz-metag-entra .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-metag-nota { margin: 8px 0 0; font-size: 12px; opacity: .75; text-align: center; }
.tz-metag-ok { margin: 8px 0 0; font-size: 13px; font-weight: 800; color: var(--mg); text-align: center; animation: tz-metag-entra .45s ease both; }
.tz-metag-error { margin: 8px 0 0; font-size: 13px; font-weight: 700; color: #ff5c7a; text-align: center; }
.tz-metag-btn, .tz-metag-btn-sec { display: block; width: 100%; margin-top: 10px; padding: 11px 14px; border-radius: 999px; font-family: inherit;
  font-size: 14px; font-weight: 800; cursor: pointer; transition: transform .2s cubic-bezier(.34,1.56,.64,1), box-shadow .25s, opacity .25s; }
.tz-metag-btn { border: 1px solid var(--mg); color: #05141a; background: var(--mg); box-shadow: 0 0 18px rgba(var(--mg-rgb), .5); }
.tz-metag-btn:disabled, .tz-metag-btn-sec:disabled { opacity: .4; box-shadow: none; cursor: default; }
.tz-metag-canjear { display: flex; align-items: center; justify-content: center; gap: 8px; animation: tz-metag-entra .5s cubic-bezier(.34,1.56,.64,1) both, tz-metag-brilla 1.6s ease-in-out .5s infinite; }
@keyframes tz-metag-brilla { 0%,100% { box-shadow: 0 0 14px rgba(var(--mg-rgb), .45); } 50% { box-shadow: 0 0 30px rgba(var(--mg-rgb), .9); } }
.tz-metag-btn:active:not(:disabled), .tz-metag-btn-sec:active { transform: scale(.97); }
.tz-metag-btn-sec { border: 1px solid rgba(255,255,255,.2); color: inherit; background: rgba(255,255,255,.05); }
.tz-metag-confirma { margin-top: 12px; padding: 12px; border-radius: 14px; border: 1px solid rgba(255,190,80,.5); background: rgba(255,190,80,.08);
  font-size: 12.5px; line-height: 1.45; text-align: center; animation: tz-metag-entra .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-metag-confirma p { margin: 0; }
.tz-metag-confirma .tz-metag-btn, .tz-metag-confirma .tz-metag-btn-sec { margin-top: 10px; }
`;
