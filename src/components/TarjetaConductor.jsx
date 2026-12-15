import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Loader2, PackageCheck, Car, ExternalLink } from "lucide-react";
import { supabase } from "../supabaseClient";
import InsigniaReputacion from "./InsigniaReputacion";
import ReputacionDe from "./ReputacionDe";
import { useReputacion } from "../lib/reputacion";

/* Ficha del conductor (copia de TarjetaRepartidor de Caja Tonazo): al pasar el
   mouse sobre sus estrellas (o tocarlas en el celular) se despliega su
   reputación, entregas y descripción, con un enlace a su página completa en
   Taxi-PE. Así la lista de repartidores no se satura.
   `nombre`: el nombre también abre el visor (tarjetas del mapa del negocio),
   y sin calificaciones se lee «Aún sin reputación» en vez de un hueco. */

const cache = new Map();

export function leerPerfil(id) {
  if (!cache.has(id)) {
    cache.set(
      id,
      supabase.rpc("taxi_perfil_conductor", { p_clave: id }).then(({ data }) => data || null, () => null)
    );
  }
  return cache.get(id);
}

// `soloNombre`: solo el nombre subrayado (cabeceras de chat, avisos de
// asignación), sin estrellas debajo. `como="span"`: dentro de otro botón
// (filas de chats), para no anidar botones.
export default function TarjetaConductor({ conductorId, nombre = null, soloNombre = false, como = "button" }) {
  const navigate = useNavigate();
  const { rep } = useReputacion("conductor", conductorId);
  const sinEstrellas = Number(rep?.total || 0) < 3;
  const [abierta, setAbierta] = useState(false);
  const [perfil, setPerfil] = useState(undefined);
  const [pos, setPos] = useState(null);
  const ancla = useRef(null);
  const tCerrar = useRef(null);
  const tAbrir = useRef(null);

  const ubicar = () => {
    const r = ancla.current?.getBoundingClientRect();
    if (!r) return;
    const ancho = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - ancho / 2, window.innerWidth - ancho - 12));
    const abajo = r.bottom + 8 + 260 < window.innerHeight;
    setPos({ left, ancho, top: abajo ? r.bottom + 8 : null, bottom: abajo ? null : window.innerHeight - r.top + 8 });
  };

  const abrir = () => {
    clearTimeout(tCerrar.current);
    ubicar();
    setAbierta(true);
    if (perfil === undefined) leerPerfil(conductorId).then(setPerfil);
  };
  const cerrarLuego = () => {
    clearTimeout(tAbrir.current);
    tCerrar.current = setTimeout(() => setAbierta(false), 220);
  };

  useEffect(() => {
    if (!abierta) return undefined;
    const fuera = (e) => {
      if (!ancla.current?.contains(e.target) && !e.target.closest?.(".tz-trep")) setAbierta(false);
    };
    window.addEventListener("pointerdown", fuera);
    window.addEventListener("scroll", ubicar, true);
    return () => {
      window.removeEventListener("pointerdown", fuera);
      window.removeEventListener("scroll", ubicar, true);
    };
  }, [abierta]);

  if (!conductorId) return nombre ? <>{nombre}</> : null;
  const Ancla = como;

  return (
    <>
      <style>{ESTILO}</style>
      <Ancla
        {...(como === "button" ? { type: "button" } : { role: "button", tabIndex: 0 })}
        ref={ancla}
        className={`tz-trep-ancla ${nombre ? "is-con-nombre" : ""} ${soloNombre ? "is-solo-nombre" : ""}`}
        onMouseEnter={() => { clearTimeout(tCerrar.current); tAbrir.current = setTimeout(abrir, 180); }}
        onMouseLeave={cerrarLuego}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); abierta ? setAbierta(false) : abrir(); }}
        onKeyDown={(e) => { if (como !== "button" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); abierta ? setAbierta(false) : abrir(); } }}
        title={nombre ? "Ver su ficha" : "Ver reputación del conductor"}
      >
        {nombre && <span className="tz-trep-nombre">{nombre}</span>}
        {soloNombre && nombre ? null : nombre && sinEstrellas ? (
          <span className="tz-trep-fila">
            <ReputacionDe tipo="conductor" id={conductorId} tamano="chico" mostrar="etiquetas" />
            <em className="tz-trep-sin">Aún sin reputación</em>
          </span>
        ) : (
          <ReputacionDe tipo="conductor" id={conductorId} tamano="chico" />
        )}
      </Ancla>
      {abierta && pos &&
        createPortal(
          <div
            className={`tz-trep ${pos.top != null ? "is-abajo" : "is-arriba"}`}
            style={{ left: pos.left, width: pos.ancho, top: pos.top ?? "auto", bottom: pos.bottom ?? "auto" }}
            onMouseEnter={() => clearTimeout(tCerrar.current)}
            onMouseLeave={cerrarLuego}
          >
            {perfil === undefined ? (
              <Loader2 size={18} className="tz-spin" />
            ) : perfil === null ? (
              <p className="tz-trep-vacio">No se pudo leer su perfil.</p>
            ) : (
              <>
                <div className="tz-trep-cab">
                  <span className="tz-trep-foto">{perfil.foto_url ? <img src={perfil.foto_url} alt="" /> : <Car size={18} />}</span>
                  <span>
                    <b>{perfil.nombre}</b>
                    {perfil.placa && <small>Placa {perfil.placa}</small>}
                  </span>
                </div>
                <InsigniaReputacion rep={perfil.reputacion} etiquetas={perfil.etiquetas} tipo="conductor" id={conductorId} />
                <div className="tz-trep-datos">
                  <span><PackageCheck size={13} /> {perfil.entregas} entregas</span>
                  <span><Car size={13} /> {perfil.viajes} viajes</span>
                </div>
                {perfil.descripcion && <p className="tz-trep-desc">{perfil.descripcion}</p>}
                <button
                  type="button"
                  className="tz-trep-link"
                  onClick={() => navigate(`/conductores/${perfil.nombre_usuario || perfil.id}`)}
                >
                  <ExternalLink size={13} /> Ver perfil completo
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

const ESTILO = `
.tz-trep-ancla { padding: 0; border: 0; background: transparent; cursor: pointer; border-radius: 999px;
  transition: transform .3s cubic-bezier(.34,1.56,.64,1), filter .3s ease; }
.tz-trep-ancla:hover { transform: scale(1.06); filter: brightness(1.15); }
.tz-trep-ancla.is-con-nombre { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; color: inherit; font-family: inherit; }
.tz-trep-ancla.is-con-nombre:hover { transform: translateX(2px); }
.tz-trep-ancla.is-solo-nombre { display: inline-flex; vertical-align: baseline; font-size: inherit; }
.tz-trep-ancla.is-solo-nombre .tz-trep-nombre { font-size: inherit; font-weight: inherit; color: inherit; }
.tz-trep-nombre { font-size: 14px; font-weight: 800; color: #fff; text-decoration: underline dotted color-mix(in srgb, var(--c, #2be8ff) 70%, transparent);
  text-underline-offset: 3px; }
.tz-trep-fila { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 5px; }
.tz-trep-fila .tz-rep:empty { display: none; }
.tz-trep-sin { font-size: 11.5px; font-style: italic; color: #9fb3c8; }
.tz-trep { position: fixed; z-index: 100500; display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 18px;
  color: var(--text, #f4f2ff); background: var(--panel-solid, #140d28); border: 1px solid rgba(43,232,255,0.4);
  box-shadow: 0 0 26px rgba(43,232,255,0.25), 0 14px 34px rgba(0,0,0,0.45); text-align: left; }
.tz-trep.is-abajo { transform-origin: top center; animation: tz-trep-in .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-trep.is-arriba { transform-origin: bottom center; animation: tz-trep-in .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-trep-cab { display: flex; align-items: center; gap: 10px; }
.tz-trep-cab b { display: block; font-size: 14px; }
.tz-trep-cab small { font-size: 11px; font-weight: 800; letter-spacing: .06em; color: #ff2f9e; }
.tz-trep-foto { width: 40px; height: 40px; border-radius: 50%; overflow: hidden; display: grid; place-items: center; flex-shrink: 0;
  border: 2px solid #2be8ff; box-shadow: 0 0 12px rgba(43,232,255,0.45); color: #2be8ff; background: #14101f; }
.tz-trep-foto img { width: 100%; height: 100%; object-fit: cover; }
.tz-trep-datos { display: flex; gap: 12px; font-size: 12px; color: var(--text-dim, #9c93c2); }
.tz-trep-datos span { display: inline-flex; align-items: center; gap: 4px; }
.tz-trep-datos svg { color: #2be8ff; }
.tz-trep-desc { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--text, #f4f2ff); display: -webkit-box; -webkit-line-clamp: 4;
  -webkit-box-orient: vertical; overflow: hidden; }
.tz-trep-link { padding: 0; border: 0; background: none; cursor: pointer; font-family: inherit; align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 800; color: #2be8ff;
  text-decoration: none; transition: text-shadow .25s ease; }
.tz-trep-link:hover { text-shadow: 0 0 10px rgba(43,232,255,0.7); }
.tz-trep-vacio { margin: 0; font-size: 12.5px; color: var(--text-dim, #9c93c2); }
@keyframes tz-trep-in { from { opacity: 0; transform: scale(.85) translateY(-6px); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
`;
export const ESTILO_TARJETA = ESTILO;
