import { useEffect } from "react";
import { Check, Loader2, Route } from "lucide-react";
import { textoDistancia, textoMinutos } from "../lib/googleMapas";

// Botón «Rutas» del conductor / repartidor (mapa de Google): la ruta actual
// y las sugeridas por Google, para elegir otra. MISMO archivo en Taxi-PE y
// Caja (src/components/RutasConductor.jsx).
//   - alternativas: null (cerrado) | 'cargando' | 'error' | [ruta]
//   - flotante: dentro del mapa ampliado. Solo ahí salen las rutas, como
//     tarjetas en fila hacia abajo (arriba a la izquierda; centradas en el
//     celular), sin cuadro que las contenga. En el mapa chico solo está el
//     botón: el padre abre el mapa ampliado y pide las rutas.
//   - Cada tarjeta se pinta según lo que conviene tomarla (tiempo frente a
//     la más rápida y tráfico): verde, ámbar o rojo.
//   - actual: la ruta en uso (useRutaViva().ruta); vista: lo que falta.

const ETIQUETA = {
  DEFAULT_ROUTE: "Recomendada",
  DEFAULT_ROUTE_ALTERNATE: "Alternativa",
  FUEL_EFFICIENT: "Ahorra combustible",
  SHORTER_DISTANCE: "Más corta",
};

function trafico(r) {
  if (!r?.sin_trafico_s || !r?.duracion_s) return null;
  const extra = r.duracion_s - r.sin_trafico_s;
  if (extra < 90) return { txt: "Tráfico fluido", clase: "is-fluido" };
  return { txt: `+${Math.round(extra / 60)} min por tráfico`, clase: extra > 600 ? "is-pesado" : "is-medio" };
}

// Qué tan conveniente es frente a la más rápida.
const NIVEL = {
  verde: { txt: "La más conveniente", color: "#39ffb0" },
  ambar: { txt: "Aceptable", color: "#ffd23d" },
  rojo: { txt: "Poco conveniente", color: "#ff6b6b" },
};
function conveniencia(r, masRapida) {
  const dif = (r.duracion_s - masRapida) / 60; // minutos más que la más rápida
  const trafico = r.sin_trafico_s ? Math.max(0, r.duracion_s - r.sin_trafico_s) / 60 : 0; // minutos perdidos en tráfico
  if (dif <= 1 && trafico < 4) return "verde";
  if (dif <= 6 && trafico < 8) return "ambar";
  return "rojo";
}

