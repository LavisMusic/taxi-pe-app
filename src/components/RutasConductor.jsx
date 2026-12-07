import { useEffect } from "react";
import { Check, Loader2, Route, X } from "lucide-react";
import { textoDistancia, textoMinutos } from "../lib/googleMapas";

// Botón «Rutas» del conductor / repartidor (mapa de Google): la ruta actual
// con sus detalles y las sugeridas por Google, para elegir otra. MISMO
// archivo en Taxi-PE y Caja (src/components/RutasConductor.jsx).
//   - alternativas: null (cerrado) | 'cargando' | 'error' | [ruta]
//   - flotante: en la pantalla completa el panel va encima del mapa (abajo).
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

const misma = (a, b) =>
  !!(a && b) && Math.abs((a.distancia_m || 0) - (b.distancia_m || 0)) < 40 && Math.abs((a.duracion_s || 0) - (b.duracion_s || 0)) < 45;

export default function RutasConductor({ alternativas, actual, vista, onAbrir, onElegir, onCerrar, flotante = false }) {
  useEstilos();
  const abierto = alternativas != null;
  const lista = Array.isArray(alternativas) ? alternativas : [];
  const base = lista.find((r) => misma(r, actual)) || lista[0] || null;
  // Google solo devolvió la que ya se usa: no hay otra por dónde ir.
  const unica = Array.isArray(alternativas) && lista.length <= 1;
  const tActual = trafico(actual);

  return (
    <>
      <button
        type="button"
        className={`tz-rutas-btn ${abierto ? "is-on" : ""}`}
        onClick={abierto ? onCerrar : onAbrir}
        title="Ver otras rutas"
      >
        <Route size={14} />
        Rutas
      </button>
      {abierto && (
        <div className={`tz-rutas-panel ${flotante ? "is-flotante" : ""}`} role="dialog" aria-label="Rutas">
          <div className="tz-rutas-cab">
            <strong>Rutas</strong>
            <button type="button" className="tz-rutas-x" onClick={onCerrar} aria-label="Cerrar">
              <X size={15} />
            </button>
          </div>

          {actual && (
            <div className="tz-rutas-actual">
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
            <div className="tz-rutas-cargando">
              <Loader2 size={15} className="tz-spin" />
              Buscando rutas…
              <span className="tz-rutas-scan" />
            </div>
          )}
          {unica && (
            <p className="tz-rutas-vacio">
              {lista.length ? "Es la única ruta disponible ahora: Google no encontró otro camino." : "Google no encontró rutas para este tramo."}
            </p>
          )}
          {alternativas === "error" && (
            <div className="tz-rutas-vacio">
              No pudimos buscar rutas ahora.
              <button type="button" className="tz-rutas-reintentar" onClick={onAbrir}>
                Reintentar
              </button>
            </div>
          )}

          <div className="tz-rutas-lista">
            {!unica && lista.map((r, i) => {
              const enUso = misma(r, actual);
              const t = trafico(r);
              const dif = base && r !== base ? Math.round((r.duracion_s - base.duracion_s) / 60) : 0;
              const etiqueta = r.etiquetas?.map((e) => ETIQUETA[e]).find(Boolean) || (i === 0 ? "Recomendada" : "Alternativa");
              return (
                <div key={r.polilinea} className={`tz-rutas-item ${enUso ? "is-uso" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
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
                  <button type="button" className="tz-rutas-usar" disabled={enUso} onClick={() => onElegir(r)}>
                    {enUso ? (
                      <>
                        <Check size={13} /> En uso
                      </>
                    ) : (
                      "Usar esta"
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

let puestos = false;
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
      /* Debajo del mapa (no encima): el mapa sigue a la vista con las rutas en gris. */
      .tz-rutas-panel { position: relative; z-index: 2; margin-top: 8px; max-height: 300px; overflow-y: auto;
        padding: 10px 10px 12px; border-radius: 16px; background: rgba(6, 9, 18, 0.92); border: 1px solid rgba(43, 232, 255, 0.35);
        box-shadow: 0 10px 30px rgba(0,0,0,0.5), 0 0 22px rgba(43, 232, 255, 0.18); color: #eafcff;
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
        animation: tz-rutas-baja .5s cubic-bezier(.34,1.56,.64,1) both; transform-origin: top center; }
      @keyframes tz-rutas-baja { from { opacity: 0; transform: translateY(-14px) scaleY(.85); } to { opacity: 1; transform: none; } }
      .tz-rutas-cab { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; font-size: 13px; }
      .tz-rutas-x { display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 999px; cursor: pointer;
        color: #9fb3c8; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); }
      .tz-rutas-actual, .tz-rutas-item { position: relative; padding: 9px 10px; border-radius: 12px; margin-bottom: 7px;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); }
      .tz-rutas-actual { border-color: rgba(57, 255, 176, 0.45); box-shadow: inset 0 0 14px rgba(57, 255, 176, 0.08); }
      .tz-rutas-tag, .tz-rutas-etq { display: inline-block; font-size: 10px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase;
        padding: 2px 7px; border-radius: 999px; color: #39ffb0; background: rgba(57,255,176,0.12); margin-bottom: 4px; }
      .tz-rutas-etq { color: #2be8ff; background: rgba(43,232,255,0.12); }
      .tz-rutas-linea { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
      .tz-rutas-linea b { font-size: 17px; color: #fff; }
      .tz-rutas-linea span { font-size: 12px; font-weight: 700; color: #9fb3c8; }
      .tz-rutas-linea em { font-style: normal; font-size: 11px; font-weight: 800; }
      .is-fluido { color: #39ffb0; } .is-medio { color: #ffd23d; } .is-pesado { color: #ff6b6b; }
      .tz-rutas-actual small, .tz-rutas-item small { display: block; margin-top: 3px; font-size: 11.5px; color: #b9c6d8; }
      .tz-rutas-item { animation: tz-rutas-item .5s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-rutas-item { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
      .tz-rutas-item.is-uso { border-color: rgba(57,255,176,0.35); }
      .tz-rutas-item-cab { display: flex; align-items: center; justify-content: space-between; }
      .tz-rutas-dif { font-size: 11px; font-weight: 800; padding: 1px 7px; border-radius: 999px; }
      .tz-rutas-dif.is-mas { color: #ffb36b; background: rgba(255,157,61,0.12); }
      .tz-rutas-dif.is-menos { color: #39ffb0; background: rgba(57,255,176,0.12); }
      .tz-rutas-usar { margin-top: 7px; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        padding: 7px 10px; border-radius: 10px; font-size: 12.5px; font-weight: 800; cursor: pointer; color: #05080f;
        background: linear-gradient(90deg, #39ffb0, #2be8ff); border: 0; box-shadow: 0 0 14px rgba(43,232,255,0.35);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), opacity .3s ease; }
      .tz-rutas-usar:active { transform: scale(.95); }
      .tz-rutas-usar:disabled { cursor: default; color: #39ffb0; background: rgba(57,255,176,0.1); box-shadow: none; }
      .tz-rutas-cargando { position: relative; overflow: hidden; display: flex; align-items: center; gap: 7px; padding: 10px;
        border-radius: 12px; font-size: 12.5px; font-weight: 700; color: #9fe9ff; background: rgba(43,232,255,0.06); }
      .tz-rutas-scan { position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(43,232,255,0.25), transparent);
        animation: tz-rutas-scan 1.2s ease-in-out infinite; }
      @keyframes tz-rutas-scan { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
      .tz-rutas-vacio { margin: 4px 2px 0; font-size: 12px; color: #9fb3c8; display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
        animation: tz-rutas-item .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-rutas-reintentar { padding: 4px 11px; border-radius: 999px; font-size: 11.5px; font-weight: 800; cursor: pointer; color: #2be8ff;
        background: rgba(43,232,255,0.1); border: 1px solid rgba(43,232,255,0.45); }
      /* Pantalla completa: hoja flotante abajo, el mapa sigue a la vista arriba. */
      .tz-rutas-panel.is-flotante { position: absolute; z-index: 6; left: 10px; right: 10px; bottom: calc(14px + env(safe-area-inset-bottom, 0px));
        margin: 0; max-height: 46vh; animation-name: tz-rutas-sube; transform-origin: bottom center; }
      @keyframes tz-rutas-sube { from { opacity: 0; transform: translateY(30px) scale(.95); } to { opacity: 1; transform: none; } }
    `;
    document.head.appendChild(s);
  }, []);
}
