import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ChevronRight, Check } from "lucide-react";
import { EstilosRuleta, useRuleta } from "./mascota/RuletaDonPeje";
import { ESTILO as ESTILO_EPD } from "./EscenaProductosDonPeje";

// MISMO archivo en Caja y en Taxi-PE.
// La escena de opciones de Don Peje (el carrusel de las tarjetas de
// fidelidad): cuando te muestra varias cosas para que elijas —tiendas,
// categorías…— en vez de nombrarlas. Tocar la del centro (o su botón) la
// elige; la de un costado se centra. Solo se cierra con la X.
//   texto: la pregunta. opciones: [{ id, titulo, detalle?, arte, insignia?, boton? }]
export default function EscenaOpcionesDonPeje({ texto, opciones = [], onElegir, onCerrar, onNinguno = null }) {
  const pista = useRef(null);
  const items = useRef([]);
  const [saliendo, setSaliendo] = useState(false);
  const centrar = useRuleta(pista, items, 0, opciones.length);
  const salir = (luego) => {
    if (saliendo) return;
    setSaliendo(true);
    setTimeout(luego, 320);
  };

  return createPortal(
    <div className={`tz-fid-escena-fondo tz-epd-fondo ${saliendo ? "is-cerrando" : ""}`}>
      <EstilosRuleta />
      <style>{ESTILO_EPD + ESTILO}</style>
      <div className="tz-fid-carrusel tz-epd">
        <button type="button" className="tz-fid-cerrar" onClick={() => salir(onCerrar)} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tz-epd-pregunta">
          <span className="tz-epd-burbuja">{texto || "Elige una"}</span>
        </div>
        <div className={`tz-fidk-pista ${opciones.length === 1 ? "is-unica" : ""}`} ref={pista}>
          {opciones.map((o, i) => (
            <div
              key={o.id}
              ref={(el) => {
                items.current[i] = el;
              }}
              className="tz-fidk-item tz-epd-item"
              style={{ animationDelay: `${i * 70}ms` }}
              onClick={(e) => {
                const p = pista.current?.getBoundingClientRect();
                const r = e.currentTarget.getBoundingClientRect();
                const alCentro = p && Math.abs(r.left + r.width / 2 - (p.left + p.width / 2)) < r.width * 0.3;
                if (alCentro) salir(() => onElegir(o.id));
                else centrar(i);
              }}
            >
              <div className="tz-epd-tarjeta">
                {o.insignia && <span className="tz-eod-insignia">{o.insignia}</span>}
                <div className="tz-eod-arte">{o.arte}</div>
                <strong className="tz-epd-nombre">{o.titulo}</strong>
                {o.detalle && <span className="tz-eod-detalle">{o.detalle}</span>}
                <button
                  type="button"
                  className="tz-epd-elegir"
                  onClick={(e) => {
                    e.stopPropagation();
                    salir(() => onElegir(o.id));
                  }}
                >
                  {o.boton || "Elegir"} <ChevronRight size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
        <p className="tz-epd-nota">Toca la que quieres.</p>
        {onNinguno && (
          <button type="button" className="tz-epv-ninguno tz-eod-ninguno" onClick={() => salir(onNinguno)}>
            Ninguno de estos
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}

// Varias preguntas a la vez (p. ej. "coca cola 6, inca kola 7, lejía 8" con
// dudas en cada una): el MISMO pantallazo de tarjetas, en miniatura, una
// ruleta por pregunta; se desliza hacia abajo. Al elegir en una, baja sola
// a la siguiente; "Listo" cuando todas tienen respuesta ("Ninguno" deja ese
// producto sin cambio).
//   preguntas: [{ texto, opciones: [{ id, titulo, detalle?, arte, insignia?, agotado?, boton? }] }]
//   onListo(ids): un id (o null si eligió "Ninguno") por pregunta.
//   (La usan el admin —cambios de productos— y el cliente —su pedido—.)
export function EscenaVariasDonPeje({ preguntas = [], onListo, onCerrar }) {
  const [elegidos, setElegidos] = useState(() => preguntas.map(() => undefined));
  const [saliendo, setSaliendo] = useState(false);
  const filas = useRef([]);
  const respondidas = elegidos.filter((e) => e !== undefined).length;
  const completas = respondidas === preguntas.length;
  const salir = (luego) => {
    if (saliendo) return;
    setSaliendo(true);
    setTimeout(luego, 320);
  };
  const elegir = (k, id) => {
    const nuevos = elegidos.map((e, j) => (j === k ? id : e));
    setElegidos(nuevos);
    // A la siguiente sin responder (o al botón Listo).
    const sig = nuevos.findIndex((e, j) => e === undefined && j > k);
    const otra = sig >= 0 ? sig : nuevos.findIndex((e) => e === undefined);
    setTimeout(
      () => (otra >= 0 ? filas.current[otra] : filas.current[preguntas.length])?.scrollIntoView({ behavior: "smooth", block: "center" }),
      300
    );
  };

  return createPortal(
    <div className={`tz-fid-escena-fondo tz-epd-fondo tz-epv-fondo ${saliendo ? "is-cerrando" : ""}`}>
      <EstilosRuleta />
      <style>{ESTILO_EPD + ESTILO}</style>
      <div className="tz-fid-carrusel tz-epd tz-epv">
        <button type="button" className="tz-fid-cerrar tz-epv-cerrar" onClick={() => salir(onCerrar)} aria-label="Cerrar">
          <X size={18} />
        </button>
        <p className="tz-epv-cuenta">
          {respondidas} de {preguntas.length} listos
        </p>
        {preguntas.map((p, k) => (
          <FilaRuleta
            key={k}
            refFila={(el) => {
              filas.current[k] = el;
            }}
            pregunta={p}
            elegido={elegidos[k]}
            retraso={k * 120}
            onElegir={(id) => elegir(k, id)}
          />
        ))}
        <div
          className="tz-epv-pie"
          ref={(el) => {
            filas.current[preguntas.length] = el;
          }}
        >
          <button type="button" className="tz-epd-elegir tz-epv-listo" disabled={!completas} onClick={() => salir(() => onListo(elegidos))}>
            {completas ? "Listo" : `Elige ${preguntas.length - respondidas} más`} <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// Una pregunta: su burbuja y su ruleta de tarjetas (la misma, más chica).
function FilaRuleta({ pregunta, elegido, retraso, onElegir, refFila }) {
  const pista = useRef(null);
  const items = useRef([]);
  const { opciones } = pregunta;
  // Arranca en la primera que se puede elegir.
  const centrar = useRuleta(pista, items, Math.max(0, opciones.findIndex((o) => !o.agotado)), opciones.length);
  return (
    <section ref={refFila} className={`tz-epv-fila ${elegido !== undefined ? "is-lista" : ""}`} style={{ animationDelay: `${retraso}ms` }}>
      <div className="tz-epd-pregunta">
        <span className="tz-epd-burbuja">
          {elegido !== undefined && (
            <span className="tz-epv-ok">
              <Check size={12} />
            </span>
          )}
          {pregunta.texto}
        </span>
      </div>
      <div className={`tz-fidk-pista ${opciones.length === 1 ? "is-unica" : ""}`} ref={pista}>
        {opciones.map((o, i) => (
          <div
            key={o.id}
            ref={(el) => {
              items.current[i] = el;
            }}
            className={`tz-fidk-item tz-epd-item ${elegido === o.id ? "is-elegida" : ""} ${elegido && elegido !== o.id ? "is-otra" : ""} ${o.agotado ? "is-agotado" : ""}`}
            style={{ animationDelay: `${retraso + i * 60}ms` }}
            onClick={(e) => {
              const p = pista.current?.getBoundingClientRect();
              const r = e.currentTarget.getBoundingClientRect();
              const alCentro = p && Math.abs(r.left + r.width / 2 - (p.left + p.width / 2)) < r.width * 0.3;
              if (alCentro && !o.agotado) onElegir(o.id);
              else centrar(i);
            }}
          >
            <div className="tz-epd-tarjeta">
              {o.insignia && <span className="tz-eod-insignia">{o.insignia}</span>}
              <div className="tz-eod-arte">{o.arte}</div>
              <strong className="tz-epd-nombre">{o.titulo}</strong>
              {o.detalle && <span className="tz-eod-detalle">{o.detalle}</span>}
              {o.agotado ? (
                <span className="tz-epd-agotado">Agotado</span>
              ) : (
                <button
                  type="button"
                  className="tz-epd-elegir"
                  onClick={(e) => {
                    e.stopPropagation();
                    onElegir(o.id);
                  }}
                >
                  {elegido === o.id ? (
                    <>
                      <Check size={14} /> Elegido
                    </>
                  ) : (
                    <>
                      {o.boton || "Elegir"} <ChevronRight size={14} />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <button type="button" className={`tz-epv-ninguno ${elegido === null ? "is-elegida" : ""}`} onClick={() => onElegir(null)}>
        {elegido === null ? "✓ Ninguno de estos" : "Ninguno de estos"}
      </button>
    </section>
  );
}

const ESTILO = `
.tz-eod-insignia { min-height: 18px; display: flex; justify-content: center; }
.tz-eod-arte { width: 100%; aspect-ratio: 1; max-width: 150px; display: flex; align-items: center; justify-content: center; border-radius: 18px; overflow: hidden;
  background: radial-gradient(circle at 50% 40%, rgba(var(--cyan-rgb, 43,232,255), .18), rgba(0,0,0,.25)); }
.tz-eod-arte img { width: 100%; height: 100%; object-fit: cover; }
.tz-eod-arte > svg { color: var(--cyan, #2be8ff); }
.tz-eod-detalle { font-size: 12px; font-weight: 700; color: rgba(255,255,255,.7); }
.tz-epv-fondo { align-items: flex-start; }
.tz-epv { gap: 6px; padding: 8px 0 0; }
/* La X siempre a la vista (arriba a la derecha, aunque bajes). */
.tz-epv > .tz-fid-cerrar.tz-epv-cerrar { position: sticky; top: max(10px, env(safe-area-inset-top, 0px)); right: auto; align-self: flex-end; flex: none;
  z-index: 5; margin: 0 6px -38px 0; }
.tz-epv-cuenta { margin: 4px 0 0; text-align: center; font-size: 12px; font-weight: 800; letter-spacing: .05em; color: rgba(255,255,255,.7); }
.tz-epv-fila { display: flex; flex-direction: column; gap: 2px; animation: tz-epd-entra .55s cubic-bezier(.34,1.56,.64,1) both; }
.tz-epv-fila .tz-epd-burbuja { padding: 7px 13px; font-size: 13px; border-radius: 14px; transition: border-color .35s ease, box-shadow .35s ease; }
.tz-epv-fila.is-lista .tz-epd-burbuja { border-color: rgba(57,255,176,.75); box-shadow: 0 0 22px rgba(57,255,176,.35); }
.tz-epv-ok { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; color: #03141a; background: #39ffb0;
  box-shadow: 0 0 10px rgba(57,255,176,.8); animation: tz-epv-pop .45s cubic-bezier(.34,1.56,.64,1); }
@keyframes tz-epv-pop { 0% { transform: scale(.3); } 100% { transform: scale(1); } }
/* La misma ruleta, en miniatura. */
.tz-epv .tz-fidk-pista { --ancho: min(150px, 40vw); gap: 10px; padding: 22px calc(50% - var(--ancho) / 2) 30px; margin: -12px 0 -22px; }
.tz-epv .tz-epd-tarjeta { gap: 4px; padding: 8px 8px 10px; border-radius: 16px; }
.tz-epv .tz-eod-arte { max-width: 110px; border-radius: 12px; }
.tz-epv .tz-epd-nombre { font-size: 11.5px; min-height: 2.4em; }
.tz-epv .tz-eod-detalle { font-size: 10.5px; }
.tz-epv .tz-epd-stock { font-size: 10.5px; }
.tz-epv .tz-epd-elegir { padding: 7px 8px; font-size: 12px; border-radius: 11px; }
.tz-epv .tz-epd-agotado { padding: 6px 8px; font-size: 11px; border-radius: 10px; }
.tz-epv .tz-epd-precio { font-size: 14px; }
.tz-epv .tz-epd-item.is-elegida .tz-epd-tarjeta { border-color: #39ffb0; box-shadow: 0 14px 30px rgba(0,0,0,.45), 0 0 0 2px rgba(57,255,176,.55), 0 0 26px rgba(57,255,176,.45); }
.tz-epv .tz-epd-item.is-elegida .tz-epd-elegir { background: linear-gradient(110deg, #39ffb0, #b6ff5c); }
.tz-epv .tz-epd-item.is-otra .tz-epd-tarjeta { filter: grayscale(.7); opacity: .55; }
.tz-epv-ninguno { align-self: center; padding: 5px 14px; border-radius: 999px; cursor: pointer; font: inherit; font-size: 12px; font-weight: 800;
  color: rgba(255,255,255,.75); border: 1px dashed rgba(255,255,255,.35); background: rgba(0,0,0,.3);
  transition: transform .3s cubic-bezier(.34,1.56,.64,1), color .3s ease, border-color .3s ease; }
.tz-epv-ninguno:active { transform: scale(.93); }
.tz-epv-ninguno.is-elegida { color: #39ffb0; border-color: #39ffb0; border-style: solid; }
.tz-eod-ninguno { display: block; margin: 4px auto 0; font-size: 13px; padding: 8px 18px; animation: tzEodNingunoEntra .5s cubic-bezier(.34,1.56,.64,1) .35s both; }
@keyframes tzEodNingunoEntra { from { opacity: 0; transform: translateY(10px) scale(.9); } to { opacity: 1; transform: none; } }
/* "Listo" flota abajo mientras bajas, sin barra detrás. */
.tz-epv-pie { position: sticky; bottom: max(14px, env(safe-area-inset-bottom, 0px)); z-index: 4; display: flex; justify-content: center; padding: 10px 0 4px; }
.tz-epv-listo { width: auto; min-width: 200px; box-shadow: 0 10px 28px rgba(0,0,0,.55), 0 0 18px rgba(43,232,255,.45); }
.tz-epv-listo:disabled { cursor: default; color: rgba(3,20,26,.75); background: linear-gradient(110deg, #7fb9c4, #86c9ab); transform: none; }
`;
