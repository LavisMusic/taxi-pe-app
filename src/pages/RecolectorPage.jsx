import { useEffect, useState } from "react";
import { LogOut, UserPlus, Wallet, Receipt, CreditCard, CalendarClock, Loader2, X, BarChart3, Car } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTaxiAuth } from "../contexts/TaxiAuthContext";
import { useAjustesPlataforma } from "../lib/ajustesPlataforma";
import { useVentas } from "../hooks/useVentas";
import TextoMaquina from "../components/TextoMaquina";
import { useDescripcionesPublico } from "../hooks/useDescripciones";
import { useConductores } from "../hooks/useConductores";
import { useCrearConductorConUsuario } from "../hooks/useCrearConductorConUsuario";
import { useUsuarios } from "../hooks/useUsuarios";
import { useRecargas } from "../hooks/useRecargas";
import { usePaquetes } from "../hooks/usePaquetes";
import { usePaquetesRecolectores } from "../hooks/usePaquetesRecolectores";
import { useRecargasRecolector } from "../hooks/useRecargasRecolector";
import { useAnularVenta } from "../hooks/useAnularVenta";
import { useCierresCaja } from "../hooks/useCierresCaja";
import { useTurnoCaja } from "../hooks/useTurnoCaja";
import { useBienvenidaNeon } from "../hooks/useBienvenidaNeon";
import {
  ESTADO_RECARGA_APROBADO,
  ESTADO_VERIFICACION_EN_REVISION,
  ESTADO_VERIFICACION_TEMPORAL,
  startOfTodayISO,
} from "../lib/taxiEnums";
import VerificarRecolectorForm from "../components/VerificarRecolectorForm";
import { formatSoles, formatDate } from "../utils/format";
import Styles from "../components/Styles";
import RecargaRapidaForm from "../components/recolector/RecargaRapidaForm";
import PanelVentaRegistrada from "../components/PanelVentaRegistrada";
import { ventaParaPanel } from "../lib/ventaBoleta";
import RegistroConductorModal from "../components/recolector/RegistroConductorModal";
import AutorecargaRecolectorModal from "../components/recolector/AutorecargaRecolectorModal";
import CierreCajaModal from "../components/admin/CierreCajaModal";
import HistorialVentasModal from "../components/admin/HistorialVentasModal";
import AnimacionNeonBienvenida from "../components/AnimacionNeonBienvenida";
import logo from "../assets/logo.webp";
import GemasRecolectadas from "../components/GemasRecolectadas";
import { useMetaGemas } from "../hooks/useMetaGemas";
import { supabase } from "../supabaseClient";
import BotonSoporte from "../components/BotonSoporte";
import { BotonConfiguracion } from "../components/ConfiguracionesModal";
import MiPuntoRecarga from "../components/recolector/MiPuntoRecarga";
import GuiaDonPeje, { EVENTO_DECIR_DONPEJE, EVENTO_MEJORAR_DONPEJE } from "../components/mascota/GuiaDonPeje";
import EscenaOpcionesDonPeje from "../components/EscenaOpcionesDonPeje";
import { buscarConductores, digitosDe, listaParaIA, normalizar, paqueteEnTexto } from "../lib/donPejeTaxi";
import { TIPO_ITEM_MEMBRESIA } from "../lib/taxiEnums";
import SeccionMascota from "../components/mascota/SeccionMascota";
import BotonMensajes from "../components/mensajes/BotonMensajes";
import AnuncioPopupModal from "../components/AnuncioPopupModal";
import { useAnuncioActivo } from "../hooks/useAnuncioActivo";
import PiePagina from "../components/PiePagina";

