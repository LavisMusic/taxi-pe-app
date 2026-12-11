import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import RutaNeon, { divIconLuz, marcadorGoogle, useConexionRuta } from "./RutaNeon";
import MapaGoogle from "./MapaGoogle";
import RutasConductor from "./RutasConductor";
import { textoDistancia, textoMinutos, useGoogleMapas, useRutaViva } from "../lib/googleMapas";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Loader2 } from "lucide-react";
import { supabase } from "../supabaseClient";
import { REMITENTE_PASAJERO } from "../hooks/useChatMensajes";
import { canalViaje, CANAL_VIAJE_PRIVADO } from "../hooks/useGpsBroadcaster";
import { distanciaMetros } from "../lib/haversine";
import { useWakeLock } from "../hooks/useWakeLock";
import { COORD_DEFAULT } from "../hooks/useLocalidades";
import { MAPBOX_TILE_URL, MAPBOX_ATTRIBUTION } from "../lib/mapboxConfig";
import { COLOR_PASAJERO_MAPA } from "../lib/nivelServicio";

// Especificaciones de los íconos (no L.divIcon directo): divIconLuz les
// agrega la luz del conductor cuando la conexión los alcanza.
function iconoPunto(color, emoji) {
  return {
    className: "tz-radar-marker-wrap",
    html: `<span class="tz-radar-marker" style="--tz-marker-color:${color}">${emoji}</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  };
}

// Panel de Categorías e Íconos: mismo criterio que iconoVehiculo() en
// RadarGlobal.jsx — si el Admin configuró un ícono para la categoría de
// este conductor, se usa esa imagen en vez del 🚖 genérico. Tamaño
// acorde a este mapa (mucho más chico que el del Radar — 26px, no
// 48px, ver el comentario de iconSize más abajo).
function iconoPuntoImagen(color, url) {
  return {
    className: "tz-radar-marker-wrap",
    html: `<img class="tz-radar-marker-mini-img" src="${url}" alt="" style="--tz-marker-color:${color}" />`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  };
}

// Verde neón fijo — a propósito nunca se confunde con MAPA_NIVEL_COLOR
// (esos son colores de CATEGORÍA del vehículo; este es "esto es una
// persona, no un auto"). Desaparece del todo al ser recogido
// (ocultarPasajero, ver más abajo).
// La persona solo aparece con «Tiempo real» (su GPS en vivo); el punto de
// recojo fijado es la bandera, y la llegada del viaje, la de cuadros.
const ICONO_PASAJERO = iconoPunto(COLOR_PASAJERO_MAPA, "🧍");
const ICONO_RECOJO = {
  className: "tz-radar-marker-wrap",
  html: `<span class="tz-radar-marker tz-radar-marker-destino" style="--tz-marker-color:${COLOR_PASAJERO_MAPA}">🚩</span>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
};
const ICONO_DESTINO = {
  className: "tz-radar-marker-wrap",
  html: '<span class="tz-radar-marker tz-radar-marker-destino">🏁</span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14], // al centro: la línea de la ruta empieza/termina en el medio
};
// Sin un punto en vivo del pasajero por este tiempo: «señal perdida».
const VIVO_PERDIDO_MS = 20000;

// Encuadra el mapa para que los pines que haya siempre queden a la
// vista — MapContainer solo usa `center`/`zoom` al montar, no
// reacciona solo cuando llega un pin nuevo o se mueve uno existente.
// Extirpación Total de OSRM: ya no hay ninguna ruta trazada que
// encuadrar — el cálculo vuelve a ser SOLO sobre los pines visibles
// (origen/conductor/destino), sin el caso especial de "hay una
// Polyline, encuadrá todo su trayecto" que existía antes.
function AjustarVista({ puntos }) {
  const map = useMap();
  useEffect(() => {
    if (puntos.length >= 2) {
      map.fitBounds(
        L.latLngBounds(puntos.map((p) => [p.lat, p.lng])),
        { padding: [30, 30], maxZoom: 16 }
      );
    } else if (puntos.length === 1) {
      map.setView([puntos[0].lat, puntos[0].lng], 15);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(puntos), map]);
  return null;
}

// Estado 2 de la Fase 3 — mapa privado de UNA carrera puntual. Vive en
// el panel superior del chat (ChatWindow.jsx) mientras viajeIniciado
// sea true, para los dos roles. El mapa (el `<MapContainer>` en sí)
// SIEMPRE se renderiza, incluso sin ninguna posición todavía — antes un
// spinner de texto reemplazaba el mapa entero mientras no hubiera
// centro, lo que en 'en_transito' (pin del pasajero oculto, ver
// `ocultarPasajero`) podía quedarse pegado si la primera posición del
// conductor tardaba en llegar; ahora el "Ubicando…" es un overlay chico
// ENCIMA del mapa, nunca lo tapa del todo.
//
// Quién transmite qué en `viaje-${conductorId}-${pasajeroId}`:
//   - El Conductor ya lo hace aparte con useGpsBroadcaster.js (mientras
//     esté 'En Carrera', sin depender de tener este mapa abierto) — acá
//     solo hace falta ESCUCHARLO, con el formato exacto de la Fase 3
//     ({lat,lng}, sin más).
//   - El Pasajero transmite la suya acá mismo, marcada con
//     role:'pasajero' para no confundirla con la del conductor.
//
// `destino` ({lat,lon}, Fase de Negociación/Ruta): si se conoce (el
// pasajero eligió un lugar en el Buscador antes de mandar la seña, ver
// ChatModal.jsx), se dibuja el pin de bandera. Extirpación Total de
// OSRM: ya NO se traza ninguna ruta interna hacia ahí — el mapa solo
// muestra los pines de origen/conductor/destino; la navegación real la
// hace el Conductor con Google Maps/Waze (ver los botones en
// ChatWindow.jsx), no esta app.
//
// `onCercaDeDestino(distanciaMetros|null)`: se llama cada vez que se
// recalcula la distancia auto-destino — ChatWindow.jsx decide ahí si
// dispara el aviso de proximidad y el reciclaje del botón de Cancelar.
// `onDistanciaPasajero(distanciaMetros|null)`: la OTRA distancia (Regla
// de Doble Proximidad) — auto al punto de recojo del pasajero, la que
// habilita el botón "Pasajero Recogido" en ChatWindow.jsx.
// `onConductorLocalizado(bool)`: avisa cuándo el pin del conductor ya
// tiene datos — ChatWindow.jsx lo usa para apagar el spinner de
// "Buscando..." y cambiar a "Conductor en camino" del lado Pasajero.
export default function MapaViaje({
  conductorId,
  pasajeroId,
  remitentePropio,
  ocultarPasajero = false,
  destino = null,
  origenPasajero = null,
  // Pasajero: su propia posición en vivo (solo con «Tiempo real»).
  posicionVivaPropia = null,
  // Conductor: estado del «Tiempo real» del pasajero (null = apagado,
  // 'buscando' | 'ok' | 'perdido').
  onEstadoPasajeroVivo,
  colorCategoria = "#00ffff",
  iconoCategoriaUrl = null,
  onCercaDeDestino,
  onDistanciaPasajero,
  onConductorLocalizado,
}) {
  // Posición EN VIVO del pasajero (solo si activó «Tiempo real»).
  const [vivoRemoto, setVivoRemoto] = useState(null);
  const [estadoVivo, setEstadoVivo] = useState(null);
  const ultimoVivoRef = useRef(0);
  const [posicionConductor, setPosicionConductor] = useState(null);
  const soyPasajero = remitentePropio === REMITENTE_PASAJERO;
  const canalRef = useRef(null);
  const google = useGoogleMapas();
  const usarGoogle = google === "ok";

  // Mientras este mapa está montado (chat/viaje abierto) mantiene la
  // pantalla encendida — así el watchPosition de más abajo no se
  // suspende al bloquearse el celular. Ver useWakeLock.js.
  useWakeLock(true);
  // El vehículo se pinta con el color de SU categoría (VIP/Premium/
  // Ejecutivo/Económico) — antes quedaba fijo en cian sin importar la
  // categoría real, acá se arma en cada render con el color que llega
  // por prop (no puede ser una constante de módulo, depende del
  // conductor de este hilo puntual). Panel de Categorías e Íconos: si
  // el Admin configuró un ícono propio para la categoría del VEHÍCULO
  // (Mototaxi/Minivan/etc. — no confundir con nivel_servicio, que es lo
  // que da `colorCategoria`), reemplaza al 🚖 acá también, igual que ya
  // pasa en el Radar — antes solo estaba conectado ahí.
  const specConductor = iconoCategoriaUrl ? iconoPuntoImagen(colorCategoria, iconoCategoriaUrl) : iconoPunto(colorCategoria, "🚖");

  // Canal privado de la carrera — UN SOLO efecto para escuchar Y
  // transmitir, de los DOS lados, desde el segundo uno en que este
  // componente se monta (que ahora es "apenas se abre el chat", ver
  // ChatWindow.jsx — ya no depende de que exista ninguna oferta
  // aceptada). Antes esto estaba partido en dos efectos: uno abría el
  // canal y escuchaba (y el Pasajero transmitía ahí mismo), pero la
  // transmisión del CONDUCTOR vivía en un efecto aparte que NO tocaba
  // el canal — solo actualizaba su propio estado local. La transmisión
  // real del conductor dependía de useGpsBroadcaster.js, que solo abre
  // el canal privado cuando `estado === 'ocupado'` (recién después de
  // Aceptar) — durante la negociación (oferta pendiente, conductor
  // todavía 'activo') ese hook nunca transmitía acá, y el Pasajero
  // perdía la señal apenas entraba al chat. Ahora el propio Conductor
  // transmite desde ACÁ, sin condición de fase — useGpsBroadcaster.js
  // sigue transmitiendo aparte una vez aceptado (redundante pero
  // inofensivo, mismo canal/formato).
  useEffect(() => {
    if (!conductorId || !pasajeroId || !navigator.geolocation) return undefined;

    const channel = supabase.channel(canalViaje(conductorId, pasajeroId), CANAL_VIAJE_PRIVADO);
    canalRef.current = channel;
    // Ruta de Google: la calcula el conductor y la comparte acá (el
    // pasajero no gasta otra consulta); quien entra tarde la pide.
    channel.on("broadcast", { event: "ruta" }, ({ payload }) => {
      if (soyPasajero) rutaRef.current.recibir(payload);
    });
    channel.on("broadcast", { event: "pedir_ruta" }, () => {
      if (!soyPasajero) rutaRef.current.republicar();
    });
    channel.on("broadcast", { event: "gps_update" }, ({ payload }) => {
      if (typeof payload?.lat !== "number" || typeof payload?.lng !== "number") return;
      const punto = { lat: payload.lat, lng: payload.lng };
      if (payload.role === "pasajero") {
        if (!soyPasajero) {
          ultimoVivoRef.current = Date.now();
          setVivoRemoto(punto);
          setEstadoVivo("ok");
        }
      } else if (soyPasajero) {
        setPosicionConductor(punto);
      }
    });
    // «Tiempo real» del pasajero: prendido (todavía sin punto) y apagado.
    channel.on("broadcast", { event: "pasajero_vivo" }, ({ payload }) => {
      if (soyPasajero) return;
      if (payload?.activo) {
        setEstadoVivo((e) => (e === "ok" ? e : "buscando"));
      } else {
        setEstadoVivo(null);
        setVivoRemoto(null);
      }
    });
    channel.subscribe((estado) => {
      if (estado === "SUBSCRIBED" && soyPasajero) channel.send({ type: "broadcast", event: "pedir_ruta", payload: {} });
    });

    // El GPS del pasajero ya NO se transmite solo: únicamente con
    // «Tiempo real» (ChatWindow.jsx). Acá transmite el conductor.
    const watchId = soyPasajero
      ? null
      : navigator.geolocation.watchPosition(
          (pos) => {
            const punto = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setPosicionConductor(punto);
            channel.send({ type: "broadcast", event: "gps_update", payload: punto });
          },
          () => {},
          // Fix Precisión GPS: `maximumAge: 0` — sin caché, cada punto que
          // se transmite en el mapa del viaje EN CURSO es una lectura
          // fresca del chip GPS real, no una posición de red guardada.
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        );

    return () => {
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      if (canalRef.current === channel) canalRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [conductorId, pasajeroId, soyPasajero]);

  // Bug de mapa "atascado" esperando datos (mismo hueco arquitectónico
  // que ya se corrigió en useRadarPublico.js para el Radar público,
  // ahora acá para el mapa privado de UNA carrera): el canal de arriba
  // es 100% Broadcast — si el Conductor recién abrió el chat y su GPS
  // todavía no tuvo un tick nuevo (celular quieto un momento,
  // useGpsBroadcaster.js recién arrancando), el Pasajero se quedaba sin
  // nada que pintar hasta que llegara el primer broadcast. Como
  // useGpsBroadcaster.js ya guarda la última posición conocida del
  // Conductor en `conductores.ultima_lat/ultima_lng` (con throttle),
  // acá se hace un fetch inicial para sembrar `posicionConductor` de
  // una — el Broadcast de arriba lo mantiene fresco después, esto solo
  // cubre la carga inicial.
  useEffect(() => {
    if (!soyPasajero || !conductorId) return undefined;
    let cancelado = false;
    (async () => {
      // Vista pública: el pasajero ya no lee la tabla de conductores.
      const { data, error } = await supabase.from("conductores_publicos").select("ultima_lat, ultima_lng").eq("id", conductorId).maybeSingle();
      if (cancelado || error || !data) return;
      if (data.ultima_lat != null && data.ultima_lng != null) {
        // Funcional con `prev`: si ya llegó algo más fresco por
        // Broadcast mientras este fetch estaba en vuelo, no lo pisa.
        setPosicionConductor((prev) => prev ?? { lat: data.ultima_lat, lng: data.ultima_lng });
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [soyPasajero, conductorId]);

  // Fix del Atasco del Conductor — la mitad simétrica del fix de
  // arriba: el punto de recojo del Pasajero (Punto de Recojo,
  // `origen_lat`/`origen_lng` en chat_mensajes, ver ChatModal.jsx/
  // ChatWindow.jsx) ya viene resuelto por PROP desde `mensajes` — ni
  // siquiera hace falta un fetch aparte acá, ChatWindow.jsx ya lo tenía
  // cargado. Solo importa del lado del Conductor (`!soyPasajero`): el
  // Pasajero ya conoce su propia posición en vivo por su propio GPS,
  // no necesita este respaldo.
  // Señal perdida: si el pasajero tiene «Tiempo real» prendido y no llega
  // un punto nuevo en VIVO_PERDIDO_MS, se avisa (y vuelve sola al llegar).
  useEffect(() => {
    if (soyPasajero || estadoVivo !== "ok") return undefined;
    const t = setInterval(() => {
      if (Date.now() - ultimoVivoRef.current > VIVO_PERDIDO_MS) setEstadoVivo("perdido");
    }, 3000);
    return () => clearInterval(t);
  }, [soyPasajero, estadoVivo]);
  useEffect(() => {
    onEstadoPasajeroVivo?.(ocultarPasajero ? null : estadoVivo);
  }, [estadoVivo, ocultarPasajero, onEstadoPasajeroVivo]);

  // El recojo fijado (bandera) y, si hay, el pasajero en vivo (persona).
  const recojo = useMemo(
    () => (origenPasajero ? { lat: origenPasajero.lat, lng: origenPasajero.lon } : null),
    [origenPasajero?.lat, origenPasajero?.lon] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const vivo = soyPasajero ? posicionVivaPropia : estadoVivo === "perdido" ? null : vivoRemoto;
  // A dónde va el conductor: al pasajero en vivo si lo comparte; si no, a
  // la bandera.
  const posicionPasajero = vivo || recojo;

  // Ya a bordo: los pines del pasajero dejan de existir para el mapa (ni se
  // renderizan ni cuentan para encuadrar la vista) — de acá en más solo
  // importa el movimiento del vehículo.
  const pasajeroVisible = ocultarPasajero ? null : vivo;
  const recojoVisible = ocultarPasajero ? null : recojo;

  // Le avisa a ChatWindow.jsx cuándo el pin del conductor YA tiene
  // datos (Fase 2) — ahí decide si sigue mostrando "Buscando..." con
  // spinner o pasa a "Conductor en camino" sin spinner.
  useEffect(() => {
    onConductorLocalizado?.(!!posicionConductor);
  }, [posicionConductor, onConductorLocalizado]);

  // Proximidad al destino (Haversine) — ChatWindow.jsx decide qué hacer
  // con el número (aviso al chat, reciclar el botón). null si falta
  // conductor o destino, para que quien escucha sepa distinguir "no se
  // puede calcular" de "0 metros".
  useEffect(() => {
    if (!onCercaDeDestino) return;
    if (!posicionConductor || !destino) {
      onCercaDeDestino(null);
      return;
    }
    onCercaDeDestino(distanciaMetros(posicionConductor.lat, posicionConductor.lng, destino.lat, destino.lon));
  }, [posicionConductor, destino, onCercaDeDestino]);

  // Regla de Doble Proximidad — la OTRA distancia: auto al punto de
  // recojo (posicionPasajero SIN filtrar por ocultarPasajero, a
  // propósito — esto solo importa ANTES de recogerlo, cuando el pin
  // todavía es visible igual). Habilita "Pasajero Recogido" recién a
  // <100m, ver ChatWindow.jsx.
  useEffect(() => {
    if (!onDistanciaPasajero) return;
    if (!posicionConductor || !posicionPasajero) {
      onDistanciaPasajero(null);
      return;
    }
    onDistanciaPasajero(distanciaMetros(posicionConductor.lat, posicionConductor.lng, posicionPasajero.lat, posicionPasajero.lng));
  }, [posicionConductor, posicionPasajero, onDistanciaPasajero]);

  const puntosParaEncuadre = [pasajeroVisible, recojoVisible, posicionConductor, destino ? { lat: destino.lat, lng: destino.lon } : null].filter(
    Boolean
  );
  const centro = posicionConductor || pasajeroVisible || recojoVisible || (destino ? { lat: destino.lat, lng: destino.lon } : null) || {
    lat: COORD_DEFAULT[0],
    lng: COORD_DEFAULT[1],
  };
  const ubicando = !posicionConductor && !pasajeroVisible && !recojoVisible;

  // Línea neón (este mapa solo se monta con el viaje ya aceptado): antes
  // de recoger, conductor → pasajero con la previa pasajero → destino; ya
  // a bordo, conductor → destino. Las luces: conductor, su próximo punto
  // y el tercero.
  const destinoLL = destino ? { lat: destino.lat, lng: destino.lon } : null;
  const hastaRuta = ocultarPasajero ? destinoLL : posicionPasajero;
  const previaRuta = !ocultarPasajero && posicionPasajero && destinoLL ? [posicionPasajero, destinoLL] : null;
  const { luces, dibujoKey } = useConexionRuta(!!(posicionConductor && hastaRuta), ocultarPasajero ? 1 : 0);
  const luzDestino = ocultarPasajero ? luces >= 2 : luces >= 3;
  const iconoConductor = useMemo(
    () => divIconLuz(specConductor, colorCategoria, luces >= 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [specConductor.html, colorCategoria, luces >= 1]
  );
  const iconoPasajero = useMemo(() => divIconLuz(ICONO_PASAJERO, colorCategoria, luces >= 2), [colorCategoria, luces >= 2]); // eslint-disable-line react-hooks/exhaustive-deps
  const iconoRecojo = useMemo(() => divIconLuz(ICONO_RECOJO, colorCategoria, luces >= 2), [colorCategoria, luces >= 2]); // eslint-disable-line react-hooks/exhaustive-deps
  const iconoDestino = useMemo(() => divIconLuz(ICONO_DESTINO, colorCategoria, luzDestino), [colorCategoria, luzDestino]);

  // Google Maps: ruta por las calles + llegada estimada (sin clave, Leaflet
  // con la línea recta de siempre). Antes de recoger, el mismo pedido trae
  // también el tramo pasajero → destino.
  const ruta = useRutaViva({
    client: supabase,
    activo: usarGoogle && !!(posicionConductor && hastaRuta),
    etapa: ocultarPasajero ? "destino" : "recojo",
    desde: posicionConductor,
    hasta: hastaRuta,
    despues: previaRuta ? destinoLL : null,
    emisor: !soyPasajero,
    alPublicar: (payload) => canalRef.current?.send({ type: "broadcast", event: "ruta", payload }),
    clave: `viaje:${conductorId}:${pasajeroId}`,
  });
  // «Rutas» en el mapa chico abre el mapa ampliado y busca las rutas ahí.
  const [abrirFull, setAbrirFull] = useState(0);
  const rutaRef = useRef(ruta);
  rutaRef.current = ruta;
  const eta = ruta.vista?.eta_s;
  const textoEta =
    eta == null
      ? null
      : ocultarPasajero
        ? soyPasajero
          ? "Llegan al destino en"
          : "Al destino en"
        : soyPasajero
          ? "Tu conductor llega en"
          : "Llegas al pasajero en";
  const marcadoresGoogle = usarGoogle
    ? [
        destino && marcadorGoogle("destino", destinoLL, ICONO_DESTINO, colorCategoria, luzDestino, 1),
        recojoVisible && marcadorGoogle("recojo", recojoVisible, ICONO_RECOJO, colorCategoria, luces >= 2, 2),
        pasajeroVisible && marcadorGoogle("pasajero", pasajeroVisible, ICONO_PASAJERO, colorCategoria, luces >= 2, 3),
        posicionConductor && marcadorGoogle("conductor", posicionConductor, specConductor, colorCategoria, luces >= 1, 4),
      ].filter(Boolean)
    : [];
  // Mientras llega la de Google, ninguna línea (no la recta un instante).
  const rutaRecta = posicionConductor && hastaRuta && !ruta.esperando ? [posicionConductor, hastaRuta] : null;
  const alternativasDibujo = Array.isArray(ruta.alternativas) ? ruta.alternativas.map((r) => r.puntos) : null;
  // Encima del mapa (también en la pantalla completa): llegada y «Rutas».
  const capasGoogle = (full) => (
    <>
      {textoEta && !(full && ruta.alternativas) && (
        <div className="tz-gm-eta" key={textoEta}>
          {textoEta} <b>{textoMinutos(eta)}</b>
          <small>· {textoDistancia(ruta.vista.restante_m)}</small>
        </div>
      )}
      {ruta.esperando && (
        <div className="tz-gm-eta tz-gm-trazando">
          <Loader2 size={12} className="tz-spin" /> Trazando la ruta…
        </div>
      )}
      {!soyPasajero && posicionConductor && hastaRuta && (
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
    <div style={{ position: "relative" }}>
      {ubicando && (
        <div className="tz-mapa-viaje-loading tz-mapa-viaje-loading-overlay">
          <Loader2 size={14} className="tz-spin" />
          <span>Ubicando…</span>
        </div>
      )}
      {usarGoogle ? (
        <>
          <MapaGoogle
            className="tz-mapa-viaje"
            centro={centro}
            marcadores={marcadoresGoogle}
            ruta={ruta.vista?.puntos || rutaRecta}
            previa={ruta.vista?.previa || (ruta.esperando ? null : previaRuta)}
            alternativas={alternativasDibujo}
            abrirTick={abrirFull}
            onCerrarFull={ruta.cerrarAlternativas}
            color={colorCategoria}
            dibujoKey={dibujoKey}
            encuadre={puntosParaEncuadre}
            modoEncuadre="siempre"
            gestos="cooperative"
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
        scrollWheelZoom={false}
      >
        <AjustarVista puntos={puntosParaEncuadre} />
        {/* Migración Mapbox (Fase 1): estilo 'dark-v11' — combina con el
           resto de la UI neón de esta app, reemplaza al tile claro de
           OpenStreetMap. */}
        <TileLayer attribution={MAPBOX_ATTRIBUTION} url={MAPBOX_TILE_URL} />
        <RutaNeon desde={posicionConductor} hasta={hastaRuta} previa={previaRuta} color={colorCategoria} dibujoKey={dibujoKey} />
        {destino && <Marker position={[destino.lat, destino.lon]} icon={iconoDestino} />}
        {recojoVisible && <Marker position={[recojoVisible.lat, recojoVisible.lng]} icon={iconoRecojo} />}
        {pasajeroVisible && <Marker position={[pasajeroVisible.lat, pasajeroVisible.lng]} icon={iconoPasajero} />}
        {posicionConductor && <Marker position={[posicionConductor.lat, posicionConductor.lng]} icon={iconoConductor} />}
      </MapContainer>
      )}
    </div>
  );
}
