import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ChevronDown, ChevronUp, Loader2, Maximize2 } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { canalEntrega } from "../../hooks/useEntregasRepartidor";
import { MAPBOX_TILE_URL, MAPBOX_ATTRIBUTION } from "../../lib/mapboxConfig";
import { MAPA_NIVEL_COLOR } from "../../lib/nivelServicio";
import RutaNeon, { divIconLuz, marcadorGoogle, useConexionRuta } from "../RutaNeon";
import MapaGoogle from "../MapaGoogle";
import NavegacionVoz from "../NavegacionVoz";
import RutasConductor from "../RutasConductor";
import { metros, textoDistancia, textoMinutos, useGoogleMapas, useRutaViva } from "../../lib/googleMapas";
import { iconoTienda } from "../../lib/marcadorTienda";

// Mapa en vivo de la entrega — MISMO estilo que el mapa del chat de un
// viaje en curso (MapaViaje.jsx): contenedor `tz-mapa-viaje`, pines
// chicos (26px), encuadre automático a los puntos visibles, toggle
// "Ocultar mapa". El pin del repartidor usa el ícono de categoría que
// asignó el Admin (coloreado por nivel_servicio) — sin el contador de
// asientos (esto es recolección de productos, no pasajeros) NI el
// badge LIBRE/EN CARRERA que tenía antes: ese badge mostraba
// `conductores.estado`, el switch de disponibilidad para VIAJES —
// ajeno a esta entrega, y cambia solo (el conductor lo toca a mano
// para pasajeros) sin que tenga nada que ver con aceptar/entregar el
// pedido. Mostrarlo acá confundía, como si "aceptar la entrega" fuera
// lo que lo ponía "en carrera".

// Especificaciones (no L.divIcon directo): divIconLuz les agrega la luz
// del repartidor cuando la conexión los alcanza (RutaNeon.jsx).
const ICONO_DESTINO = {
  className: "tz-radar-marker-wrap",
  html: '<span class="tz-radar-marker tz-radar-marker-destino">🚩</span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14], // al centro: la línea de la ruta empieza/termina en el medio
};

// Cliente compartiendo su ubicación en vivo: su personita con un pulso.
const ICONO_CLIENTE_VIVO = {
  className: "tz-radar-marker-wrap",
  html: '<span class="tz-radar-marker tz-radar-marker-destino tz-entrega-cliente-vivo">🙋</span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
};

