import { useEffect, useState } from "react";
import { Bot, Lock, Sparkles, Loader2 } from "lucide-react";

// "Pregúntale a Don Peje" en el dashboard (fase 12) — MISMO archivo en Caja
// y en Taxi-PE (src/components/PreguntaDonPeje.jsx).
// Muestra el cupo de preguntas que da el plan o la membresía (lo cuenta la
// base: caja_donpeje_cupo / taxi_donpeje_cupo).
//   leer(): Promise<{ data, error }> con { limite, usadas, restantes,
//     periodo?: "mes" (si no, por día), ia_global?: false si la IA está apagada,
//     unidad?: "tokens" (Caja 0215: limite/restantes en tokens y
//     consultas_aprox = cuántas consultas le alcanzan) }.
//   planTexto: "plan" | "membresía". sugerido: { nombre, precio } o null.
//   onMejorar(): abre la mejora. precio(n): formatea el precio.
//   onPreguntar(texto): abre el chat de Don Peje con esa pregunta (con IA);
//     sin él, el panel solo cuenta lo que podrá preguntar.
const milesTk = (n) => {
  const f = (x) => x.toFixed(1).replace(/\.0$/, "").replace(".", ",");
  return n >= 1e6 ? `${f(n / 1e6)} M` : n >= 1e4 ? `${Math.round(n / 1000)} mil` : n >= 1000 ? `${f(n / 1000)} mil` : `${Math.round(n)}`;
};
const EJEMPLOS = ["¿Cuánto vendí esta semana?", "¿Qué me deja más ganancia?", "¿A qué hora vendo más?"];

