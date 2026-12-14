import { useEffect, useMemo, useRef, useState } from "react";
import { LogIn, LogOut, Car, MessageCircle, X, Loader2, MapPin, UserRound, Users } from "lucide-react";
import PerfilPasajeroModal from "../components/PerfilPasajeroModal";
import { supabase } from "../supabaseClient";
import { useConductoresPublicos } from "../hooks/useConductoresPublicos";
import { useAnuncioActivo } from "../hooks/useAnuncioActivo";
import { useLocalidades } from "../hooks/useLocalidades";
import { useBienvenidaNeon } from "../hooks/useBienvenidaNeon";
import { useTaxiAuth } from "../contexts/TaxiAuthContext";
import {
  TIPO_MENSAJE_OFERTA,
  ESTADO_OFERTA_PENDIENTE,
  ESTADO_OFERTA_ACEPTADA,
  ESTADO_OFERTA_EN_TRANSITO,
} from "../hooks/useChatMensajes";
import { TIPO_USUARIO_PASAJERO, ESTADO_CONDUCTOR_ACTIVO } from "../lib/taxiEnums";
import { useActividadChatsPasajero, useConductoresDeMisChats } from "../hooks/useActividadChatsPasajero";

// Chats a la vez con conductores elegidos en el Radar, y cuánto tiempo sin
// mensajes (de ningún lado) hasta que el conductor deja de estar en
// contacto: se le quita el botón "Contactar" y vuelve a su lugar en la lista.
const MAX_CHATS_SIMULTANEOS = 3;
const INACTIVIDAD_CHAT_MS = 5 * 60 * 1000;
import { agruparPorNivel, NIVEL_COLOR } from "../lib/nivelServicio";
import ScrollSpySidebar from "../components/ScrollSpySidebar";
import { reverseGeocode } from "../lib/reverseGeocode";
import { distanciaMetros } from "../lib/haversine";
import Styles from "../components/Styles";
import SelectorUbigeo from "../components/SelectorUbigeo";
import { useUbigeosConCuentas, zonasDe } from "../hooks/useUbigeosConCuentas";
import { centroUbigeo, nombreUbigeo, ubigeoDePunto, useUbigeo } from "../lib/ubigeo";
import ConductorPublicCard from "../components/ConductorPublicCard";
import PasajeroAuthForm from "../components/PasajeroAuthForm";
import NivelAccordionGroup from "../components/NivelAccordionGroup";
import AccesoConductorModal from "../components/AccesoConductorModal";
import AccesoRecolectorModal from "../components/AccesoRecolectorModal";
import ChatModal, { ChatModalContenido } from "../components/ChatModal";
import { useAjustesPlataforma } from "../lib/ajustesPlataforma";
import { useAmigos } from "../lib/amigos";
import ChatErrorBoundary from "../components/ChatErrorBoundary";
import AnuncioPopupModal from "../components/AnuncioPopupModal";
import TextoMaquina from "../components/TextoMaquina";
import { useDescripcionesPublico } from "../hooks/useDescripciones";
import RadarGlobal from "../components/RadarGlobal";
import { registrarDestino } from "../hooks/useDestinosPasajero";
import AnimacionNeonBienvenida from "../components/AnimacionNeonBienvenida";
import AnimacionExitoNeon from "../components/AnimacionExitoNeon";
import { useViajeFinalizadoAviso } from "../hooks/useViajeFinalizadoAviso";
import logo from "../assets/logo.webp";
import SaldoGemas from "../components/SaldoGemas";
import { useMisGemas } from "../hooks/useMisGemas";
import BotonSoporte from "../components/BotonSoporte";
import { BotonConfiguracion } from "../components/ConfiguracionesModal";
import { useNavigate } from "react-router-dom";
import GuiaDonPeje, { EVENTO_DECIR_DONPEJE } from "../components/mascota/GuiaDonPeje";
import EscenaOpcionesDonPeje from "../components/EscenaOpcionesDonPeje";
import ReputacionDe from "../components/ReputacionDe";
import { buscarConductores, extraerDestino, listaParaIA, normalizar } from "../lib/donPejeTaxi";
import SeccionMascota from "../components/mascota/SeccionMascota";
import BotonMensajes from "../components/mensajes/BotonMensajes";
import CalificacionesViaje from "../components/CalificacionesViaje";
import { usePendientesReputacion } from "../components/MiReputacion";
import { useMiSancion, apelarSancion } from "../hooks/useMiSancion";
import AvisoSancion from "../components/AvisoSancion";
import { usePasajeroPresenciaTrack } from "../hooks/usePasajeroPresenciaTrack";

// Persistencia del filtro de ubicación (Departamento › Provincia ›
// Distrito, como prefijo de ubigeo: "12" = Junín, "120305" = San Ramón)
// — sobrevive a un F5. Es la única pieza de estado de esta pantalla que
// se guarda en localStorage: `destino` NO (ese ya tiene su propia
// persistencia real, contra la base, ver el efecto de recuperación de
// sesión).
const UBIGEO_STORAGE_KEY = "tz_ubigeo_filtro";
const DESTINO_STORAGE_KEY = "tz_destino_fijado";

