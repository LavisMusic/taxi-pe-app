import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2, MapPin, MessageCircle, Navigation, Zap } from "lucide-react";
import { supabase } from "../supabaseClient";
import MapaGoogle from "./MapaGoogle";
import { MAPBOX_TILE_URL, MAPBOX_ATTRIBUTION } from "../lib/mapboxConfig";
import { metros, textoDistancia, useGoogleMapas } from "../lib/googleMapas";
import { buildWhatsappLink } from "../lib/whatsapp";

// «Puntos de recarga» (Soporte, solo conductores): dónde atienden los
// recolectores aprobados (taxi_puntos_recarga, 20270118100000). Mapa con
// sus puntos y, debajo, la lista del más cercano al más lejano con «Cómo
// llegar» (Google Maps) y su WhatsApp.

const PIN = { className: "tz-radar-marker-wrap", html: '<span class="tz-radar-marker tz-punto-recarga-pin">⚡</span>', iconSize: [30, 30], iconAnchor: [15, 15] };
const YO = { className: "tz-radar-marker-wrap", html: '<span class="tz-punto-recarga-yo"></span>', iconSize: [16, 16], iconAnchor: [8, 8] };

function Encuadrar({ puntos }) {
  const map = useMap();
  const clave = puntos.map((p) => `${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if (!puntos.length) return;
    if (puntos.length === 1) map.setView([puntos[0].lat, puntos[0].lng], 15);
    else map.fitBounds(L.latLngBounds(puntos.map((p) => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return null;
}

export default function PuntosRecarga() {
  const [puntos, setPuntos] = useState(null);
  const [yo, setYo] = useState(null);
  const [foco, setFoco] = useState(null);
  const google = useGoogleMapas();

  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_puntos_recarga").then(({ data, error }) => {
      if (vivo) setPuntos(error ? [] : data || []);
    });
    navigator.geolocation?.getCurrentPosition(
      (p) => vivo && setYo({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
    return () => {
      vivo = false;
    };
  }, []);

  const lista = useMemo(
    () =>
      (puntos || [])
        .map((p) => ({ ...p, dist: yo ? metros(yo, p) : null }))
        .sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0)),
    [puntos, yo]
  );

  if (puntos == null) return <Loader2 size={20} className="tz-spin" />;
  if (!lista.length) return <p className="tz-config-nota">Todavía no hay puntos de recarga cerca. Vuelve a mirar pronto.</p>;

  const verFoco = foco ? lista.find((p) => p.id === foco) : null;
  const encuadre = verFoco ? [verFoco, yo].filter(Boolean) : [...lista.slice(0, 5), yo].filter(Boolean);
  const centro = verFoco || yo || lista[0];

  return (
    <div className="tz-puntos-recarga">
      {google === "ok" ? (
        <MapaGoogle
          className="tz-mapa-viaje tz-puntos-recarga-mapa"
          centro={centro}
          zoom={14}
          encuadre={encuadre}
          marcadores={[
            ...lista.map((p) => ({ key: p.id, lat: p.lat, lng: p.lng, html: PIN.html, className: PIN.className, tam: PIN.iconSize, ancla: PIN.iconAnchor, onClick: () => setFoco(p.id) })),
            ...(yo ? [{ key: "yo", lat: yo.lat, lng: yo.lng, html: YO.html, className: YO.className, tam: YO.iconSize, ancla: YO.iconAnchor }] : []),
          ]}
        />
      ) : (
        <MapContainer center={[centro.lat, centro.lng]} zoom={14} className="tz-mapa-viaje tz-puntos-recarga-mapa" zoomControl={false}>
          <TileLayer attribution={MAPBOX_ATTRIBUTION} url={MAPBOX_TILE_URL} />
          <Encuadrar puntos={encuadre} />
          {lista.map((p) => (
            <Marker key={p.id} position={[p.lat, p.lng]} icon={L.divIcon(PIN)} eventHandlers={{ click: () => setFoco(p.id) }} />
          ))}
          {yo && <Marker position={[yo.lat, yo.lng]} icon={L.divIcon(YO)} />}
        </MapContainer>
      )}
      <ul className="tz-puntos-recarga-lista">
        {lista.map((p, i) => {
          const wsp = buildWhatsappLink(p.telefono, "Hola, quiero recargar en tu punto de recarga de Taxi-PE.");
          return (
            <li key={p.id} className={foco === p.id ? "is-foco" : ""} style={{ "--d": `${i * 50}ms` }} onClick={() => setFoco(p.id)}>
              <span className="tz-puntos-recarga-foto">{p.foto_url ? <img src={p.foto_url} alt="" /> : <Zap size={16} />}</span>
              <span className="tz-puntos-recarga-datos">
                <b>{p.nombre || "Punto de recarga"}</b>
                <small>
                  <MapPin size={11} /> {p.referencia || "Sin referencia"}
                  {p.dist != null && ` · ${textoDistancia(p.dist)}`}
                </small>
              </span>
              <a
                className="tz-puntos-recarga-btn"
                href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                aria-label="Cómo llegar"
              >
                <Navigation size={15} />
              </a>
              {wsp && (
                <a className="tz-puntos-recarga-btn is-wsp" href={wsp} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} aria-label="Escribirle por WhatsApp">
                  <MessageCircle size={15} />
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
