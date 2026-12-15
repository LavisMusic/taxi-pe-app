import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { divIconLuz, htmlLuz, marcadorGoogle } from "./RutaNeon";
import MapaGoogle from "./MapaGoogle";
import { metros, useGoogleMapas } from "../lib/googleMapas";
import { direccionDe, textoCorto } from "../lib/direccionGoogle";
import { supabase } from "../supabaseClient";
import { useBuscadorGoogle } from "../hooks/useBuscadorGoogle";
import { useDestinosPasajero } from "../hooks/useDestinosPasajero";
import { useAjustesPlataforma } from "../lib/ajustesPlataforma";
import "leaflet/dist/leaflet.css";
import { X, Loader2, MapPin, LocateFixed, Plus, Minus, History, ChevronDown, Users } from "lucide-react";
import TarjetasConductoresRadar from "./TarjetasConductoresRadar";
import { useRadarPublico } from "../hooks/useRadarPublico";
import { useBuscadorDireccion } from "../hooks/useBuscadorDireccion";
import { coordsDeLocalidad } from "../hooks/useLocalidades";
import { ESTADO_CONDUCTOR_ACTIVO } from "../lib/taxiEnums";
import { MAPA_NIVEL_COLOR } from "../lib/nivelServicio";
import { reverseGeocode } from "../lib/reverseGeocode";
import { MAPBOX_TILE_URL, MAPBOX_ATTRIBUTION } from "../lib/mapboxConfig";

// Fase 3 "Colectivo": el badge de al lado del carrito muestra el
// estado operativo (LIBRE/EN CARRERA, fondo celeste/naranja) y la
// ocupación de asientos (ej. "2/4") — se arma como HTML plano porque
// L.divIcon no acepta JSX, no porque el resto de la app también use
// este patrón (todo lo demás sigue siendo componentes React normales).
// Panel de Categorías e Íconos (Admin, ver CategoriasModal.jsx): si el
// Admin configuró un ícono para la categoría de este conductor, se
// renderiza esa imagen en vez del 🚖 genérico — `iconoCategoriaUrl`
// llega ya resuelto desde afuera (buscado por `categoria_id`, ver el
// `.map()` de más abajo) para no repetir el `.find()` por cada
// vehículo en cada render del ícono.
// Spec del ícono (className/html/tamaño/ancla): Leaflet lo envuelve en un
// divIcon y Google lo pinta tal cual en su capa (mismo HTML, misma luz).
function specVehiculo(conductor, color, iconoCategoriaUrl) {
  const libre = conductor.estado === ESTADO_CONDUCTOR_ACTIVO;
  const estadoLabel = libre ? "LIBRE" : "EN CARRERA";
  const estadoClase = libre ? "tz-vehiculo-badge-libre" : "tz-vehiculo-badge-carrera";
  const totales = conductor.asientos_totales ?? 4;
  // Fase 4 (Colectivo): el badge ahora muestra DISPONIBLES, no ocupados
  // — es el dato que de verdad le importa a un pasajero nuevo mirando
  // el radar ("¿me puedo subir acá?"), no cuántos ya viajan.
  const disponibles = Math.max(0, totales - (conductor.asientos_ocupados ?? 0));
  // "cargando": el ícono de su categoría todavía no llegó — no se muestra
  // nada (antes asomaba el 🚖 un momento); null: la categoría no tiene ícono.
  const vehiculoHtml = iconoCategoriaUrl && iconoCategoriaUrl !== "cargando"
    ? `<img class="tz-radar-marker-vehiculo-img" src="${iconoCategoriaUrl}" alt="" style="--tz-marker-color:${color}" />`
    : iconoCategoriaUrl === "cargando"
      ? `<span class="tz-radar-marker tz-radar-marker-vehiculo" style="--tz-marker-color:${color};visibility:hidden"></span>`
      : `<span class="tz-radar-marker tz-radar-marker-vehiculo" style="--tz-marker-color:${color}">🚖</span>`;
  return {
    className: "tz-radar-marker-wrap",
    html: `<div class="tz-vehiculo-marker-group">
        <div class="tz-vehiculo-luz">${htmlLuz(vehiculoHtml, color, false)}</div>
        <span class="tz-vehiculo-badge">
          <span class="tz-vehiculo-badge-estado ${estadoClase}">${estadoLabel}</span>
          <span class="tz-vehiculo-badge-asientos">💺 ${disponibles}/${totales}</span>
        </span>
      </div>`,
    // Círculo del vehículo a 48x48 (w-12 h-12) — más grande que el pin
    // genérico de 26px que sigue usando MapaViaje.jsx (ese vive en un
    // mapa mucho más chico, 48px ahí se comería medio panel).
    iconSize: [160, 30],
    iconAnchor: [15, 15],
  };
}
function iconoVehiculo(conductor, color, iconoCategoriaUrl) {
  return L.divIcon(specVehiculo(conductor, color, iconoCategoriaUrl));
}