// iconoUrl "cargando": todavía no llegó (no se muestra el 🚖 un momento).
function iconoRepartidor(color, iconoUrl) {
  const vehiculo = iconoUrl && iconoUrl !== "cargando"
    ? `<img class="tz-radar-marker-mini-img" src="${iconoUrl}" alt="" style="--tz-marker-color:${color}" />`
    : iconoUrl === "cargando"
      ? `<span class="tz-radar-marker" style="--tz-marker-color:${color};visibility:hidden"></span>`
      : `<span class="tz-radar-marker" style="--tz-marker-color:${color}">🚖</span>`;
  return {
    className: "tz-radar-marker-wrap",
    html: `<div class="tz-entrega-marker-group">${vehiculo}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  };
}

function encuadrar(map, puntos) {
  const validos = puntos.filter(Boolean);
  if (validos.length >= 2) {
    map.fitBounds(
      validos.map((p) => [p.lat, p.lng]),
      { padding: [40, 40], maxZoom: 16 }
    );
  } else if (validos.length === 1) {
    map.setView([validos[0].lat, validos[0].lng], 15, { animate: true });
  }
}

// Encuadra a los puntos visibles (repartidor + destino) SOLO la primera
// vez que hay suficientes — después de eso el repartidor puede mover y
// hacer zoom en el mapa a su gusto sin que cada tick de GPS nuevo se lo
// pise. El botón "Centrar" (recentrarTick) es la única forma de volver
// a encuadrar después de esa primera vez.
function AjustarVista({ puntos, recentrarTick }) {
  const map = useMap();
  const yaAjustado = useRef(false);

  useEffect(() => {
    if (yaAjustado.current) return;
    if (puntos.filter(Boolean).length === 0) return;
    encuadrar(map, puntos);
    yaAjustado.current = true;
  }, [puntos, map]);

  useEffect(() => {
    if (recentrarTick === 0) return;
    encuadrar(map, puntos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentrarTick]);

  return null;
}

function frescura(atMs) {
  if (!atMs) return { txt: "sin ubicación", clase: "tz-fresh-none" };
  const s = Math.round((Date.now() - atMs) / 1000);
  if (s < 45) return { txt: "en vivo", clase: "tz-fresh-live" };
  if (s < 3600) return { txt: `hace ${Math.round(s / 60)} min`, clase: "tz-fresh-stale" };
  return { txt: `hace ${Math.round(s / 3600)} h`, clase: "tz-fresh-stale" };
}

// `tienda` ({ nombre, logo }): la sucursal con el logo del negocio en un círculo.
export default function MapaEntrega({ entregaId, conductorId = null, destino = null, origen = null, posInicial = null, estado = null, tienda = null, client = supabase, onDistancia = null }) {
  const [repartidor, setRepartidor] = useState(
    posInicial && typeof posInicial.lat === "number" ? { lat: posInicial.lat, lng: posInicial.lng } : null
  );
  const [marcador, setMarcador] = useState({ iconoUrl: "cargando", nivel: "economico", estado: null });
  const [oculto, setOculto] = useState(false);
  const [clienteVivo, setClienteVivo] = useState(null);
  const [posAt, setPosAt] = useState(posInicial?.at ? new Date(posInicial.at).getTime() : 0);
  const [recentrarTick, setRecentrarTick] = useState(0);
  const ultimo = useRef(0);
  const canalRef = useRef(null);
  const rutaRef = useRef(null);
  const google = useGoogleMapas();
  const usarGoogle = google === "ok";

  // Re-render del chip de frescura cada 20 s.
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 20000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!conductorId) return;
    let cancel = false;
    client.rpc("rpc_conductor_marcador", { p_conductor_id: conductorId }).then(({ data }) => {
      if (cancel) return;
      if (!data || !data[0]) return setMarcador((m) => ({ ...m, iconoUrl: null }));
      setMarcador({
        iconoUrl: data[0].icono_url || null,
        nivel: data[0].nivel_servicio || "economico",
        estado: data[0].estado || null,
      });
    });
    return () => {
      cancel = true;
    };
  }, [conductorId, client]);

  useEffect(() => {
    if (!entregaId) return;
    const ch = client
      .channel(canalEntrega(entregaId))
      .on("broadcast", { event: "gps" }, ({ payload }) => {
        if (typeof payload?.lat !== "number" || typeof payload?.lng !== "number") return;
        if (payload.t && payload.t < ultimo.current) return;
        ultimo.current = payload.t || Date.now();
        setRepartidor({ lat: payload.lat, lng: payload.lng });
        setPosAt(Date.now());
      })
      // El cliente comparte su ubicación en tiempo real (botón "Tiempo
      // real" de su seguimiento en Caja): su personita en vez de la banderita.
      .on("broadcast", { event: "cliente_gps" }, ({ payload }) => {
        if (typeof payload?.lat !== "number" || typeof payload?.lng !== "number") return;
        setClienteVivo({ lat: payload.lat, lng: payload.lng });
      })
      .on("broadcast", { event: "cliente_gps_off" }, () => setClienteVivo(null))
      // El repartidor calcula la ruta de Google y la comparte: la tienda y
      // el cliente (Caja) la ven sin gastar otra consulta.
      .on("broadcast", { event: "pedir_ruta" }, () => rutaRef.current?.republicar())
      .subscribe();
    canalRef.current = ch;
    return () => {
      if (canalRef.current === ch) canalRef.current = null;
      client.removeChannel(ch);
    };
  }, [entregaId, client]);

  const color = MAPA_NIVEL_COLOR[marcador.nivel] || MAPA_NIVEL_COLOR.economico;
  // Con el cliente en vivo, la ruta y el encuadre van a donde está él.
  const destinoRuta = clienteVivo || destino;
  const puntos = [repartidor, destinoRuta, origen];
  const centro = repartidor || destino || origen || { lat: -12.0464, lng: -77.0428 };
  const ubicando = !repartidor;
  const fr = frescura(posAt);

  // Línea neón (RutaNeon.jsx): antes de recoger, repartidor → tienda con
  // la previa tienda → cliente; en camino, repartidor → cliente.
  const enRuta = estado === "en_ruta";
  const asignada = estado === "aceptado" || enRuta;
  const hastaRuta = asignada ? (enRuta ? destinoRuta : origen) : null;
  const previaRuta = asignada && !enRuta && origen && destinoRuta ? [origen, destinoRuta] : null;
  const { luces, dibujoKey } = useConexionRuta(!!(repartidor && hastaRuta), enRuta ? 1 : 0);
  const luzOrigen = enRuta ? luces >= 3 : luces >= 2;
  const luzDestino = enRuta ? luces >= 2 : luces >= 3;
  const iconoRep = useMemo(
    () => divIconLuz(iconoRepartidor(color, marcador.iconoUrl), color, luces >= 1),
    [color, marcador.iconoUrl, luces >= 1] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const iconoOrigen = useMemo(
    () => divIconLuz(iconoTienda({ nombre: tienda?.nombre, logo: tienda?.logo, tam: 34 }), color, luzOrigen),
    [color, luzOrigen, tienda?.nombre, tienda?.logo]
  );
  const iconoDestino = useMemo(() => divIconLuz(ICONO_DESTINO, color, luzDestino), [color, luzDestino]);
  const iconoClienteVivo = useMemo(() => divIconLuz(ICONO_CLIENTE_VIVO, color, luzDestino), [color, luzDestino]);

  // Google Maps: ruta por las calles + llegada estimada (antes de recoger,
  // la misma consulta trae el tramo tienda → cliente).
  const ruta = useRutaViva({
    client,
    activo: usarGoogle && !!(repartidor && hastaRuta),
    etapa: enRuta ? "cliente" : "tienda",
    desde: repartidor,
    hasta: hastaRuta,
    despues: previaRuta ? destinoRuta : null,
    emisor: true,
    alPublicar: (payload) => {
      const ch = canalRef.current;
      if (!ch) return;
      try {
        if (ch.state === "joined") ch.send({ type: "broadcast", event: "ruta", payload });
        else ch.httpSend?.("ruta", payload)?.catch?.(() => {});
      } catch {
        /* el próximo recálculo la vuelve a mandar */
      }
    },
    clave: entregaId ? `entrega:${entregaId}` : null,
  });
  // «Rutas» en el mapa chico abre el mapa ampliado y busca las rutas ahí.
  const [abrirFull, setAbrirFull] = useState(0);
  rutaRef.current = ruta;
  const eta = ruta.vista?.eta_s;
  // Cuánto le falta al repartidor hasta el punto de esta etapa (la tienda o
  // el cliente): por las calles si hay ruta de Google; si no, en línea recta.
  const faltaM = ruta.vista?.restante_m ?? (repartidor && hastaRuta ? metros(repartidor, hastaRuta) : null);
  const faltaRedondo = faltaM == null ? null : Math.round(faltaM / 10) * 10;
  useEffect(() => {
    onDistancia?.(faltaRedondo);
  }, [faltaRedondo]); // eslint-disable-line react-hooks/exhaustive-deps
  const marcadoresGoogle = usarGoogle
    ? [
        origen && marcadorGoogle("tienda", origen, iconoTienda({ nombre: tienda?.nombre, logo: tienda?.logo, tam: 34 }), color, luzOrigen, 1),
        destino && !clienteVivo && marcadorGoogle("destino", destino, ICONO_DESTINO, color, luzDestino, 1),
        clienteVivo && marcadorGoogle("cliente", clienteVivo, ICONO_CLIENTE_VIVO, color, luzDestino, 2),
        repartidor && marcadorGoogle("repartidor", repartidor, iconoRepartidor(color, marcador.iconoUrl), color, luces >= 1, 3),
      ].filter(Boolean)
    : [];
  // Encima del mapa (también en la pantalla completa): llegada y «Rutas».
  const capasGoogle = (full) => (
    <>
      {eta != null && !(full && ruta.alternativas) && (
        <div className="tz-gm-eta" key={enRuta ? "c" : "t"}>
          {enRuta ? "Al cliente en" : "A la tienda en"} <b>{textoMinutos(eta)}</b>
          <small>· {textoDistancia(ruta.vista.restante_m)}</small>
        </div>
      )}
      {ruta.esperando && (
        <div className="tz-gm-eta tz-gm-trazando">
          <Loader2 size={12} className="tz-spin" /> Trazando la ruta…
        </div>
      )}
      {/* Voz: solo con el mapa en pantalla grande (se desmonta al cerrarlo). */}
      {full && <NavegacionVoz pasos={ruta.ruta?.pasos} desde={repartidor} oculta={!!ruta.alternativas} />}
      {repartidor && hastaRuta && (
        <RutasConductor
          flotante={full}
          alternativas={ruta.alternativas}
          actual={ruta.ruta}
          vista={ruta.vista}
          onAbrir={() => {
            ruta.pedirAlternativas();
            if (!full) setAbrirFull((n) => n + 1);
          }}
          onElegir={(r) => {
            ruta.fijar(r);
            ruta.cerrarAlternativas();
          }}
          onCerrar={ruta.cerrarAlternativas}
        />
      )}
    </>
  );

  return (
    <div className="tz-entrega-mapa-wrap">
      <div className="tz-entrega-mapa-bar">
        <span aria-hidden="true" />
        <button type="button" className="tz-entrega-mapa-toggle" onClick={() => setOculto((v) => !v)}>
          {oculto ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          {oculto ? "Mostrar mapa" : "Ocultar mapa"}
        </button>
        <span className={`tz-fresh ${fr.clase}`}>{fr.txt}</span>
      </div>

      {!oculto && (
        <div style={{ position: "relative" }}>
          {ubicando && (
            <div className="tz-mapa-viaje-loading tz-mapa-viaje-loading-overlay">
              <Loader2 size={14} className="tz-spin" />
              <span>Ubicando al repartidor…</span>
            </div>
          )}
          <button
            type="button"
            className="tz-mapa-viaje-recentrar"
            onClick={() => setRecentrarTick((n) => n + 1)}
            aria-label="Volver a vista amplia"
            title="Volver a vista amplia"
          >
            <Maximize2 size={15} />
          </button>
          {usarGoogle ? (
            <>
              <MapaGoogle
                className="tz-mapa-viaje"
                centro={centro}
                marcadores={marcadoresGoogle}
                ruta={ruta.vista?.puntos || (repartidor && hastaRuta && !ruta.esperando ? [repartidor, hastaRuta] : null)}
                previa={ruta.vista?.previa || (ruta.esperando ? null : previaRuta)}
                alternativas={Array.isArray(ruta.alternativas) ? ruta.alternativas.map((r) => r.puntos) : null}
                abrirTick={abrirFull}
                onCerrarFull={ruta.cerrarAlternativas}
                color={color}
                dibujoKey={dibujoKey}
                encuadre={puntos}
                modoEncuadre="primera"
                recentrarTick={recentrarTick}
                ampliarCorrido
                capas={capasGoogle}
              />
              {capasGoogle(false)}
            </>
          ) : (
          <MapContainer
            center={[centro.lat, centro.lng]}
            zoom={15}
            className="tz-mapa-viaje"
            zoomControl={false}
            scrollWheelZoom
          >
            <AjustarVista puntos={puntos} recentrarTick={recentrarTick} />
            <TileLayer attribution={MAPBOX_ATTRIBUTION} url={MAPBOX_TILE_URL} />
            <RutaNeon desde={repartidor} hasta={hastaRuta} previa={previaRuta} color={color} dibujoKey={dibujoKey} />
            {origen && <Marker position={[origen.lat, origen.lng]} icon={iconoOrigen} />}
            {destino && !clienteVivo && <Marker position={[destino.lat, destino.lng]} icon={iconoDestino} />}
            {clienteVivo && <Marker position={[clienteVivo.lat, clienteVivo.lng]} icon={iconoClienteVivo} />}
            {repartidor && <Marker position={[repartidor.lat, repartidor.lng]} icon={iconoRep} />}
          </MapContainer>
          )}
        </div>
      )}
    </div>
  );
}