// Ruta "/" — directorio público de solo lectura. Misma organización
// que el Directorio del Admin (ConductoresDirectorio.jsx): pestañas por
// categoría, y dentro de cada una, acordeones por nivel_servicio
// (VIP/Premium/Ejecutivo/Económico) con el mismo puntito de color y el
// mismo glow de borde (`data-nivel` en .tz-card, ver Styles.jsx) — acá
// comparten la lógica de agrupado (lib/nivelServicio.js) y el shell del
// acordeón (NivelAccordionGroup.jsx), la única diferencia real es que
// la tarjeta de acá no tiene lápiz/estado/Zap, es puramente informativa.
//
// Header: izquierda apilada (Conductores/Recolectores — cada botón abre
// un modal DUAL con toggle Ingresar/Registrarse; "Ingresar" es
// Teléfono+PIN y rutea sola según el rol real de la cuenta, ver
// StaffLoginForm.jsx), derecha un solo botón "Login" para Pasajeros.
export default function HomePage() {
  const { usuario, logout } = useTaxiAuth();
  // Bug reportado: "Contactar" se veía para cualquier sesión activa,
  // no solo Pasajero — un Conductor/Recolector logueado en el mismo
  // navegador también tiene `usuario` truthy. El gate real es el ROL,
  // no la mera existencia de sesión.
  const esPasajero = usuario?.rol === TIPO_USUARIO_PASAJERO;
  // Créditos del pasajero (puntos por sus compras en Caja Tonazo): el
  // contador con diamante arriba de la pantalla principal.
  const misGemas = useMisGemas(esPasajero ? usuario?.id : null);
  // "Conectado ahora" para el visor del Admin (solo el id, sin nombre).
  usePasajeroPresenciaTrack(esPasajero ? usuario?.id : null);
  const { conductores, categorias, loading, error } = useConductoresPublicos();
  // Pop-up de marketing — ver useAnuncioActivo.js para la lógica de
  // vigencia (fecha_inicio/fecha_fin) + frecuencia (localStorage). Se
  // muestra a CUALQUIER visitante de la Home, con o sin sesión de
  // Pasajero — es publicidad, no contenido privado.
  const { anuncio, anuncios, cerrar: cerrarAnuncio, alVer: alVerAnuncio } = useAnuncioActivo("pasajeros");
  // Texto bajo el logo: "Tu taxi, al toque" y después las descripciones
  // del Admin para pasajeros.
  const descripcionesPasajero = useDescripcionesPublico("pasajeros");
  const { localidades } = useLocalidades();
  // Bienvenida de cuenta nueva (Fase Neón) — misma idea que
  // ConductorPage.jsx: una sola vez por usuario, al entrar por primera
  // vez a SU cuenta (no a cualquier visita anónima de la Home, por eso
  // `esPasajero` — exige sesión real, no solo estar mirando el
  // Directorio sin loguearse).
  const { mostrar: mostrarBienvenida, marcarVista: marcarBienvenidaVista } = useBienvenidaNeon(
    usuario?.id,
    esPasajero
  );
  const [activeTab, setActiveTab] = useState("");
  // Filtro Departamento › Provincia › Distrito (prefijo de ubigeo). Se lee
  // de localStorage al montar y se reescribe cada vez que cambia.
  const [ubigeoFiltro, setUbigeoFiltro] = useState(() => {
    try {
      return localStorage.getItem(UBIGEO_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      if (ubigeoFiltro) localStorage.setItem(UBIGEO_STORAGE_KEY, ubigeoFiltro);
      else localStorage.removeItem(UBIGEO_STORAGE_KEY);
    } catch {
      // localStorage puede fallar (modo privado, cuota llena) — no es
      // crítico, el filtro simplemente no sobrevive un F5 esta vez.
    }
  }, [ubigeoFiltro]);
  const indUbigeo = useUbigeo();
  // Lugares con cuentas (solo esos se ven en el filtro).
  const ubigeosConCuentas = useUbigeosConCuentas();
  // El nombre del lugar elegido (Don Peje, buscador del radar).
  const localidad = ubigeoFiltro ? nombreUbigeo(indUbigeo, ubigeoFiltro) || ubigeoFiltro : "";
  // Un conductor entra si alguna de sus zonas de trabajo cae en el lugar.
  const enFiltro = (c) => !ubigeoFiltro || zonasDe(c).some((z) => z.startsWith(ubigeoFiltro));
  // Si la lista de la base aún no llegó (o falla), los distritos de los
  // conductores y localidades que ya están cargados.
  const disponiblesFiltro = useMemo(
    () =>
      ubigeosConCuentas ??
      [...new Set([...conductores.flatMap(zonasDe), ...localidades.map((l) => l.ubigeo)].filter(Boolean))],
    [ubigeosConCuentas, conductores, localidades]
  );

  // Localidad automática por geolocalización — se recalcula CADA VEZ
  // que se abre la Home (nunca se guarda "la última detectada", a
  // propósito: si el pasajero viaja, tiene que reflejar dónde está
  // ahora, no dónde estaba la última vez). Mismo patrón de
  // getCurrentPosition que ya usa RadarGlobal.jsx — denegado/sin
  // soporte simplemente no toca nada y se queda con el filtro
  // restaurado de localStorage (o "Todas las localidades" si no había
  // ninguno). `yaIntentado` evita repetir el pedido de permiso si
  // `localidades` se recarga por Realtime mientras la pantalla sigue
  // abierta.
  const geolocalizacionIntentada = useRef(false);
  // Para ordenar la lista por cercanía (solo en este celular, no se envía).
  const [pasajeroPos, setPasajeroPos] = useState(null);
  // Tu distrito por GPS (si ahí hay cuentas; si no, su provincia).
  useEffect(() => {
    if (geolocalizacionIntentada.current) return;
    if (!ubigeosConCuentas) return;
    if (!navigator.geolocation) return;
    geolocalizacionIntentada.current = true;

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setPasajeroPos({ lat: latitude, lng: longitude });
        const cod = await ubigeoDePunto(supabase, latitude, longitude);
        if (!cod) return;
        if (ubigeosConCuentas.includes(cod)) setUbigeoFiltro(cod);
        else if (ubigeosConCuentas.some((u) => u.startsWith(cod.slice(0, 4)))) setUbigeoFiltro(cod.slice(0, 4));
      },
      () => {
        // Denegado o falló — se queda con el filtro restaurado de
        // localStorage, tal como ya funcionaba antes de esto.
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, [ubigeosConCuentas]);
  // El Buscador Inteligente (Nominatim) ya NO vive acá — se mudó
  // enteramente dentro de <RadarGlobal/> (Filtro Geográfico y Buscador
  // en el Radar). Acá solo queda el destino YA elegido, sea cual sea su
  // origen (buscador, pin manual, o restaurado por la persistencia de
  // sesión) — siempre con la forma { lat, lon, nombre }.
  // El destino se queda FIJO: nada lo quita solo (ni abrir un chat, ni
  // cancelar o terminar un viaje); solo la X (o elegir otro en el Radar).
  // Sobrevive a recargar la página y se va al cerrar la app (sessionStorage).
  const [destinoSeleccionado, setDestinoSeleccionado] = useState(() => {
    try {
      const d = JSON.parse(sessionStorage.getItem(DESTINO_STORAGE_KEY) || "null");
      return d && Number.isFinite(Number(d.lat)) && Number.isFinite(Number(d.lon)) ? d : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      if (destinoSeleccionado) sessionStorage.setItem(DESTINO_STORAGE_KEY, JSON.stringify(destinoSeleccionado));
      else sessionStorage.removeItem(DESTINO_STORAGE_KEY);
    } catch {
      /* sin almacenamiento: solo en memoria */
    }
  }, [destinoSeleccionado]);
  const [radarOpen, setRadarOpen] = useState(false);
  // Don Peje: el destino que dijo (se escribe en el buscador del radar) y
  // las tarjetas de conductores que muestra para elegir.
  const [buscarRadar, setBuscarRadar] = useState("");
  const [opcionesDP, setOpcionesDP] = useState(null); // { texto, ids }
  // Toast temporal para el bloqueo de "sin destino" — desaparece solo.
  const [avisoDestino, setAvisoDestino] = useState("");

  // Candado de Negociación Única: el pasajero solo puede tener UN
  // conductor "activo" a la vez, y ESE se elige exclusivamente al tocar
  // su ícono de taxi dentro del Radar (mapa) — no desde la lista general
  // de abajo. Mientras no haya ninguno elegido, TODOS los "Contactar" de
  // la lista quedan deshabilitados; en cuanto se elige uno, solo el de
  // ESE conductor queda usable (para reabrir el mismo hilo), el resto se
  // apaga. Se limpia solo al finalizar o cancelar el viaje (mismo gancho
  // que ya limpia `destinoSeleccionado`, ver `onLimpiarDestino` más
  // abajo — ChatWindow.jsx ya lo dispara en los dos casos).
  // Ahora pueden ser hasta MAX_CHATS_SIMULTANEOS conductores en contacto a la
  // vez: los elegidos en el Radar o con mensajes en los últimos
  // INACTIVIDAD_CHAT_MS. Apenas el pasajero acepta la oferta de uno, solo
  // queda ese (los demás pierden el botón).
  const [seleccionados, setSeleccionados] = useState({}); // { conductorId: ms en que se eligió }
  const { ultimaActividad, ultimos, noLeidos, viajeTerminado, viajeActivo, conductorAcordadoId } = useActividadChatsPasajero(
    esPasajero ? usuario?.id : null
  );
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const actividadDe = (id) => Math.max(seleccionados[id] || 0, ultimaActividad[id] || 0);
  // Viaje terminado (finalizado o cancelado) con ese conductor: se va su
  // botón para contactarlo — hasta que lo vuelva a elegir en el Radar. El
  // chat sigue en Mensajes (24 h).
  const terminoCon = (id) => viajeTerminado[id] && !(seleccionados[id] > viajeTerminado[id]);
  const chatsActivos = conductorAcordadoId
    ? [conductorAcordadoId]
    : [...new Set([...Object.keys(seleccionados), ...Object.keys(ultimaActividad)])]
        .filter((id) => ahora - actividadDe(id) < INACTIVIDAD_CHAT_MS && !terminoCon(id))
        .sort((a, b) => actividadDe(b) - actividadDe(a))
        .slice(0, MAX_CHATS_SIMULTANEOS);

  // Flujo de Contacto (Fase 0): "Contactar" desde la tarjeta del
  // directorio general NO manda ningún mensaje solo — abre el chat
  // limpio, el pasajero escribe o usa el botón "Tonazo" (ver
  // ChatWindow.jsx). Elegir un conductor DESDE el Radar sigue siendo
  // autocontacto contextual (ChatModal.jsx le pregunta el precio al
  // conductor apenas se abre) porque ahí el pasajero YA pasó por el
  // buscador/pin de destino un segundo antes. `chatAuto` viaja junto
  // con `chatConductorId` para que ChatModal sepa cuál de los dos modos
  // le toca a ESTE chat en particular.
  const [chatAuto, setChatAuto] = useState(true);

  // Bloqueo estricto de destino: solo aplica al flujo AUTOMÁTICO (Radar)
  // — ese sí necesita el destino para armar el mensaje contextual. El
  // "Contactar" manual no lo exige, porque no manda nada solo.
  const destinoRegistradoRef = useRef("");
  const abrirChat = (conductorId, { auto = true } = {}) => {
    if (auto && !destinoSeleccionado) {
      setAvisoDestino("⚠️ Por favor, busca tu destino en el Radar antes de pedir un taxi");
      setTimeout(() => setAvisoDestino(""), 3500);
      return;
    }
    // Candado de Negociación Única: revalidado acá también (no solo con
    // el `disabled` del botón de la lista/el click del ícono en el mapa)
    // — mismo criterio que `puedeRecogerPasajero` en ChatWindow.jsx, una
    // llamada que le gane de mano al re-render no debería poder saltarse
    // la regla. El flujo AUTOMÁTICO (elegir el taxi en el mapa) es el
    // único que puede FIJAR un conductor activo nuevo — pero no si ya
    // hay OTRO en curso; el manual (lista general) nunca fija uno nuevo,
    // solo puede reabrir el que ya está activo.
    if (auto) {
      if (conductorAcordadoId && conductorId !== conductorAcordadoId) {
        setAvisoDestino("⚠️ Ya aceptaste el viaje con otro conductor");
        setTimeout(() => setAvisoDestino(""), 3500);
        return;
      }
      if (!chatsActivos.includes(conductorId) && chatsActivos.length >= MAX_CHATS_SIMULTANEOS) {
        setAvisoDestino(
          `⚠️ Ya hablas con ${MAX_CHATS_SIMULTANEOS} conductores. Espera a que alguno quede inactivo (${INACTIVIDAD_CHAT_MS / 60000} min sin mensajes).`
        );
        setTimeout(() => setAvisoDestino(""), 4000);
        return;
      }
      setSeleccionados((prev) => ({ ...prev, [conductorId]: Date.now() }));
      setAhora(Date.now());
      // Destinos frecuentes: cada destino suma un uso (una vez por destino,
      // aunque hable con varios conductores).
      const claveDestino = `${Number(destinoSeleccionado.lat).toFixed(5)},${Number(destinoSeleccionado.lon).toFixed(5)}`;
      if (esPasajero && destinoRegistradoRef.current !== claveDestino) {
        destinoRegistradoRef.current = claveDestino;
        registrarDestino(destinoSeleccionado);
      }
    } else if (!chatsActivos.includes(conductorId)) {
      // Ningún conductor activo todavía, o es uno DISTINTO al ya activo
      // — la lista general solo puede reabrir el hilo del que ya está
      // en curso, nunca arrancar uno nuevo.
      return;
    }
    setChatAuto(auto);
    setChatEnMensajes(false);
    setChatConductorId(conductorId);
  };

  // Bloqueo de Radar: sin localidad elegida en el filtro principal, el
  // buscador de RadarGlobal.jsx no tendría con qué acotar el viewbox de
  // Nominatim (ver Filtro Geográfico, ronda anterior) — mismo toast que
  // ya usa el bloqueo de destino, reutilizado para esta otra alerta.
  const handleAbrirRadar = () => {
    if (ubigeoFiltro.length < 6) {
      setAvisoDestino("⚠️ Elige tu distrito antes de abrir el Radar");
      setTimeout(() => setAvisoDestino(""), 3500);
      return;
    }
    setRadarOpen(true);
  };

  // Elegir el taxi (en el mapa del radar o en las tarjetas de Don Peje).
  const elegirConductorRadar = (c) => {
    // Antes esto no hacía NADA visible si la sesión activa no
    // era de pasajero (ni toast ni consola) — quien probaba el
    // Radar sin sesión de pasajero tocaba el vehículo y no
    // pasaba nada, sin ninguna pista de por qué.
    if (!esPasajero) {
      setAvisoDestino("⚠️ Inicia sesión como pasajero para contactar a un conductor.");
      setTimeout(() => setAvisoDestino(""), 3500);
      return;
    }
    // Anti-Spam de Asientos: RadarGlobal.jsx ya saca del mapa a
    // cualquier auto sin lugar (no se lo puede ni clickear), pero
    // esto revalida en el punto exacto donde se manda la
    // petición — mismo criterio que `puedeRecogerPasajero` en
    // ChatWindow.jsx (el botón ya viene disabled, pero el click
    // también se re-chequea) — por si el auto se llenó justo en
    // el instante entre que se pintó el marcador y se tocó.
    const totales = c.asientos_totales ?? 4;
    const ocupados = c.asientos_ocupados ?? 0;
    if (ocupados >= totales) {
      setAvisoDestino("⚠️ Este vehículo ya no tiene asientos disponibles — elige otro en el Radar.");
      setTimeout(() => setAvisoDestino(""), 3500);
      return;
    }
    setRadarOpen(false);
    abrirChat(c.id, { auto: true });
  };

  /* ---- Don Peje (pasajero): "busca un taxi hacia la Plaza de Armas" abre
     el radar con eso escrito (él elige la dirección); "quiero ir con
     Carlos" le muestra las tarjetas de los conductores que coinciden. El
     viaje lo pide él, tocando la tarjeta o el taxi en el mapa. ---- */
  const navegarDP = useNavigate();
  const decirDP = (detail) => window.dispatchEvent(new CustomEvent(EVENTO_DECIR_DONPEJE, { detail }));
  const conductoresDP = useMemo(() => {
    const deAqui = ubigeoFiltro ? conductores.filter(enFiltro) : [];
    return deAqui.length ? deAqui : conductores;
  }, [conductores, ubigeoFiltro]); // eslint-disable-line react-hooks/exhaustive-deps
  const abrirRadarDP = (destino) => {
    if (ubigeoFiltro.length < 6) {
      setAvisoDestino("⚠️ Elige tu distrito antes de abrir el Radar");
      setTimeout(() => setAvisoDestino(""), 3500);
      return;
    }
    setOpcionesDP(null);
    setRadarOpen(false);
    setTimeout(() => {
      if (destino && !conductorAcordadoId) setDestinoSeleccionado(null);
      setBuscarRadar(destino || "");
      setRadarOpen(true);
    }, 0);
  };
  const mostrarConductoresDP = (texto, ids) => setOpcionesDP({ texto, ids: ids.slice(0, 12) });
  const resolverLocalDP = (dicho) => {
    const t = normalizar(dicho);
    // "quiero ir con Carlos", "pídele a Carlos", "contacta a Carlos".
    const m = /\b(?:con|pidele a|pidele al|contacta a|contacta al|contactar a|llama a|escribele a)\s+(.+)$/.exec(t);
    if (m && /\b(ir|voy|viaje|taxi|carrera|pidele|contacta|contactar|llama|escribele|quiero)\b/.test(t)) {
      const hay = buscarConductores(conductoresDP, m[1]);
      if (hay.length)
        return {
          texto: hay.length === 1 ? `¡Ahí está ${hay[0].nombre}! Tócalo para pedirle el viaje.` : `Encontré ${hay.length} conductores: elige uno 👇`,
          accion: "senalar",
          emocion: "feliz",
          hacer: () => mostrarConductoresDP(hay.length === 1 ? `${hay[0].nombre}` : "Elige a tu conductor", hay.map((c) => c.id)),
        };
    }
    const destino = extraerDestino(dicho);
    if (!destino) return null;
    if (conductorAcordadoId)
      return { texto: "Ya tienes un viaje acordado 🚕. Termínalo antes de buscar otro destino.", accion: "negar", emocion: "normal" };
    if (ubigeoFiltro.length < 6)
      return { texto: "Primero elige tu distrito arriba 👆 y luego me dices a dónde vas.", accion: "senalar", emocion: "normal" };
    return {
      texto: `¡Vamos! Busco «${destino}» en el radar: toca la dirección correcta y luego elige tu taxi.`,
      accion: "senalar",
      emocion: "feliz",
      hacer: () => abrirRadarDP(destino),
    };
  };
  // Para la IA: los conductores (primero los que nombró) y su destino.
  const contextoDP = (dicho, antes = []) => ({
    directorio: {
      conductores: listaParaIA(conductoresDP, [dicho, ...antes.slice(-2).reverse()], (c) => ({
        id: c.id,
        n: c.nombre,
        d: [c.estado === ESTADO_CONDUCTOR_ACTIVO ? "libre" : "en carrera", c.placa, categorias.find((k) => k.id === c.categoria_id)?.nombre]
          .filter(Boolean)
          .join(" · "),
      })),
      destino: destinoSeleccionado?.nombre || "",
      localidad: localidad || "",
    },
  });
  const alDirectorioDP = ({ ir, opciones }) => {
    if (ir?.radar) abrirRadarDP(String(ir.radar));
    else if (ir?.conductor) mostrarConductoresDP("Tu conductor", [ir.conductor]);
    else if (opciones?.conductores?.length) mostrarConductoresDP(opciones.texto || "Elige a tu conductor", opciones.conductores);
  };
  const tarjetasDP = !opcionesDP
    ? []
    : opcionesDP.ids
        .map((id) => conductores.find((c) => c.id === id))
        .filter(Boolean)
        .map((c) => {
          const libre = c.estado === ESTADO_CONDUCTOR_ACTIVO && (c.asientos_ocupados ?? 0) < (c.asientos_totales ?? 4);
          return {
            id: c.id,
            titulo: c.nombre,
            detalle: [libre ? "Libre" : "En carrera", c.placa && `Placa ${c.placa}`].filter(Boolean).join(" · "),
            insignia: <ReputacionDe tipo="conductor" id={c.id} tamano="chico" />,
            arte: c.foto_url ? <img src={c.foto_url} alt="" draggable="false" /> : <Car size={46} />,
            boton: !libre ? "Ver su perfil" : destinoSeleccionado ? "Pedirle el viaje" : "Marcar mi destino",
          };
        });
  const elegirOpcionDP = (id) => {
    const c = conductores.find((x) => x.id === id);
    setOpcionesDP(null);
    if (!c) return;
    const libre = c.estado === ESTADO_CONDUCTOR_ACTIVO && (c.asientos_ocupados ?? 0) < (c.asientos_totales ?? 4);
    if (!libre) {
      navegarDP(`/conductores/${c.id}`);
      return;
    }
    if (!destinoSeleccionado) {
      decirDP({ yo: `Quiero ir con ${c.nombre}`, texto: `Marca tu destino en el radar y luego toca el taxi de ${c.nombre} 🚕`, accion: "senalar" });
      abrirRadarDP("");
      return;
    }
    decirDP({ yo: `Quiero ir con ${c.nombre}`, texto: `¡Listo! Acuerda el precio con ${c.nombre} en el chat 💬`, accion: "asentir" });
    elegirConductorRadar(c);
  };

  const [loginOpen, setLoginOpen] = useState(false);
  const nivelRefs = useRef({});
  const [abrirNivel, setAbrirNivel] = useState({});
  const [accesoConductorOpen, setAccesoConductorOpen] = useState(false);
  const [accesoRecolectorOpen, setAccesoRecolectorOpen] = useState(false);
  const [perfilOpen, setPerfilOpen] = useState(false);
  const pendientesReputacion = usePendientesReputacion(usuario && esPasajero ? "pasajero" : null);
  const sancionPasajero = useMiSancion(!!usuario && esPasajero).pasajero;
  // Se guarda solo el ID, no una copia del objeto — `conductores` ya
  // está suscrito a Realtime (useConductoresPublicos.js), así que
  // derivar el conductor actual de ahí en cada render (en vez de
  // clonarlo al abrir el chat) hace que, si cambia de Libre a En
  // Carrera mientras el chat sigue abierto, la etiqueta de estado en
  // ChatConductorHeader se actualice sola — sin esto quedaba una foto
  // fija del momento en que se abrió el chat, ver ChatModal.jsx.
  const [chatConductorId, setChatConductorId] = useState(null);
  // true: el chat se abrió desde Mensajes y se muestra DENTRO de ese modal
  // (con la flecha para volver); false: modal propio (radar, viaje restaurado).
  const [chatEnMensajes, setChatEnMensajes] = useState(false);
  // Viaje finalizado con el chat cerrado (o la app cerrada): se festeja al
  // volver a la pantalla principal.
  const viajeFinalizado = useViajeFinalizadoAviso({
    campo: "pasajero_id",
    valor: esPasajero ? usuario?.id : null,
    chatAbierto: !!chatConductorId,
  });
  // Conductores de sus chats (24 h) con nombre y foto aunque ya no estén
  // conectados (la lista pública solo trae a los activos).
  // Y los de sus amigos (siempre en Mensajes, aunque no haya chat reciente).
  const amigos = useAmigos(esPasajero ? usuario?.id : null);
  const idsChats = [...new Set([...Object.keys(ultimaActividad), ...amigos.filter((a) => a.estado === "aceptada").map((a) => String(a.otro_id))])]
    .sort()
    .join(",");
  const conductoresDeChats = useConductoresDeMisChats(esPasajero, idsChats);
  const conductorPorId = (id) => conductores.find((c) => c.id === id) ?? conductoresDeChats[id] ?? null;
  const chatConductor = chatConductorId ? conductorPorId(chatConductorId) : null;
  // Con un viaje en curso, solo sigue abierto el chat de ese conductor.
  const motivoChatCerrado =
    conductorAcordadoId && chatConductorId && conductorAcordadoId !== chatConductorId
      ? "Tienes un viaje en curso con otro conductor: este chat se abre de nuevo cuando termine."
      : null;
  // Mensajes del pasajero: todos sus chats de las últimas 24 h, el más
  // reciente arriba, con el último mensaje, la hora y los no leídos.
  const chatsMensajes = Object.keys(ultimaActividad)
    .sort((a, b) => ultimaActividad[b] - ultimaActividad[a])
    .map((id) => ({
      ...(conductorPorId(id) ?? { id }),
      ultimo: ultimos[id] ?? null,
      noLeidos: noLeidos[id] || 0,
      enViaje: id === conductorAcordadoId,
      viajeActivo: !!viajeActivo[id],
      terminado: !!terminoCon(id),
    }));
  // Desde Mensajes se abre cualquier chat de las últimas 24 h (uno de un
  // viaje ya terminado queda de solo lectura dentro de ChatWindow).
  const verChat = (id) => {
    setChatAuto(false);
    setChatEnMensajes(true);
    setChatConductorId(id);
  };

  // Persistencia de sesión (recuperación ante recargas o apagados): sin
  // esto, recargar la página perdía el viaje activo del lado del
  // Pasajero por completo — el conductor lo seguía viendo en su
  // bandeja (`chat_mensajes` nunca se borra), pero acá no quedaba nada
  // que reconstruyera `destinoSeleccionado`/`chatConductorId`. Se
  // ejecuta una sola vez por sesión de Pasajero (dispara de nuevo solo
  // si cambia el usuario logueado, ej. cerrar sesión y entrar con otra
  // cuenta). El `setX(actual => actual ?? …)` de abajo evita pisar algo
  // que el pasajero ya haya elegido a mano en la breve ventana antes de
  // que la consulta responda.
  useEffect(() => {
    if (!esPasajero || !usuario?.id) return undefined;
    let cancelado = false;
    (async () => {
      const { data, error } = await supabase
        .from("chat_mensajes")
        .select("conductor_id, created_at")
        .eq("pasajero_id", usuario.id)
        .eq("tipo", TIPO_MENSAJE_OFERTA)
        .in("estado_oferta", [ESTADO_OFERTA_PENDIENTE, ESTADO_OFERTA_ACEPTADA, ESTADO_OFERTA_EN_TRANSITO])
        .order("created_at", { ascending: false })
        .limit(1);
      if (cancelado || error || !data || data.length === 0) return;

      const conductorIdActivo = data[0].conductor_id;
      // La fila de la oferta no repite el destino — el que lo trae es
      // el primer mensaje del hilo (el auto-mensaje de contacto, ver
      // ChatModal.jsx), así que se busca aparte.
      const { data: mensajeConDestino } = await supabase
        .from("chat_mensajes")
        .select("destino_lat, destino_lng")
        .eq("conductor_id", conductorIdActivo)
        .eq("pasajero_id", usuario.id)
        .not("destino_lat", "is", null)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (cancelado) return;

      if (mensajeConDestino?.destino_lat != null && mensajeConDestino?.destino_lng != null) {
        const lat = mensajeConDestino.destino_lat;
        const lon = mensajeConDestino.destino_lng;
        let nombre = "Destino en curso";
        try {
          nombre = await reverseGeocode(lat, lon);
        } catch {
          // Sin nombre legible se restaura igual con el genérico de
          // arriba — las coordenadas son lo único que de verdad hace
          // falta para que el mapa y la ruta funcionen.
        }
        if (!cancelado) setDestinoSeleccionado((actual) => actual ?? { lat, lon, nombre });
      }
      // Una sesión restaurada siempre fue autocontacto (vino del Radar,
      // el único flujo que persiste destino) — nunca "Contactar" manual.
      if (!cancelado) {
        setChatAuto(true);
        // El viaje recuperado se abre DENTRO de Mensajes (con la flecha
        // para volver a la lista), igual que al tocarlo en la lista.
        setChatEnMensajes(true);
        setChatConductorId((actual) => actual ?? conductorIdActivo);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [esPasajero, usuario?.id]);

  // Radio de búsqueda (ajuste del superadmin, 12 km por defecto): con la
  // ubicación del pasajero, solo los conductores a esa distancia. Sin GPS
  // o sin posición del conductor, no se oculta a nadie; el del viaje
  // acordado se ve siempre.
  const ajustesPlat = useAjustesPlataforma();
  const enRadio = (c) => {
    if (!ajustesPlat.radio_busqueda_activo || !pasajeroPos || c.ultima_lat == null || c.ultima_lng == null) return true;
    if (c.id === conductorAcordadoId) return true;
    return distanciaMetros(pasajeroPos.lat, pasajeroPos.lng, Number(c.ultima_lat), Number(c.ultima_lng)) <= (Number(ajustesPlat.radio_busqueda_km) || 12) * 1000;
  };
  const categoriasConConductores = useMemo(
    () => categorias.filter((cat) => conductores.some((c) => c.categoria_id === cat.id && enRadio(c))),
    [categorias, conductores, pasajeroPos, ajustesPlat.radio_busqueda_activo, ajustesPlat.radio_busqueda_km, conductorAcordadoId] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Centro del lugar elegido (capital del distrito, INEI): RadarGlobal.jsx
  // abre ahí y acota el buscador de direcciones a esa zona.
  const centroFiltro = ubigeoFiltro ? centroUbigeo(indUbigeo, ubigeoFiltro) : null;

  useEffect(() => {
    setActiveTab((prev) => prev || categoriasConConductores[0]?.id || "");
  }, [categoriasConConductores]);

  const conductoresDeLaTab = conductores.filter(
    (c) => c.categoria_id === activeTab && enFiltro(c) && enRadio(c)
  );
  // Orden dentro de cada nivel: libres antes que en carrera, verificados
  // antes que cuentas temporales y, si el pasajero compartió su ubicación,
  // el más cercano. Los que están en contacto (o el del viaje) ya NO se
  // fijan arriba: la lista sigue moviéndose con la actividad; su botón de
  // contactar sigue encendido donde estén.
  const distanciaA = (c) =>
    pasajeroPos && c.ultima_lat != null && c.ultima_lng != null
      ? distanciaMetros(pasajeroPos.lat, pasajeroPos.lng, Number(c.ultima_lat), Number(c.ultima_lng))
      : Infinity;
  const ordenarConductores = (lista) =>
    lista.slice().sort((a, b) => {
      const libre = (c) => (c.estado === ESTADO_CONDUCTOR_ACTIVO ? 0 : 1);
      if (libre(a) !== libre(b)) return libre(a) - libre(b);
      const verificado = (c) => (c.aprobado ? 0 : 1);
      if (verificado(a) !== verificado(b)) return verificado(a) - verificado(b);
      const da = distanciaA(a);
      const db = distanciaA(b);
      return da === db ? 0 : da - db;
    });
  const grupos = agruparPorNivel(conductoresDeLaTab).map((g) => ({ ...g, conductores: ordenarConductores(g.conductores) }));
  // Barra lateral de niveles (como la de subgrupos de Caja): un punto por
  // nivel con conductores, de su color. Tocar uno salta a su grupo y lo
  // abre si estaba cerrado (contador por key del acordeón: al cambiar de
  // pestaña o localidad la key cambia y no se fuerza nada).
  const claveNivel = (nivel) => `${nivel}-${activeTab}-${localidad}`;
  const itemsNiveles = grupos.map((g) => ({ id: g.nivel, label: g.label, color: NIVEL_COLOR[g.nivel] }));

  return (
    <div className="tz-root">
      <Styles />
      {/* Reputación (fase 1a): calificar al conductor al terminar el viaje. */}
      {usuario && esPasajero && (
        <CalificacionesViaje bloqueado={!!chatConductorId || viajeFinalizado.festejar || mostrarBienvenida} />
      )}
      {!mostrarBienvenida && viajeFinalizado.festejar && (
        <AnimacionExitoNeon
          titulo="¡Viaje finalizado!"
          descripcion="Gracias por viajar con Taxi-PE."
          onTerminar={() => {
            const cid = viajeFinalizado.conductorId;
            viajeFinalizado.cerrar();
            // Con Yape, se abre su chat con el número para copiarlo.
            if (!cid) return;
            supabase.rpc("taxi_cobro_de_conductor", { p_conductor_id: cid }).then(({ data }) => {
              if (!data?.numero) return;
              setChatAuto(false);
              setChatEnMensajes(false);
              setChatConductorId(cid);
            });
          }}
        />
      )}
      {mostrarBienvenida && (
        <AnimacionNeonBienvenida
          eyebrow="✦ Bienvenido a TaxiPE ✦"
          titulo={usuario?.nombre}
          descripcion="Sabemos que estás harto de esperar transporte — ¡Qué disfrutes! 😉"
          onTerminar={marcarBienvenidaVista}
        />
      )}
      <header className="tz-header tz-header-cliente">
        <div className="tz-header-row">
          <div className="tz-header-side tz-header-side-left">
            {/* Con sesión de pasajero: Soporte y, debajo, Configuraciones y
                permisos (sus Mensajes y su Perfil van a la derecha). Sin
                sesión, los accesos de conductor/recolector. */}
            {usuario && esPasajero ? (
              <>
                <BotonSoporte />
                <BotonConfiguracion usuarioId={usuario.id}>
                  <SeccionMascota />
                </BotonConfiguracion>
              </>
            ) : (
              <>
                <button
                  className="tz-header-btn"
                  onClick={() => setAccesoConductorOpen(true)}
                  aria-label="Acceso de conductor"
                >
                  <Car size={19} />
                  <span className="tz-header-btn-label">Conductores</span>
                </button>
                <button
                  className="tz-header-btn"
                  onClick={() => setAccesoRecolectorOpen(true)}
                  aria-label="Acceso de recolector"
                >
                  <Users size={19} />
                  <span className="tz-header-btn-label">Recolectores</span>
                </button>
              </>
            )}
          </div>

          <div className="tz-header-center">
            <img src={logo} alt="TaxiP" className="tz-logo" />
            <div className="tz-subtitle-slot">
              <TextoMaquina mensajes={["Tu taxi, al toque", ...descripcionesPasajero]} className="tz-subtitle-usuario" />
            </div>
          </div>

          <div className="tz-header-side tz-header-side-right">
            {/* Pasajero: Mensajes y, debajo, su Perfil (ahí cierra sesión). */}
            {usuario && esPasajero ? (
              <>
                <BotonMensajes
                  usuarioId={usuario.id}
                  conductores={chatsMensajes}
                  amigos={amigos}
                  onAbrirConductor={verChat}
                  chatConductorId={chatEnMensajes && chatConductor ? chatConductorId : null}
                  onCerrarChatConductor={() => setChatConductorId(null)}
                  renderChatConductor={() => (
                    <ChatErrorBoundary>
                      <ChatModalContenido
                        key={chatConductorId}
                        conductor={chatConductor}
                        pasajeroId={usuario.id}
                        categorias={categorias}
                        destino={destinoSeleccionado}
                        autoContactar={chatAuto}
                        chatCerradoMotivo={motivoChatCerrado}
                        onLimpiarDestino={() => setSeleccionados({})}
                        onClose={() => setChatConductorId(null)}
                        onVolver={() => setChatConductorId(null)}
                      />
                    </ChatErrorBoundary>
                  )}
                />
                <button
                  className="tz-header-btn"
                  onClick={() => setPerfilOpen(true)}
                  aria-label="Perfil"
                  title="Perfil"
                  style={{ position: "relative" }}
                >
                  <UserRound size={19} />
                  <span className="tz-header-btn-label">Perfil</span>
                  {/* Por calificar: la tarjeta "Mi reputación" está en el perfil. */}
                  {pendientesReputacion > 0 && (
                    <span className="tz-header-btn-badge">{pendientesReputacion > 9 ? "+9" : pendientesReputacion}</span>
                  )}
                </button>
              </>
            ) : (
              <BotonSoporte />
            )}
            {usuario ? (
              !esPasajero && (
                <button className="tz-header-btn" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión">
                  <LogOut size={19} />
                  <span className="tz-header-btn-label">Salir</span>
                </button>
              )
            ) : (
              <button className="tz-header-btn" onClick={() => setLoginOpen(true)} aria-label="Ingresar">
                <LogIn size={19} />
                <span className="tz-header-btn-label">Login</span>
              </button>
            )}
          </div>
        </div>
      </header>
      {perfilOpen && <PerfilPasajeroModal onClose={() => setPerfilOpen(false)} />}
      {/* Don Peje: guía del pasajero (espera a la bienvenida y al festejo del viaje). */}
      {usuario && esPasajero && (
        <GuiaDonPeje
          rol="pasajero"
          nombre={usuario.nombre}
          pausada={mostrarBienvenida || viajeFinalizado.festejar || !!opcionesDP}
          resolverLocal={resolverLocalDP}
          contextoExtra={contextoDP}
          onDirectorio={alDirectorioDP}
        />
      )}
      {opcionesDP && tarjetasDP.length > 0 && (
        <EscenaOpcionesDonPeje
          key={opcionesDP.texto + opcionesDP.ids.join()}
          texto={opcionesDP.texto}
          opciones={tarjetasDP}
          onElegir={elegirOpcionDP}
          onCerrar={() => setOpcionesDP(null)}
        />
      )}
      {/* Banda con brillo bajo la cabecera, detrás del filtro de localidad
         (igual que la barra de filtros de Caja Tonazo): solo fondo. */}
      <div className="tz-banda-filtros" aria-hidden="true" />

      {/* Como la barra de Caja Tonazo (tz-admin-filterbar): a todo el
         ancho y pegada a la cabecera, con su mismo relleno, para que RADAR
         quede donde allá va el botón de Taxi PE, «Localidad» centrado y
         las gemas donde allá van las gemas. En celular: el filtro arriba y
         RADAR + gemas en la fila de abajo, cada uno en su mitad. */}
      <div className="tz-barra-radar-franja">
        <div className={`tz-barra-radar-grid${esPasajero && misGemas != null ? " con-gemas" : ""}`}>
          {/* El desplegable de Localidad queda centrado en su lugar y se
             corta por la derecha: en ese hueco va el radar (gira y, cada
             tanto, aparecen puntos rojos). «Localidad» va centrado sobre
             el desplegable. */}
          <div className="tz-barra-radar-centro">
            <div className="tz-barra-radar-localidad">
              <label className="tz-barra-radar-etiqueta">Localidad</label>
              <div className="tz-localidad-filtro-wrap">
                {/* Departamento › Provincia › Distrito: solo lugares con
                   conductores (o localidades del admin). */}
                <SelectorUbigeo
                  valor={ubigeoFiltro}
                  onCambiar={setUbigeoFiltro}
                  disponibles={disponiblesFiltro}
                  client={supabase}
                  ariaLabel="Filtrar por ubicación"
                />
              </div>
            </div>
            <button
              type="button"
              className="tz-radar-circulo"
              onClick={handleAbrirRadar}
              aria-label={destinoSeleccionado ? "Ver radar" : "Abrir el radar y buscar destino"}
              title="Radar"
            >
              <span className="tz-radar-circulo-pantalla" aria-hidden="true">
                <span className="tz-radar-circulo-barrido" />
                <span className="tz-radar-circulo-blip is-1" />
                <span className="tz-radar-circulo-blip is-2" />
                <span className="tz-radar-circulo-blip is-3" />
                <span className="tz-radar-circulo-blip is-4" />
                <span className="tz-radar-circulo-blip is-5" />
              </span>
            </button>
          </div>
          <div className="tz-barra-radar-lado tz-barra-radar-der">
            {esPasajero && misGemas != null && (
              <div className="tz-fila-saldo">
                {/* Gemas cruzadas: verdes (comprando en tiendas) y
                   celestes (viajando). Al subir, aparece la gema ganada. */}
                <SaldoGemas usuarioId={usuario.id} verdes={misGemas.verdes} celestes={misGemas.celestes} devueltasVerdes={misGemas.devueltas} devueltasCelestes={misGemas.devueltasCelestes} />
              </div>
            )}
          </div>
        </div>
      </div>

      <main className="tz-main">
        {/* Reportes (fase 4a): cuenta suspendida o bloqueada. */}
        <AvisoSancion sancion={sancionPasajero} rol="pasajero" apelar={apelarSancion} />
        {/* Restauración de layout: el filtro de localidad vuelve a la
           pantalla principal, encima del botón de Radar, los dos
           centrados (ver .tz-radar-bar en Styles.jsx) — antes vivía
           suelto más abajo, entre las pestañas y la lista. */}
        <div className="tz-radar-bar">
          {/* El Buscador Inteligente se mudó adentro de <RadarGlobal/> —
             acá solo queda mostrar el destino YA elegido (si hay) y el
             botón que abre el Radar, donde vive el buscador/pin. */}
          {destinoSeleccionado && (
            <div className="tz-destino-actual-pill">
              <MapPin size={14} />
              <span>{destinoSeleccionado.nombre}</span>
              {/* Borra el destino y abre el Radar para elegir otro (no con
                 un viaje ya acordado: ese destino es el del viaje). */}
              {!conductorAcordadoId && (
                <button
                  type="button"
                  className="tz-destino-borrar"
                  onClick={() => {
                    setDestinoSeleccionado(null);
                    handleAbrirRadar();
                  }}
                  aria-label="Borrar destino y elegir otro"
                  title="Borrar destino y elegir otro"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div className="tz-loading" style={{ minHeight: "40vh" }}>
            <Loader2 className="tz-spin" size={28} />
            <p>Buscando conductores…</p>
          </div>
        ) : (
          <>
            {categoriasConConductores.length > 0 && (
              <nav className="tz-tabs">
                {categoriasConConductores.map((cat) => (
                  <button
                    key={cat.id}
                    className={`tz-tab ${activeTab === cat.id ? "tz-tab-active" : ""}`}
                    onClick={() => setActiveTab(cat.id)}
                  >
                    {cat.nombre}
                  </button>
                ))}
              </nav>
            )}

            {error ? (
              <div className="tz-empty">
                <p>{error}</p>
              </div>
            ) : grupos.length === 0 ? (
              <div className="tz-empty">
                <p>No hay conductores disponibles en este momento.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {/* Acordeón Inteligente: `grupos` (agruparPorNivel) ya
                   filtra los niveles SIN conductores en esta
                   tab+localidad — todo lo que llega acá tiene al menos
                   uno, así que "tiene conductores disponibles en esta
                   zona" = "está en este array". `defaultOpen` los abre a
                   todos apenas hay una localidad elegida; sin localidad,
                   arrancan colapsados (salvo el primero, para no dejar
                   la pantalla vacía a simple vista). El `key` con
                   `localidad`+`activeTab` fuerza un remount cada vez que
                   cambia el filtro, para que ese `defaultOpen` se
                   reevalúe de cero en vez de quedar pegado al estado
                   manual que el usuario haya tocado antes. */}
                <ScrollSpySidebar
                  items={itemsNiveles}
                  getSectionEl={(id) => nivelRefs.current[id]}
                  onIr={(id) => setAbrirNivel((p) => ({ ...p, [claveNivel(id)]: (p[claveNivel(id)] || 0) + 1 }))}
                  ariaLabel="Niveles de servicio"
                />
                {grupos.map((g, i) => (
                  <NivelAccordionGroup
                    key={claveNivel(g.nivel)}
                    seccionRef={(el) => {
                      nivelRefs.current[g.nivel] = el;
                    }}
                    abrir={abrirNivel[claveNivel(g.nivel)] || 0}
                    nivel={g.nivel}
                    label={g.label}
                    count={g.conductores.length}
                    defaultOpen={localidad ? true : i === 0}
                  >
                    <div className="tz-grid">
                      {g.conductores.map((c) => (
                        <ConductorPublicCard
                          key={c.id}
                          conductor={c}
                          isLoggedIn={esPasajero}
                          layout
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        >
                          {/* Candado de Negociación Única: "Contactar" ya
                             NO es una vía para arrancar un contacto nuevo
                             — directamente no existe en el DOM salvo en
                             la tarjeta del conductor que ya está activo
                             (elegido con su ícono de taxi en el
                             Radar/mapa), donde sirve para REABRIR ese
                             mismo hilo. `null`, no un botón deshabilitado
                             — el pasajero no debe ni verlo en el resto de
                             las tarjetas. */}
                          {chatsActivos.includes(c.id) && (
                            <button
                              type="button"
                              className="tz-scan-btn tz-payment-save"
                              style={{ justifyContent: "center", marginTop: 10 }}
                              onClick={() => abrirChat(c.id, { auto: false })}
                            >
                              <MessageCircle size={16} /> Contactar
                            </button>
                          )}
                        </ConductorPublicCard>
                      ))}
                    </div>
                  </NivelAccordionGroup>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {loginOpen && (
        <div className="tz-modal-backdrop">
          <div className="tz-modal" onClick={(e) => e.stopPropagation()}>
            <button className="tz-modal-close" onClick={() => setLoginOpen(false)} aria-label="Cerrar">
              <X size={18} />
            </button>
            <img src={logo} alt="TaxiP" className="tz-modal-logo" />
            <p className="tz-brand-sub">Ingresa o regístrate</p>
            <PasajeroAuthForm onSuccess={() => setLoginOpen(false)} />
          </div>
        </div>
      )}

      {accesoConductorOpen && <AccesoConductorModal onClose={() => setAccesoConductorOpen(false)} />}

      {/* Recolectores: ingresan o se registran aquí o en /recolector (su app). */}
      {accesoRecolectorOpen && <AccesoRecolectorModal onClose={() => setAccesoRecolectorOpen(false)} />}

      {chatConductor && esPasajero && !chatEnMensajes && (
        <ChatModal
          // Bug de "Viaje Fantasma" (blindaje defensivo, igual que
          // ConductorChatInboxModal en ConductorPage.jsx): si alguna vez
          // `chatConductorId` pasa de un conductor a otro SIN pasar por
          // null en el medio, este `key` fuerza un remount limpio en vez
          // de reusar la instancia vieja de ChatWindow (con su mapa/
          // estado del viaje anterior todavía cargado).
          key={chatConductorId}
          conductor={chatConductor}
          pasajeroId={usuario.id}
          categorias={categorias}
          // `destino` puede llegar null en el flujo manual ("Contactar" de
          // la tarjeta, chatAuto=false) — ChatModal.jsx no lo necesita ahí,
          // solo lo usa cuando `autoContactar` es true (auto-mensaje
          // contextual "...hasta {destino.nombre}?").
          destino={destinoSeleccionado}
          autoContactar={chatAuto}
          chatCerradoMotivo={motivoChatCerrado}
          // Limpieza de memoria (anti-reciclaje): al cancelar o
          // finalizar un viaje, ChatWindow.jsx llama esto para que el
          // próximo viaje NO herede un destino de la carrera anterior.
          // También libera el Candado de Negociación Única — mismos DOS
          // casos exactos (cancelado Y finalizado, ver los dos efectos
          // que llaman a `onLimpiarDestino` en ChatWindow.jsx), así que
          // no hace falta un callback aparte para esto.
          // El destino ya NO se borra solo (se queda fijo hasta la X).
          onLimpiarDestino={() => setSeleccionados({})}
          onClose={() => setChatConductorId(null)}
        />
      )}

      {radarOpen && (
        <RadarGlobal
          conductores={conductores}
          categorias={categorias}
          localidadFiltro={localidad}
          localidades={localidades}
          centroFiltro={centroFiltro}
          filtroConductor={enFiltro}
          destino={destinoSeleccionado}
          buscarInicial={buscarRadar}
          onClose={() => {
            setRadarOpen(false);
            setBuscarRadar("");
          }}
          onSeleccionarConductor={elegirConductorRadar}
          pasajero={!!(usuario && esPasajero)}
          // Elegir Destino (RadarGlobal.jsx) — llega desde el buscador de
          // direcciones O el pin manual, las dos formas conviven ahí
          // adentro; acá da igual cuál fue, siempre {lat, lon, nombre}.
          onDestinoElegido={setDestinoSeleccionado}
          // Botón "❌ Cambiar Ubicación" dentro del propio Radar — hace
          // falta aparte porque el buscador quedó adentro del modal, no
          // hay ninguna otra "X" visible mientras el Radar está abierto.
          onLimpiarDestino={() => setDestinoSeleccionado(null)}
        />
      )}

      {anuncio && (
        <AnuncioPopupModal alVer={alVerAnuncio} anuncios={anuncios} onClose={cerrarAnuncio} canalChat={usuario && esPasajero ? "taxipe" : null} />
      )}

      {avisoDestino && <div className="tz-toast-flotante">{avisoDestino}</div>}
    </div>
  );
}