export default function PreguntaDonPeje({
  leer,
  planTexto = "plan",
  sugerido = null,
  onMejorar,
  precio = (n) => `S/ ${n}`,
  ejemplos = EJEMPLOS,
  onPreguntar = null,
}) {
  const [cupo, setCupo] = useState(null);
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    let vigente = true;
    leer().then(({ data, error }) => vigente && setCupo(error ? { error: true } : data));
    return () => {
      vigente = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (cupo?.error) return null; // sin la migración: no se muestra
  if (cupo && cupo.ia_global === false) return null; // IA apagada por la plataforma
  const limite = Number(cupo?.limite || 0);
  const restantes = Number(cupo?.restantes || 0);
  const bloqueado = cupo && limite <= 0;
  const agotado = !bloqueado && cupo && restantes <= 0;
  const cuando = cupo?.periodo === "mes" ? "este mes" : "hoy";
  const tk = cupo?.unidad === "tokens";
  const aprox = Number(cupo?.consultas_aprox || 0);
  const usadosTk = Number(cupo?.tokens ?? cupo?.usadas ?? 0);
  const preguntar = (texto) => {
    setAbierto(false);
    onPreguntar?.(texto);
  };
  const pct = limite > 0 ? restantes / limite : 0;
  const R = 22;
  const C = 2 * Math.PI * R;

  return (
    <div className={`tz-dpj${abierto ? " is-abierto" : ""}${bloqueado ? " is-bloqueado" : ""}`}>
      <style>{ESTILO}</style>
      <button type="button" className="tz-dpj-pildora" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}>
        <span className="tz-dpj-ico">
          <Bot size={15} />
        </span>
        Pregúntale a Don Peje
        <span className="tz-dpj-cuenta" key={restantes}>
          {!cupo ? <Loader2 size={12} className="tz-spin" /> : bloqueado ? <Lock size={12} /> : tk ? `≈ ${aprox} ${cuando}` : `${restantes}/${limite} ${cuando}`}
        </span>
      </button>
      <div className="tz-dpj-despliega">
        <div>
          <div className="tz-dpj-panel">
            {bloqueado ? (
              <>
                <p className="tz-dpj-titulo">
                  <Lock size={15} /> Tu {planTexto} no incluye preguntas a Don Peje
                </p>
                <p className="tz-dpj-texto">Pregúntale por tu dashboard como a un asistente: él lee tus números y te responde.</p>
                {sugerido ? (
                  <>
                    <p className="tz-dpj-texto">
                      Te recomendamos <b>{sugerido.nombre}</b> · {precio(sugerido.precio)}
                    </p>
                    <button type="button" className="tz-dpj-mejorar" onClick={onMejorar}>
                      <Sparkles size={14} /> Mejorar {planTexto}
                    </button>
                  </>
                ) : (
                  <p className="tz-dpj-texto">Por ahora ningún {planTexto} lo incluye.</p>
                )}
              </>
            ) : (
              <div className="tz-dpj-fila">
                <svg viewBox="0 0 56 56" className="tz-dpj-anillo" aria-hidden="true">
                  <circle cx="28" cy="28" r={R} className="tz-dpj-anillo-fondo" />
                  <circle
                    cx="28" cy="28" r={R} className="tz-dpj-anillo-luz"
                    strokeDasharray={`${abierto ? Math.max(pct * C, 0.01) : 0} ${C}`}
                  />
                  <text x="28" y="32" textAnchor="middle">{tk ? aprox : restantes}</text>
                </svg>
                <div>
                  <p className="tz-dpj-titulo">
                    {tk
                      ? agotado
                        ? `Se acabaron tus tokens de ${cuando}`
                        : `Te alcanzan ≈ ${aprox} preguntas ${cuando}`
                      : agotado
                        ? `Ya usaste tus ${limite} preguntas de ${cuando}`
                        : `Te quedan ${restantes} de ${limite} preguntas ${cuando}`}
                  </p>
                  {agotado ? (
                    sugerido ? (
                      <>
                        <p className="tz-dpj-texto">
                          Sigue preguntando con <b>{sugerido.nombre}</b> · {precio(sugerido.precio)}
                        </p>
                        <button type="button" className="tz-dpj-mejorar" onClick={onMejorar}>
                          <Sparkles size={14} /> Mejorar {planTexto}
                        </button>
                      </>
                    ) : null
                  ) : (
                    <>
                      <p className="tz-dpj-texto">
                        {onPreguntar
                          ? "Pregúntale lo que quieras de tus números: él junta y compara los datos y te responde. Por ejemplo:"
                          : "Don Peje está aprendiendo a leer tu dashboard. Muy pronto podrás preguntarle, por ejemplo:"}
                      </p>
                      <div className="tz-dpj-ejemplos">
                        {ejemplos.map((e, i) =>
                          onPreguntar ? (
                            <button type="button" key={e} style={{ animationDelay: `${i * 80}ms` }} onClick={() => preguntar(e)}>
                              {e}
                            </button>
                          ) : (
                            <span key={e} style={{ animationDelay: `${i * 80}ms` }}>
                              {e}
                            </span>
                          )
                        )}
                      </div>
                      {onPreguntar && (
                        <button type="button" className="tz-dpj-mejorar tz-dpj-preguntar" onClick={() => preguntar("")}>
                          <Bot size={14} /> Preguntar otra cosa
                        </button>
                      )}
                    </>
                  )}
                  <p className="tz-dpj-nota">
                    {tk
                      ? `Llevas ${milesTk(usadosTk)} de ${milesTk(limite)} tokens. Cada pregunta gasta los que usa; se reinician el 1 de cada mes.`
                      : cupo?.periodo === "mes"
                        ? "Las preguntas se reinician el 1 de cada mes."
                        : "Las preguntas se reinician cada día a medianoche."}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const ESTILO = `
.tz-dpj { display: flex; flex-direction: column; align-items: center; margin: 0 0 12px; }
.tz-dpj-pildora { display: inline-flex; align-items: center; gap: 8px; padding: 7px 8px 7px 8px; border-radius: 999px; cursor: pointer;
  font-family: inherit; font-size: 13px; font-weight: 800; color: var(--text, #fff);
  border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .45); background: linear-gradient(110deg, rgba(var(--cyan-rgb, 43,232,255), .14), rgba(182,33,255,.12));
  box-shadow: 0 0 16px rgba(var(--cyan-rgb, 43,232,255), .22);
  transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, border-color .3s ease; }
.tz-dpj-pildora:hover { transform: translateY(-1px) scale(1.03); box-shadow: 0 0 24px rgba(var(--cyan-rgb, 43,232,255), .4); }
.tz-dpj.is-abierto .tz-dpj-pildora { border-color: var(--cyan, #2be8ff); box-shadow: 0 0 26px rgba(var(--cyan-rgb, 43,232,255), .45); }
.tz-dpj.is-bloqueado .tz-dpj-pildora { border-style: dashed; border-color: rgba(255,255,255,.25); background: rgba(255,255,255,.04); box-shadow: none; }
.tz-dpj-ico { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; color: #03141a;
  background: linear-gradient(135deg, #2be8ff, #b621ff); box-shadow: 0 0 12px rgba(43,232,255,.6); animation: tz-dpj-flota 2.6s ease-in-out infinite; }
.tz-dpj.is-bloqueado .tz-dpj-ico { background: rgba(255,255,255,.15); color: var(--text-dim, #9aa); box-shadow: none; animation: none; }
@keyframes tz-dpj-flota { 0%, 100% { transform: translateY(0) rotate(-5deg); } 50% { transform: translateY(-2px) rotate(5deg); } }
.tz-dpj-cuenta { display: inline-flex; align-items: center; gap: 3px; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 900;
  color: #03141a; background: var(--cyan, #2be8ff); animation: tz-dpj-pop .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dpj.is-bloqueado .tz-dpj-cuenta { color: var(--text-dim, #9aa); background: rgba(255,255,255,.08); }
@keyframes tz-dpj-pop { from { transform: scale(.5); opacity: 0; } to { transform: none; opacity: 1; } }
.tz-dpj-despliega { display: grid; grid-template-rows: 0fr; opacity: 0; width: 100%; max-width: 520px;
  transition: grid-template-rows .45s cubic-bezier(.34,1.2,.64,1), opacity .3s ease, margin .3s ease; }
.tz-dpj-despliega > div { overflow: hidden; min-height: 0; }
.tz-dpj.is-abierto .tz-dpj-despliega { grid-template-rows: 1fr; opacity: 1; margin-top: 10px; }
.tz-dpj-panel { padding: 14px; border-radius: 18px; border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .3);
  background: linear-gradient(135deg, rgba(var(--cyan-rgb, 43,232,255), .08), rgba(182,33,255,.06)), rgba(12,9,26,.6); text-align: center; }
.tz-dpj-fila { display: flex; align-items: center; gap: 14px; text-align: left; }
.tz-dpj-anillo { width: 64px; height: 64px; flex-shrink: 0; transform: rotate(-90deg); }
.tz-dpj-anillo text { transform: rotate(90deg); transform-origin: 28px 28px; fill: var(--text, #fff); font-size: 16px; font-weight: 900; }
.tz-dpj-anillo-fondo { fill: none; stroke: rgba(255,255,255,.08); stroke-width: 5; }
.tz-dpj-anillo-luz { fill: none; stroke: var(--cyan, #2be8ff); stroke-width: 5; stroke-linecap: round; filter: drop-shadow(0 0 5px rgba(43,232,255,.8));
  transition: stroke-dasharray 1s cubic-bezier(.34,1.3,.64,1) .15s; }
.tz-dpj-titulo { display: flex; align-items: center; justify-content: inherit; gap: 6px; margin: 0 0 4px; font-size: 14px; font-weight: 800; color: var(--text, #fff); }
.tz-dpj.is-bloqueado .tz-dpj-titulo { justify-content: center; }
.tz-dpj-texto { margin: 0 0 6px; font-size: 12.5px; color: var(--text-dim, #9aa); }
.tz-dpj-texto b { color: var(--cyan, #2be8ff); }
.tz-dpj-ejemplos { display: flex; flex-wrap: wrap; gap: 5px; }
.tz-dpj-ejemplos span, .tz-dpj-ejemplos button { padding: 4px 10px; font-family: inherit; border-radius: 999px; font-size: 11.5px; font-weight: 700; color: var(--cyan, #2be8ff);
  border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .35); background: rgba(var(--cyan-rgb, 43,232,255), .08);
  animation: tz-dpj-pop .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dpj-ejemplos button { cursor: pointer; transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, background .3s ease; }
.tz-dpj-ejemplos button:hover { transform: translateY(-1px) scale(1.04); background: rgba(var(--cyan-rgb, 43,232,255), .18); box-shadow: 0 0 12px rgba(var(--cyan-rgb, 43,232,255), .35); }
.tz-dpj-ejemplos button:active { transform: scale(.95); }
.tz-dpj-preguntar { margin-top: 10px; background: linear-gradient(110deg, #2be8ff, #b621ff); box-shadow: 0 0 18px rgba(43,232,255,.4); }
.tz-dpj-nota { margin: 8px 0 0; font-size: 11px; color: var(--text-dim, #9aa); }
.tz-dpj-mejorar { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 8px 16px; border-radius: 999px; border: 0; cursor: pointer;
  font-family: inherit; font-weight: 900; font-size: 13px; color: #03141a; background: linear-gradient(110deg, #ff2f9e, #2be8ff);
  box-shadow: 0 0 18px rgba(255,47,158,.45); transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
.tz-dpj-mejorar:hover { transform: translateY(-2px) scale(1.04); }
`;
