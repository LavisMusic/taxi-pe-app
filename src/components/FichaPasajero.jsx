import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Loader2, Car, CalendarDays, Clock, Route, Ban, Wallet, UserRound, Flag, Ruler } from "lucide-react";
import { supabase } from "../supabaseClient";
import InsigniaReputacion from "./InsigniaReputacion";
import { Estrellas } from "./Estrellas";

/* Ficha del pasajero (como la ficha del cliente en Caja Tonazo): se abre al
   tocar su nombre. Estrellas, barras y etiquetas, y su historia de viajes
   (con este conductor y en total). Sin teléfono: se ve su @usuario.
   RPC taxi_ficha_pasajero (20270111100000). */

const soles = (n) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fecha = (f) => (f ? new Date(f).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" }) : "—");
const usuario = (d) => (d?.nombre_usuario && !/^\d{6,}$/.test(d.nombre_usuario) ? `@${d.nombre_usuario}` : "");

function Avatar({ datos, nombre, className }) {
  if (datos?.foto_url) return <img src={datos.foto_url} alt="" className={`${className} is-foto`} />;
  const letra = (datos?.nombre || nombre || "").trim().slice(0, 1).toUpperCase();
  return <span className={className}>{letra || <UserRound size={18} />}</span>;
}

export function FichaPasajero({ pasajeroId, nombre, onClose }) {
  const [ficha, setFicha] = useState(null);
  const [error, setError] = useState("");
  const [dibujado, setDibujado] = useState(false);

  useEffect(() => {
    let vivo = true;
    const leer = async () => {
      const { data, error: e } = await supabase.rpc("taxi_ficha_pasajero", { p_pasajero_id: pasajeroId });
      if (!vivo) return;
      if (e) return setError("No se pudo abrir la ficha.");
      setFicha(data);
      setTimeout(() => vivo && setDibujado(true), 120);
    };
    leer();
    window.addEventListener("tz-reputacion-cambio", leer);
    return () => {
      vivo = false;
      window.removeEventListener("tz-reputacion-cambio", leer);
    };
  }, [pasajeroId]);

  const rep = ficha?.reputacion || {};
  const dist = rep.distribucion || {};
  const max = Math.max(1, ...[1, 2, 3, 4, 5].map((n) => Number(dist[n] || 0)));
  const h = ficha?.historia;

  return createPortal(
    <div className="tz-ficha-fondo" onClick={onClose}>
      <style>{ESTILO}</style>
      <div className="tz-ficha" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button type="button" className="tz-ficha-cerrar" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <Avatar datos={ficha} nombre={nombre} className="tz-ficha-avatar" />
        <h3>{ficha?.nombre || nombre || "Pasajero"}</h3>
        {usuario(ficha) && <p className="tz-ficha-tel">{usuario(ficha)}</p>}
        {error && <p className="tz-ficha-error">{error}</p>}
        {!ficha && !error && <Loader2 size={20} className="tz-spin" />}
        {ficha && (
          <>
            <InsigniaReputacion rep={rep} etiquetas={ficha.etiquetas} tipo="pasajero" id={ficha.id} />
            <div className="tz-ficha-rep">
              <div className="tz-ficha-prom">
                <strong>{rep.total >= 3 ? Number(rep.promedio).toFixed(1) : "—"}</strong>
                <Estrellas valor={rep.total >= 3 ? rep.promedio : 0} size={15} />
                <span>{rep.total === 1 ? "1 calificación" : `${rep.total || 0} calificaciones`}</span>
              </div>
              <ul className="tz-ficha-barras">
                {[5, 4, 3, 2, 1].map((n, i) => (
                  <li key={n}>
                    <span>{n}★</span>
                    <span className="tz-ficha-barra">
                      <span style={{ width: dibujado ? `${(Number(dist[n] || 0) / max) * 100}%` : 0, transitionDelay: `${i * 80}ms` }} />
                    </span>
                    <b>{Number(dist[n] || 0)}</b>
                  </li>
                ))}
              </ul>
            </div>
            {h && (
              <ul className="tz-ficha-datos">
                <li style={{ "--d": "0ms" }}>
                  <Route size={15} />
                  <b>{h.viajes_total}</b>
                  <span>viajes concretados</span>
                </li>
                {h.viajes_contigo != null && (
                  <li style={{ "--d": "60ms" }}>
                    <Car size={15} />
                    <b>{h.viajes_contigo}</b>
                    <span>viajes contigo</span>
                  </li>
                )}
                {/* Viajes aceptados que canceló, sobre concretados + cancelados. */}
                <li style={{ "--d": "120ms" }} className={Number(h.tasa_cancelacion) >= 20 ? "is-alerta" : ""}>
                  <Ban size={15} />
                  <b>{h.tasa_cancelacion == null ? "—" : `${h.tasa_cancelacion}%`}</b>
                  <span>
                    cancela{h.cancelados ? ` (${h.cancelados} ${h.cancelados === 1 ? "viaje" : "viajes"})` : ""}
                  </span>
                </li>
                <li style={{ "--d": "180ms" }}>
                  <CalendarDays size={15} />
                  <b>{fecha(h.desde)}</b>
                  <span>miembro desde</span>
                </li>
                <li style={{ "--d": "240ms" }} className={h.reportes_confirmados ? "is-alerta" : ""}>
                  <Flag size={15} />
                  <b>{h.reportes_confirmados ?? 0}</b>
                  <span>reportes confirmados</span>
                </li>
                <li style={{ "--d": "300ms" }}>
                  <Ruler size={15} />
                  <b>{h.km_habitual == null ? "—" : `${String(h.km_habitual).replace(".", ",")} km`}</b>
                  <span>distancia habitual</span>
                </li>
                <li style={{ "--d": "360ms" }}>
                  <Clock size={15} />
                  <b>{fecha(h.ultimo_viaje)}</b>
                  <span>último viaje</span>
                </li>
                {h.pagado_contigo != null && (
                  <li style={{ "--d": "420ms" }}>
                    <Wallet size={15} />
                    <b>{soles(h.pagado_contigo)}</b>
                    <span>pagado contigo</span>
                  </li>
                )}
              </ul>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

// Datos cortos para la tarjetita (se reusan entre tarjetas del mismo pasajero).
const cacheFicha = new Map();
function leerFichaCorta(id) {
  if (!cacheFicha.has(id)) {
    cacheFicha.set(
      id,
      supabase.rpc("taxi_ficha_pasajero", { p_pasajero_id: id }).then(
        ({ data }) => data || null,
        () => null
      )
    );
  }
  return cacheFicha.get(id);
}

// El nombre de un pasajero: al pasar el mouse (o al tocarlo en el celular)
// se despliega una tarjetita con su reputación; desde ahí se abre su ficha.
// como="span": dentro de otro botón (no se puede anidar un <button>).
export default function NombrePasajero({ pasajeroId, nombre, className = "", children, como = "button" }) {
  const [abierta, setAbierta] = useState(false);
  const [tarjeta, setTarjeta] = useState(false);
  const [datos, setDatos] = useState(undefined);
  const [pos, setPos] = useState(null);
  const ancla = useRef(null);
  const tAbrir = useRef(null);
  const tCerrar = useRef(null);

  const ubicar = () => {
    const r = ancla.current?.getBoundingClientRect();
    if (!r) return;
    const ancho = Math.min(270, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - ancho / 2, window.innerWidth - ancho - 12));
    const arriba = r.top > 190;
    setPos({ left, ancho, top: arriba ? null : r.bottom + 8, bottom: arriba ? window.innerHeight - r.top + 8 : null });
  };
  const mostrar = () => {
    clearTimeout(tCerrar.current);
    ubicar();
    setTarjeta(true);
    if (datos === undefined && pasajeroId) leerFichaCorta(String(pasajeroId)).then(setDatos);
  };
  const ocultarLuego = () => {
    clearTimeout(tAbrir.current);
    tCerrar.current = setTimeout(() => setTarjeta(false), 220);
  };

  useEffect(() => {
    if (!tarjeta) return undefined;
    const fuera = (e) => {
      if (!ancla.current?.contains(e.target) && !e.target.closest?.(".tz-tcli")) setTarjeta(false);
    };
    window.addEventListener("pointerdown", fuera);
    window.addEventListener("scroll", ubicar, true);
    return () => {
      window.removeEventListener("pointerdown", fuera);
      window.removeEventListener("scroll", ubicar, true);
    };
  }, [tarjeta]);
  useEffect(
    () => () => {
      clearTimeout(tAbrir.current);
      clearTimeout(tCerrar.current);
    },
    []
  );

  if (!pasajeroId) return <span className={className}>{children || nombre}</span>;
  const alTocar = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (tarjeta) setTarjeta(false);
    else mostrar();
  };
  const Etiqueta = como === "span" ? "span" : "button";
  const rep = datos?.reputacion || {};
  const nombreMostrado = datos?.nombre || nombre || "Pasajero";
  const h = datos?.historia;
  return (
    <>
      <style>{ESTILO_NOMBRE}</style>
      <Etiqueta
        ref={ancla}
        {...(como === "span"
          ? { role: "button", tabIndex: 0, onKeyDown: (e) => (e.key === "Enter" || e.key === " ") && alTocar(e) }
          : { type: "button" })}
        className={`tz-nombre-cliente-btn ${className}`}
        onClick={alTocar}
        onMouseEnter={() => {
          clearTimeout(tCerrar.current);
          tAbrir.current = setTimeout(mostrar, 200);
        }}
        onMouseLeave={ocultarLuego}
        title="Ver tarjeta del pasajero"
      >
        {children || nombre}
      </Etiqueta>
      {tarjeta &&
        pos &&
        createPortal(
          <div
            className={`tz-tcli ${pos.top != null ? "is-abajo" : "is-arriba"}`}
            style={{ left: pos.left, width: pos.ancho, top: pos.top ?? "auto", bottom: pos.bottom ?? "auto" }}
            onMouseEnter={() => clearTimeout(tCerrar.current)}
            onMouseLeave={ocultarLuego}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tz-tcli-cab">
              <Avatar datos={datos} nombre={nombreMostrado} className="tz-tcli-avatar" />
              <span className="tz-tcli-txt">
                <b>{nombreMostrado}</b>
                {usuario(datos) && <small>{usuario(datos)}</small>}
              </span>
            </div>
            {datos === undefined ? (
              <Loader2 size={16} className="tz-spin" />
            ) : datos ? (
              <div className="tz-tcli-rep">
                <Estrellas valor={rep.total >= 3 ? rep.promedio : 0} size={13} />
                <span>
                  {rep.total >= 3 ? Number(rep.promedio).toFixed(1) : "Aún sin reputación"}
                  {h ? ` · ${h.viajes_total} ${Number(h.viajes_total) === 1 ? "viaje" : "viajes"}` : ""}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              className="tz-tcli-btn"
              onClick={() => {
                setTarjeta(false);
                setAbierta(true);
              }}
            >
              Ver su perfil
            </button>
          </div>,
          document.body
        )}
      {abierta && <FichaPasajero pasajeroId={pasajeroId} nombre={nombre} onClose={() => setAbierta(false)} />}
    </>
  );
}

const ESTILO_NOMBRE = `
.tz-nombre-cliente-btn { padding: 0; border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; text-align: inherit;
  text-decoration: underline dotted rgba(43,232,255,0.6); text-underline-offset: 3px; transition: color .25s ease, text-shadow .25s ease; }
.tz-nombre-cliente-btn:hover { color: #2be8ff; text-shadow: 0 0 10px rgba(43,232,255,0.6); }
.tz-tcli { position: fixed; z-index: 8900; box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; padding: 12px;
  border-radius: 16px; color: var(--text, #eef); background: var(--panel-solid, #140d28); border: 1px solid rgba(43,232,255,0.45);
  box-shadow: 0 12px 34px rgba(0,0,0,0.5), 0 0 20px rgba(43,232,255,0.25); font-family: inherit; text-align: left;
  animation: tz-tcli-in .32s cubic-bezier(.34,1.56,.64,1) both; }
.tz-tcli.is-abajo { transform-origin: top center; }
.tz-tcli.is-arriba { transform-origin: bottom center; }
@keyframes tz-tcli-in { from { opacity: 0; transform: translateY(6px) scale(.94); } to { opacity: 1; transform: none; } }
.tz-tcli * { box-sizing: border-box; }
.tz-tcli-cab { display: flex; align-items: center; gap: 10px; }
.tz-tcli-avatar { flex: 0 0 auto; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; font-weight: 900;
  color: #2be8ff; background: rgba(43,232,255,0.1); border: 2px solid #2be8ff; box-shadow: 0 0 12px rgba(43,232,255,0.4); }
.tz-tcli-avatar.is-foto { object-fit: cover; padding: 0; }
.tz-tcli-txt { display: flex; flex-direction: column; min-width: 0; }
.tz-tcli-txt b { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tz-tcli-txt small { font-size: 11.5px; color: var(--text-dim, #9aa3b5); }
.tz-tcli-rep { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-dim, #9aa3b5); }
.tz-tcli-btn { padding: 8px 12px; border-radius: 999px; border: 1px solid #2be8ff; background: rgba(43,232,255,0.12); color: #2be8ff;
  font: inherit; font-size: 13px; font-weight: 800; cursor: pointer; box-shadow: 0 0 12px rgba(43,232,255,0.3);
  transition: transform .2s cubic-bezier(.34,1.56,.64,1), box-shadow .25s; }
.tz-tcli-btn:hover { box-shadow: 0 0 18px rgba(43,232,255,0.55); }
.tz-tcli-btn:active { transform: scale(.96); }
`;

const ESTILO = `
.tz-ficha-fondo { position: fixed; inset: 0; z-index: 9000; display: grid; place-items: center; padding: 16px;
  background: rgba(5,3,12,0.7); backdrop-filter: blur(6px); animation: tz-ficha-fade .3s ease both; }
.tz-ficha *, .tz-ficha *::before, .tz-ficha *::after { box-sizing: border-box; }
.tz-ficha { position: relative; box-sizing: border-box; width: min(420px, 100%); max-height: 94vh; overflow: hidden auto;
  scrollbar-width: none; display: flex; flex-direction: column;
  align-items: center; gap: 6px; padding: 18px 16px 16px; border-radius: 24px; text-align: center; color: var(--text);
  background: var(--panel-solid, #140d28); border: 1px solid rgba(43,232,255,0.35); box-shadow: 0 0 36px rgba(43,232,255,0.2);
  animation: tz-ficha-in .55s cubic-bezier(.34,1.56,.64,1) both; }
.tz-ficha h3 { margin: 4px 0 0; font-size: 19px; color: var(--text); }
.tz-ficha-cerrar { position: absolute; top: 10px; right: 10px; width: 32px; height: 32px; border-radius: 50%; border: 0; cursor: pointer;
  display: grid; place-items: center; color: var(--text-dim); background: rgba(255,255,255,0.06); transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
.tz-ficha-cerrar:hover { transform: rotate(90deg); }
.tz-ficha-avatar { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; font-size: 28px; font-weight: 900;
  color: #2be8ff; background: rgba(43,232,255,0.1); border: 2px solid #2be8ff; box-shadow: 0 0 20px rgba(43,232,255,0.45);
  animation: tz-ficha-avatar .7s .1s cubic-bezier(.34,1.56,.64,1) both; }
.tz-ficha-avatar.is-foto { object-fit: cover; }
.tz-ficha-tel { margin: -4px 0 2px; font-size: 12.5px; color: var(--text-dim); letter-spacing: .04em; }
.tz-ficha-error { margin: 0; font-size: 13px; color: var(--danger, #ff5470); }
.tz-ficha::-webkit-scrollbar { display: none; }
.tz-ficha-rep { width: 100%; display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: 10px; align-items: center; padding: 10px;
  border-radius: 16px; background: rgba(255,216,74,0.05); border: 1px solid rgba(255,216,74,0.22); }
.tz-ficha-prom { display: flex; flex-direction: column; align-items: center; gap: 3px; }
.tz-ficha-prom strong { font-size: 32px; line-height: 1; color: #ffd84a; text-shadow: 0 0 14px rgba(255,216,74,0.5); }
.tz-ficha-prom span { font-size: 11px; color: var(--text-dim); }
.tz-ficha-barras { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.tz-ficha-barras li { display: grid; grid-template-columns: 24px 1fr 20px; align-items: center; gap: 6px; font-size: 11px; color: var(--text-dim); }
.tz-ficha-barras b { color: var(--text); text-align: right; }
.tz-ficha-barra { height: 7px; border-radius: 99px; background: rgba(255,255,255,0.07); overflow: hidden; }
.tz-ficha-barra span { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #ff9500, #ffd84a);
  box-shadow: 0 0 8px rgba(255,216,74,0.5); transition: width 1s cubic-bezier(.34,1.4,.64,1); }
.tz-ficha-datos { list-style: none; margin: 2px 0 0; padding: 0; width: 100%; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.tz-ficha-datos li { flex: 0 1 calc((100% - 12px) / 3); min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 7px 4px; text-align: center; border-radius: 14px;
  background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); font-size: 11px; color: var(--text-dim);
  animation: tz-ficha-in .5s var(--d) cubic-bezier(.34,1.56,.64,1) both; }
.tz-ficha-datos svg { color: #2be8ff; }
.tz-ficha-datos b { font-size: 14px; color: var(--text); }
.tz-ficha-datos li.is-alerta { border-color: rgba(255,149,0,0.45); background: rgba(255,149,0,0.07); }
.tz-ficha-datos li.is-alerta svg { color: #ff9500; }
@keyframes tz-ficha-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes tz-ficha-in { from { opacity: 0; transform: translateY(16px) scale(.92); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes tz-ficha-avatar { from { opacity: 0; transform: scale(.3) rotate(-20deg); } to { opacity: 1; transform: none; } }
`;
