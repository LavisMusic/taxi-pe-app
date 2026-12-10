import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MapContainer, TileLayer, Marker, ZoomControl, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, X, Check, Loader2, LocateFixed } from "lucide-react";
import { MAPBOX_TOKEN, MAPBOX_TILE_URL, MAPBOX_ATTRIBUTION } from "../lib/mapboxConfig";

// Mapa en pantalla completa para FIJAR un punto exacto — MISMO archivo en
// Taxi-PE y Caja (src/components/MapaFijarPunto.jsx). Lo usan las
// sucursales de la Caja (punto A del delivery) y las localidades del admin
// de Taxi-PE. Se fija tocando el mapa, arrastrando la bandera, con «mi
// ubicación» o pegando coordenadas (también un enlace de Google Maps).
//
// Props: titulo, inicial {lat,lng} | null, centro [lat,lng] (si no hay
// inicial), logo (url: va sobre la bandera), onGuardar({lat,lng}) → texto
// de error o null, onCerrar.

const OSM = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

// "-11.12, -75.35", "-11.12 -75.35" o un enlace con "@-11.12,-75.35" / "q=…".
export function leerCoordenadas(texto) {
  const m = String(texto || "").match(/(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

const fmt = (p) => (p ? `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` : "");

function escapar(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function icono(logo) {
  return L.divIcon({
    className: "tz-fijar-pin-wrap",
    html:
      '<div class="tz-fijar-pin">' +
      (logo ? `<span class="tz-fijar-logo"><img src="${escapar(logo)}" alt="" /></span>` : "") +
      '<span class="tz-fijar-bandera">🚩</span><span class="tz-fijar-punto"></span></div>',
    iconSize: [64, logo ? 96 : 52],
    iconAnchor: [32, logo ? 96 : 52],
  });
}

function AlTocar({ onTocar }) {
  useMapEvents({ click: (e) => onTocar({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export default function MapaFijarPunto({ titulo = "Fijar ubicación", inicial = null, centro = [-12.0464, -77.0428], logo = null, onGuardar, onCerrar }) {
  const [punto, setPunto] = useState(inicial && inicial.lat != null ? { lat: Number(inicial.lat), lng: Number(inicial.lng) } : null);
  const [texto, setTexto] = useState(fmt(punto));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const mapaRef = useRef(null);
  const pin = useMemo(() => icono(logo), [logo]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", tecla);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cerrar = () => {
    if (cerrando) return;
    setCerrando(true);
    setTimeout(() => onCerrar?.(), 260);
  };

  const mover = (p, volar = false) => {
    setPunto(p);
    setTexto(fmt(p));
    setError("");
    if (volar) mapaRef.current?.flyTo([p.lat, p.lng], Math.max(mapaRef.current.getZoom(), 17), { duration: 0.9 });
  };

  const alEscribir = (v) => {
    setTexto(v);
    const p = leerCoordenadas(v);
    if (p) mover(p, true);
  };

  const usarGps = () => {
    if (!navigator.geolocation) return setError("Este dispositivo no da su ubicación.");
    setBuscandoGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscandoGps(false);
        mover({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true);
      },
      () => {
        setBuscandoGps(false);
        setError("No se pudo obtener tu ubicación.");
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const guardar = async () => {
    if (!punto) return setError("Toca el mapa o pega las coordenadas.");
    setGuardando(true);
    const err = await onGuardar?.(punto);
    setGuardando(false);
    if (err) setError(err);
    else cerrar();
  };

  const inicio = punto ? [punto.lat, punto.lng] : centro;

  return createPortal(
    <div className={`tz-fijar ${cerrando ? "is-cerrando" : ""}`} role="dialog" aria-modal="true" aria-label={titulo}>
      <style>{ESTILOS}</style>
      <MapContainer
        center={inicio}
        zoom={punto ? 17 : 14}
        zoomControl={false}
        className="tz-fijar-mapa"
        ref={(m) => {
          mapaRef.current = m;
          if (m) setTimeout(() => m.invalidateSize(), 320);
        }}
      >
        <ZoomControl position="bottomright" />
        <TileLayer url={MAPBOX_TOKEN ? MAPBOX_TILE_URL : OSM} attribution={MAPBOX_TOKEN ? MAPBOX_ATTRIBUTION : OSM_ATRIB} />
        <AlTocar onTocar={(p) => mover(p)} />
        {punto && (
          <Marker
            position={[punto.lat, punto.lng]}
            icon={pin}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const ll = e.target.getLatLng();
                mover({ lat: ll.lat, lng: ll.lng });
              },
            }}
          />
        )}
      </MapContainer>

      <div className="tz-fijar-arriba">
        <div className="tz-fijar-titulo">
          <strong>{titulo}</strong>
          <button type="button" className="tz-fijar-x" onClick={cerrar} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <label className="tz-fijar-campo">
          <Crosshair size={16} />
          <input
            type="text"
            inputMode="decimal"
            placeholder="Pega las coordenadas (-11.12, -75.35)"
            value={texto}
            onChange={(e) => alEscribir(e.target.value)}
            onPaste={(e) => {
              const p = leerCoordenadas(e.clipboardData.getData("text"));
              if (p) {
                e.preventDefault();
                mover(p, true);
              }
            }}
            aria-label="Coordenadas"
          />
          <button type="button" className="tz-fijar-gps" onClick={usarGps} aria-label="Usar mi ubicación" title="Usar mi ubicación">
            {buscandoGps ? <Loader2 size={16} className="tz-spin" /> : <LocateFixed size={16} />}
          </button>
        </label>
        {!punto && <p className="tz-fijar-ayuda">Toca el mapa donde está el lugar exacto.</p>}
      </div>

      <div className="tz-fijar-abajo">
        {error && <p className="tz-fijar-error">{error}</p>}
        <button type="button" className="tz-fijar-guardar" onClick={guardar} disabled={guardando || !punto}>
          {guardando ? <Loader2 size={18} className="tz-spin" /> : <Check size={18} />} Guardar ubicación
        </button>
      </div>
    </div>,
    document.body
  );
}

const ESTILOS = `
.tz-fijar { position: fixed; inset: 0; z-index: 4000; background: #0a0716; font-family: 'Rajdhani', system-ui, sans-serif; font-weight: 600;
  animation: tz-fijar-in .5s cubic-bezier(.34,1.56,.64,1) both; transform-origin: 50% 60%; }
.tz-fijar.is-cerrando { animation: tz-fijar-out .26s ease-in both; }
@keyframes tz-fijar-in { from { opacity: 0; transform: scale(.94); } to { opacity: 1; transform: none; } }
@keyframes tz-fijar-out { to { opacity: 0; transform: scale(.96); } }
.tz-fijar, .tz-fijar * { box-sizing: border-box; }
.tz-fijar-mapa { position: absolute; inset: 0; height: 100%; width: 100%; background: #0a0716; }
.tz-fijar-arriba { position: absolute; z-index: 1000; top: calc(env(safe-area-inset-top, 0px) + 12px); left: 12px; right: 12px;
  max-width: 520px; margin: 0 auto; display: flex; flex-direction: column; gap: 8px; pointer-events: none;
  animation: tz-fijar-baja .55s .08s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-fijar-baja { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: none; } }
.tz-fijar-arriba > * { pointer-events: auto; }
.tz-fijar-titulo { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 8px 8px 14px; border-radius: 14px;
  background: rgba(10,7,22,.86); border: 1px solid rgba(43,232,255,.35); box-shadow: 0 0 18px rgba(43,232,255,.18); color: #f4f2ff; backdrop-filter: blur(6px); }
.tz-fijar-titulo strong { font-size: 15px; letter-spacing: .02em; }
.tz-fijar-x, .tz-fijar-gps { flex: 0 0 auto; width: 34px; height: 34px; display: grid; place-items: center; border-radius: 10px; cursor: pointer;
  background: transparent; border: 1px solid rgba(255,255,255,.18); color: #f4f2ff; transition: transform .35s cubic-bezier(.34,1.56,.64,1), border-color .2s, color .2s; }
.tz-fijar-x:active, .tz-fijar-gps:active { transform: scale(.88); }
.tz-fijar-gps { border-color: rgba(43,232,255,.45); color: #2be8ff; }
.tz-fijar-campo { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 12px; border-radius: 14px; color: #2be8ff;
  background: rgba(10,7,22,.86); border: 1px solid rgba(43,232,255,.45); box-shadow: 0 0 16px rgba(43,232,255,.2); backdrop-filter: blur(6px); }
.tz-fijar-campo input { flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; color: #f4f2ff; font: inherit; font-size: 15px; padding: 6px 0; }
.tz-fijar-campo input::placeholder { color: rgba(244,242,255,.45); }
.tz-fijar-ayuda { margin: 0; align-self: center; padding: 5px 12px; border-radius: 999px; font-size: 13px; color: #f4f2ff;
  background: rgba(10,7,22,.8); border: 1px solid rgba(255,210,61,.45); animation: tz-fijar-brilla 2.2s ease-in-out infinite; }
@keyframes tz-fijar-brilla { 50% { box-shadow: 0 0 14px rgba(255,210,61,.35); } }
.tz-fijar-abajo { position: absolute; z-index: 1000; left: 12px; right: 70px; bottom: calc(env(safe-area-inset-bottom, 0px) + 22px);
  max-width: 420px; margin: 0 auto; display: flex; flex-direction: column; align-items: stretch; gap: 8px;
  animation: tz-fijar-sube .55s .12s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes tz-fijar-sube { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
.tz-fijar-error { margin: 0; padding: 6px 12px; border-radius: 10px; font-size: 13px; color: #ff6b8b; background: rgba(10,7,22,.86); border: 1px solid rgba(255,62,110,.45); }
.tz-fijar-guardar { display: flex; align-items: center; justify-content: center; gap: 8px; height: 50px; border-radius: 16px; cursor: pointer;
  border: 0; font: inherit; font-weight: 800; font-size: 16px; letter-spacing: .03em; color: #0a0716;
  background: linear-gradient(90deg, #39ffb0, #2be8ff); box-shadow: 0 0 22px rgba(57,255,176,.4);
  transition: transform .35s cubic-bezier(.34,1.56,.64,1), opacity .2s, box-shadow .3s; }
.tz-fijar-guardar:active { transform: scale(.95); }
.tz-fijar-guardar:disabled { opacity: .45; box-shadow: none; cursor: default; }
.tz-fijar .leaflet-control-zoom { margin-bottom: calc(env(safe-area-inset-bottom, 0px) + 22px) !important; }
.tz-fijar-pin-wrap { background: none; border: 0; }
.tz-fijar-pin { position: relative; width: 64px; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
  animation: tz-fijar-cae .55s cubic-bezier(.34,1.56,.64,1) both; transform-origin: 50% 100%; }
@keyframes tz-fijar-cae { from { transform: translateY(-18px) scale(.6); opacity: 0; } to { transform: none; opacity: 1; } }
.tz-fijar-logo { width: 44px; height: 44px; border-radius: 50%; overflow: hidden; background: #0a0716; border: 2px solid #ffd23d;
  box-shadow: 0 0 14px rgba(255,210,61,.55); margin-bottom: 2px; }
.tz-fijar-logo img { width: 100%; height: 100%; object-fit: contain; display: block; }
.tz-fijar-bandera { font-size: 34px; line-height: 1; transform: translateX(10px); filter: drop-shadow(0 0 8px rgba(255,210,61,.65)); }
.tz-fijar-punto { width: 10px; height: 10px; border-radius: 50%; background: #ffd23d; box-shadow: 0 0 0 0 rgba(255,210,61,.6);
  margin-top: -3px; animation: tz-fijar-pulso 1.8s ease-out infinite; }
@keyframes tz-fijar-pulso { 0% { box-shadow: 0 0 0 0 rgba(255,210,61,.65); } 100% { box-shadow: 0 0 0 14px rgba(255,210,61,0); } }
`;
