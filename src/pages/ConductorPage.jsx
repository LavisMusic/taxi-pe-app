import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LogOut,
  Pencil,
  UserRound,
  Zap,
  Car,
  Ban,
  Bike,
  CalendarClock,
  MessageCircle,
  Save,
  Loader2,
  X,
  Receipt,
  History,
  BarChart3,
  Wallet,
  Target,
  MapPinOff,
} from "lucide-react";
import { useTaxiAuth } from "../contexts/TaxiAuthContext";
import { useAjustesPlataforma } from "../lib/ajustesPlataforma";
import { useConductorSesion } from "../hooks/useConductorSesion";
import { useHilosChatConductor } from "../hooks/useChatMensajes";
import { useCategoriasPublicas } from "../hooks/useCategoriasPublicas";
import { useGpsBroadcaster } from "../hooks/useGpsBroadcaster";
import { avisarRepartoDisponible } from "../hooks/useRadarPublico";
import { useWakeLock } from "../hooks/useWakeLock";
import { usePaquetes } from "../hooks/usePaquetes";
import { membresiasMayores } from "../lib/mejoraMembresia";
import { useBienvenidaNeon } from "../hooks/useBienvenidaNeon";
import { useMembresiaActivadaNeon } from "../hooks/useMembresiaActivadaNeon";
import {
  ESTADO_CONDUCTOR_ACTIVO,
  ESTADO_CONDUCTOR_OCUPADO,
  ESTADO_CONDUCTOR_DESCONECTADO,
  ESTADO_CONDUCTOR_INHABILITADO,
  ESTADO_CONDUCTOR_RECHAZADO,
  ESTADO_VERIFICACION_TEMPORAL,
  ESTADO_VERIFICACION_EN_REVISION,
} from "../lib/taxiEnums";
import { formatDate, formatSoles } from "../utils/format";
import Styles from "../components/Styles";
import PerfilConductorModal from "../components/PerfilConductorModal";
import ConductorPublicCard from "../components/ConductorPublicCard";
import ConductorChatInboxModal from "../components/ConductorChatInboxModal";
import { useMensajesPlataforma } from "../hooks/useMensajesPlataforma";
import { useAbrirMensajesDesdeAviso } from "../hooks/useAbrirMensajesDesdeAviso";
import AnimacionNeonBienvenida from "../components/AnimacionNeonBienvenida";
import AnimacionExitoNeon from "../components/AnimacionExitoNeon";
import { useViajeFinalizadoAviso } from "../hooks/useViajeFinalizadoAviso";
import CalificacionesViaje from "../components/CalificacionesViaje";
import { usePendientesReputacion } from "../components/MiReputacion";
import VerificarConductorForm from "../components/VerificarConductorForm";
import Dropdown from "../components/Dropdown";
import GemasRecolectadas from "../components/GemasRecolectadas";
import { useMetaGemas } from "../hooks/useMetaGemas";
import { supabase } from "../supabaseClient";
import PanelesConductor from "../components/conductor/PanelesConductor";
import PanelDelivery from "../components/conductor/PanelDelivery";
import { CerrarTurnoModal, HistorialTurnosModal, EstadisticasModal } from "../components/conductor/TurnoConductorModales";
import { useTurnoConductor, useEstadisticasConductor } from "../hooks/useTurnoConductor";
import { useTurnoCaja } from "../hooks/useTurnoCaja";
import { useEntregasRepartidor } from "../hooks/useEntregasRepartidor";
import RecargarConductorModal from "../components/conductor/RecargarConductorModal";
import MetaDiaModal, { gananciaHoy } from "../components/conductor/MetaDiaModal";
import logo from "../assets/logo.webp";
import BotonSoporte from "../components/BotonSoporte";
import { BotonConfiguracion } from "../components/ConfiguracionesModal";
import GuiaDonPeje, { EVENTO_MEJORAR_DONPEJE } from "../components/mascota/GuiaDonPeje";
import { normalizar } from "../lib/donPejeTaxi";
import SeccionMascota from "../components/mascota/SeccionMascota";
import SeccionZonasTrabajo from "../components/conductor/SeccionZonasTrabajo";
import TextoMaquina from "../components/TextoMaquina";
import AnuncioPopupModal from "../components/AnuncioPopupModal";
import { useDescripcionesPublico } from "../hooks/useDescripciones";
import { useAnuncioActivo } from "../hooks/useAnuncioActivo";
import { useMiSancion, apelarSancion } from "../hooks/useMiSancion";
import AvisoSancion from "../components/AvisoSancion";
import { useConductorPresenciaTrack } from "../hooks/useConductorPresenciaTrack";