// Pin del destino elegido en el Buscador Inteligente (HomePage.jsx) —
// distinto de los vehículos: forma de bandera clavada (iconAnchor abajo
// al centro, no centrado como los puntos redondos de arriba) y color
// dorado para que no se confunda con ningún nivel de servicio.
const SPEC_DESTINO = {
  className: "tz-radar-marker-wrap",
  html: '<span class="tz-radar-marker tz-radar-marker-destino">🚩</span>',
  iconSize: [30, 30],
  iconAnchor: [15, 28],
};
const ICONO_DESTINO = divIconLuz(SPEC_DESTINO, "#ffd23d", false);

// MapContainer solo usa `centro`/`zoom` para el montaje inicial — si el
// GPS del pasajero resuelve DESPUÉS del primer render (lo normal, es
// async), sin esto el mapa se queda plantado en el fallback de
// localidad aunque el estado ya haya cambiado.
function Recentrador({ centro, zoom }) {
  const map = useMap();
  useEffect(() => {
    map.setView(centro, zoom);
  }, [centro, map, zoom]);
  return null;
}

// Selección Manual de Destino: sin esto el pin fijo del centro (ver
// abajo, CSS puro sobre el mapa) quedaría clavado en la posición
// inicial — este listener es lo que lo mantiene sincronizado con las
// coordenadas reales bajo el pin mientras el pasajero arrastra el mapa.
// Solo importa mientras `activo` (o sea, sin destino elegido todavía);
// se sigue montando siempre para no des-suscribir/re-suscribir el mapa
// cada vez que `destino` cambia.
function RastreadorCentroManual({ activo, onMover }) {
  useMapEvents({
    move(e) {
      if (!activo) return;
      const centro = e.target.getCenter();
      onMover([centro.lat, centro.lng]);
    },
  });
  return null;
}