// Ruta /recolector — entra por RequireUsuarioRol rol="recolector".
// Pantalla operativa de calle: widget de turno bien visible arriba,
// Recarga Rápida como módulo principal (sin modales de por medio) y
// Registro Rápido de conductor nuevo detrás de un botón/modal aparte.
// Footer con Cerrar Caja + Historial de Ventas — mismos modales que ya
// usa el Admin, con los mismos permisos (incluye Anular en el
// Historial): el recolector es quien de verdad cierra su turno en la
// calle, tiene sentido que vea lo mismo que el Admin ve de sus ventas.
export default function RecolectorPage() {
  const { usuario, logout, updateUsuario } = useTaxiAuth();
  // Pop-up de anuncios para recolectores (los crea el superadmin).
  const { anuncio, anuncios, cerrar: cerrarAnuncio, alVer: alVerAnuncio } = useAnuncioActivo("recolectores");
  const [verificandoCuenta, setVerificandoCuenta] = useState(false);
  const { ventas, ventasVigentes, loading: ventasLoading, refresh: refreshVentas } = useVentas();
  // Texto bajo el logo: el nombre y después las descripciones del Admin
  // (primero las de "Todos", luego las de recolectores).
  const descripcionesRecolector = useDescripcionesPublico("recolectores");
  const {
    conductores,
    categorias,
    subgrupos,
    loading: conductoresLoading,
    refresh: refreshConductores,
  } = useConductores({ recolector: true }); // sin teléfonos (migración 20261105120000)
  // Bug de sincronía (registrar conductor -> no puede loguearse):
  // useConductores().crearConductor solo insertaba en `conductores`,
  // nunca en `usuarios` — así que un conductor dado de alta desde acá
  // no tenía NINGUNA fila para que StaffLoginForm lo encontrara por
  // teléfono, y siempre caía en "Teléfono o PIN incorrectos" aunque el
  // teléfono fuera el correcto. Este hook (el mismo que ya usaba el
  // auto-registro de /login y el alta desde Usuarios del Admin) crea
  // las DOS filas juntas, con `pin: null` — así el conductor puede
  // entrar de una con su teléfono y crear su PIN en el primer login,
  // igual que ya le funciona a un Recolector auto-registrado.
  const { crear: crearConductorConUsuario } = useCrearConductorConUsuario({ onDone: refreshConductores });
  const { usuarios, refresh: refreshUsuarios } = useUsuarios();

  const { paquetes, glow: glowPaquetes } = usePaquetes();
  const { paquetes: paquetesRecolectores, glow: glowPaquetesRecolectores } = usePaquetesRecolectores();

  // Animación de Bienvenida — una vez por acceso, como en todos los
  // roles (ver useBienvenidaNeon.js). Antes solo salía si había un
  // paquete destacado de recolector y mostraba ESE paquete en vez de
  // dar la bienvenida.
  const { mostrar: mostrarBienvenida, marcarVista: marcarBienvenidaVista } = useBienvenidaNeon(
    usuario?.id,
    !!usuario
  );
  const { peticiones: misCompras, crearPeticion: crearAutorecarga } = useRecargasRecolector();
  const { cierres, crearCierre } = useCierresCaja();

  const { registrarRecarga, saving, error } = useRecargas({
    onDone: () => {
      refreshVentas();
      refreshConductores();
    },
  });
  const { anular, busyId: anulandoId } = useAnularVenta({
    onDone: () => {
      refreshVentas();
      refreshConductores();
    },
  });

  // Membresía del recolector (fase 3b): cupo de conductores del periodo.
  const [membresiaRec, setMembresiaRec] = useState(null);
  // Aviso antes de vencer y días de gracia (20261214110000).
  const { dias_aviso_vence: diasAvisoVence = 3, dias_gracia_recolector: diasGraciaRec = 0 } = useAjustesPlataforma();
  useEffect(() => {
    let vigente = true;
    const leer = () =>
      supabase.rpc("taxi_mi_membresia_recolector").then(({ data, error }) => {
        if (vigente && !error && data) setMembresiaRec(data);
      });
    leer();
    const t = setInterval(leer, 30000);
    window.addEventListener("tz-cupo-cambio", leer);
    // Al volver a la pestaña y cuando el admin cambia su cuenta (aprobar,
    // anular o corregir su membresia): al instante, sin esperar 30 s.
    const alVolver = () => document.visibilityState === "visible" && leer();
    document.addEventListener("visibilitychange", alVolver);
    const uid = usuario?.id;
    const canal = uid
      ? supabase
          .channel(`membresia-recolector-${uid}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "usuarios", filter: `id=eq.${uid}` }, leer)
          .subscribe()
      : null;
    return () => {
      vigente = false;
      clearInterval(t);
      window.removeEventListener("tz-cupo-cambio", leer);
      document.removeEventListener("visibilitychange", alVolver);
      if (canal) supabase.removeChannel(canal);
    };
  }, [usuario?.id]);
  // Caja de gemas verdes del recolector (fase 3a).
  const [gemasRecolector, setGemasRecolector] = useState(null);
  // Meta de gemas (20261214100000): tarjeta "Mi meta" y explicación inicial.
  const { abrirMeta, modalMeta, montoMeta } = useMetaGemas({
    rol: "recolector",
    cuentaId: usuario?.id,
    activo: !!gemasRecolector?.activo,
    diasCanje: diasAvisoVence,
    onCanjear: () => setAutorecargaOpen(true),
  });
  useEffect(() => {
    let vigente = true;
    const leer = () =>
      supabase.rpc("taxi_mis_gemas_recolector").then(({ data, error }) => {
        if (vigente && !error && data) setGemasRecolector(data);
      });
    leer();
    const t = setInterval(leer, 30000);
    // Al instante cuando un conductor canjea sus gemas con él.
    let canal = null;
    supabase.auth.getUser().then(({ data }) => {
      const uid = data?.user?.id;
      if (!vigente || !uid) return;
      canal = supabase
        .channel(`gemas-recolector-${uid}-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "taxi_gemas_recolectores", filter: `recolector_id=eq.${uid}` }, leer)
        .subscribe();
    });
    window.addEventListener("tz-gemas-cambio", leer);
    return () => {
      vigente = false;
      clearInterval(t);
      window.removeEventListener("tz-gemas-cambio", leer);
      if (canal) supabase.removeChannel(canal);
    };
  }, []);
  const [registroOpen, setRegistroOpen] = useState(false);
  const [registroMsg, setRegistroMsg] = useState("");
  const [cierreOpen, setCierreOpen] = useState(false);
  const [historialOpen, setHistorialOpen] = useState(false);
  // Desplegable de venta registrada (imprimir / resumen / boleta / copiar).
  const [ventaPanel, setVentaPanel] = useState(null);
  const [autorecargaOpen, setAutorecargaOpen] = useState(false);
  // Don Peje: conductor + membresía elegidos en la recarga rápida, y las
  // tarjetas cuando varios conductores coinciden.
  const [preseleccionDP, setPreseleccionDP] = useState(null);
  const [opcionesDP, setOpcionesDP] = useState(null); // { texto, ids, paquete }
  // Dashboard (fase 11): "Mejorar membresía" vuelve acá y abre la recarga.
  const irA = useNavigate();
  const ubicacion = useLocation();
  const [mejoraMembresia, setMejoraMembresia] = useState(null); // { paqueteId, motivo }
  useEffect(() => {
    if (!ubicacion.state?.mejorar) return;
    setMejoraMembresia({ paqueteId: ubicacion.state.paqueteId || null, motivo: ubicacion.state.motivo || "" });
    irA(ubicacion.pathname, { replace: true, state: null });
    setAutorecargaOpen(true);
  }, [ubicacion.state]); // eslint-disable-line react-hooks/exhaustive-deps
  // "Mejorar membresía" desde el chat de Don Peje (más tokens de IA).
  useEffect(() => {
    const f = () => {
      setMejoraMembresia({ paqueteId: null, motivo: "Más consultas a Don Peje" });
      setAutorecargaOpen(true);
    };
    window.addEventListener(EVENTO_MEJORAR_DONPEJE, f);
    return () => window.removeEventListener(EVENTO_MEJORAR_DONPEJE, f);
  }, []);

  // Turno de caja (en la base, ver useTurnoCaja): empieza al cerrar el
  // anterior y debe cerrarse a las 00:00 (hora de Perú). Si ya venció, el
  // cierre se abre solo (y vuelve a abrirse mientras siga vencido) para
  // contar el efectivo y cerrar, o extender el turno 30 minutos.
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
  const turnoInicio = turnoDesde ?? startOfTodayISO();
  // Una vez por vencimiento: si lo cierra, no vuelve solo al regresar del dashboard.
  useEffect(() => {
    if (avisarTurno) setCierreOpen(true);
  }, [avisarTurno]);
  // Sin extensiones: el cierre queda encima y no se puede cerrar.
  const cierreVisible = cierreOpen || turnoObligatorio;

  // Base `ventasVigentes` (todo lo no-anulado, sin importar el día) en
  // vez de `ventasHoy` — un turno puede haber arrancado ayer (turno
  // nocturno) y el corte real es `turnoInicio`, no la medianoche.
  const ventasDelTurno = ventasVigentes.filter(
    (v) => v.recolector_id === usuario?.id && v.created_at && new Date(v.created_at) > new Date(turnoInicio)
  );
  const anuladasDelTurno = ventas.filter(
    (v) => v.anulado && v.recolector_id === usuario?.id && new Date(v.anulado_at || v.created_at) > new Date(turnoInicio)
  );
  // Gastos operativos del turno = sus compras de créditos aprobadas en el
  // turno (si no compró, no hay gastos).
  const gastosDelTurno = misCompras
    .filter((p) => p.estado === ESTADO_RECARGA_APROBADO && new Date(p.resuelto_at || p.created_at) > new Date(turnoInicio))
    .map((p) => ({
      id: p.id,
      concepto: `Compra de créditos · ${p.paquete_nombre || "paquete"}`,
      monto: p.monto,
      metodo_pago: p.metodo_pago,
      created_at: p.resuelto_at || p.created_at,
    }));
  const totalGastosDelTurno = gastosDelTurno.reduce((sum, g) => sum + Number(g.monto || 0), 0);
  const totalTurno = ventasDelTurno.reduce((sum, v) => sum + Number(v.monto || 0), 0);
  // Copia FRESCA de la sesión (usuario del contexto puede haber
  // quedado desactualizado desde el login) — mismo criterio que
  // ConductorPage con useConductorSesion.
  const miPerfil = usuarios.find((u) => u.id === usuario?.id) ?? usuario;
  // Verificación: la fila de la base (se actualiza sola) antes que la sesión.
  const estadoVerificacion = miPerfil?.estado_verificacion ?? usuario?.estado_verificacion;
  const diasMembresiaRestantes = miPerfil?.membresia_vencimiento
    ? Math.ceil((new Date(miPerfil.membresia_vencimiento) - new Date()) / 86400000)
    : null;

  const loading = ventasLoading || conductoresLoading;

  /* ---- Don Peje (recolector): "recárgale la Básica a Juan Pérez" deja
     elegidos al conductor y la membresía en la recarga rápida; si varios
     coinciden, tarjetas para elegir. Cobrar y registrar lo hace él. ---- */
  const decirDP = (detail) => window.dispatchEvent(new CustomEvent(EVENTO_DECIR_DONPEJE, { detail }));
  const membresiasDP = paquetes.filter((p) => p.tipo_item === TIPO_ITEM_MEMBRESIA && p.activo !== false);
  const planDe = (c) => paquetes.find((p) => String(p.id) === String(c.membresia_paquete_id))?.nombre || "";
  const prepararRecargaDP = (c, paq) => {
    setOpcionesDP(null);
    setPreseleccionDP({ conductorId: c.id, paqueteId: paq?.id ?? null, n: Date.now() });
    setTimeout(() => document.querySelector(".tz-main form.tz-payment-modal")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };
  const textoListo = (c, paq) =>
    paq
      ? `Listo: ${c.nombre} con la ${paq.nombre}. Elige cómo te paga y registra la recarga 👇`
      : `Listo: ${c.nombre}. Elige la membresía y cómo te paga 👇`;
  const resolverLocalDP = (dicho) => {
    const t = normalizar(dicho);
    if (/\b(mi saldo|mi cupo)\b/.test(t) && /\b(recarg\w*|comprar|subir|aumentar|renovar)\b/.test(t))
      return { texto: "Te abro la recarga de tu saldo 💳", accion: "senalar", emocion: "feliz", hacer: () => setAutorecargaOpen(true) };
    if (!/\b(recarg\w*|renuev\w*|renovar|vende\w*|venderle)\b/.test(t)) return null;
    const paq = paqueteEnTexto(membresiasDP, dicho);
    const dni = (String(dicho).match(/\b\d{8}\b/) || [])[0];
    if (dni)
      return {
        texto: "Busco ese DNI… 🔎",
        accion: "asentir",
        hacer: async () => {
          const { data } = await supabase.rpc("taxi_conductor_por_dni", { p_dni: dni });
          const c = conductores.find((x) => x.id === data);
          if (!c) decirDP({ texto: "No encontré a ningún conductor con ese DNI 🤔", accion: "negar", emocion: "triste" });
          else {
            prepararRecargaDP(c, paq);
            decirDP({ texto: textoListo(c, paq), accion: "senalar" });
          }
        },
      };
    if (digitosDe(dicho).some((d) => d.length >= 9))
      return { texto: "Los teléfonos de los conductores no los veo 🔒. Dime su nombre, su placa o su DNI.", accion: "negar", emocion: "normal" };
    const hay = buscarConductores(conductores, dicho, { quitar: paq ? [paq.nombre] : [] });
    if (!hay.length) return null;
    if (hay.length === 1)
      return { texto: textoListo(hay[0], paq), accion: "senalar", emocion: "feliz", hacer: () => prepararRecargaDP(hay[0], paq) };
    return {
      texto: `Hay ${hay.length} conductores con ese nombre: elige uno 👇`,
      accion: "senalar",
      emocion: "feliz",
      hacer: () => setOpcionesDP({ texto: "¿A cuál le recargas?", ids: hay.slice(0, 12).map((c) => c.id), paquete: paq?.id ?? null }),
    };
  };
  // Para la IA: los conductores (primero los que nombró) y las membresías.
  const contextoDP = (dicho, antes = []) => ({
    directorio: {
      conductores: listaParaIA(conductores, [dicho, ...antes.slice(-2).reverse()], (c) => ({
        id: c.id,
        n: c.nombre,
        d: [c.placa, planDe(c), c.vencimiento_suscripcion ? `vence ${formatDate(c.vencimiento_suscripcion)}` : "sin membresía"]
          .filter(Boolean)
          .join(" · "),
      })),
      paquetes: membresiasDP.map((p) => ({ id: p.id, n: p.nombre, d: `${formatSoles(p.precio)}${p.dias_membresia ? ` · ${p.dias_membresia} días` : ""}` })),
    },
  });
  const alDirectorioDP = ({ ir, opciones }) => {
    const paqDe = (id) => membresiasDP.find((p) => String(p.id) === String(id)) || null;
    const ids = ir?.conductor ? [ir.conductor] : opciones?.conductores || [];
    const paq = paqDe(ir?.paquete ?? opciones?.paquete);
    const lista = ids.map((id) => conductores.find((c) => c.id === id)).filter(Boolean);
    if (lista.length === 1) prepararRecargaDP(lista[0], paq);
    else if (lista.length > 1) setOpcionesDP({ texto: opciones?.texto || "¿A cuál le recargas?", ids: lista.slice(0, 12).map((c) => c.id), paquete: paq?.id ?? null });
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
          boton: "Recargar",
        }));
  const elegirOpcionDP = (id) => {
    const c = conductores.find((x) => x.id === id);
    const paq = membresiasDP.find((p) => String(p.id) === String(opcionesDP?.paquete)) || null;
    setOpcionesDP(null);
    if (!c) return;
    prepararRecargaDP(c, paq);
    decirDP({ yo: `A ${c.nombre}`, texto: textoListo(c, paq), accion: "senalar" });
  };

  return (
    <div className="tz-root">
      <Styles />
      {mostrarBienvenida && (
        <AnimacionNeonBienvenida
          eyebrow="✦ Bienvenido a TaxiPE ✦"
          titulo={usuario?.nombre || "Recolector"}
          descripcion="Que tengas una excelente jornada — ¡vamos con todo! 💪"
          onTerminar={marcarBienvenidaVista}
        />
      )}
      <header className="tz-header tz-header-cliente">
        <div className="tz-header-row">
          {/* Izquierda: Soporte y, debajo, Configuraciones y permisos. */}
          <div className="tz-header-side tz-header-side-left">
            <BotonSoporte />
            <BotonConfiguracion usuarioId={usuario?.id}>
              <SeccionMascota />
            </BotonConfiguracion>
          </div>

          <div className="tz-header-center">
            <img src={logo} alt="TaxiP" className="tz-logo" />
            <div className="tz-subtitle-slot">
              <TextoMaquina
                mensajes={[usuario?.nombre ? `Recolector · ${usuario.nombre}` : "Recolector", ...descripcionesRecolector]}
                className="tz-subtitle-usuario"
              />
            </div>
          </div>

          {/* Derecha: Mensajes y, debajo, Conductor nuevo. Cerrar sesión va
              en el pie de página. */}
          <div className="tz-header-side tz-header-side-right">
            {usuario && <BotonMensajes usuarioId={usuario.id} />}
            <button className="tz-header-btn" onClick={() => setRegistroOpen(true)} aria-label="Registrar conductor">
              <UserPlus size={19} />
              <span className="tz-header-btn-label">Conductor nuevo</span>
            </button>
          </div>
        </div>
      </header>

      <main className="tz-main">
        {loading ? (
          <div className="tz-loading" style={{ minHeight: "40vh" }}>
            <Loader2 className="tz-spin" size={28} />
            <p>Cargando…</p>
          </div>
        ) : (
          <>
            {estadoVerificacion === ESTADO_VERIFICACION_TEMPORAL && (
              <div className="tz-cuenta-temporal">
                <p>
                  Tu cuenta es temporal: verifícala dentro de los 7 días desde tu registro o se eliminará. Podrás
                  registrar recargas cuando el Admin la apruebe.
                </p>
                <button type="button" className="tz-scan-btn tz-payment-save" onClick={() => setVerificandoCuenta(true)}>
                  Verificar mi cuenta
                </button>
              </div>
            )}
            {estadoVerificacion === ESTADO_VERIFICACION_EN_REVISION && (
              <div className="tz-cuenta-temporal">
                <p>Tu verificación está en revisión del Admin. Podrás registrar recargas cuando la apruebe.</p>
              </div>
            )}
            <section className="tz-stats" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginBottom: 20 }}>
              <div className="tz-stat-chip tz-stat-chip-green" style={{ textAlign: "center", padding: "22px" }}>
                <span className="tz-stat-label" style={{ justifyContent: "center" }}>
                  <Wallet size={14} /> Total Recaudado Hoy
                </span>
                <span className="tz-stat-value tz-green" style={{ fontSize: 34 }}>
                  {formatSoles(totalTurno)}
                </span>
                <span className="tz-stat-sub">
                  {ventasDelTurno.length} recarga{ventasDelTurno.length === 1 ? "" : "s"} en tu turno
                </span>
              </div>
              <div className="tz-stat-chip" style={{ textAlign: "center", padding: "22px" }}>
                <span className="tz-stat-label" style={{ justifyContent: "center" }}>
                  <CreditCard size={14} /> Mi cupo
                </span>
                <span className="tz-stat-value tz-cyan" style={{ fontSize: 34 }}>
                  {membresiaRec?.activa ? `${membresiaRec.usado}/${membresiaRec.cupo}` : "—"}
                </span>
                {membresiaRec?.activa && Number(membresiaRec.cupo) > 0 && (
                  <span className="tz-cupo-barra" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, (Number(membresiaRec.usado) / Number(membresiaRec.cupo)) * 100)}%` }} />
                  </span>
                )}
                <span className="tz-stat-sub">
                  {membresiaRec?.activa ? (
                    <>
                      <CalendarClock size={11} style={{ verticalAlign: "-1px" }} /> Conductores atendidos · vence{" "}
                      {formatDate(membresiaRec.vence)}
                    </>
                  ) : miPerfil?.membresia_vencimiento ? (
                    `Membresía vencida el ${formatDate(miPerfil.membresia_vencimiento)}`
                  ) : (
                    "Sin membresía activa"
                  )}
                </span>
              </div>
            </section>

            {(() => {
              const vence = membresiaRec?.vence ? new Date(membresiaRec.vence) : null;
              const dias = vence ? Math.ceil((vence.getTime() - Date.now()) / 86400000) : null;
              const enGracia = !!membresiaRec?.en_gracia;
              const porVencer = !enGracia && dias != null && dias >= 0 && diasAvisoVence > 0 && dias <= diasAvisoVence;
              if (!enGracia && !porVencer) return null;
              return (
                <div className={`tz-aviso-vence ${enGracia ? "is-gracia" : ""}`} role="status">
                  <CalendarClock size={18} />
                  <span>
                    {enGracia ? (
                      <>
                        <strong>Tu membresía venció.</strong> Estás en días de gracia hasta el {formatDate(membresiaRec.gracia_hasta)}:
                        renuévala para seguir vendiendo después.
                      </>
                    ) : (
                      <>
                        <strong>Tu membresía vence {dias === 0 ? "hoy" : `en ${dias} día${dias === 1 ? "" : "s"}`}.</strong> Renuévala a
                        tiempo{diasGraciaRec > 0 ? ` (tienes ${diasGraciaRec} día${diasGraciaRec === 1 ? "" : "s"} de gracia)` : ""}.
                      </>
                    )}
                  </span>
                </div>
              );
            })()}

            {/* Dónde atiende (20270118100000): se pide de entrada si falta. */}
            <MiPuntoRecarga />

            {/* Gemas verdes que le pasaron los conductores al canjear con él
                (fase 3a): las usará al renovar su membresía (fase 3b). */}
            {gemasRecolector && (
              <GemasRecolectadas
                color="verde"
                recolectadas={gemasRecolector.recolectadas}
                apartadas={0}
                tope={gemasRecolector.tope}
                valor={Number(gemasRecolector.valor) || 0.1}
                montoMeta={montoMeta}
                activo={gemasRecolector.activo}
                clave={usuario?.id ? `tz-gemrec-recolector-${usuario.id}` : null}
                onMeta={abrirMeta}
              />
            )}
            {modalMeta}

            {registroMsg && <p className="tz-success">{registroMsg}</p>}

            <RecargaRapidaForm
              conductores={conductores}
              categorias={categorias}
              subgrupos={subgrupos}
              saldoRecolector={miPerfil}
              registrarRecarga={registrarRecarga}
              crearConductorConUsuario={crearConductorConUsuario}
              saving={saving}
              error={error}
              paquetes={paquetes}
              glowPaquetes={glowPaquetes}
              preseleccion={preseleccionDP}
              onVentaRegistrada={({ venta, destinatario, montoRecibido }) =>
                setVentaPanel(
                  ventaParaPanel(venta, destinatario, { cajero: usuario?.nombre || "Recolector", montoRecibido })
                )
              }
            />
          </>
        )}
      </main>

      {/* Don Peje: guía del recolector (espera a la bienvenida). */}
      {usuario && (
        <GuiaDonPeje
          rol="recolector"
          nombre={usuario.nombre}
          pausada={mostrarBienvenida || !!opcionesDP}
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
      <PiePagina>
        <button className={`tz-footer-btn tz-footer-btn-cierre ${turnoVencido ? "tz-btn-aviso" : ""}`} onClick={() => setCierreOpen(true)}>
          <Receipt size={18} />
          Cerrar Caja
        </button>
        <button className="tz-footer-btn tz-footer-btn-misventas tz-pie-ventas" data-guia="reco-historial" onClick={() => setHistorialOpen(true)}>
          <Receipt size={18} />
          Historial de Ventas
        </button>
        <button className="tz-footer-btn tz-footer-btn-misventas tz-pie-resultados" data-guia="reco-dashboard" onClick={() => irA("/recolector/dashboard")}>
          <BarChart3 size={18} />
          Dashboard
        </button>
        <button className="tz-footer-btn tz-footer-btn-stock tz-pie-admin" onClick={() => setAutorecargaOpen(true)}>
          <Wallet size={18} />
          Recargar
        </button>
        {/* Cerrar sesión: al final del pie. */}
        <button className="tz-footer-btn tz-footer-btn-salir" onClick={logout}>
          <LogOut size={18} />
          Cerrar sesión
        </button>
      </PiePagina>

      {autorecargaOpen && miPerfil && (
        <AutorecargaRecolectorModal
          recolector={miPerfil}
          paquetes={paquetesRecolectores}
          glowPaquetes={glowPaquetesRecolectores}
          crearPeticion={crearAutorecarga}
          mejorarA={mejoraMembresia?.paqueteId || null}
          motivo={mejoraMembresia?.motivo || ""}
          onClose={() => {
            setAutorecargaOpen(false);
            setMejoraMembresia(null);
            refreshUsuarios();
          }}
        />
      )}

      {registroOpen && (
        <RegistroConductorModal
          categorias={categorias}
          subgrupos={subgrupos}
          crearConductorConUsuario={crearConductorConUsuario}
          requiereLogin
          aprobado={false}
          onClose={() => setRegistroOpen(false)}
          onCreated={(nombre) => {
            setRegistroMsg(`${nombre} fue registrado y ya aparece en el buscador.`);
            setTimeout(() => setRegistroMsg(""), 4000);
          }}
        />
      )}

      {verificandoCuenta && (
        <div className="tz-modal-backdrop">
          <div className="tz-modal" onClick={(e) => e.stopPropagation()}>
            <button className="tz-modal-close" onClick={() => setVerificandoCuenta(false)} aria-label="Cerrar">
              <X size={18} />
            </button>
            <VerificarRecolectorForm
              usuario={usuario}
              onVerificado={(actualizado) => {
                updateUsuario(actualizado);
                setVerificandoCuenta(false);
              }}
            />
          </div>
        </div>
      )}

      {cierreVisible && (
        <CierreCajaModal
          ventasHoy={ventasDelTurno}
          anuladasTurno={anuladasDelTurno}
          gastosHoy={gastosDelTurno}
          totalGastosHoy={totalGastosDelTurno}
          cierres={cierres}
          crearCierre={crearCierre}
          esAdmin={false}
          cajeroNombre={usuario?.nombre || "Recolector"}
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
          telefonoDestino={usuario?.telefono}
          conductores={conductores}
          usuarios={usuarios}
        />
      )}
      <PanelVentaRegistrada venta={ventaPanel} onCerrar={() => setVentaPanel(null)} />

      {historialOpen && (
        <HistorialVentasModal
          ventas={ventas}
          conductores={conductores}
          usuarios={usuarios}
          anular={anular}
          busyId={anulandoId}
          pinDesde={25}
          onClose={() => setHistorialOpen(false)}
        />
      )}
      {anuncio && <AnuncioPopupModal alVer={alVerAnuncio} anuncios={anuncios} onClose={cerrarAnuncio} canalChat="taxipe" />}
    </div>
  );
}