// Ruta /conductor — entra por RequireUsuarioRol rol="conductor".
// Mobile-first a propósito: una sola columna angosta (max 420px,
// centrada), textos y botón grandes — es la pantalla que el chofer
// tiene abierta mientras maneja, no un dashboard para leer con calma.
export default function ConductorPage() {
  const { usuario, logout, updateUsuario } = useTaxiAuth();
  // Chats fijados "Taxi PE" y "Tonazo" (van dentro de su bandeja de chats).
  const plataforma = useMensajesPlataforma(usuario?.id);
  // Tocar una notificación emergente abre su bandeja en ese chat fijado.
  const [canalDesdeAviso, setCanalDesdeAviso] = useState(null);
  useAbrirMensajesDesdeAviso((canal) => {
    // Aviso de un chat de viaje: abre la bandeja en ese pasajero.
    if (canal?.startsWith("pasajero:")) {
      setCanalDesdeAviso(null);
      setPasajeroDesdeAlerta(canal.slice("pasajero:".length));
    } else {
      setCanalDesdeAviso(canal);
    }
    setMensajesOpen(true);
  }, !!usuario?.id);
  const { conductor, loading, error, setEstado, actualizar, refresh: refrescarConductor } = useConductorSesion(usuario);
  // "Conectado ahora" para el visor del Admin (por el id de su cuenta).
  useConductorPresenciaTrack(usuario?.id);
  const [mostrandoVerificacion, setMostrandoVerificacion] = useState(false);
  const { unreadCount, alertaSenas, descartarAlertaSenas, pasajerosEnCarrera } = useHilosChatConductor(conductor?.id);
  // Texto bajo el logo: el nombre y después las descripciones del Admin
  // para conductores; y los anuncios para conductores (o para ambos).
  const descripcionesConductor = useDescripcionesPublico("conductores");
  const { anuncio, anuncios, cerrar: cerrarAnuncio, alVer: alVerAnuncio } = useAnuncioActivo("conductores");
  // Panel de Categorías e Íconos: la propia categoría del conductor —
  // el mismo ícono que ya se ve en RadarGlobal.jsx ahora también en el
  // mapa interno de SU bandeja de chats (ConductorChatInboxModal.jsx).
  const { categorias: categoriasPublicas } = useCategoriasPublicas();
  const iconoCategoriaUrl = categoriasPublicas.find((cat) => cat.id === conductor?.categoria_id)?.icono_url || null;

  // Animación Épica de Bienvenida — Fase Neón, en 3 partes (bug/pedido:
  // antes era una sola cosa, "muestra el paquete destacado al primer
  // login", y se pidió separarlo):
  //
  //   A) Bienvenida de cuenta nueva — una sola vez por usuario, al
  //      entrar por primera vez. Ya NO depende de que haya un paquete
  //      de membresía configurado; el mensaje es genérico ("Consigue
  //      clientes fácil y rápido"), no habla de ninguna membresía en
  //      particular.
  //   B) Membresía Activada — cada vez que `conductor.membresia_paquete_id`
  //      CAMBIA de verdad (primera activación o upgrade/downgrade a
  //      otro paquete) — ver useMembresiaActivadaNeon.js. Comparación
  //      por ESTADO (¿es un paquete distinto al de la última vez?),
  //      porque la membresía es "una a la vez".
  //
  // Si las dos quieren mostrarse a la vez, A > B en prioridad — la que
  // pierde el turno no se pierde, sigue "pendiente" en su propio hook
  // hasta que le toque. (La "Compra Confirmada" de créditos se quitó:
  // el sistema de créditos ya no existe.)
  const { mostrar: mostrarBienvenida, marcarVista: marcarBienvenidaVista } = useBienvenidaNeon(
    usuario?.id,
    !!conductor
  );
  const { paquetes: paquetesMembresia } = usePaquetes();
  const { paqueteIdActivado, marcarVista: marcarMembresiaVista } = useMembresiaActivadaNeon(
    conductor?.id,
    conductor?.membresia_paquete_id ?? null
  );
  // String(p.id) porque useMembresiaActivadaNeon.js normaliza el id a
  // string a propósito (ver el comentario largo ahí — comparar number
  // contra string, sin esto, nunca matchea nada).
  const paqueteActivado = paquetesMembresia.find((p) => String(p.id) === paqueteIdActivado) ?? null;
  const mostrarMembresiaActivada = !mostrarBienvenida && !!paqueteActivado;


  // Paywall del Conductor: acceso si tiene membresía vigente O créditos
  // (OR, no AND) — un conductor puede operar bajo cualquiera de los dos
  // modelos de cobro de esta app (ver TIPO_ITEM_MEMBRESIA/CREDITOS en
  // taxiEnums.js). Sin acceso solo cuando NINGUNO de los dos alcanza.
  // Se calcula ACÁ ARRIBA (no más abajo, donde vivía antes) porque
  // useGpsBroadcaster.js también lo necesita.
  // Bug real encontrado acá (no era el fetch — `creditos` y
  // `vencimiento_suscripcion` ya venían pedidos en useConductorSesion.js
  // desde la ronda pasada): `vencida` solo daba `true` si HABÍA una
  // fecha de vencimiento Y ya pasó. Un conductor que JAMÁS tuvo una
  // membresía (vencimiento_suscripcion = null, típico de uno nuevo que
  // solo opera a créditos) caía en `vencida = false` — "no vencida"
  // interpretado como "vigente" — y `tieneAcceso` daba `true` sin
  // importar los créditos, salteándose el Paywall entero. Ahora
  // `tieneMembresiaVigente` exige una fecha REAL y no vencida; null ya
  // no cuenta como "tiene membresía".
  const diasRestantes = conductor?.vencimiento_suscripcion
    ? Math.ceil((new Date(conductor.vencimiento_suscripcion) - new Date()) / 86400000)
    : null;
  const vencida = diasRestantes != null && diasRestantes < 0;
  // Días de gracia (20261214110000, Ajustes del admin): vencida pero dentro
  // de la gracia sigue trabajando (la base hace lo mismo en el radar).
  const { dias_gracia_conductor: diasGracia = 0, dias_aviso_vence: diasAviso = 3 } = useAjustesPlataforma();
  const graciaHasta =
    conductor?.vencimiento_suscripcion && diasGracia > 0
      ? new Date(new Date(conductor.vencimiento_suscripcion).getTime() + diasGracia * 86400000)
      : null;
  const enGracia = vencida && !!graciaHasta && graciaHasta.getTime() > Date.now();
  const porVencer = !vencida && diasRestantes != null && diasAviso > 0 && diasRestantes <= diasAviso;
  const tieneMembresiaVigente = diasRestantes != null && (diasRestantes >= 0 || enGracia);
  // Bug reportado — Inhabilitado por Admin: un baneo manual (ver
  // ESTADO_CONDUCTOR_INHABILITADO en taxiEnums.js) corta el acceso de
  // raíz, sin importar cuánta membresía/créditos tenga — a diferencia
  // del "sin saldo" de abajo, esto NO se levanta solo al recargar, hace
  // falta que el Admin lo vuelva a cambiar de estado a mano.
  // Reportes (fase 4a): suspendido o bloqueado por un reporte = sin acceso
  // (la base también se lo impide).
  const sancionConductor = useMiSancion(!!conductor).conductor;
  const inhabilitadoPorAdmin = conductor?.estado === ESTADO_CONDUCTOR_INHABILITADO || !!sancionConductor;
  // Cuenta sin aprobar (temporal o en revisión): trabaja igual, pero
  // primero elige su vehículo (sale con ese ícono en el radar). Si el
  // Admin rechazó su verificación, no se conecta hasta reenviarla.
  const sinVehiculo = !!conductor && !conductor.categoria_id;
  const rechazado = conductor?.estado === ESTADO_CONDUCTOR_RECHAZADO;
  // La fila del conductor manda: si el Admin lo rechazó, la sesión puede
  // seguir creyendo que la cuenta está 'en_revision'.
  const enRevision = !rechazado && usuario?.estado_verificacion === ESTADO_VERIFICACION_EN_REVISION;
  const [guardandoVehiculo, setGuardandoVehiculo] = useState(false);
  const elegirVehiculo = async (categoriaId) => {
    if (!conductor || !categoriaId) return;
    setGuardandoVehiculo(true);
    await actualizar(conductor.id, { categoria_id: categoriaId });
    setGuardandoVehiculo(false);
  };
  const tieneAcceso = !inhabilitadoPorAdmin && tieneMembresiaVigente;

  // En carrera (pasajero con oferta aceptada o en tránsito): el switch de
  // taxi queda bloqueado y no recibe repartos. Repartiendo (pedidos de
  // reparto aceptados): no recibe pasajeros (la base además lo pasó a
  // Desconectado) y no puede apagar el modo delivery hasta entregar todo.
  const repartos = useEntregasRepartidor(conductor?.aprobado ? conductor.id : null);
  const enCarrera = (pasajerosEnCarrera?.length ?? 0) > 0;
  const repartiendo = repartos.entregasActivas.length > 0;

  // Fase 3 — transmite el GPS del conductor mientras tenga sesión, sin
  // depender de que tenga algún chat abierto (ver useGpsBroadcaster.js:
  // decide solo si va al radar público o al canal privado de la
  // carrera, según conductor.estado). Fix Seguridad (Paywall Estricto):
  // `tieneAcceso` corta el canal PÚBLICO de raíz — aunque `estado` en la
  // base todavía diga "activo" (stale, ver el auto-apagado más abajo),
  // este conductor deja de transmitirse al Radar en el instante en que
  // se queda sin créditos ni membresía, sin esperar ningún UPDATE.
  const { problemaGps } = useGpsBroadcaster({
    conductorId: conductor?.id,
    estado: conductor?.estado,
    pasajerosEnCarrera,
    asientosOcupados: conductor?.asientos_ocupados,
    asientosTotales: conductor?.asientos_totales,
    tieneAcceso,
    // Modo delivery: comparte su ubicación con los negocios de Caja
    // Tonazo aunque esté en el panel de Viajes o Desconectado como taxi.
    modoDelivery: !!conductor?.modo_delivery && tieneMembresiaVigente && !inhabilitadoPorAdmin,
  });

  // Fix Seguridad (Auto-Apagado): si se detecta que ya no tiene acceso
  // pero su `estado` en la base TODAVÍA dice Activo/Ocupado (quedó así
  // desde antes de quedarse sin saldo — nadie lo tocó a mano todavía),
  // se fuerza un UPDATE a Desconectado. Esto es lo que saca al
  // conductor del Radar a nivel de DATOS, no solo de la UI/el Broadcast
  // de arriba — cualquier otra consulta que mire `conductores.estado`
  // directamente (ej. el fetch inicial de useRadarPublico.js) también
  // deja de encontrarlo.
  useEffect(() => {
    if (!conductor || tieneAcceso) return;
    if (conductor.estado === ESTADO_CONDUCTOR_ACTIVO || conductor.estado === ESTADO_CONDUCTOR_OCUPADO) {
      setEstado(ESTADO_CONDUCTOR_DESCONECTADO);
    }
  }, [conductor, tieneAcceso, setEstado]);

  const [toggling, setToggling] = useState(false);
  // Celebración a pantalla completa al confirmar una entrega de reparto
  // (QR o PIN) — vive acá y no en EntregasRepartidorPanel porque ese
  // panel se desmonta solo apenas no le quedan entregas activas.
  const [exitoEntrega, setExitoEntrega] = useState(false);
  const [toggleError, setToggleError] = useState("");
  const [editandoPerfil, setEditandoPerfil] = useState(false);
  const pendientesReputacion = usePendientesReputacion(conductor ? "conductor" : null);
  const [mensajesOpen, setMensajesOpen] = useState(false);
  // Chat de una entrega pedido desde su tarjeta de reparto (botón
  // "Mensajes" de EntregaActivaModal): abre la bandeja directo en él.
  const [entregaDesdePanel, setEntregaDesdePanel] = useState(null); // { id, hilo }
  useEffect(() => {
    const abrir = (ev) => {
      if (!ev.detail?.id) return;
      setEntregaDesdePanel({ id: ev.detail.id, hilo: ev.detail.hilo || "cajero_conductor" });
      setMensajesOpen(true);
    };
    window.addEventListener("tz-abrir-chat-entrega", abrir);
    return () => window.removeEventListener("tz-abrir-chat-entrega", abrir);
  }, []);
  // Viaje finalizado (lo cerró el pasajero) con la bandeja cerrada: se
  // festeja al volver a la pantalla principal.
  const viajeFinalizado = useViajeFinalizadoAviso({
    campo: "conductor_id",
    valor: conductor?.id ?? null,
    chatAbierto: mensajesOpen,
  });
  // Con qué pasajero abrir la bandeja — normalmente null (arranca en la
  // lista de hilos); si el conductor tocó "Ver Chat" desde la alerta de
  // "Hacer Señas", entra directo a esa conversación.
  const [pasajeroDesdeAlerta, setPasajeroDesdeAlerta] = useState(null);
  const [descripcion, setDescripcion] = useState("");
  const [editandoDescripcion, setEditandoDescripcion] = useState(false);
  const [savingDescripcion, setSavingDescripcion] = useState(false);

  const estadoActivo = conductor?.estado === ESTADO_CONDUCTOR_ACTIVO;

  // Mantiene la pantalla encendida mientras el conductor está operativo
  // (Activo/Ocupado) — cubre viajes y repartos, para que el GPS no se
  // suspenda al apagarse la pantalla. Ver useWakeLock.js.
  useWakeLock(
    conductor?.estado === ESTADO_CONDUCTOR_ACTIVO ||
      conductor?.estado === ESTADO_CONDUCTOR_OCUPADO ||
      !!conductor?.modo_delivery
  );

  // Dos paneles (Viajes / Delivery) y el pie de página del turno.
  const [panel, setPanel] = useState("viajes");
  const [cambiandoDelivery, setCambiandoDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState("");
  const [modalTurno, setModalTurno] = useState(null); // "cerrar" | "historial" | "estadisticas" | "recargar" | "meta"
  // Dashboard (fase 11): "Mejorar membresía" vuelve acá y abre la recarga
  // (y el botón "Dashboard" del pie lleva a /conductor/dashboard).
  const irA = useNavigate();
  const ubicacion = useLocation();
  const [mejoraMembresia, setMejoraMembresia] = useState(null); // { paqueteId, motivo }
  useEffect(() => {
    if (!ubicacion.state?.mejorar) return;
    setMejoraMembresia({ paqueteId: ubicacion.state.paqueteId || null, motivo: ubicacion.state.motivo || "" });
    irA(ubicacion.pathname, { replace: true, state: null });
    setModalTurno("recargar");
  }, [ubicacion.state]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Mejorar» en Zonas de trabajo: sugiere la membresía más barata que dé
  // más zonas que la actual (si ninguna da más, la más barata de las mayores).
  const mejorarPorZonas = (maxActual) => {
    const mayores = membresiasMayores(paquetesMembresia, conductor?.membresia_paquete_id).sort(
      (a, b) => Number(a.precio || 0) - Number(b.precio || 0)
    );
    const sugerida = mayores.find((p) => Number(p.zonas_max ?? 2) > maxActual) || mayores[0] || null;
    setMejoraMembresia({ paqueteId: sugerida?.id || null, motivo: "Más zonas de trabajo" });
    setModalTurno("recargar");
  };
  // "Mejorar membresía" desde el chat de Don Peje (más tokens de IA).
  useEffect(() => {
    const f = () => {
      setMejoraMembresia({ paqueteId: null, motivo: "Más consultas a Don Peje" });
      setModalTurno("recargar");
    };
    window.addEventListener(EVENTO_MEJORAR_DONPEJE, f);
    return () => window.removeEventListener(EVENTO_MEJORAR_DONPEJE, f);
  }, []);
  const turno = useTurnoConductor(conductor?.id);
  // Aviso de las 23:30 (migración 20261105130000): se abre solo "Cerrar
  // turno", con hasta 3 extensiones de 30 min. Nunca a mitad de una carrera
  // o de un reparto: el aviso espera a que termine.
  const avisoTurno = useTurnoCaja({
    estadoRpc: "taxi_estado_turno_conductor",
    extenderRpc: "taxi_extender_turno_conductor",
  });
  const enOperacion = enCarrera || repartiendo;
  // Se abre solo una vez por vencimiento (si lo cierra, no vuelve al
  // regresar de su dashboard); obligatorio, sigue encima.
  useEffect(() => {
    if (avisoTurno.avisar && !enOperacion) setModalTurno("cerrar");
  }, [avisoTurno.avisar, enOperacion]);
  const cierreTurnoObligatorio = avisoTurno.obligatorio && !enOperacion;
  const { estadisticas, refrescar: refrescarEstadisticas } = useEstadisticasConductor(conductor?.id);

  const handleToggleDelivery = async () => {
    if (!conductor || cambiandoDelivery) return;
    // Igual que el switch de taxi: en pleno viaje no se apaga el delivery.
    if (conductor.modo_delivery && (enCarrera || repartiendo)) return;
    setCambiandoDelivery(true);
    setDeliveryError("");
    const encender = !conductor.modo_delivery;
    const { error: errDelivery } = await actualizar(conductor.id, { modo_delivery: encender });
    setCambiandoDelivery(false);
    // Los negocios que están eligiendo repartidor lo sacan (o lo suman) en vivo.
    if (!errDelivery) avisarRepartoDisponible(conductor.id, encender);
    if (errDelivery) {
      setDeliveryError(
        errDelivery.code === "22023" ? errDelivery.message : "No se pudo cambiar el modo delivery. Intenta de nuevo."
      );
    }
  };

  // Meta del día: festejo una sola vez por día al alcanzarla.
  const ganadoHoy = gananciaHoy(estadisticas);

  // Gemas verdes que le pagaron los pasajeros (fase 2): caja con su tope.
  const [gemasCobradas, setGemasCobradas] = useState(null);
  // Meta de gemas (20261214100000): tarjeta "Mi meta" y explicación inicial.
  const { abrirMeta, modalMeta, montoMeta } = useMetaGemas({
    rol: "conductor",
    cuentaId: conductor?.id,
    activo: !!gemasCobradas?.activo,
    diasCanje: diasAviso,
    onCanjear: () => setModalTurno("recargar"),
  });
  useEffect(() => {
    if (!conductor?.id) return undefined;
    let cancel = false;
    const leer = () =>
      supabase.rpc("taxi_mis_gemas_conductor").then(({ data, error }) => {
        if (!cancel && !error && data) setGemasCobradas(data);
      });
    leer();
    const t = setInterval(leer, 30000);
    // Al instante: cuando cobra una gema (su caja) o un pasajero la aparta
    // al aceptar una oferta (sus chats).
    const canal = supabase
      .channel(`gemas-conductor-${conductor.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "taxi_gemas_conductores", filter: `conductor_id=eq.${conductor.id}` }, leer)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_mensajes", filter: `conductor_id=eq.${conductor.id}` }, ({ new: fila }) => {
        if (fila?.gema_estado) leer();
      })
      .subscribe();
    window.addEventListener("tz-gemas-cambio", leer);
    return () => {
      cancel = true;
      clearInterval(t);
      window.removeEventListener("tz-gemas-cambio", leer);
      supabase.removeChannel(canal);
    };
  }, [conductor?.id]);
  const metaDiaria = Number(conductor?.meta_diaria) || 0;
  const [festejarMeta, setFestejarMeta] = useState(false);
  useEffect(() => {
    if (!conductor?.id || !metaDiaria || ganadoHoy == null || ganadoHoy < metaDiaria) return;
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
    const clave = `tz-meta-cumplida-${conductor.id}`;
    try {
      if (localStorage.getItem(clave) === hoy) return;
      localStorage.setItem(clave, hoy);
    } catch {
      /* sin almacenamiento: se festeja igual */
    }
    setFestejarMeta(true);
  }, [conductor?.id, metaDiaria, ganadoHoy]);

  const handleToggle = async () => {
    if (!conductor || toggling || enCarrera || repartiendo) return;
    const nuevoEstado = estadoActivo ? ESTADO_CONDUCTOR_OCUPADO : ESTADO_CONDUCTOR_ACTIVO;
    setToggling(true);
    setToggleError("");
    // Volver a Activo a mano también vacía el colectivo — "ya no tengo
    // pasajeros, estoy libre otra vez" es justo lo que significa este
    // botón, así el badge de asientos no se queda pegado en un número
    // viejo de un turno anterior.
    const { error: setError } =
      nuevoEstado === ESTADO_CONDUCTOR_ACTIVO
        ? await actualizar(conductor.id, { estado: nuevoEstado, asientos_ocupados: 0 })
        : await setEstado(nuevoEstado);
    setToggling(false);
    if (setError) {
      setToggleError(setError.code === "22023" ? setError.message : "No se pudo actualizar tu estado. Intenta de nuevo.");
    }
  };

  /* ---- Don Peje (conductor): "ponme activo" / "me voy a descansar" (con
     su Ok, como si tocara el interruptor), "pásame a delivery", encender o
     apagar el delivery (con Ok) y "¿cuánto gané hoy?". "Cierra mi turno"
     abre el cierre (lo hace la guía); el cierre lo confirma él. ---- */
  const resolverLocalDP = (dicho) => {
    if (!conductor) return null;
    const t = normalizar(dicho);
    if (/\bcuanto\b/.test(t) && /\b(gane|ganado|llevo|hice|hecho|ganancia|gano)\b/.test(t) && /\bhoy\b/.test(t) && ganadoHoy != null) {
      const falta = metaDiaria ? metaDiaria - ganadoHoy : null;
      return {
        texto:
          `Hoy llevas ${formatSoles(ganadoHoy)}.` +
          (metaDiaria ? (falta > 0 ? ` Te faltan ${formatSoles(falta)} para tu meta del día 💪` : " ¡Ya cumpliste tu meta! 🎉") : ""),
        accion: "asentir",
        emocion: "feliz",
      };
    }
    const delivery = /\b(delivery|reparto|repartos|pedidos)\b/.test(t);
    const viajes = /\b(viajes|pasajeros)\b/.test(t);
    const encender = /\b(activa|activame|enciende|prende|prendeme|habilita)\b/.test(t);
    const apagar = /\b(apaga|apagame|desactiva|desactivame|quita|quitame)\b/.test(t);
    if (delivery && (encender || apagar)) {
      const quiere = encender && !apagar;
      if (!!conductor.modo_delivery === quiere)
        return { texto: quiere ? "Tu modo delivery ya está encendido ✅" : "Tu modo delivery ya está apagado.", accion: "asentir" };
      if (!quiere && (enCarrera || repartiendo))
        return { texto: "En pleno viaje o reparto no se puede apagar el delivery.", accion: "negar" };
      return {
        texto: quiere ? "¿Enciendo tu modo delivery para que te lleguen pedidos de las tiendas?" : "¿Apago tu modo delivery?",
        accion: "asentir",
        confirmar: {
          etiqueta: quiere ? "Encender delivery" : "Apagar delivery",
          alConfirmar: () => {
            setPanel("delivery");
            handleToggleDelivery();
          },
        },
      };
    }
    if ((delivery || viajes) && /\b(pasame|cambiame|cambia|ir|vamos|abre|muestrame|ver|panel|ponme)\b/.test(t)) {
      const p = delivery ? "delivery" : "viajes";
      if (repartiendo && p === "viajes") return { texto: "Mientras repartes, tu pantalla queda en Delivery 🛵", accion: "negar" };
      return {
        texto: p === "delivery" ? "¡Listo! Te paso a Delivery 🛵" : "¡Listo! Te paso a Viajes 🚕",
        accion: "senalar",
        emocion: "feliz",
        hacer: () => setPanel(p),
      };
    }
    const activar =
      /\b(ponme|pasame a|quiero estar|cambiame a|estoy)\s+(activo|libre|disponible)\b/.test(t) ||
      /\b(activame|conectame)\b/.test(t) ||
      /\b(empiezo|empezar|arranco|arrancar) (a trabajar|mi turno|el turno)\b/.test(t);
    const descansar =
      /\b(descansar|descanso|desconectame|desactivame)\b/.test(t) ||
      /\b(ponme|pasame a|quiero estar|cambiame a)\s+(ocupado|inactivo|descansando|no disponible)\b/.test(t);
    if (!activar && !descansar) return null;
    const quiere = activar && !descansar;
    if (enCarrera || repartiendo) return { texto: "Estás en plena carrera o reparto: al terminar cambias tu estado.", accion: "negar" };
    if (estadoActivo === quiere)
      return { texto: quiere ? "Ya estás Activo ✅: los pasajeros te ven." : "Ya estás en descanso 😴", accion: "asentir" };
    const boton = document.querySelector(".tz-estado-toggle");
    if (boton?.disabled)
      return { texto: `Ahora no puedo cambiarte: ${(boton.getAttribute("aria-label") || "tu interruptor está bloqueado").toLowerCase()}.`, accion: "negar" };
    return {
      texto: quiere ? "¿Te pongo Activo para que los pasajeros te vean?" : "¿Te pongo en descanso? Los pasajeros dejarán de verte.",
      accion: "asentir",
      confirmar: {
        etiqueta: quiere ? "Ponerme activo" : "Descansar",
        // Como si tocara el interruptor (solo si sigue en el otro estado).
        alConfirmar: () => {
          const b = document.querySelector(".tz-estado-toggle");
          if (b && !b.disabled && (b.dataset.estado === ESTADO_CONDUCTOR_ACTIVO) !== quiere) b.click();
        },
      },
    };
  };

  return (
    <div className="tz-root">
      <Styles />
      {mostrarBienvenida ? (
        <AnimacionNeonBienvenida
          eyebrow="✦ Bienvenido a TaxiPE ✦"
          titulo={conductor?.nombre}
          descripcion="Consigue clientes fácil y rápido — ¡Qué disfrutes! 😉"
          onTerminar={marcarBienvenidaVista}
        />
      ) : mostrarMembresiaActivada ? (
        <AnimacionNeonBienvenida
          eyebrow="✦ Membresía Activada ✦"
          icono="corona"
          titulo={paqueteActivado.nombre}
          descripcion={paqueteActivado.descripcion}
          onTerminar={marcarMembresiaVista}
        />
      ) : null}
      {/* Reputación (fase 1a): calificar al pasajero al terminar el viaje. */}
      <CalificacionesViaje bloqueado={mensajesOpen || viajeFinalizado.festejar || !!exitoEntrega} />
      {viajeFinalizado.festejar && !exitoEntrega && (
        <AnimacionExitoNeon
          titulo="¡Viaje finalizado!"
          descripcion="Carrera completada. ¡Buen trabajo!"
          onTerminar={viajeFinalizado.cerrar}
        />
      )}
      {festejarMeta && !exitoEntrega && !viajeFinalizado.festejar && (
        <AnimacionExitoNeon
          titulo="¡Meta cumplida!"
          descripcion={`Hoy ya ganaste ${formatSoles(ganadoHoy)}. ¡Gran trabajo!`}
          onTerminar={() => setFestejarMeta(false)}
        />
      )}
      {exitoEntrega && (
        <AnimacionExitoNeon
          titulo="¡Entrega confirmada!"
          descripcion="Gracias por completar el reparto."
          onTerminar={() => setExitoEntrega(false)}
        />
      )}
      <header className="tz-header tz-header-cliente">
        <div className="tz-header-row">
          {/* Izquierda: Soporte y, debajo, Configuraciones y permisos. */}
          <div className="tz-header-side tz-header-side-left">
            <BotonSoporte />
            <BotonConfiguracion usuarioId={usuario?.id}>
              {({ cerrar }) => (
                <>
                  <SeccionZonasTrabajo
                    onMejorar={(max) => {
                      cerrar();
                      mejorarPorZonas(max);
                    }}
                  />
                  <SeccionMascota />
                </>
              )}
            </BotonConfiguracion>
          </div>
          <div className="tz-header-center">
            <img src={logo} alt="TaxiP" className="tz-logo" />
            <div className="tz-subtitle-slot">
              <TextoMaquina
                mensajes={[conductor?.nombre ?? usuario?.nombre ?? "Conductor", ...descripcionesConductor]}
                className="tz-subtitle-usuario"
              />
            </div>
          </div>
          {/* Derecha: Mensajes y, debajo, Perfil. Sin ficha de conductor
              todavía, solo "Salir" (con ficha cierra sesión en el pie). */}
          <div className="tz-header-side tz-header-side-right">
            {conductor && (
              <>
                <button
                  className="tz-header-btn"
                  onClick={() => setMensajesOpen(true)}
                  aria-label="Mensajes"
                  title="Mensajes"
                  style={{ position: "relative" }}
                >
                  <MessageCircle size={19} />
                  <span className="tz-header-btn-label">Mensajes</span>
                  {(() => {
                    // Número de no leídos (pasajeros + fijados + entregas); sin
                    // no leídos, un punto encendido mientras haya un reparto.
                    const total =
                      unreadCount +
                      plataforma.totalNoLeidos +
                      Object.values(repartos.noLeidos || {}).reduce((s, x) => s + (x.total || 0), 0);
                    if (total > 0) return <span className="tz-header-btn-badge">{total > 9 ? "+9" : total}</span>;
                    // Sin no leídos: punto encendido mientras haya un viaje o un
                    // reparto en curso (como el pedido en curso en Caja).
                    return enCarrera || repartos.entregasActivas.length > 0 ? (
                      <span className="tz-header-btn-badge is-punto" aria-label={enCarrera ? "Tienes un viaje en curso" : "Tienes un reparto en curso"} />
                    ) : null;
                  })()}
                </button>
                <button
                  className="tz-header-btn"
                  onClick={() => setEditandoPerfil(true)}
                  aria-label="Editar perfil"
                  title="Editar perfil"
                  style={{ position: "relative" }}
                >
                  <UserRound size={19} />
                  <span className="tz-header-btn-label">Editar Perfil</span>
                  {/* Por calificar: la tarjeta "Mi reputación" está en el perfil. */}
                  {pendientesReputacion > 0 && (
                    <span className="tz-header-btn-badge">{pendientesReputacion > 9 ? "+9" : pendientesReputacion}</span>
                  )}
                </button>
              </>
            )}
            {!conductor && (
              <button className="tz-header-btn" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut size={19} />
                <span className="tz-header-btn-label">Salir</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="tz-main">
        {conductor && problemaGps && (
          <div className="tz-aviso-ubicacion" role="alert">
            <MapPinOff size={18} />
            <p>
              {problemaGps === "permiso"
                ? "La app no tiene acceso a tu ubicación: no apareces en el radar. Enciende la ubicación del celular y permítela en el navegador (ícono del candado junto a la dirección); luego recarga."
                : problemaGps === "no_soportado"
                  ? "Este navegador no comparte la ubicación: no apareces en el radar. Abre la app en Chrome o Safari."
                  : problemaGps === "sin_senal"
                    ? "No llega la señal de tu GPS: puede que no aparezcas en el radar. Revisa que la ubicación del celular esté encendida."
                    : "Tu ubicación está apagada: no apareces en el radar. Enciéndela en tu celular para que te encuentren."}
            </p>
          </div>
        )}
        {loading ? (
          <div className="tz-loading" style={{ minHeight: "50vh" }}>
            <Loader2 className="tz-spin" size={28} />
            <p>Cargando…</p>
          </div>
        ) : error ? (
          <p className="tz-error">{error}</p>
        ) : !conductor && usuario?.estado_verificacion === ESTADO_VERIFICACION_TEMPORAL ? (
          <div className="tz-empty">
            <p>
              Tu cuenta es temporal — completa tus datos (DNI, placa, fotos y PIN) para que quede en
              revisión del Admin. Tienes 7 días desde tu registro antes de que se elimine sola.
            </p>
            <button
              type="button"
              className="tz-scan-btn tz-payment-save"
              style={{ marginTop: 12 }}
              onClick={() => setMostrandoVerificacion(true)}
            >
              Completar mi registro
            </button>
          </div>
        ) : !conductor && usuario?.estado_verificacion === ESTADO_VERIFICACION_EN_REVISION ? (
          <div className="tz-empty">
            <p>
              Ya mandaste tu verificación — el Admin la va a revisar en el Centro de Peticiones. Puedes
              seguir usando la app mientras tanto.
            </p>
          </div>
        ) : !conductor ? (
          <div className="tz-empty">
            <p>
              Tu cuenta todavía no está vinculada a un perfil de conductor. Pídele a un recolector
              que verifique tu número de teléfono, o contacta al administrador.
            </p>
          </div>
        ) : (
          <PanelesConductor
            panel={panel}
            onCambiar={setPanel}
            // Repartiendo: la pantalla queda en Delivery hasta terminar.
            fijo={repartiendo ? "delivery" : null}
            delivery={
              <PanelDelivery
                conductor={conductor}
                estadisticas={estadisticas}
                tieneMembresia={tieneMembresiaVigente && !inhabilitadoPorAdmin}
                repartos={repartos}
                enCarrera={enCarrera}
                cambiando={cambiandoDelivery}
                error={deliveryError}
                onToggle={handleToggleDelivery}
                onEntregado={() => {
                  setExitoEntrega(true);
                  refrescarEstadisticas();
                }}
                onVerPedido={() => setPanel("delivery")}
              />
            }
            viajes={
          <>
            {!conductor.aprobado && (
              <div className={`tz-cuenta-temporal ${rechazado ? "tz-cuenta-rechazada" : ""}`}>
                {rechazado ? (
                  <p>
                    <strong>El Admin rechazó tu verificación.</strong> Revisa tus datos y envíala de nuevo antes de que
                    pasen los 7 días, o tu cuenta se eliminará. Hasta entonces no puedes conectarte.
                  </p>
                ) : enRevision ? (
                  <p>Tu verificación está en revisión del Admin. Mientras tanto trabajas como Económico.</p>
                ) : (
                  <p>
                    Tu cuenta es temporal: verifícala dentro de los 7 días desde tu registro o se eliminará junto con tu
                    membresía de bienvenida. Mientras tanto trabajas como Económico.
                  </p>
                )}
                {(rechazado || !enRevision) && (
                  <button
                    type="button"
                    className={`tz-scan-btn ${rechazado ? "tz-btn-reenviar" : "tz-payment-save"}`}
                    onClick={() => setMostrandoVerificacion(true)}
                  >
                    {rechazado ? "Enviar mi verificación de nuevo" : "Verificar mi cuenta"}
                  </button>
                )}
                {/* Solo mientras no envió la verificación: el formulario ya
                    pide el vehículo (en revisión o al reenviarla). */}
                {!enRevision && !rechazado && (
                  <>
                    <label className="tz-field-label">Tu vehículo</label>
                    <Dropdown
                      value={conductor.categoria_id ?? ""}
                      onChange={elegirVehiculo}
                      options={categoriasPublicas.map((cat) => ({ value: cat.id, label: cat.nombre }))}
                      placeholder="¿Qué vehículo manejas?"
                      disabled={guardandoVehiculo}
                      ariaLabel="Tu vehículo"
                    />
                  </>
                )}
              </div>
            )}
            {/* Aviso antes de vencer y días de gracia (20261214110000). */}
            {(enGracia || porVencer) && (
              <div className={`tz-aviso-vence ${enGracia ? "is-gracia" : ""}`} role="status">
                <CalendarClock size={18} />
                <span>
                  {enGracia ? (
                    <>
                      <strong>Tu membresía venció.</strong> Estás en días de gracia hasta el {formatDate(graciaHasta)}: renuévala
                      para seguir trabajando después.
                    </>
                  ) : (
                    <>
                      <strong>
                        Tu membresía vence {diasRestantes === 0 ? "hoy" : `en ${diasRestantes} día${diasRestantes === 1 ? "" : "s"}`}.
                      </strong>{" "}
                      Renuévala a tiempo{diasGracia > 0 ? ` (tienes ${diasGracia} día${diasGracia === 1 ? "" : "s"} de gracia)` : ""}.
                    </>
                  )}
                </span>
              </div>
            )}
            {/* Solo la vigencia: los créditos ya no existen (fase 3b). */}
            <section className="tz-stats tz-stats-centrados" style={{ gridTemplateColumns: "1fr", marginBottom: 4 }}>
              <div className={`tz-stat-chip ${vencida ? "" : "tz-stat-chip-green"}`}>
                <span className="tz-stat-label">
                  <CalendarClock size={13} /> Vigencia
                </span>
                <span className="tz-stat-value" style={{ color: vencida ? "var(--danger)" : "var(--green)" }}>
                  {diasRestantes == null ? "—" : vencida ? "Vencida" : `${diasRestantes} día${diasRestantes === 1 ? "" : "s"}`}
                </span>
                {conductor.vencimiento_suscripcion && (
                  <span className="tz-stat-sub">{formatDate(conductor.vencimiento_suscripcion)}</span>
                )}
              </div>
            </section>
            {gemasCobradas && (
              <GemasRecolectadas
                color="verde"
                recolectadas={gemasCobradas.recolectadas}
                apartadas={gemasCobradas.apartadas}
                tope={gemasCobradas.tope}
                valor={Number(gemasCobradas.valor) || 0.1}
                montoMeta={montoMeta}
                activo={gemasCobradas.activo}
                clave={conductor?.id ? `tz-gemrec-conductor-${conductor.id}` : null}
                onMeta={abrirMeta}
              />
            )}
            {modalMeta}

            <button
              type="button"
              // Paywall del Conductor: rojo + "Inhabilitado" pisa
              // cualquier otro estado visual — sin membresía ni
              // créditos, ni siquiera importa si estaba Activo/Ocupado
              // antes, el switch entero se ve y se comporta como
              // bloqueado.
              className={`tz-estado-toggle ${!tieneAcceso ? "tz-estado-toggle-bloqueado" : ""} ${
                tieneAcceso && (enCarrera || repartiendo) ? "tz-estado-toggle-trabajando" : ""
              }`}
              data-estado={tieneAcceso && repartiendo ? "repartiendo" : tieneAcceso && enCarrera ? "ocupado" : conductor.estado}
              onClick={handleToggle}
              disabled={toggling || !tieneAcceso || sinVehiculo || rechazado || enCarrera || repartiendo}
              aria-label={
                inhabilitadoPorAdmin
                  ? "Inhabilitado por el administrador"
                  : !tieneAcceso
                    ? "Inhabilitado — sin membresía activa ni créditos"
                    : enCarrera
                      ? "En carrera"
                      : repartiendo
                        ? "Repartiendo"
                        : estadoActivo
                      ? "Pasar a Ocupado"
                      : "Pasar a Activo"
              }
              // Mensajes distintos a propósito: a un conductor baneado
              // por el Admin decirle "recarga tu membresía" es
              // directamente falso — recargar NO lo reactiva, solo el
              // Admin puede hacerlo desde el Directorio.
              title={
                inhabilitadoPorAdmin
                  ? "Tu cuenta fue inhabilitada por el administrador. Contáctalo para más información."
                  : !tieneAcceso
                    ? "Recarga tu membresía o tus créditos para poder ponerte Activo"
                    : undefined
              }
            >
              {toggling ? (
                <Loader2 size={40} className="tz-spin" />
              ) : !tieneAcceso ? (
                <Ban size={44} color="var(--danger)" />
              ) : repartiendo ? (
                <Bike size={44} color="var(--cyan)" />
              ) : enCarrera ? (
                <Car size={44} color="var(--orange)" />
              ) : estadoActivo ? (
                <Zap size={44} color="var(--green)" />
              ) : (
                <Car size={44} color="var(--orange)" />
              )}
              <span className="tz-estado-toggle-label">
                {!tieneAcceso
                  ? "🚫 Inhabilitado"
                  : enCarrera
                    ? "EN CARRERA"
                    : repartiendo
                      ? "REPARTIENDO"
                      : estadoActivo
                    ? "ACTIVO"
                    : conductor.estado === ESTADO_CONDUCTOR_OCUPADO
                      ? "OCUPADO"
                      : "DESCONECTADO"}
              </span>
              <span className="tz-estado-toggle-hint">
                {inhabilitadoPorAdmin
                  ? sancionConductor
                    ? "Cuenta suspendida por un reporte"
                    : "Tu cuenta fue inhabilitada por el administrador"
                  : !tieneAcceso
                    ? "Recarga tu membresía o tus créditos"
                    : enCarrera
                      ? "Termina el viaje para cambiar tu estado"
                      : repartiendo
                        ? "Termina tus repartos para recibir pasajeros"
                        : rechazado
                      ? "Reenvía tu verificación para conectarte"
                      : sinVehiculo
                        ? "Elige tu vehículo para conectarte"
                        : `Toca para pasar a ${estadoActivo ? "Ocupado" : "Activo"}`}
              </span>
            </button>

            {toggleError && <p className="tz-error" style={{ textAlign: "center" }}>{toggleError}</p>}
            <AvisoSancion sancion={sancionConductor} rol="conductor" apelar={apelarSancion} />

            <div className="tz-method-history" style={{ marginTop: 18 }}>
              <span className="tz-method-history-label">Mi perfil de chat</span>
              <p className="tz-camera-note" style={{ margin: "0 0 8px" }}>
                Tu tarjeta, como la ve un pasajero. Tu descripción se muestra solo en tu perfil.
              </p>

              {editandoDescripcion ? (
                <div className="tz-add-entry" style={{ marginTop: 8 }}>
                  <textarea
                    className="tz-text-input"
                    rows={3}
                    maxLength={100}
                    placeholder="Ej. Mototaxi disponible en San Ramón, atiendo de 6am a 9pm."
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                  />
                  <p className="tz-camera-note" style={{ margin: "2px 0 0", textAlign: "right" }}>
                    {descripcion.length}/100
                  </p>
                  <div className="tz-add-entry-actions">
                    <button className="tz-camera-cancel" onClick={() => setEditandoDescripcion(false)} disabled={savingDescripcion}>
                      Cancelar
                    </button>
                    <button
                      className="tz-pw-submit tz-payment-save"
                      disabled={savingDescripcion}
                      onClick={async () => {
                        setSavingDescripcion(true);
                        await actualizar(conductor.id, { descripcion: descripcion.trim() || null });
                        setSavingDescripcion(false);
                        setEditandoDescripcion(false);
                      }}
                    >
                      {savingDescripcion ? <Loader2 size={16} className="tz-spin" /> : <Save size={16} />}
                      Guardar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="tz-camera-cancel tz-image-manager-btn"
                  style={{ marginTop: 8 }}
                  onClick={() => {
                    setDescripcion(conductor.descripcion || "");
                    setEditandoDescripcion(true);
                  }}
                >
                  <Pencil size={14} /> {conductor.descripcion ? "Editar descripción" : "Agregar descripción"}
                </button>
              )}

              {/* Vista previa en vivo — EXACTAMENTE la misma tarjeta
                 (glow por nivel_servicio incluido) que ve un pasajero
                 en la Home o al abrir el chat, para que el conductor
                 sepa qué está mostrando sin tener que pedirle a nadie
                 que le mande captura. */}
              <p className="tz-field-label" style={{ marginTop: 14 }}>
                Vista previa
              </p>
              <ConductorPublicCard conductor={conductor} isLoggedIn />
            </div>
          </>
            }
          />
        )}
      </main>

      {/* Don Peje: guía del conductor (espera a la bienvenida y a la membresía). */}
      {conductor && (
        <GuiaDonPeje
          rol="conductor"
          nombre={usuario?.nombre || conductor?.nombre}
          pausada={mostrarBienvenida || mostrarMembresiaActivada}
          resolverLocal={resolverLocalDP}
        />
      )}
      {/* Pie de página del turno — fuera del cubo: no gira al deslizar. */}
      {conductor && (
        <footer className="tz-page-footer">
          <button className="tz-footer-btn tz-footer-btn-cierre" onClick={() => setModalTurno("cerrar")}>
            <Receipt size={14} /> Cerrar turno
          </button>
          <button className="tz-footer-btn tz-footer-btn-misventas tz-pie-ventas" onClick={() => setModalTurno("historial")}>
            <History size={14} /> Historial
          </button>
          <button className="tz-footer-btn tz-footer-btn-localidades tz-pie-resultados is-alt" onClick={() => setModalTurno("meta")}>
            <Target size={14} /> Meta del día
          </button>
          {/* Fase 11: "Estadísticas" pasó a ser su dashboard (las de siempre
              siguen gratis adentro). */}
          <button className="tz-footer-btn tz-footer-btn-stock tz-pie-resultados" onClick={() => irA("/conductor/dashboard")}>
            <BarChart3 size={14} /> Dashboard
          </button>
          <button className="tz-footer-btn tz-footer-btn-catalogo tz-pie-admin" onClick={() => setModalTurno("recargar")}>
            <Wallet size={14} /> Recargar
          </button>
          {/* Cerrar sesión: en el pie (conductor y repartidor). */}
          <button className="tz-footer-btn tz-footer-btn-salir" onClick={logout}>
            <LogOut size={14} /> Cerrar sesión
          </button>
        </footer>
      )}

      {(modalTurno === "cerrar" || cierreTurnoObligatorio) && conductor && (
        <CerrarTurnoModal
          turnoActual={turno.turnoActual}
          cerrarTurno={turno.cerrarTurno}
          telefono={conductor?.telefono || usuario?.telefono}
          onCerrado={() => {
            turno.refrescarHistorial();
            refrescarEstadisticas();
            avisoTurno.refresh();
          }}
          onClose={() => {
            if (avisoTurno.vencido) avisoTurno.descartarAviso();
            setModalTurno(null);
          }}
          vencido={avisoTurno.vencido && !enOperacion}
          extensiones={avisoTurno.extensiones}
          maxExtensiones={avisoTurno.maxExtensiones}
          obligatorio={cierreTurnoObligatorio}
          onExtender={avisoTurno.extender}
        />
      )}
      {modalTurno === "historial" && conductor && (
        <HistorialTurnosModal
          historial={turno.historial}
          cargando={turno.cargandoHistorial}
          refrescar={turno.refrescarHistorial}
          limpiar={turno.limpiarHistorial}
          onClose={() => setModalTurno(null)}
        />
      )}
      {modalTurno === "estadisticas" && conductor && (
        <EstadisticasModal conductorId={conductor.id} onClose={() => setModalTurno(null)} />
      )}
      {modalTurno === "recargar" && conductor && (
        <RecargarConductorModal
          conductor={conductor}
          mejorarA={mejoraMembresia?.paqueteId || null}
          motivo={mejoraMembresia?.motivo || ""}
          onClose={() => {
            setModalTurno(null);
            setMejoraMembresia(null);
          }}
        />
      )}
      {modalTurno === "meta" && conductor && (
        <MetaDiaModal
          conductor={conductor}
          estadisticas={estadisticas}
          guardar={(monto) => actualizar(conductor.id, { meta_diaria: monto })}
          onClose={() => setModalTurno(null)}
        />
      )}

      {/* Mismo "Mi perfil" que el pasajero: la foto (tocando el círculo se
          abre el gestor de imágenes) va a su fila de conductor; el nombre
          de usuario, a su cuenta (usuarios). */}
      {editandoPerfil && conductor && (
        <PerfilConductorModal conductor={conductor} actualizar={actualizar} onClose={() => setEditandoPerfil(false)} />
      )}

      {mensajesOpen && conductor && (
        <ConductorChatInboxModal
          // Bug de "Viaje Fantasma": sin este `key`, tocar "Ver chat" en
          // una alerta NUEVA mientras la bandeja ya estaba abierta con
          // OTRO pasajero no remontaba nada — `pasajeroInicial` es el
          // valor inicial de un useState adentro (BandejaContenido), así
          // que un cambio de PROP sin remount no hacía nada: seguía
          // mostrando el hilo/mapa del pasajero anterior. El `key`
          // fuerza a React a tirar la instancia vieja entera y montar
          // una limpia cada vez que cambia a quién se le abre el chat.
          key={`${pasajeroDesdeAlerta ?? "lista"}-${canalDesdeAviso ?? ""}-${entregaDesdePanel ? entregaDesdePanel.id + entregaDesdePanel.hilo : ""}`}
          conductorId={conductor.id}
          pasajeroInicial={pasajeroDesdeAlerta}
          plataforma={plataforma}
          canalInicial={canalDesdeAviso}
          entregas={repartos.entregasActivas}
          noLeidosEntregas={repartos.noLeidos}
          onEntregasCambio={repartos.refresh}
          entregaInicial={entregaDesdePanel}
          nivelServicio={conductor.nivel_servicio}
          iconoCategoriaUrl={iconoCategoriaUrl}
          onClose={() => {
            setMensajesOpen(false);
            setPasajeroDesdeAlerta(null);
            setCanalDesdeAviso(null);
            setEntregaDesdePanel(null);
            repartos.refresh();
          }}
        />
      )}

      {/* Alerta intrusiva de contacto — vive a nivel de página (no
         adentro del chat) a propósito: tiene que aparecer aunque el
         conductor no tenga la bandeja de Mensajes abierta en ese
         momento, ver alertaSenas en useHilosChatConductor.js (Realtime).
         Texto contextual: "Libre" es un primer contacto de verdad (pide
         precio); "En Carrera" es alguien pidiendo sumarse al colectivo
         que ya está en curso — son situaciones distintas, el aviso lo
         dice claro de entrada. "Ver Chat" cierra el modal Y redirige la
         pestaña activa de la bandeja al pasajero nuevo. */}
      {alertaSenas && (
        <div className="tz-modal-backdrop tz-senas-fondo" key={alertaSenas.mensajeId}>
          <div className="tz-senas-alert" onClick={(e) => e.stopPropagation()}>
            <span className="tz-senas-alert-icon" aria-hidden="true">
              🙋‍♂️
            </span>
            <h2>{alertaSenas.precio ? "¡Nueva solicitud de viaje!" : estadoActivo ? "¡Alguien necesita tu servicio!" : "¡Alguien quiere unirse a la carrera!"}</h2>
            {alertaSenas.precio && (
              <p className="tz-senas-alert-detalle">
                <strong>{alertaSenas.precio}</strong>
                {alertaSenas.destino ? ` · ${alertaSenas.destino}` : ""}
              </p>
            )}
            <button
              type="button"
              className="tz-scan-btn tz-senas-alert-btn"
              onClick={() => {
                setPasajeroDesdeAlerta(alertaSenas.pasajeroId);
                setMensajesOpen(true);
                descartarAlertaSenas();
              }}
            >
              {alertaSenas.precio ? "Ver solicitud" : "Ver Chat"}
            </button>
          </div>
        </div>
      )}

      {mostrandoVerificacion && (
        <div className="tz-modal-backdrop">
          <div className="tz-modal" onClick={(e) => e.stopPropagation()}>
            <button className="tz-modal-close" onClick={() => setMostrandoVerificacion(false)} aria-label="Cerrar">
              <X size={18} />
            </button>
            <VerificarConductorForm
              usuario={usuario}
              conductor={conductor}
              submitLabel="Enviar verificación"
              onVerificado={(usuarioActualizado) => {
                updateUsuario(usuarioActualizado);
                setMostrandoVerificacion(false);
                refrescarConductor();
              }}
            />
          </div>
        </div>
      )}

      {anuncio && !mostrarBienvenida && <AnuncioPopupModal alVer={alVerAnuncio} anuncios={anuncios} onClose={cerrarAnuncio} canalChat="taxipe" />}
    </div>
  );
}