// Estado 1 de la Fase 3 — el Radar público: el pasajero ve acá a
// cualquier conductor transmitiendo en vivo al canal público (ver
// useRadarPublico.js). Fase 3 "Colectivo": eso ya NO es solo "Libre" —
// useGpsBroadcaster.js sigue mandando al público mientras haya asientos
// libres, esté 'Libre' o 'En Carrera' (recién se apaga cuando se llena)
// — por eso acá NO se filtra por estado, la visibilidad la decide el
// propio broadcaster del conductor, no este componente.
//
// Centrado, en orden de prioridad:
//   1) `destino` — el pasajero ya eligió un lugar en el Buscador
//      Inteligente (HomePage.jsx/useBuscadorDireccion.js): el radar se
//      abre mirando EXACTAMENTE ahí, el GPS propio ni se pide.
//   2) GPS del navegador, si lo autoriza.
//   3) La localidad que ya tenía filtrada en la Home (o San Ramón si
//      todavía no eligió ninguna).
export default function RadarGlobal({
  conductores,
  categorias = [],
  localidadFiltro,
  localidades,
  // Filtro Departamento › Provincia › Distrito de la Home: el centro del
  // lugar (capital del distrito) y qué conductores entran.
  centroFiltro = null,
  filtroConductor = null,
  destino,
  onSeleccionarConductor,
  onDestinoElegido,
  onLimpiarDestino,
  onClose,
  // Don Peje: el destino que dijo, ya escrito en el buscador (él elige la
  // dirección de la lista).
  buscarInicial = "",
  // Pasajero con sesión: chips de Casa, Trabajo y destinos frecuentes.
  pasajero = false,
}) {
  // Google Maps (fase 2, parte 3): el radar, el buscador y el nombre del
  // punto pasan a Google; sin clave o si Google falla, Leaflet como antes.
  const estadoGoogle = useGoogleMapas();
  const conGoogle = estadoGoogle === "ok";
  const [centro, setCentro] = useState(() =>
    destino
      ? [destino.lat, destino.lon]
      : centroFiltro
        ? [centroFiltro.lat, centroFiltro.lon]
        : coordsDeLocalidad(localidades, localidadFiltro)
  );
  const [resolviendoGps, setResolviendoGps] = useState(!destino);
  const posiciones = useRadarPublico();
  const zoomInicial = destino ? 16 : 15;

  // Filtro Geográfico del buscador (Fase de la Home, ver HomePage.jsx):
  // si el pasajero ya filtró una localidad, sus coordenadas (definidas
  // por el Admin en AdminLocalidadesModal.jsx) acotan las sugerencias de
  // Nominatim a esa zona (viewbox+bounded=1, ver useBuscadorDireccion.js)
  // — sin esto, buscar "Jirón Lima" podía traer resultados de cualquier
  // "Jirón Lima" del Perú, no el de la localidad que el pasajero ya
  // eligió mirar.
  const localidadFiltroFila = (localidades ?? []).find((l) => l.nombre === localidadFiltro);
  const viewboxCoords =
    centroFiltro || (localidadFiltroFila ? { lat: localidadFiltroFila.lat, lon: localidadFiltroFila.lon } : null);

  // Buscador de direcciones — vivía en la barra superior de HomePage.jsx,
  // ahora vive ÚNICAMENTE acá adentro (Filtro Geográfico y Buscador en
  // el Radar): el pasajero abre el Radar primero, y desde ahí busca su
  // destino O arrastra el pin manual, las dos opciones conviven mientras
  // `modoManual` (ver más abajo) siga activo.
  const [textoBusqueda, setTextoBusqueda] = useState(buscarInicial || "");
  const [mostrarSugerencias, setMostrarSugerencias] = useState(!!buscarInicial);
  // Con Google, Places (sus resultados solo sobre su mapa); si no, el de
  // OpenStreetMap de siempre.
  const buscadorGoogle = useBuscadorGoogle(conGoogle ? textoBusqueda : "", centro, conGoogle);
  const buscadorOsm = useBuscadorDireccion(conGoogle ? "" : textoBusqueda, localidadFiltro, viewboxCoords);
  const sugerencias = conGoogle
    ? buscadorGoogle.sugerencias.map((s) => ({ key: s.id, principal: s.principal, secundario: s.secundario, s }))
    : buscadorOsm.sugerencias.map((s) => ({ key: s.place_id, principal: s.display_name, secundario: "", s }));
  const buscando = conGoogle ? buscadorGoogle.buscando : buscadorOsm.buscando;
  const [eligiendo, setEligiendo] = useState(false);

  // Lo elegido en el buscador o en un chip NO queda como destino de una
  // vez: el mapa va hasta ahí y el pasajero toca CONFIRMAR (antes el botón
  // desaparecía y no había cómo confirmar). Si no movió el mapa, se usa el
  // nombre de Google/del chip tal cual.
  const [pendiente, setPendiente] = useState(null);
  const [zoomVista, setZoomVista] = useState(zoomInicial);
  const irA = (d) => {
    setPendiente(d);
    setZoomVista(17);
    setCentro([d.lat, d.lon]);
    setMostrarSugerencias(false);
    setErrorManual("");
  };

  const seleccionarDestinoBuscado = async (item) => {
    let d = null;
    if (conGoogle) {
      setEligiendo(true);
      try {
        d = await buscadorGoogle.elegir(item.s);
      } catch (err) {
        console.error("No se pudo abrir el lugar de Google:", err);
      } finally {
        setEligiendo(false);
      }
    } else {
      const lat = Number(item.s.lat);
      const lon = Number(item.s.lon);
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) d = { lat, lon, nombre: item.s.display_name };
    }
    if (!d) return;
    setTextoBusqueda(d.nombre ?? "");
    irA(d);
  };

  // Casa, Trabajo y frecuentes (en la cuenta del pasajero).
  const destinosGuardados = useDestinosPasajero(pasajero);
  // 'casa' | 'trabajo' mientras mueve el mapa para guardarlo.
  const [guardarFijo, setGuardarFijo] = useState(null);
  const elegirGuardado = (p) => {
    setGuardarFijo(null);
    setTextoBusqueda(p.nombre || "");
    irA({ lat: p.lat, lon: p.lng, nombre: p.nombre });
  };
  // Frecuentes: una línea; la flechita despliega hasta 3.
  const [chipsAbiertos, setChipsAbiertos] = useState(false);
  const CHIPS_ALTO_MAX = 300;
  const chipsRef = useRef(null);
  const [chipsDesbordan, setChipsDesbordan] = useState(false);
  useEffect(() => {
    const el = chipsRef.current;
    if (!el) return undefined;
    // Cerrada: los chips que caen en la 2.ª línea se esconden (sin
    // moverse, así la medida no salta) y aparece la flechita.
    const medir = () => {
      const chips = [...el.children];
      if (!chips.length) return;
      const arriba = chips[0].offsetTop;
      let desborda = false;
      chips.forEach((c) => {
        const abajo = c.offsetTop > arriba + 4;
        if (abajo) desborda = true;
        c.classList.toggle("is-fuera", abajo && !chipsAbiertos);
      });
      setChipsDesbordan(desborda);
      // Abierta: se despliega hasta el alto real de todos los chips (antes
      // un tope fijo cortaba la última línea a la mitad); si son demasiados,
      // se desplaza con un desvanecido abajo.
      if (chipsAbiertos) {
        const alto = el.scrollHeight;
        el.style.maxHeight = `${Math.min(alto, CHIPS_ALTO_MAX)}px`;
        el.classList.toggle("is-desplaza", alto > CHIPS_ALTO_MAX + 1);
      } else {
        el.style.maxHeight = "";
        el.classList.remove("is-desplaza");
      }
    };
    medir();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  });

  // Modo de Selección Manual: activo exactamente cuando el pasajero NO
  // escribió ni eligió nada en el Buscador Inteligente (destino vacío).
  // `centroManual` es la posición real bajo el pin fijo (ver
  // RastreadorCentroManual arriba) — arranca igual que `centro` y se
  // resincroniza cada vez que `centro` cambia (ej. cuando el GPS
  // resuelve después del primer render), pero solo mientras siga sin
  // destino: una vez que el pasajero confirma, `destino` deja de ser
  // null y este modo se apaga solo.
  const modoManual = !destino;
  const [centroManual, setCentroManual] = useState(centro);
  const [geocodificando, setGeocodificando] = useState(false);
  const [errorManual, setErrorManual] = useState("");
  const debounceGeocodeRef = useRef(null);
  // Tocar un vehículo sin haber confirmado: el radar NO se cierra; el
  // aviso sale dentro del mapa y el botón de confirmar vibra.
  const [avisoConfirmar, setAvisoConfirmar] = useState(0);
  const timerAvisoRef = useRef(null);
  useEffect(() => () => clearTimeout(timerAvisoRef.current), []);
  // Radar en Google: la bandera fija sigue el centro del mapa, y cada
  // cambio de `centro` (GPS, buscador, chips) mueve el mapa.
  const mapaG = useRef(null);
  const modoManualRef = useRef(modoManual);
  modoManualRef.current = modoManual;
  const alMapaGoogle = useCallback((m) => {
    mapaG.current = m;
    if (!m) return;
    m.addListener("center_changed", () => {
      if (!modoManualRef.current) return;
      const c = m.getCenter();
      if (c) setCentroManual([c.lat(), c.lng()]);
    });
  }, []);
  useEffect(() => {
    const m = mapaG.current;
    if (!m) return;
    m.setCenter({ lat: centro[0], lng: centro[1] });
    m.setZoom(zoomVista);
  }, [centro, zoomVista]);
  const zoomarG = (d) => {
    const m = mapaG.current;
    if (m) m.setZoom(Math.max(3, Math.min(21, Math.round(m.getZoom() || 15) + d)));
  };
  const avisarMapa = (texto) => {
    setAvisoGps(texto);
    clearTimeout(timerAvisoRef.current);
    timerAvisoRef.current = setTimeout(() => setAvisoGps(""), 3200);
  };

  // «Usar mi ubicación»: vuelve a pedir el GPS y centra el mapa ahí.
  const [ubicandome, setUbicandome] = useState(false);
  // Dónde está el pasajero (GPS), para la distancia en las tarjetas.
  const [miPos, setMiPos] = useState(null);
  // Tarjetas de conductores (como las de los repartidores en la Caja).
  const [verTarjetas, setVerTarjetas] = useState(false);
  const [vistoId, setVistoId] = useState(null);
  const [avisoGps, setAvisoGps] = useState("");
  // Al confirmar la ubicación (o elegirla en el buscador) se abren solas
  // las tarjetas de los conductores cercanos.
  const habiaDestino = useRef(!!destino);
  useEffect(() => {
    if (destino && !habiaDestino.current) setVerTarjetas(true);
    habiaDestino.current = !!destino;
  }, [destino]);
  const usarMiUbicacion = () => {
    if (!navigator.geolocation) {
      setAvisoGps("Este equipo no puede dar tu ubicación.");
      return;
    }
    setUbicandome(true);
    setAvisoGps("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCentro([pos.coords.latitude, pos.coords.longitude]);
        setMiPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setUbicandome(false);
      },
      () => {
        setUbicandome(false);
        avisarMapa("No pudimos obtener tu ubicación. Revisa el permiso de ubicación.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };
  const tocarVehiculo = (c) => {
    if (destino) return onSeleccionarConductor?.(c);
    setAvisoConfirmar((n) => n + 1);
    try {
      navigator.vibrate?.([60, 40, 60]);
    } catch {
      /* sin vibración en este equipo */
    }
    clearTimeout(timerAvisoRef.current);
    timerAvisoRef.current = setTimeout(() => setAvisoConfirmar(0), 3200);
  };

  useEffect(() => {
    if (modoManual) setCentroManual(centro);
  }, [centro, modoManual]);

  // Limpieza del debounce si el Radar se cierra a mitad de la espera —
  // sin esto, un setTimeout suelto podía llamar a setState de un
  // componente ya desmontado.
  useEffect(() => () => clearTimeout(debounceGeocodeRef.current), []);

  // Freno a Nominatim: debounce de 800ms sobre el reverse geocoding —
  // el botón ya se deshabilita mientras `geocodificando` es true, pero
  // esto además cancela cualquier pedido en cola si se llega a tocar
  // "Confirmar" más de una vez seguida (ej. doble-tap accidental) en
  // vez de mandar dos requests casi pegadas a la API pública.
  const confirmarUbicacionManual = () => {
    clearTimeout(debounceGeocodeRef.current);
    setGeocodificando(true);
    setErrorManual("");
    const [lat, lon] = centroManual;
    const tipoFijo = guardarFijo;
    // Lo buscado / el chip, sin mover el mapa: su nombre tal cual.
    const nombreElegido =
      pendiente?.nombre && metros({ lat, lng: lon }, { lat: pendiente.lat, lng: pendiente.lon }) < 40 ? pendiente.nombre : null;
    debounceGeocodeRef.current = setTimeout(async () => {
      try {
        let nombre = nombreElegido;
        if (!nombre && conGoogle) nombre = textoCorto(await direccionDe(supabase, lat, lon)) || null;
        if (!nombre) nombre = await reverseGeocode(lat, lon);
        if (tipoFijo) {
          const error = await destinosGuardados.fijar(tipoFijo, { lat, lon, nombre });
          setGuardarFijo(null);
          avisarMapa(error ? "No se pudo guardar. Intenta de nuevo." : tipoFijo === "casa" ? "🏠 Casa guardada" : "💼 Trabajo guardado");
          return;
        }
        setPendiente(null);
        onDestinoElegido?.({ lat, lon, nombre });
      } catch (err) {
        console.error("No se pudo resolver el nombre del destino manual:", err);
        setErrorManual("No se pudo obtener el nombre del lugar. Intenta de nuevo.");
      } finally {
        setGeocodificando(false);
      }
    }, nombreElegido ? 0 : 800);
  };

  useEffect(() => {
    if (!navigator.geolocation) {
      setResolviendoGps(false);
      return;
    }
    // Con destino ya elegido el mapa NO se mueve (se queda mirando el
    // destino); el GPS solo dice dónde está el pasajero: desde ahí se
    // buscan los conductores (radio de búsqueda) y se mide la distancia.
    const conDestino = !!destino;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!conDestino) setCentro([pos.coords.latitude, pos.coords.longitude]);
        setMiPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setResolviendoGps(false);
      },
      () => {
        // Denegado o falló — se queda con el fallback de localidad que
        // ya está en el estado inicial, no hace falta tocar nada más.
        setResolviendoGps(false);
      },
      // Fix Precisión GPS: `maximumAge: 0` (antes no se especificaba, y
      // aunque el default del navegador ya es 0, se deja explícito) +
      // timeout subido a 15s (desde 10s) — le da más margen al chip GPS
      // real para resolver antes de caer al fallback de localidad.
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
    // Solo al abrir el radar — no queremos recentrar de golpe si el
    // pasajero ya movió el mapa a mano mientras mira los vehículos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fase 4 (Colectivo): antes solo filtraba por "¿tenemos una posición
  // sembrada/en vivo para este conductor?" — un auto que se llenaba
  // DESPUÉS de que el pasajero ya tenía el Radar abierto simplemente
  // dejaba de recibir ticks nuevos (useGpsBroadcaster.js corta el
  // Broadcast público sin lugar), pero su ÚLTIMA posición conocida
  // seguía en `posiciones` — quedaba un pin fantasma mostrando "LIBRE"/
  // el badge viejo, sin actualizarse nunca más. `conductores` sí está
  // suscrito a Realtime (useConductoresPublicos.js), así que basta con
  // sumar el chequeo de asientos acá para que el auto desaparezca del
  // radar EN VIVO apenas se llena, sin esperar a un refresco manual.
  // Filtro por Localidad: 'localidadFiltro' ya llegaba como prop (se
  // usaba para el viewbox del buscador de direcciones) pero nunca se
  // aplicaba acá — el radar mostraba conductores de CUALQUIER
  // localidad, no solo la que el pasajero ya había elegido en la Home.
  // Mismo criterio que esa misma lista (!localidadFiltro muestra todos,
  // sin filtro elegido).
  // Radio de búsqueda (Ajustes del superadmin, 12 km por defecto) desde el
  // punto de recojo: donde está el pasajero (GPS); sin GPS, el centro de su
  // distrito o localidad (nunca el destino, que es a donde va).
  const ajustesPlat = useAjustesPlataforma();
  const recojo =
    miPos ||
    (centroFiltro
      ? { lat: centroFiltro.lat, lng: centroFiltro.lon }
      : (() => {
          const [lat, lng] = coordsDeLocalidad(localidades, localidadFiltro);
          return { lat, lng };
        })());
  const radioM = ajustesPlat.radio_busqueda_activo === false ? Infinity : (Number(ajustesPlat.radio_busqueda_km) || 12) * 1000;
  const vehiculosEnRadar = useMemo(
    () =>
      (conductores ?? []).filter(
        (c) =>
          posiciones[c.id] &&
          (c.asientos_ocupados ?? 0) < (c.asientos_totales ?? 4) &&
          (filtroConductor ? filtroConductor(c) : !localidadFiltro || c.localidad === localidadFiltro) &&
          metros(recojo, posiciones[c.id]) <= radioM
      ),
    [conductores, posiciones, localidadFiltro, filtroConductor, recojo.lat, recojo.lng, radioM] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // La tarjeta elegida enfoca su vehículo: los demás se esconden del mapa y,
  // con el destino ya confirmado, el mapa va hasta él (sin destino, mover el
  // mapa cambiaría el punto del pin, así que solo se esconden los demás).
  useEffect(() => {
    if (vistoId && !vehiculosEnRadar.some((c) => c.id === vistoId)) setVistoId(null);
  }, [vehiculosEnRadar, vistoId]);
  const verConductor = (c) => {
    setVistoId(c ? c.id : null);
    const p = c && posiciones[c.id];
    if (!p || !destino) return;
    if (mapaG.current) mapaG.current.panTo({ lat: p.lat, lng: p.lng });
    else setCentro([p.lat, p.lng]);
  };
  const vehiculosEnMapa = vistoId ? vehiculosEnRadar.filter((c) => c.id === vistoId) : vehiculosEnRadar;

  const marcadoresGoogle = conGoogle
    ? [
        ...(destino ? [marcadorGoogle("destino", { lat: destino.lat, lng: destino.lon }, SPEC_DESTINO, "#ffd23d", false, 1)] : []),
        ...vehiculosEnMapa.map((c) => {
          const spec = specVehiculo(
            c,
            MAPA_NIVEL_COLOR[c.nivel_servicio] || MAPA_NIVEL_COLOR.economico,
            categorias.length ? categorias.find((cat) => cat.id === c.categoria_id)?.icono_url || null : "cargando"
          );
          return {
            key: c.id,
            lat: posiciones[c.id].lat,
            lng: posiciones[c.id].lng,
            html: spec.html,
            className: spec.className,
            tam: spec.iconSize,
            ancla: spec.iconAnchor,
            z: 2,
            onClick: () => tocarVehiculo(c),
          };
        }),
      ]
    : [];

  return (
    <div className="tz-modal-backdrop tz-radar-full">
      <div className="tz-radar-modal" onClick={(e) => e.stopPropagation()}>
        <button className="tz-anuncio-close" onClick={onClose} aria-label="Cerrar radar">
          <X size={18} />
        </button>

        {/* Botón "Cambiar Ubicación": el pin manual y el buscador de la
           Home limpian este mismo `destino`, pero mientras el Radar está
           abierto (a pantalla completa) no hay forma de llegar al botón
           de limpiar que vive en la barra de búsqueda, tapada detrás del
           modal — este es el único punto de salida mientras se está acá
           adentro. Al limpiar, `modoManual` (= !destino) vuelve a true
           solo, así que el pin fijo y "Confirmar Ubicación" reaparecen
           sin necesitar ningún reseteo aparte. */}
        {destino && !resolviendoGps && (
          <button
            type="button"
            className="tz-radar-cambiar-btn"
            onClick={() => {
              setErrorManual("");
              setTextoBusqueda("");
              onLimpiarDestino?.();
            }}
          >
            ❌ Cambiar Ubicación
          </button>
        )}

        {/* Buscador de direcciones — solo mientras no hay destino
           elegido (modoManual), mismo criterio que el pin fijo de más
           abajo: las dos formas de elegir destino conviven acá. */}
        {modoManual && (
          <div className="tz-buscador-wrap tz-radar-buscador-wrap">
            <input
              type="text"
              className="tz-radar-input"
              placeholder="¿A dónde vas?"
              value={textoBusqueda}
              onChange={(e) => {
                setTextoBusqueda(e.target.value);
                setMostrarSugerencias(true);
              }}
              onFocus={() => setMostrarSugerencias(true)}
              // Delay corto (no 'onClick' que llegaría tarde): sin esto
              // el blur del input esconde el dropdown ANTES de que el
              // click en una sugerencia llegue a dispararse.
              onBlur={() => setTimeout(() => setMostrarSugerencias(false), 150)}
            />
            {mostrarSugerencias && textoBusqueda.trim().length >= 2 && (
              // pointerdown sin efecto: el input no pierde el foco al tocar
              // una sugerencia (en el iPhone la lista se cerraba antes).
              <div className="tz-buscador-dropdown" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
                {buscando || eligiendo ? (
                  <p className="tz-buscador-empty">
                    <Loader2 size={13} className="tz-spin" /> Buscando…
                  </p>
                ) : conGoogle && textoBusqueda.trim().length < 3 ? (
                  <p className="tz-buscador-empty">Escribe un poco más…</p>
                ) : sugerencias.length === 0 ? (
                  <p className="tz-buscador-empty">Sin resultados para "{textoBusqueda}".</p>
                ) : (
                  sugerencias.map((it) => (
                    <button key={it.key} type="button" className="tz-buscador-item" onClick={() => seleccionarDestinoBuscado(it)}>
                      <MapPin size={14} />
                      <span>
                        {it.principal}
                        {it.secundario && <small className="tz-buscador-item-sec">{it.secundario}</small>}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
            {/* Casa, Trabajo y los destinos frecuentes (hasta 5). */}
            {pasajero && !(mostrarSugerencias && textoBusqueda.trim().length >= 2) && (
              <div className={`tz-radar-chips-caja${chipsAbiertos ? " is-abierta" : ""}${chipsDesbordan ? " con-flecha" : ""}`}>
              <div className="tz-radar-chips" ref={chipsRef}>
                {[
                  ["casa", "🏠", "Casa", destinosGuardados.casa],
                  ["trabajo", "💼", "Trabajo", destinosGuardados.trabajo],
                ].map(([tipo, emoji, etiqueta, punto], i) =>
                  punto ? (
                    <span key={tipo} className="tz-radar-chip is-fijo" style={{ "--i": i }}>
                      <button type="button" className="tz-radar-chip-main" onClick={() => elegirGuardado(punto)} title={punto.nombre}>
                        {emoji} {etiqueta}
                      </button>
                      <button type="button" className="tz-radar-chip-x" onClick={() => destinosGuardados.borrar(punto.id)} aria-label={`Borrar ${etiqueta}`}>
                        <X size={12} />
                      </button>
                    </span>
                  ) : (
                    <span key={tipo} className={`tz-radar-chip is-nuevo${guardarFijo === tipo ? " is-activo" : ""}`} style={{ "--i": i }}>
                      <button
                        type="button"
                        className="tz-radar-chip-main"
                        onClick={() => setGuardarFijo((g) => (g === tipo ? null : tipo))}
                        title={`Guardar ${etiqueta}`}
                      >
                        {emoji} <Plus size={12} /> {etiqueta}
                      </button>
                    </span>
                  )
                )}
                {destinosGuardados.frecuentes.map((f, i) => (
                  <span key={f.id} className="tz-radar-chip" style={{ "--i": i + 2 }}>
                    <button type="button" className="tz-radar-chip-main" onClick={() => elegirGuardado(f)} title={f.nombre}>
                      <History size={12} /> <span className="tz-radar-chip-txt">{f.nombre}</span>
                    </button>
                    <button type="button" className="tz-radar-chip-x" onClick={() => destinosGuardados.borrar(f.id)} aria-label={`Borrar ${f.nombre}`}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
              {chipsDesbordan && (
                <button
                  type="button"
                  className="tz-radar-chips-flecha"
                  onClick={() => setChipsAbiertos((v) => !v)}
                  aria-label={chipsAbiertos ? "Ver menos lugares" : "Ver más lugares"}
                  title={chipsAbiertos ? "Ver menos" : "Ver más"}
                >
                  <ChevronDown size={16} />
                </button>
              )}
              </div>
            )}
          </div>
        )}

        {resolviendoGps && (
          <div className="tz-radar-loading">
            <Loader2 className="tz-spin" size={20} />
            <span>Ubicándote…</span>
          </div>
        )}

        {conGoogle ? (
          <div className="tz-radar-map tz-radar-map-g">
            <MapaGoogle
              ampliable={false}
              className="tz-radar-gm"
              centro={{ lat: centro[0], lng: centro[1] }}
              zoom={zoomInicial}
              marcadores={marcadoresGoogle}
              onMapa={alMapaGoogle}
            />
            <div className="tz-radar-zoom-g">
              <button type="button" onClick={() => zoomarG(1)} aria-label="Acercar" title="Acercar">
                <Plus size={17} />
              </button>
              <span />
              <button type="button" onClick={() => zoomarG(-1)} aria-label="Alejar" title="Alejar">
                <Minus size={17} />
              </button>
            </div>
          </div>
        ) : (
          <MapContainer center={centro} zoom={zoomInicial} className="tz-radar-map" scrollWheelZoom zoomControl={false}>
            <Recentrador centro={centro} zoom={zoomVista} />
            <RastreadorCentroManual activo={modoManual} onMover={setCentroManual} />
            {/* Fix UI: el control de zoom por default de Leaflet vive
               arriba a la izquierda — justo donde cae la barra de
               búsqueda de direcciones (`tz-radar-buscador-wrap`),
               tapándolo. Se desactiva el default (`zoomControl={false}`
               arriba) y se reubica acá, abajo a la derecha, lejos de
               cualquier otro control superpuesto. */}
            <ZoomControl position="bottomright" />
            {/* Migración Mapbox (Fase 1): estilo 'dark-v11'. */}
            <TileLayer attribution={MAPBOX_ATTRIBUTION} url={MAPBOX_TILE_URL} />
            {destino && <Marker position={[destino.lat, destino.lon]} icon={ICONO_DESTINO} />}
            {vehiculosEnMapa.map((c) => (
              <Marker
                key={c.id}
                position={[posiciones[c.id].lat, posiciones[c.id].lng]}
                icon={iconoVehiculo(
                  c,
                  MAPA_NIVEL_COLOR[c.nivel_servicio] || MAPA_NIVEL_COLOR.economico,
                  categorias.length ? categorias.find((cat) => cat.id === c.categoria_id)?.icono_url || null : "cargando"
                )}
                eventHandlers={{ click: () => tocarVehiculo(c) }}
              />
            ))}
          </MapContainer>
        )}

        {!resolviendoGps && (
          <button
            type="button"
            className={`tz-radar-ver-conductores${verTarjetas ? " is-on" : ""}`}
            onClick={() => {
              setVerTarjetas((v) => !v);
              setVistoId(null);
            }}
            aria-pressed={verTarjetas}
            aria-label={verTarjetas ? "Ocultar conductores" : "Ver conductores disponibles"}
            title={verTarjetas ? "Ocultar conductores" : "Ver conductores disponibles"}
          >
            {verTarjetas ? <X size={18} /> : <Users size={18} />}
            {!verTarjetas && <b className="tz-radar-ver-conductores-n">{vehiculosEnRadar.length}</b>}
          </button>
        )}
        {verTarjetas && !resolviendoGps && (
          <div className={`tz-rutas-cards tz-radar-cards${modoManual ? " con-buscador" : ""}`} role="list" aria-label="Conductores disponibles">
            <TarjetasConductoresRadar
              conductores={vehiculosEnRadar}
              posiciones={posiciones}
              categorias={categorias}
              miPos={miPos}
              visto={vistoId}
              onVer={verConductor}
              onPedir={tocarVehiculo}
            />
          </div>
        )}

        <button
          type="button"
          className={`tz-radar-mi-ubicacion${ubicandome ? " is-buscando" : ""}`}
          onClick={usarMiUbicacion}
          disabled={ubicandome}
          aria-label="Usar mi ubicación actual"
          title="Usar mi ubicación actual"
        >
          {ubicandome ? <Loader2 size={19} className="tz-spin" /> : <LocateFixed size={19} />}
        </button>
        {avisoGps && (
          <p key={avisoGps} className="tz-radar-aviso-confirmar tz-radar-aviso-gps" role="alert">
            {avisoGps}
          </p>
        )}

        {modoManual && (
          <>
            {/* Pin fijo en CSS, no un Marker de Leaflet — es el mapa el
               que se arrastra debajo, tal como pide el flujo (estilo
               "elegir ubicación" de apps de mapas). */}
            <span className="tz-radar-pin-manual" aria-hidden="true">
              🚩
            </span>
            <button
              key={`confirmar-${avisoConfirmar}`}
              type="button"
              className={`tz-radar-confirmar-btn${avisoConfirmar ? " is-vibra" : ""}`}
              onClick={confirmarUbicacionManual}
              disabled={geocodificando}
            >
              {geocodificando ? (
                <>
                  <Loader2 className="tz-spin" size={16} /> Buscando lugar…
                </>
              ) : guardarFijo ? (
                `GUARDAR ${guardarFijo === "casa" ? "CASA" : "TRABAJO"}`
              ) : (
                "CONFIRMAR"
              )}
            </button>
            {guardarFijo && (
              <div className="tz-radar-guardar-aviso" key={guardarFijo}>
                <span>
                  Mueve el mapa hasta {guardarFijo === "casa" ? "tu casa" : "tu trabajo"} y toca GUARDAR.
                </span>
                <button type="button" onClick={() => setGuardarFijo(null)}>
                  Cancelar
                </button>
              </div>
            )}
            {!guardarFijo && avisoConfirmar > 0 ? (
              <p key={`aviso-${avisoConfirmar}`} className="tz-radar-aviso-confirmar" role="alert">
                📍 Primero confirma tu ubicación de destino para pedir el taxi.
              </p>
            ) : (
              errorManual && <p className="tz-radar-manual-error">{errorManual}</p>
            )}
          </>
        )}

        {!resolviendoGps && (conductores ?? []).length === 0 ? (
          <p className="tz-radar-empty">Buscando conductores cercanos…</p>
        ) : (
          !resolviendoGps &&
          vehiculosEnRadar.length === 0 && (
            <p className="tz-radar-empty">Todavía no hay conductores transmitiendo su ubicación cerca tuyo.</p>
          )
        )}
      </div>
    </div>
  );
}