// `enUso` lo marca useRutaViva (googleMapas.js): una sola, por el trazo.
export default function RutasConductor({ alternativas, actual, vista, onAbrir, onElegir, onCerrar, flotante = false }) {
  useEstilos();
  const abierto = alternativas != null;
  const todas = Array.isArray(alternativas) ? alternativas : [];
  const actualEnLista = todas.some((r) => r.enUso);
  // Hasta 3 tarjetas en total, fijas (sin deslizar): si la en uso no está
  // entre las sugeridas, ocupa uno de los 3 lugares.
  const lista = actual && !actualEnLista ? todas.slice(0, 2) : todas.slice(0, 3);
  const masRapida = lista.length ? Math.min(...lista.map((r) => r.duracion_s || Infinity)) : 0;
  const base = lista.find((r) => r.enUso) || lista[0] || null;
  // Google solo devolvió la que ya se usa: no hay otra por dónde ir.
  const unica = Array.isArray(alternativas) && todas.length <= 1;
  const tActual = trafico(actual);

  return (
    <>
      <button
        type="button"
        className={`tz-rutas-btn ${abierto && flotante ? "is-on" : ""}`}
        onClick={abierto && flotante ? onCerrar : onAbrir}
        title="Ver otras rutas"
      >
        <Route size={14} />
        Rutas
      </button>
      {abierto && flotante && (
        <div className="tz-rutas-cards is-fijas" role="list" aria-label="Rutas">
          {actual && !actualEnLista && (
            <div className="tz-rutas-card is-uso" style={{ "--c": "#39ffb0" }} role="listitem">
              <span className="tz-rutas-tag">En uso</span>
              <div className="tz-rutas-linea">
                <b>{textoMinutos(vista?.eta_s ?? actual.duracion_s)}</b>
                <span>{textoDistancia(vista?.restante_m ?? actual.distancia_m)}</span>
                {tActual && <em className={tActual.clase}>{tActual.txt}</em>}
              </div>
              {actual.descripcion && <small>vía {actual.descripcion}</small>}
            </div>
          )}

          {alternativas === "cargando" && (
            <div className="tz-rutas-card is-aviso" style={{ "--c": "#2be8ff" }}>
              <span className="tz-rutas-cargando">
                <Loader2 size={15} className="tz-spin" />
                Buscando rutas…
              </span>
              <span className="tz-rutas-scan" />
            </div>
          )}
          {unica && (
            <div className="tz-rutas-card is-aviso" style={{ "--c": "#9fb3c8" }}>
              <p className="tz-rutas-vacio">
                {lista.length ? "Es la única ruta disponible ahora: Google no encontró otro camino." : "Google no encontró rutas para este tramo."}
              </p>
            </div>
          )}
          {alternativas === "error" && (
            <div className="tz-rutas-card is-aviso" style={{ "--c": "#ff9d3d" }}>
              <p className="tz-rutas-vacio">No pudimos buscar rutas ahora.</p>
              <button type="button" className="tz-rutas-reintentar" onClick={onAbrir}>
                Reintentar
              </button>
            </div>
          )}

          {lista.map((r, i) => {
            const enUso = !!r.enUso;
            const t = trafico(r);
            const dif = base && r !== base ? Math.round((r.duracion_s - base.duracion_s) / 60) : 0;
            const etiqueta = r.etiquetas?.map((e) => ETIQUETA[e]).find(Boolean) || (i === 0 ? "Recomendada" : "Alternativa");
            const nivel = NIVEL[conveniencia(r, masRapida)];
            return (
              <div
                key={r.polilinea}
                role="listitem"
                className={`tz-rutas-card ${enUso ? "is-uso" : ""}`}
                style={{ "--c": nivel.color, animationDelay: `${i * 80}ms` }}
              >
                <div className="tz-rutas-item-cab">
                  <span className="tz-rutas-etq">{etiqueta}</span>
                  {dif !== 0 && <span className={`tz-rutas-dif ${dif > 0 ? "is-mas" : "is-menos"}`}>{dif > 0 ? `+${dif}` : dif} min</span>}
                </div>
                <div className="tz-rutas-linea">
                  <b>{textoMinutos(r.duracion_s)}</b>
                  <span>{textoDistancia(r.distancia_m)}</span>
                  {t && <em className={t.clase}>{t.txt}</em>}
                </div>
                {r.descripcion && <small>vía {r.descripcion}</small>}
                <span className="tz-rutas-nivel">{nivel.txt}</span>
                {!unica && (
                  <button type="button" className="tz-rutas-usar" disabled={enUso} onClick={() => onElegir(r)}>
                    {enUso ? (
                      <>
                        <Check size={13} /> En uso
                      </>
                    ) : (
                      "Usar esta"
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

let puestos = false;
export function useEstilosTarjetasMapa() {
  useEstilos();
}
function useEstilos() {
  useEffect(() => {
    if (puestos) return;
    puestos = true;
    const s = document.createElement("style");
    s.setAttribute("data-tz", "rutas-conductor");
    s.textContent = `
      .tz-rutas-btn { position: absolute; z-index: 501; top: 8px; left: 8px; display: inline-flex; align-items: center; gap: 5px;
        padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; cursor: pointer; color: #2be8ff;
        background: rgba(5, 8, 16, 0.78); border: 1px solid rgba(43, 232, 255, 0.5); box-shadow: 0 0 12px rgba(43, 232, 255, 0.25);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        transition: transform .35s cubic-bezier(.34,1.56,.64,1), background .3s ease, color .3s ease, box-shadow .3s ease; }
      .tz-rutas-btn:active { transform: scale(.9); }
      .tz-rutas-btn.is-on { color: #05080f; background: #2be8ff; box-shadow: 0 0 18px rgba(43, 232, 255, 0.7); }

      /* Tarjetas en fila hacia abajo, sin cuadro: arriba a la izquierda del
         mapa ampliado (centradas en el celular). Mismo diseño que las de
         los repartidores del mapa de la Caja (.tz-rutas-cards). */
      /* El contenedor deja aire alrededor (padding con margen negativo)
         para que el brillo de las tarjetas no se corte. Los repartidores
         de la Caja sí se deslizan; las rutas (.is-fijas, máximo 3) no. Sin
         máscara de desvanecido: con el desenfoque de las tarjetas pintaba
         un rectángulo claro sobre el mapa. */
      /* Aire de 26-34 px alrededor: el brillo de la tarjeta elegida (hasta
         ~32 px) entra entero; el contenedor que se desliza lo cortaba. */
      .tz-rutas-cards { position: absolute; z-index: 6; top: calc(38px + env(safe-area-inset-top, 0px)); left: -16px;
        width: min(326px, calc(100vw + 24px)); box-sizing: border-box; max-height: calc(100% - 100px); overflow-y: auto; overscroll-behavior: contain;
        display: flex; flex-direction: column; gap: 10px; padding: 26px 28px 34px; scrollbar-width: none; }
      .tz-rutas-cards::-webkit-scrollbar { display: none; }
      .tz-rutas-cards.is-fijas { overflow: visible; max-height: none; }
      @media (max-width: 640px) {
        .tz-rutas-cards { left: 50%; transform: translateX(-50%); }
        .tz-rutas-cards.is-fijas { gap: 8px; }
        .tz-rutas-cards.is-fijas .tz-rutas-card { padding: 8px 11px 9px; border-radius: 14px; }
        .tz-rutas-cards.is-fijas .tz-rutas-linea b { font-size: 16px; }
        .tz-rutas-cards.is-fijas .tz-rutas-card small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
        .tz-rutas-cards.is-fijas .tz-rutas-nivel { margin-top: 3px; }
        .tz-rutas-cards.is-fijas .tz-rutas-usar { margin-top: 6px; padding: 6px 10px; }
      }
      .tz-rutas-card { position: relative; overflow: hidden; flex-shrink: 0; padding: 10px 12px 11px; border-radius: 16px; color: #eafcff; text-align: left;
        background: linear-gradient(150deg, color-mix(in srgb, var(--c) 16%, rgba(6,9,18,0.94)), rgba(6,9,18,0.92) 70%);
        border: 1.5px solid color-mix(in srgb, var(--c) 70%, transparent);
        box-shadow: 0 8px 24px rgba(0,0,0,0.45), 0 0 18px color-mix(in srgb, var(--c) 35%, transparent);
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
        animation: tz-rutas-card .55s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-rutas-card { from { opacity: 0; transform: translateX(-18px) scale(.92); } to { opacity: 1; transform: none; } }
      @media (max-width: 640px) {
        @keyframes tz-rutas-card { from { opacity: 0; transform: translateY(-14px) scale(.92); } to { opacity: 1; transform: none; } }
      }
      .tz-rutas-card.is-uso { box-shadow: 0 8px 24px rgba(0,0,0,0.45), 0 0 0 1px var(--c), 0 0 24px color-mix(in srgb, var(--c) 55%, transparent); }
      .tz-rutas-card.is-aviso { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .tz-rutas-tag, .tz-rutas-etq { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase;
        padding: 2px 7px; border-radius: 999px; color: #39ffb0; background: rgba(57,255,176,0.12); margin-bottom: 4px; }
      .tz-rutas-etq { color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); }
      .tz-rutas-linea { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
      .tz-rutas-linea b { font-size: 18px; color: #fff; }
      .tz-rutas-linea span { font-size: 12px; font-weight: 700; color: #9fb3c8; }
      .tz-rutas-linea em { font-style: normal; font-size: 11px; font-weight: 800; }
      .is-fluido { color: #39ffb0; } .is-medio { color: #ffd23d; } .is-pesado { color: #ff6b6b; }
      .tz-rutas-card small { display: block; margin-top: 3px; font-size: 11.5px; color: #b9c6d8; }
      .tz-rutas-nivel { display: inline-flex; align-items: center; gap: 5px; margin-top: 6px; font-size: 11px; font-weight: 800; color: var(--c); }
      .tz-rutas-nivel::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
      .tz-rutas-item-cab { display: flex; align-items: center; justify-content: space-between; }
      .tz-rutas-dif { font-size: 11px; font-weight: 800; padding: 1px 7px; border-radius: 999px; }
      .tz-rutas-dif.is-mas { color: #ffb36b; background: rgba(255,157,61,0.12); }
      .tz-rutas-dif.is-menos { color: #39ffb0; background: rgba(57,255,176,0.12); }
      .tz-rutas-usar { margin-top: 8px; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        padding: 7px 10px; border-radius: 10px; font-size: 12.5px; font-weight: 800; cursor: pointer; color: #05080f;
        background: var(--c); border: 0; box-shadow: 0 0 14px color-mix(in srgb, var(--c) 55%, transparent);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), opacity .3s ease; }
      .tz-rutas-usar:active { transform: scale(.95); }
      .tz-rutas-usar:disabled { cursor: default; color: var(--c); background: color-mix(in srgb, var(--c) 12%, transparent); box-shadow: none; }
      .tz-rutas-cargando { display: flex; align-items: center; gap: 7px; font-size: 12.5px; font-weight: 700; color: #9fe9ff; }
      .tz-rutas-scan { position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(43,232,255,0.22), transparent);
        animation: tz-rutas-scan 1.2s ease-in-out infinite; pointer-events: none; }
      @keyframes tz-rutas-scan { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
      .tz-rutas-vacio { margin: 0; font-size: 12px; color: #c9d6e6; }
      .tz-rutas-reintentar { padding: 4px 11px; border-radius: 999px; font-size: 11.5px; font-weight: 800; cursor: pointer; color: #2be8ff;
        background: rgba(43,232,255,0.1); border: 1px solid rgba(43,232,255,0.45); }
    `;
    document.head.appendChild(s);
  }, []);
}
