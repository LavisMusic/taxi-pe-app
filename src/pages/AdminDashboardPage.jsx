import { useEffect, useMemo, useState } from "react";
import { BookOpen, LogOut, Trophy, Users, Receipt, TrendingDown, Settings, LayoutGrid, Inbox, Wallet, CreditCard, MapPin, Loader2, MessageSquareText, BarChart3, ShieldAlert, SlidersHorizontal, Car, Route, Gift } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTaxiAuth } from "../contexts/TaxiAuthContext";
import { useLocalidades } from "../hooks/useLocalidades";
import { useVentas } from "../hooks/useVentas";
import { useUsuarios } from "../hooks/useUsuarios";
import { useConductores } from "../hooks/useConductores";
import { useCategorias } from "../hooks/useCategorias";
import { useFiadosConductores } from "../hooks/useFiadosConductores";
import { useGastosOperativos } from "../hooks/useGastosOperativos";
import { useTurnoCaja } from "../hooks/useTurnoCaja";
import { conductoresPorRevisar, recolectoresPorRevisar } from "../lib/peticiones";
import { useAnularVenta } from "../hooks/useAnularVenta";
import { usePaquetes } from "../hooks/usePaquetes";
import { useCrearConductorConUsuario } from "../hooks/useCrearConductorConUsuario";
import { useRecargas } from "../hooks/useRecargas";
import { usePeticionesPin } from "../hooks/usePeticionesPin";
import { usePeticionesRecuperacion } from "../hooks/usePeticionesRecuperacion";
import { usePaquetesRecolectores } from "../hooks/usePaquetesRecolectores";
import { useRecargasRecolector } from "../hooks/useRecargasRecolector";
import { useRecargasConductorAdmin } from "../hooks/useRecargasConductor";
import { useCierresCaja } from "../hooks/useCierresCaja";
import { useDescripciones } from "../hooks/useDescripciones";
import {
  METODOS_PAGO,
  METODOS_CON_COMPROBANTE,
  METODO_PAGO_EFECTIVO,
  METODO_PAGO_FIADO,
} from "../lib/taxiEnums";
import { formatSoles } from "../utils/format";
import { buildTopRanking } from "../lib/ranking";
import { useRankingRepartidores } from "../hooks/useRankingRepartidores";
import Styles from "../components/Styles";
import AnimacionNeonBienvenida from "../components/AnimacionNeonBienvenida";
import { useBienvenidaNeon } from "../hooks/useBienvenidaNeon";
import GuiaDonPeje, { EVENTO_DECIR_DONPEJE } from "../components/mascota/GuiaDonPeje";
import EscenaOpcionesDonPeje from "../components/EscenaOpcionesDonPeje";
import { buscarConductores, listaParaIA, normalizar, paqueteEnTexto } from "../lib/donPejeTaxi";
import AjustesPanelModal from "../components/AjustesPanelModal";
import { useAjustesPanel } from "../hooks/useAjustesPanel";
import { useAvisosPanel, RecordatorioCierre, useReportadosUmbral } from "../components/admin/AvisosPanel";
import { useAjustesPlataforma } from "../lib/ajustesPlataforma";
import StatsSection from "../components/admin/StatsSection";
import UsuarioEstrellaChip from "../components/admin/UsuarioEstrellaChip";
import ConectadosAhoraChip from "../components/admin/ConectadosAhoraChip";
import TopUsuariosModal from "../components/admin/TopUsuariosModal";
import LibretaFiadosModal from "../components/admin/LibretaFiadosModal";
import ConductoresDirectorio from "../components/admin/ConductoresDirectorio";
import GastosOperativosModal from "../components/admin/GastosOperativosModal";
import HistorialVentasModal from "../components/admin/HistorialVentasModal";
import CierreCajaModal from "../components/admin/CierreCajaModal";
import ConfigurarMembresiasModal from "../components/admin/ConfigurarMembresiasModal";
import GestorDescripcionesModal from "../components/admin/GestorDescripcionesModal";
import AdminLocalidadesModal from "../components/admin/AdminLocalidadesModal";
import UsuariosModal from "../components/admin/UsuariosModal";
import CategoriasModal from "../components/admin/CategoriasModal";
import TarifasModal from "../components/admin/TarifasModal";
import GestorBonosModal from "../components/GestorBonosModal";
import BotonIrAlPie from "../components/BotonIrAlPie";
import PeticionesModal from "../components/admin/PeticionesModal";
import PanelVentaRegistrada from "../components/PanelVentaRegistrada";
import { ventaParaPanel } from "../lib/ventaBoleta";
import { TIPO_ITEM_MEMBRESIA as TIPO_MEMBRESIA_BOLETA } from "../lib/taxiEnums";
import ReportesAdminModal, { useConteoReportes } from "../components/admin/ReportesAdminModal";
import { supabase } from "../supabaseClient";
import { completarUbigeos } from "../lib/ubigeo";

// Centro de reportes del Admin (viajes entre pasajeros y conductores).
const API_REPORTES = {
  listar: (estado) => supabase.rpc("taxi_admin_reportes", { p_estado: estado }),
  resolver: (args) => supabase.rpc("taxi_admin_resolver_reporte", args),
  levantar: (id) => supabase.rpc("taxi_admin_levantar_sancion", { p_id: id }),
  // Fase C2: la sanción sigue (se le avisa por su chat).
  rechazarApelacion: (id, respuesta) => supabase.rpc("taxi_admin_rechazar_apelacion", { p_id: id, p_respuesta: respuesta }),
  // Ficha al tocar el nombre: de un conductor/repartidor, su página.
  perfil: async (r) => {
    if (r?.tipo !== "conductor" && r?.tipo !== "repartidor") return null;
    const { data } = await supabase.rpc("taxi_perfil_conductor", { p_clave: r.id });
    if (!data) return null;
    return {
      viajes: data.viajes, entregas: data.entregas, descripcion: data.descripcion, placa: data.placa,
      etiquetas: data.etiquetas, url: `/conductores/${data.nombre_usuario || data.id}`,
    };
  },
};
import PagosMetodoModal from "../components/admin/PagosMetodoModal";
import GestorRecargaConductorModal from "../components/admin/GestorRecargaConductorModal";
import GestorPlanRecolectorModal from "../components/admin/GestorPlanRecolectorModal";
import logo from "../assets/logo.webp";
import PiePagina from "../components/PiePagina";

