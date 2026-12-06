import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Check, SkipForward, ShoppingCart } from "lucide-react";
import ProductImage from "./ProductImage";
import { EstilosRuleta, useRuleta } from "./mascota/RuletaDonPeje";
import { formatSoles } from "../utils/format";

// Pedido con Don Peje dentro de una tienda: cuando no quedó claro qué
// producto quiere (tamaño, sabor, gramos…), Don Peje pregunta y muestra
// las opciones en tarjetas, con la misma escena del carrusel de
// fidelidad. Tocar una tarjeta NO gasta consultas (se resuelve aquí);
// también se puede responder hablándole a Don Peje ("la de un litro").
//   pregunta: { texto, cantidad, opciones: [{ item, precio, avail }] }
//   numero / total: qué pregunta es de cuántas.
export default function EscenaProductosDonPeje({ pregunta, numero = 1, total = 1, onElegir, onSaltar, onCerrar }) {
  const pista = useRef(null);
  const items = useRef([]);
  const [saliendo, setSaliendo] = useState(false);
  const opciones = pregunta?.opciones || [];
  // Arranca en la primera que se puede pedir.
  const inicial = Math.max(0, opciones.findIndex((o) => o.avail > 0));
  const centrar = useRuleta(pista, items, inicial, opciones.length);

  const salir = (luego) => {
    if (saliendo) return;
    setSaliendo(true);
    setTimeout(luego, 320);
  };

  return createPortal(
    // Mientras elige, tocar fuera NO cierra: solo la X.
    <div className={`tz-fid-escena-fondo tz-epd-fondo ${saliendo ? "is-cerrando" : ""}`}>
      <EstilosRuleta />
      <style>{ESTILO}</style>
      <div className="tz-fid-carrusel tz-epd" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="tz-fid-cerrar" onClick={() => salir(onCerrar)} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tz-epd-pregunta">
          <span className="tz-epd-burbuja">
            {pregunta?.texto || "¿Cuál quieres?"}
            {pregunta?.cantidad > 1 && <b className="tz-epd-cant">×{pregunta.cantidad}</b>}
          </span>
          {total > 1 && (
            <span className="tz-epd-cuenta">
              {numero} de {total}
            </span>
          )}
        </div>
        <div className={`tz-fidk-pista ${opciones.length === 1 ? "is-unica" : ""}`} ref={pista}>
          {opciones.map((o, i) => {
            const agotado = !(o.avail > 0);
            return (
              <div
                key={o.item.id}
                ref={(el) => {
                  items.current[i] = el;
                }}
                className={`tz-fidk-item tz-epd-item ${agotado ? "is-agotado" : ""}`}
                style={{ animationDelay: `${i * 70}ms` }}
                onClick={(e) => {
                  // La del centro se elige al tocarla; la de un costado se centra.
                  const p = pista.current?.getBoundingClientRect();
                  const r = e.currentTarget.getBoundingClientRect();
                  const alCentro = p && Math.abs(r.left + r.width / 2 - (p.left + p.width / 2)) < r.width * 0.3;
                  if (alCentro && !agotado) salir(() => onElegir(o.item.id));
                  else centrar(i);
                }}
              >
                <div className="tz-epd-tarjeta">
                  <div className="tz-epd-foto">
                    <ProductImage item={o.item} editable={false} />
                  </div>
                  <strong className="tz-epd-nombre">{o.item.name}</strong>
                  <span className="tz-epd-precio">{formatSoles(o.precio)}</span>
                  {!agotado && (
                    <span className={`tz-epd-stock ${o.avail <= 3 ? "is-pocos" : ""}`}>
                      <i />
                      {Number.isFinite(o.avail)
                        ? o.avail <= 3
                          ? `¡Solo quedan ${o.avail}!`
                          : `Disponible · quedan ${o.avail}`
                        : "Disponible"}
                    </span>
                  )}
                  {agotado ? (
                    <span className="tz-epd-agotado">Agotado · sin stock</span>
                  ) : (
                    <button
                      type="button"
                      className="tz-epd-elegir"
                      onClick={(e) => {
                        e.stopPropagation();
                        salir(() => onElegir(o.item.id));
                      }}
                    >
                      <Check size={15} /> {pregunta?.cantidad > 1 ? `Agregar ${pregunta.cantidad}` : "Este quiero"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="tz-epd-nota">
          <ShoppingCart size={13} /> Toca el que quieres.
        </p>
        <div className="tz-epd-acciones">
          <button type="button" className="tz-epd-saltar" onClick={() => salir(onSaltar)}>
            <SkipForward size={14} /> Ninguno
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export const ESTILO = `
.tz-epd-fondo { z-index: 3550; }
.tz-epd-pregunta { display: flex; flex-direction: column; align-items: center; gap: 6px; margin: 0 40px 4px; text-align: center; }
.tz-epd-burbuja { position: relative; display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 18px;
  font-size: 15px; font-weight: 800; color: #e8fbff; background: rgba(12,9,26,.78); border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .6);
  box-shadow: 0 0 22px rgba(var(--cyan-rgb, 43,232,255), .35); animation: tz-epd-pop .5s cubic-bezier(.34,1.56,.64,1) both; }
.tz-epd-cant { padding: 2px 8px; border-radius: 999px; font-size: 12px; color: #03141a; background: var(--cyan, #2be8ff); }
.tz-epd-cuenta { font-size: 11.5px; font-weight: 800; color: rgba(255,255,255,.65); letter-spacing: .05em; }
@keyframes tz-epd-pop { from { opacity: 0; transform: translateY(-8px) scale(.85); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
.tz-epd .tz-fidk-pista { --ancho: min(230px, 62vw); }
.tz-epd-item { animation: tz-epd-entra .55s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-epd-entra { from { opacity: 0; translate: 0 26px; } to { opacity: 1; translate: 0 0; } }
.tz-epd-tarjeta { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 12px 14px; border-radius: 22px; text-align: center;
  background: linear-gradient(160deg, rgba(var(--cyan-rgb, 43,232,255), .14), rgba(182,33,255,.12)), rgba(12,9,26,.88);
  border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .45); box-shadow: 0 18px 40px rgba(0,0,0,.45), 0 0 26px rgba(var(--cyan-rgb, 43,232,255), .2);
  transition: box-shadow .3s ease, border-color .3s ease; }
.tz-epd-item:hover .tz-epd-tarjeta { border-color: var(--cyan, #2be8ff); box-shadow: 0 18px 40px rgba(0,0,0,.45), 0 0 34px rgba(var(--cyan-rgb, 43,232,255), .45); }
.tz-epd-item.is-agotado .tz-epd-tarjeta { filter: grayscale(.8); opacity: .7; }
.tz-epd-foto { width: 100%; display: flex; justify-content: center; }
.tz-epd-foto > * { width: 100% !important; max-width: 180px; aspect-ratio: 1; }
.tz-epd-nombre { font-size: 14.5px; font-weight: 900; color: #fff; line-height: 1.2; min-height: 2.4em; display: flex; align-items: center; }
.tz-epd-precio { font-size: 17px; font-weight: 900; color: var(--cyan, #2be8ff); text-shadow: 0 0 10px rgba(var(--cyan-rgb, 43,232,255), .6); }
.tz-epd-stock { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 800; color: #39ffb0; }
.tz-epd-stock i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor; animation: tz-epd-luz 1.6s ease-in-out infinite; }
.tz-epd-stock.is-pocos { color: #ffd23f; }
@keyframes tz-epd-luz { 50% { opacity: .45; transform: scale(.8); } }
.tz-epd-elegir { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 10px 12px; border-radius: 14px; border: 0;
  cursor: pointer; font: inherit; font-weight: 900; font-size: 13.5px; color: #03141a; background: linear-gradient(110deg, #2be8ff, #39ffb0);
  box-shadow: 0 0 18px rgba(43,232,255,.45); transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
.tz-epd-elegir:hover { transform: translateY(-2px) scale(1.03); box-shadow: 0 0 26px rgba(43,232,255,.7); }
.tz-epd-elegir:active { transform: scale(.95); }
.tz-epd-agotado { padding: 8px 12px; border-radius: 12px; font-size: 12.5px; font-weight: 800; color: #ff7aa8; border: 1px dashed rgba(255,47,158,.5); }
.tz-epd-nota { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 2px 0 0; font-size: 12.5px; color: rgba(255,255,255,.75); }
.tz-epd-acciones { display: flex; justify-content: center; }
.tz-epd-saltar { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 800;
  font-size: 13px; color: #fff; border: 1px solid rgba(255,255,255,.35); background: rgba(0,0,0,.35); transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
.tz-epd-saltar:active { transform: scale(.93); }
`;