// Opciones del dropdown "Pagos" del header: Efectivo/Yape/Plin/Otros
// abren PagosMetodoModal (medidores Hoy/Histórico + historial) — Efectivo
// se cuenta aparte, como en las cajas de los negocios; Fiados reusa la
// Libreta ya existente.
const METODOS_PAGO_MENU = METODOS_PAGO.filter((m) => m.key === METODO_PAGO_EFECTIVO || METODOS_CON_COMPROBANTE.includes(m.key));

// Ruta /admin — entra por RequireAdminMaster (código maestro en
// /login-admin). Reemplaza al App.jsx viejo (caja registradora):
// mismo layout general (tz-header, tz-stats, tz-main, tz-page-footer)
// pero leyendo únicamente las tablas nuevas de TaxiP.
export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { logout } = useTaxiAuth();
  // Bienvenida del super admin — una vez por acceso, igual que el resto
  // de los roles. El admin master no tiene fila de usuario propia, así
  // que la clave es fija.
  const { mostrar: mostrarBienvenida, marcarVista: marcarBienvenidaVista } = useBienvenidaNeon("admin-master", true);
  const [ajustesOpen, setAjustesOpen] = useState(false);
  const [ajustes, cambiarAjustes] = useAjustesPanel();
  // Umbral de reportes: quiénes llegaron al límite (marca en sus tarjetas).
  const { umbral_reportes: umbralReportes } = useAjustesPlataforma();
  const reportadosUmbral = useReportadosUmbral(umbralReportes);
  const {
    ventas,
    ventasVigentes,
    ventasHoy,
    metrics,
    loading: ventasLoading,
    error: ventasError,
    refresh: refreshVentas,
  } = useVentas();
  // Recaudado HOY por método, para el menú Pagos (como en las cajas).
  const hoyPorMetodo = useMemo(() => {
    const t = {};
    ventasHoy.forEach((v) => {
      t[v.metodo_pago] = (t[v.metodo_pago] || 0) + Number(v.monto || 0);
    });
    return t;
  }, [ventasHoy]);
  const {
    usuarios,
    loading: usuariosLoading,
    crearUsuario,
    actualizarUsuario,
    eliminarUsuario,
    aprobarUsuario,
    rechazarUsuario,
    refresh: refreshUsuarios,
  } = useUsuarios();
  const {
    conductores,
    categorias,
    subgrupos,
    loading: conductoresLoading,
    error: conductoresError,
    updateConductor,
    setEstado,
    aprobar,
    rechazar,
    refresh: refreshConductores,
  } = useConductores();
  // Hook aparte con el CRUD completo de categorías/subgrupos (el de
  // arriba solo lee, para no duplicar esa lógica en cada consumidor).
  // Al cerrar el modal se refresca useConductores() una sola vez para
  // que Directorio/formularios no se queden con nombres viejos.
  const {
    categorias: categoriasCRUD,
    subgrupos: subgruposCRUD,
    crearCategoria,
    actualizarCategoria,
    eliminarCategoria,
    reordenarCategorias,
    crearSubgrupo,
    actualizarSubgrupo,
    eliminarSubgrupo,
    duplicarSubgrupo,
    reordenarSubgrupos,
  } = useCategorias();
  // Eliminar un usuario rol="conductor" también borra su fila de
  // `conductores` (ver useUsuarios.js/eliminarUsuario) — hay que
  // refrescar ESTE hook aparte (instancia distinta de useConductores)
  // para que el Directorio y Recarga Rápida dejen de mostrarlo también
  // en la misma sesión, sin esperar a un F5.
  const eliminarUsuarioYSync = async (id) => {
    const result = await eliminarUsuario(id);
    if (!result.error) await refreshConductores();
    return result;
  };
  // Usado por Usuarios (Admin, aprobado=true) Y por el alta inline
  // "crear nuevo conductor" de Recarga Rápida (aprobado=false, ver más
  // abajo) — antes esta última pasaba por useConductores().crearConductor,
  // que solo insertaba en `conductores` y nunca dejaba loguearse al
  // conductor recién creado (bug de sincronía: "Teléfono o PIN
  // incorrectos" aunque el teléfono fuera el correcto).
  const { crear: crearConductorConUsuario } = useCrearConductorConUsuario({
    onDone: () => {
      refreshUsuarios();
      refreshConductores();
    },
  });
  const { porConductor, agregarFiado, registrarPago: registrarPagoFiado, eliminarCuentaConductor } =
    useFiadosConductores();
  const {
    peticiones: peticionesPin,
    enviarCodigo: enviarCodigoPin,
    descartar: descartarPeticionPin,
  } = usePeticionesPin();
  const {
    peticiones: peticionesRecuperacion,
    aceptar: aceptarRecuperacion,
    rechazar: rechazarRecuperacion,
  } = usePeticionesRecuperacion();
  const { gastos, gastosHoy, totalGastosHoy, agregarGasto, eliminarGasto } = useGastosOperativos();
  const {
    paquetes,
    loading: paquetesLoading,
    error: paquetesError,
    crearPaquete,
    actualizarPaquete,
    eliminarPaquete,
    reordenarPaquetes,
  } = usePaquetes();
  const { anular, busyId: anulandoId } = useAnularVenta({
    onDone: () => {
      refreshVentas();
      refreshConductores();
    },
  });
  const {
    paquetes: paquetesRecolectores,
    loading: paquetesRecolectoresLoading,
    error: paquetesRecolectoresError,
    crearPaquete: crearPaqueteRecolector,
    actualizarPaquete: actualizarPaqueteRecolector,
    eliminarPaquete: eliminarPaqueteRecolector,
    reordenarPaquetes: reordenarPaquetesRecolector,
  } = usePaquetesRecolectores();
  const {
    peticiones: peticionesRecargaRecolector,
    pendientes: recargasRecolectorPendientes,
    crearPeticion: crearRecargaRecolector,
    aprobarPeticion: aprobarRecargaRecolector,
    rechazarPeticion: rechazarRecargaRecolector,
  } = useRecargasRecolector();
  const {
    pendientes: recargasConductorPendientes,
    aprobar: aprobarRecargaConductor,
    rechazar: rechazarRecargaConductor,
  } = useRecargasConductorAdmin();
  const { cierres, crearCierre } = useCierresCaja();
  // recolectorId null: el Admin no tiene fila propia en `usuarios` (su
  // sesión es el código maestro, no un login) — una recarga registrada
  // desde acá queda sin recolector asociado, a diferencia de las que
  // se hacen desde /recolector.
  const {
    registrarRecarga: registrarRecargaAdmin,
    saving: savingRecargaAdmin,
    error: errorRecargaAdmin,
  } = useRecargas({
    onDone: () => {
      refreshVentas();
      refreshConductores();
    },
  });

  const [topOpen, setTopOpen] = useState(false);
  const [libretaOpen, setLibretaOpen] = useState(false);
  const [gastosOpen, setGastosOpen] = useState(false);
  const [historialOpen, setHistorialOpen] = useState(false);
  const [cierreOpen, setCierreOpen] = useState(false);
  // Turno de caja del Admin (en la base, ver useTurnoCaja): sus propias
  // ventas (las que no hizo un recolector) y los gastos operativos desde
  // su último cierre. A las 00:00 (hora de Perú) el cierre se abre solo
  // para contar el efectivo y cerrar, o extender el turno 30 minutos. El
  // Admin no ve ni gestiona los cierres de los recolectores.
  const {
    desde: turnoDesde,
    vencido: turnoVencido,
    extensiones: turnoExtensiones,
    maxExtensiones: turnoMaxExtensiones,
    obligatorio: turnoObligatorio,
    extender: extenderTurno,
    refresh: refreshTurno,
    avisar: avisarTurno,
    descartarAviso: descartarAvisoTurno,
  } = useTurnoCaja();
  // Una vez por vencimiento: si lo cierra, no vuelve solo al regresar del dashboard.
  useEffect(() => {
    if (avisarTurno) setCierreOpen(true);
  }, [avisarTurno]);
  // Sin extensiones: el cierre queda encima y no se puede cerrar.
  const cierreVisible = cierreOpen || turnoObligatorio;
  const inicioTurno = turnoDesde ? new Date(turnoDesde) : null;
  const enTurno = (fecha) => !inicioTurno || (fecha && new Date(fecha) > inicioTurno);
  const ventasTurnoAdmin = ventasVigentes.filter((v) => !v.recolector_id && enTurno(v.created_at));
  const anuladasTurnoAdmin = ventas.filter((v) => v.anulado && !v.recolector_id && enTurno(v.anulado_at || v.created_at));
  const gastosTurnoAdmin = gastos.filter((g) => enTurno(g.created_at));
  const totalGastosTurnoAdmin = gastosTurnoAdmin.reduce((sum, g) => sum + Number(g.monto || 0), 0);
  const [membresiasOpen, setMembresiasOpen] = useState(false);
  const [usuariosOpen, setUsuariosOpen] = useState(false);
  const [categoriasOpen, setCategoriasOpen] = useState(false);
  const [descripcionesOpen, setDescripcionesOpen] = useState(false);
  const gestorDescripciones = useDescripciones();
  const [localidadesOpen, setLocalidadesOpen] = useState(false);
  const [tarifasOpen, setTarifasOpen] = useState(false);
  const [bonosOpen, setBonosOpen] = useState(false);
  const {
    localidades,
    loading: localidadesLoading,
    crearLocalidad,
    actualizarLocalidad,
    eliminarLocalidad,
    reordenarLocalidades,
  } = useLocalidades();
  // Cada localidad recibe su distrito (ubigeo del INEI) desde sus
  // coordenadas; las que ya existían se completan al abrir el panel.
  useEffect(() => {
    completarUbigeos(supabase, "localidades", localidades, { lat: "lat", lng: "lon" });
  }, [localidades]);
  const [peticionesOpen, setPeticionesOpen] = useState(false);
  // Boleta por WhatsApp al aprobar una recarga en el Centro de Peticiones.
  const [ventaPanel, setVentaPanel] = useState(null);
  // Centro de reportes (fase 4a): el número son los reportes nuevos.
  const [reportesOpen, setReportesOpen] = useState(false);
  const conteoReportes = useConteoReportes(API_REPORTES.listar);
  // Nuevos + apelaciones esperando respuesta (fase C2).
  const reportesNuevos = (conteoReportes?.nuevo || 0) + (conteoReportes?.apelacion || 0);
  const [pagosMenuOpen, setPagosMenuOpen] = useState(false);
  const [pagosMetodoAbierto, setPagosMetodoAbierto] = useState(null);
  const [recargaOpen, setRecargaOpen] = useState(false);
  // Único punto de entrada de Recarga Rápida en el Admin: el botón ⚡
  // de una tarjeta del Directorio, que siempre llega con un conductor
  // ya elegido (lockedConductor en RecargaRapidaForm).
  const [recargaConductor, setRecargaConductor] = useState(null);
  // Don Peje: con qué apartado (y membresía) se abre el gestor, y las
  // tarjetas cuando varios conductores coinciden.
  const [recargaInicio, setRecargaInicio] = useState(null);
  const [opcionesDP, setOpcionesDP] = useState(null); // { texto, ids, recargar, paquete }
  // Mismo patrón que arriba pero para el ⚡ de una tarjeta de Recolector
  // (categoría "Recolectores" del Directorio).
  const [recargaRecolectorOpen, setRecargaRecolectorOpen] = useState(false);
  const [recargaRecolector, setRecargaRecolector] = useState(null);

  // El ranking/Estrella usan ventas VIGENTES: una venta anulada nunca
  // se cobró de verdad, no debería empujar a nadie al primer puesto.
  const { repartidores: repartidoresRanking } = useRankingRepartidores();
  const ranking = useMemo(
    () => buildTopRanking({ ventas: ventasVigentes, conductores, usuarios, repartidores: repartidoresRanking }),
    [ventasVigentes, conductores, usuarios, repartidoresRanking]
  );

  const loading = ventasLoading || usuariosLoading || conductoresLoading;
  // Mismo criterio que PeticionesModal (aprobado:false y no rechazado)
  // — ver el comentario de esPendienteDeRevision ahí, es el fix del bug
  // "conductor fantasma" (contar por `estado` podía no coincidir con
  // ningún caso real y dejar el badge en 0 con peticiones de verdad).
  const totalPeticiones =
    conductoresPorRevisar(conductores, usuarios).length +
    recolectoresPorRevisar(usuarios).length +
    peticionesPin.length +
    peticionesRecuperacion.length +
    recargasRecolectorPendientes.length +
    recargasConductorPendientes.length;

  // Ajustes: sonido/notificación cuando sube el número de peticiones o de
  // reportes nuevos.
  useAvisosPanel({ ajustes, peticiones: loading ? null : totalPeticiones, reportes: conteoReportes ? reportesNuevos : null });

  /* ---- Don Peje (admin): "¿qué peticiones tengo?", "busca al conductor
     Juan" (su ficha) y "recárgale a Juan la Básica" (la ficha abierta en
     Recarga, con la membresía elegida). Aprobar y cobrar lo hace él. ---- */
  const decirDP = (detail) => window.dispatchEvent(new CustomEvent(EVENTO_DECIR_DONPEJE, { detail }));
  const membresiasDP = paquetes.filter((p) => p.tipo_item === TIPO_MEMBRESIA_BOLETA && p.activo !== false);
  const planDe = (c) => paquetes.find((p) => String(p.id) === String(c.membresia_paquete_id))?.nombre || "";
  const abrirFichaDP = (c, { recargar = false, paquete = null } = {}) => {
    setOpcionesDP(null);
    setRecargaInicio(recargar ? { apartado: "recarga", paqueteId: paquete?.id ?? null } : null);
    setRecargaConductor(c);
    setRecargaOpen(true);
  };
  const textoFicha = (c, recargar, paq) =>
    recargar
      ? paq
        ? `Listo: ${c.nombre} con la ${paq.nombre}. Elige cómo te paga y registra la recarga 👇`
        : `Listo: la recarga de ${c.nombre}. Elige la membresía y cómo te paga 👇`
      : `Aquí está la ficha de ${c.nombre} 👇`;
  const resolverLocalDP = (dicho) => {
    const t = normalizar(dicho);
    if (/\bpeticion(es)?\b/.test(t) && !/\b(aprueba|aprobar|apruebale|rechaza|rechazar)\b/.test(t)) {
      if (!totalPeticiones) return { texto: "No tienes peticiones pendientes 🎉", accion: "celebrar", emocion: "feliz" };
      return {
        texto: `Tienes ${totalPeticiones} petici${totalPeticiones === 1 ? "ón pendiente" : "ones pendientes"}. Te las abro 👇`,
        accion: "senalar",
        emocion: "feliz",
        hacer: () => setPeticionesOpen(true),
      };
    }
    const recargar = /\b(recarg\w*|renuev\w*|renovar|vende\w*|venderle)\b/.test(t);
    const ver = /\b(busca\w*|encuentra\w*|ubica\w*|muestrame|ver|ficha|abre|abreme)\b/.test(t) && /\b(conductor|conductora|chofer|taxista|ficha)\b/.test(t);
    if (!recargar && !ver) return null;
    const paq = recargar ? paqueteEnTexto(membresiasDP, dicho) : null;
    const hay = buscarConductores(conductores, dicho, { quitar: paq ? [paq.nombre] : [] });
    if (!hay.length) return null;
    if (hay.length === 1)
      return { texto: textoFicha(hay[0], recargar, paq), accion: "senalar", emocion: "feliz", hacer: () => abrirFichaDP(hay[0], { recargar, paquete: paq }) };
    return {
      texto: `Hay ${hay.length} conductores que coinciden: elige uno 👇`,
      accion: "senalar",
      emocion: "feliz",
      hacer: () => setOpcionesDP({ texto: recargar ? "¿A cuál le recargas?" : "¿Cuál buscas?", ids: hay.slice(0, 12).map((c) => c.id), recargar, paquete: paq?.id ?? null }),
    };
  };
  // Para la IA: los conductores (primero los que nombró), las membresías y las peticiones.
  const contextoDP = (dicho, antes = []) => ({
    directorio: {
      conductores: listaParaIA(conductores, [dicho, ...antes.slice(-2).reverse()], (c) => ({
        id: c.id,
        n: c.nombre,
        d: [c.placa, c.telefono ? `tel …${String(c.telefono).slice(-3)}` : "", planDe(c), c.aprobado === false ? "sin aprobar" : ""]
          .filter(Boolean)
          .join(" · "),
      })),
      paquetes: membresiasDP.map((p) => ({ id: p.id, n: p.nombre, d: `${formatSoles(p.precio)}${p.dias_membresia ? ` · ${p.dias_membresia} días` : ""}` })),
      peticiones: totalPeticiones,
    },
  });
  const alDirectorioDP = ({ ir, opciones }) => {
    const paq = membresiasDP.find((p) => String(p.id) === String(ir?.paquete ?? opciones?.paquete)) || null;
    const recargar = !!(ir?.recargar || opciones?.recargar || paq);
    const ids = ir?.conductor ? [ir.conductor] : opciones?.conductores || [];
    const lista = ids.map((id) => conductores.find((c) => c.id === id)).filter(Boolean);
    if (lista.length === 1) abrirFichaDP(lista[0], { recargar, paquete: paq });
    else if (lista.length > 1)
      setOpcionesDP({ texto: opciones?.texto || "Elige un conductor", ids: lista.slice(0, 12).map((c) => c.id), recargar, paquete: paq?.id ?? null });
  };
  const tarjetasDP = !opcionesDP
    ? []
    : opcionesDP.ids
        .map((id) => conductores.find((c) => c.id === id))
        .filter(Boolean)
        .map((c) => ({
          id: c.id,
          titulo: c.nombre,
          detalle: [c.placa && `Placa ${c.placa}`, planDe(c)].filter(Boolean).join(" · "),
          arte: c.foto_url ? <img src={c.foto_url} alt="" draggable="false" /> : <Car size={46} />,
          boton: opcionesDP.recargar ? "Recargar" : "Ver ficha",
        }));
  const elegirOpcionDP = (id) => {
    const o = opcionesDP;
    const c = conductores.find((x) => x.id === id);
    const paq = membresiasDP.find((p) => String(p.id) === String(o?.paquete)) || null;
    setOpcionesDP(null);
    if (!c) return;
    abrirFichaDP(c, { recargar: !!o?.recargar, paquete: paq });
    decirDP({ yo: c.nombre, texto: textoFicha(c, !!o?.recargar, paq), accion: "senalar" });
  };

  return (
    <div className={`tz-root ${ajustes.ocultarMontos ? "tz-montos-ocultos" : ""}`}>
      <Styles />
      {mostrarBienvenida && (
        <AnimacionNeonBienvenida
          eyebrow="✦ Bienvenido a TaxiPE ✦"
          titulo="Super Admin"
          descripcion="Todo el panel bajo control — ¡a por un gran día! 💪"
          onTerminar={marcarBienvenidaVista}
        />
      )}
      <header className="tz-header">
        <div className="tz-header-row">
          <div className="tz-header-side tz-header-side-left">
            <button className="tz-header-btn" onClick={() => setLibretaOpen(true)} aria-label="Fiados">
              <BookOpen size={19} />
              <span className="tz-header-btn-label">Fiados</span>
            </button>
            <button className="tz-header-btn" onClick={() => setTopOpen(true)} aria-label="Top Usuarios">
              <Trophy size={19} />
              <span className="tz-header-btn-label">Top Usuarios</span>
            </button>
            <button
              className="tz-header-btn"
              onClick={() => setPeticionesOpen(true)}
              aria-label="Centro de Peticiones"
              style={{ position: "relative" }}
            >
              <Inbox size={19} />
              <span className="tz-header-btn-label">Peticiones</span>
              {totalPeticiones > 0 && <span className="tz-header-btn-badge">{totalPeticiones > 9 ? "+9" : totalPeticiones}</span>}
            </button>
          </div>

          <div className="tz-header-center">
            <img src={logo} alt="TaxiP" className="tz-logo" />
            <p className="tz-subtitle">Panel de Administración</p>
          </div>

          <div className="tz-header-side tz-header-side-right">
            {/* Menú Pagos: igual que en las cajas de Caja Tonazo — cada
               método con lo recaudado HOY al lado. */}
            <div className="tz-header-payment-wrap">
              <button
                className="tz-header-btn"
                onClick={() => setPagosMenuOpen((prev) => !prev)}
                aria-label="Métodos de pago"
              >
                <Wallet size={19} />
                <span className="tz-header-btn-label">Pagos</span>
              </button>
              {pagosMenuOpen && (
                <>
                  <div className="tz-dropdown-backdrop" onClick={() => setPagosMenuOpen(false)} />
                  <div className="tz-payment-menu">
                    {METODOS_PAGO_MENU.map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        className="tz-payment-menu-item"
                        onClick={() => {
                          setPagosMetodoAbierto(m.key);
                          setPagosMenuOpen(false);
                        }}
                      >
                        <CreditCard size={14} />
                        {m.label}
                        {hoyPorMetodo[m.key] > 0 && (
                          <span className="tz-payment-menu-amount">{formatSoles(hoyPorMetodo[m.key])}</span>
                        )}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="tz-payment-menu-item"
                      onClick={() => {
                        setLibretaOpen(true);
                        setPagosMenuOpen(false);
                      }}
                    >
                      <BookOpen size={14} />
                      Fiados
                      {hoyPorMetodo[METODO_PAGO_FIADO] > 0 && (
                        <span className="tz-payment-menu-amount">{formatSoles(hoyPorMetodo[METODO_PAGO_FIADO])}</span>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
            <button
              className="tz-header-btn"
              onClick={() => setReportesOpen(true)}
              aria-label="Centro de reportes"
              style={{ position: "relative" }}
            >
              <ShieldAlert size={19} />
              <span className="tz-header-btn-label">Reportes</span>
              {reportesNuevos > 0 && <span className="tz-header-btn-badge">{reportesNuevos > 9 ? "+9" : reportesNuevos}</span>}
            </button>
            <button className="tz-header-btn" onClick={() => setUsuariosOpen(true)} aria-label="Usuarios">
              <Users size={19} />
              <span className="tz-header-btn-label">Usuarios</span>
            </button>
          </div>
        </div>
      </header>

      <main className="tz-main">
        {loading ? (
          <div className="tz-loading" style={{ minHeight: "40vh" }}>
            <Loader2 className="tz-spin" size={28} />
            <p>Cargando panel…</p>
          </div>
        ) : (
          <>
            {(ventasError || conductoresError) && (
              <p className="tz-error">{ventasError || conductoresError}</p>
            )}

            <section className="tz-stats">
              <StatsSection metrics={metrics} totalGastosHoy={totalGastosHoy} />
              <ConectadosAhoraChip usuarios={usuarios} />
              <UsuarioEstrellaChip ranking={ranking} />
            </section>

            <h2 style={{ margin: "22px 0 10px" }} data-guia="admin-directorio">
              Directorio de Conductores
            </h2>
            <ConductoresDirectorio
              conductores={conductores}
              categorias={categorias}
              subgrupos={subgrupos}
              onUpdate={updateConductor}
              onSetEstado={setEstado}
              onRecargar={(conductor) => {
                setRecargaConductor(conductor);
                setRecargaOpen(true);
              }}
              recolectores={usuarios}
              onUpdateRecolector={actualizarUsuario}
              onRecargarRecolector={(recolector) => {
                setRecargaRecolector(recolector);
                setRecargaRecolectorOpen(true);
              }}
              localidad={ajustes.dirLocalidad}
              ocultarSinSaldo={ajustes.dirOcultarSinSaldo}
              orden={ajustes.dirOrden}
              paquetes={paquetes}
              reportadosUmbral={reportadosUmbral}
            />
          </>
        )}
      </main>

      {/* ---------------- BARRA INFERIOR (grid 3 columnas) ----------------
         Antes era 1 fila de 6 (flex-wrap); con el 7º botón (Localidades)
         pasa a un grid de 3 columnas fijas — 2 filas completas + esta
         última fila de un solo botón, centrado en la columna del medio
         (ver .tz-page-footer-admin-grid .tz-footer-btn-localidades en
         Styles.jsx). El modificador vive aparte de `.tz-page-footer`
         porque esa clase la comparten RecolectorPage.jsx y el App.jsx
         viejo — no se toca su layout flex original. */}
      {ajustesOpen && (
        <AjustesPanelModal
          ajustes={ajustes}
          cambiar={cambiarAjustes}
          localidades={localidades}
          onClose={() => setAjustesOpen(false)}
        />
      )}
      <RecordatorioCierre hora={ajustes.cierreHora} sonido={ajustes.avisoSonido} cierres={cierres} onCerrarCaja={() => setCierreOpen(true)} />
      {/* Don Peje: guía del admin (espera a la bienvenida). */}
      <GuiaDonPeje
        rol="admin"
        nombre=""
        pausada={mostrarBienvenida || !!opcionesDP}
        resolverLocal={resolverLocalDP}
        contextoExtra={contextoDP}
        onDirectorio={alDirectorioDP}
      />
      {opcionesDP && tarjetasDP.length > 0 && (
        <EscenaOpcionesDonPeje
          key={opcionesDP.texto + opcionesDP.ids.join()}
          texto={opcionesDP.texto}
          opciones={tarjetasDP}
          onElegir={elegirOpcionDP}
          onCerrar={() => setOpcionesDP(null)}
        />
      )}
      {/* La flecha flotante del admin de negocio (Caja): baja hasta el pie. */}
      <BotonIrAlPie />
      <PiePagina className="tz-page-footer-admin-grid">
        <button className={`tz-footer-btn tz-footer-btn-cierre ${turnoVencido ? "tz-btn-aviso" : ""}`} onClick={() => setCierreOpen(true)}>
          <Receipt size={18} />
          Cerrar Caja
        </button>
        <button className="tz-footer-btn tz-footer-btn-misventas tz-pie-ventas" data-guia="admin-historial" onClick={() => setHistorialOpen(true)}>
          <Receipt size={18} />
          Historial de Ventas
        </button>
        <button className="tz-footer-btn tz-footer-btn-gastos tz-pie-gastos" onClick={() => setGastosOpen(true)}>
          <TrendingDown size={18} />
          Gastos
        </button>
        <button className="tz-footer-btn tz-footer-btn-stock tz-pie-inventario" onClick={() => setMembresiasOpen(true)}>
          <Settings size={18} />
          Configurar Membresías
        </button>
        <button className="tz-footer-btn tz-footer-btn-catalogo tz-pie-inventario is-alt" data-guia="admin-categorias" onClick={() => setCategoriasOpen(true)}>
          <LayoutGrid size={18} />
          Categorías
        </button>
        <button className="tz-footer-btn tz-footer-btn-catalogo tz-pie-inventario is-alt2" data-guia="admin-descripciones" onClick={() => setDescripcionesOpen(true)}>
          <MessageSquareText size={18} />
          Descripciones
        </button>
        {/* Fase 5: el dashboard en su propia página. */}
        <button className="tz-footer-btn tz-footer-btn-dashboard tz-pie-resultados" onClick={() => navigate("/admin/dashboard")}>
          <BarChart3 size={18} />
          Dashboard
        </button>
        <button className="tz-footer-btn tz-footer-btn-localidades tz-pie-admin" onClick={() => setLocalidadesOpen(true)}>
          <MapPin size={18} />
          Localidades
        </button>
        {/* Viaje con precio fijo: tarifa mínima y precio por km. */}
        <button className="tz-footer-btn tz-footer-btn-localidades tz-pie-admin is-alt2" onClick={() => setTarifasOpen(true)}>
          <Route size={18} />
          Tarifas
        </button>
        {/* Bonos de bienvenida (20270122100000), aparte de las membresías. */}
        <button className="tz-footer-btn tz-footer-btn-stock tz-pie-clientes is-alt3" onClick={() => setBonosOpen(true)}>
          <Gift size={18} />
          Bonos
        </button>
        <button className="tz-footer-btn tz-footer-btn-ajustes tz-pie-admin is-alt" onClick={() => setAjustesOpen(true)}>
          <SlidersHorizontal size={18} />
          Ajustes
        </button>
        <button className="tz-footer-btn tz-footer-btn-salir" onClick={logout}>
          <LogOut size={18} />
          Cerrar sesión
        </button>
      </PiePagina>

      {reportesOpen && (
        <ReportesAdminModal
          api={API_REPORTES}
          subtitulo="Reportes de viajes entre pasajeros y conductores."
          onClose={() => setReportesOpen(false)}
        />
      )}

      {recargaOpen && recargaConductor && (
        <GestorRecargaConductorModal
          conductor={conductores.find((c) => c.id === recargaConductor.id) || recargaConductor}
          ventas={ventas}
          usuarios={usuarios}
          paquetes={paquetes}
          onSetEstado={setEstado}
          onUpdate={updateConductor}
          anular={anular}
          busyId={anulandoId}
          inicio={recargaInicio}
          recargaProps={{
            conductores,
            categorias,
            subgrupos,
            registrarRecarga: registrarRecargaAdmin,
            crearConductorConUsuario,
            saving: savingRecargaAdmin,
            error: errorRecargaAdmin,
            paquetes,
          }}
          onClose={() => {
            setRecargaOpen(false);
            setRecargaConductor(null);
            setRecargaInicio(null);
          }}
        />
      )}

      {recargaRecolectorOpen && (
        <GestorPlanRecolectorModal
          recolector={usuarios.find((u) => u.id === recargaRecolector.id) || recargaRecolector}
          paquetes={paquetesRecolectores}
          peticiones={peticionesRecargaRecolector}
          crearPeticion={async (args) => {
            const r = await crearRecargaRecolector(args);
            if (!r.error) await refreshUsuarios();
            return r;
          }}
          onCorregido={refreshUsuarios}
          onUpdate={actualizarUsuario}
          onClose={() => {
            setRecargaRecolectorOpen(false);
            setRecargaRecolector(null);
          }}
        />
      )}

      {topOpen && <TopUsuariosModal ranking={ranking} onClose={() => setTopOpen(false)} />}
      {libretaOpen && (
        <LibretaFiadosModal
          conductores={conductores}
          porConductor={porConductor}
          agregarFiado={agregarFiado}
          registrarPago={registrarPagoFiado}
          eliminarCuentaConductor={eliminarCuentaConductor}
          onClose={() => setLibretaOpen(false)}
        />
      )}
      {pagosMetodoAbierto && (
        <PagosMetodoModal
          metodo={pagosMetodoAbierto}
          ventasVigentes={ventasVigentes}
          conductores={conductores}
          usuarios={usuarios}
          onClose={() => setPagosMetodoAbierto(null)}
        />
      )}
      {usuariosOpen && (
        <UsuariosModal
          usuarios={usuarios}
          categorias={categorias}
          subgrupos={subgrupos}
          crearUsuario={crearUsuario}
          actualizarUsuario={actualizarUsuario}
          eliminarUsuario={eliminarUsuarioYSync}
          crearConductorConUsuario={crearConductorConUsuario}
          onClose={() => setUsuariosOpen(false)}
          reportadosUmbral={reportadosUmbral}
        />
      )}
      {gastosOpen && (
        <GastosOperativosModal
          gastos={gastos}
          totalGastosHoy={totalGastosHoy}
          agregarGasto={agregarGasto}
          eliminarGasto={eliminarGasto}
          ventas={ventas}
          conductores={conductores}
          usuarios={usuarios}
          onClose={() => setGastosOpen(false)}
        />
      )}
      {historialOpen && (
        <HistorialVentasModal
          ventas={ventas}
          conductores={conductores}
          usuarios={usuarios}
          anular={anular}
          busyId={anulandoId}
          onClose={() => setHistorialOpen(false)}
        />
      )}
      {cierreVisible && (
        <CierreCajaModal
          ventasHoy={ventasTurnoAdmin}
          anuladasTurno={anuladasTurnoAdmin}
          gastosHoy={gastosTurnoAdmin}
          totalGastosHoy={totalGastosTurnoAdmin}
          cierres={cierres}
          crearCierre={crearCierre}
          esAdmin
          cajeroNombre="Admin"
          onClose={() => {
            if (turnoVencido) descartarAvisoTurno();
            setCierreOpen(false);
          }}
          onCerrado={refreshTurno}
          vencido={turnoVencido}
          extensiones={turnoExtensiones}
          maxExtensiones={turnoMaxExtensiones}
          obligatorio={turnoObligatorio}
          onExtender={extenderTurno}
          conductores={conductores}
          usuarios={usuarios}
        />
      )}
      {membresiasOpen && (
        <ConfigurarMembresiasModal
          catalogos={[
            {
              key: "conductores",
              label: "Conductores",
              paquetes,
              loading: paquetesLoading,
              error: paquetesError,
              crearPaquete,
              actualizarPaquete,
              eliminarPaquete,
              reordenarPaquetes,
            },
            {
              key: "recolectores",
              label: "Puntos P",
              conCupo: true,
              paquetes: paquetesRecolectores,
              loading: paquetesRecolectoresLoading,
              error: paquetesRecolectoresError,
              crearPaquete: crearPaqueteRecolector,
              actualizarPaquete: actualizarPaqueteRecolector,
              eliminarPaquete: eliminarPaqueteRecolector,
              reordenarPaquetes: reordenarPaquetesRecolector,
            },
          ]}
          onClose={() => setMembresiasOpen(false)}
        />
      )}

      {descripcionesOpen && <GestorDescripcionesModal {...gestorDescripciones} onClose={() => setDescripcionesOpen(false)} />}

      {localidadesOpen && (
        <AdminLocalidadesModal
          localidades={localidades}
          loading={localidadesLoading}
          crearLocalidad={crearLocalidad}
          actualizarLocalidad={actualizarLocalidad}
          eliminarLocalidad={eliminarLocalidad}
          reordenarLocalidades={reordenarLocalidades}
          onClose={() => setLocalidadesOpen(false)}
        />
      )}
      {tarifasOpen && <TarifasModal categorias={categoriasCRUD} onClose={() => setTarifasOpen(false)} />}
      {bonosOpen && (
        <GestorBonosModal
          tabla="taxi_bonos"
          tablaCanjes="taxi_bonos_canjes"
          campoPlan="paquete_id"
          roles={[
            { key: "conductor", label: "Conductor", planes: membresiasDP.map((p) => ({ id: p.id, nombre: p.nombre })) },
            {
              key: "recolector",
              label: "Punto P",
              planes: (paquetesRecolectores || [])
                .filter((p) => p.tipo_item === TIPO_MEMBRESIA_BOLETA && p.activo !== false)
                .map((p) => ({ id: p.id, nombre: p.nombre })),
            },
          ]}
          subtitulo="Cada conductor o Punto P nuevo recibe el bono vigente de su rol una sola vez por teléfono y DNI (si hay varios en campaña, el más nuevo). Reemplaza los 30 días de bienvenida."
          onClose={() => setBonosOpen(false)}
        />
      )}
      {categoriasOpen && (
        <CategoriasModal
          categorias={categoriasCRUD}
          subgrupos={subgruposCRUD}
          crearCategoria={crearCategoria}
          actualizarCategoria={actualizarCategoria}
          eliminarCategoria={eliminarCategoria}
          reordenarCategorias={reordenarCategorias}
          crearSubgrupo={crearSubgrupo}
          actualizarSubgrupo={actualizarSubgrupo}
          eliminarSubgrupo={eliminarSubgrupo}
          duplicarSubgrupo={duplicarSubgrupo}
          reordenarSubgrupos={reordenarSubgrupos}
          onClose={() => {
            setCategoriasOpen(false);
            refreshConductores();
          }}
        />
      )}
      {peticionesOpen && (
        <PeticionesModal
          conductores={conductores}
          categorias={categorias}
          subgrupos={subgrupos}
          onAprobar={aprobar}
          onRechazar={rechazar}
          usuarios={usuarios}
          onAprobarRecolector={aprobarUsuario}
          onRechazarRecolector={rechazarUsuario}
          peticionesPin={peticionesPin}
          onEnviarCodigoPin={enviarCodigoPin}
          onDescartarPin={descartarPeticionPin}
          peticionesRecuperacion={peticionesRecuperacion}
          onAceptarRecuperacion={aceptarRecuperacion}
          onRechazarRecuperacion={rechazarRecuperacion}
          recargasRecolector={recargasRecolectorPendientes}
          onAprobarRecargaRecolector={(peticion) => {
            const recolector = usuarios.find((u) => u.id === peticion.recolector_id);
            return aprobarRecargaRecolector(peticion, recolector).then((res) => {
              if (!res.error) {
                refreshUsuarios();
                // Boleta por WhatsApp al recolector (la membresía no
                // registra una venta: se arma con la petición).
                setVentaPanel(
                  ventaParaPanel(
                    {
                      detalle: peticion.paquete_nombre || "Membresía de Punto P",
                      monto: peticion.monto,
                      metodo_pago: peticion.metodo_pago,
                      tipo_item: TIPO_MEMBRESIA_BOLETA,
                      created_at: new Date().toISOString(),
                    },
                    {
                      nombre: [recolector?.nombre, recolector?.apellido].filter(Boolean).join(" ") || "Punto P",
                      telefono: recolector?.telefono,
                      vencimiento_suscripcion: res.vence,
                    },
                    { cajero: "Admin" }
                  )
                );
              }
              return res;
            });
          }}
          onRechazarRecargaRecolector={rechazarRecargaRecolector}
          recargasConductor={recargasConductorPendientes}
          onAprobarRecargaConductor={(peticion) => {
            const conductor = conductores.find((c) => c.id === peticion.conductor_id);
            return aprobarRecargaConductor(peticion, conductor, registrarRecargaAdmin).then(async (res) => {
              if (!res.error && res.venta) {
                // Boleta por WhatsApp al conductor, con su vencimiento nuevo.
                const { data: fresco } = await supabase
                  .from("conductores")
                  .select("nombre, telefono, vencimiento_suscripcion")
                  .eq("id", peticion.conductor_id)
                  .maybeSingle();
                setVentaPanel(ventaParaPanel(res.venta, fresco || conductor, { cajero: "Admin" }));
              }
              return res;
            });
          }}
          onRechazarRecargaConductor={rechazarRecargaConductor}
          onClose={() => setPeticionesOpen(false)}
        />
      )}
      <PanelVentaRegistrada venta={ventaPanel} onCerrar={() => setVentaPanel(null)} />
    </div>
  );
}
