import { useEffect, useState } from "react";
import { Zap, Loader2, UserPlus, Camera, RotateCcw, AlertTriangle } from "lucide-react";
import {
  METODOS_PAGO,
  METODOS_CON_COMPROBANTE,
  METODO_PAGO_EFECTIVO,
  METODO_PAGO_FIADO,
  TIPO_ITEM_MEMBRESIA,
  NIVELES_SERVICIO,
  NIVEL_SERVICIO_ECONOMICO,
  ESTADO_VERIFICACION_PERMANENTE,
} from "../../lib/taxiEnums";
import { NIVEL_COLOR } from "../../lib/nivelServicio";
import { PAQUETES_DEMO } from "../../lib/paquetesDemo";
import { formatSoles } from "../../utils/format";
import RegistroConductorModal from "./RegistroConductorModal";
import ComprobanteScannerModal from "./ComprobanteScannerModal";
import BotonPegarComprobante from "../BotonPegarComprobante";
import TarjetasPlanes from "../TarjetasPlanes";
import { itemsDeMembresias } from "../../lib/membresias";
import { supabase } from "../../supabaseClient";
import CanjeGemas from "../CanjeGemas";

const DURACIONES_MEMBRESIA = [
  { id: "mensual", label: "Por mes" },
  { id: "anual", label: "Por año" },
];

const MONTOS_RAPIDOS = [20, 50, 100, 200];

const nivelLabel = (nivel) => NIVELES_SERVICIO.find((n) => n.value === (nivel || NIVEL_SERVICIO_ECONOMICO))?.label ?? nivel;

// Módulo principal de /recolector (y accesible desde /admin): buscar
// conductor vía combobox (con alta rápida inline si no existe), tipo
// de venta, PAQUETE elegido de un desplegable (nada de monto/cantidad
// a mano — el precio y lo que otorga vienen fijos del paquete, así que
// no hace falta "validar que coincida": coincide siempre, por
// construcción) y método de pago con su lógica propia.
//
// Solo conductores: a los clientes ya no se les venden créditos (son
// puntos que ganan comprando en Caja Tonazo). Las reglas de saldo
// (membresía vs créditos del conductor; saldo del recolector) se avisan
// acá y la base las vuelve a validar en taxi_registrar_recarga.
export default function RecargaRapidaForm({
  conductores,
  categorias,
  subgrupos,
  registrarRecarga,
  // Renombrado de "crearConductor" (Bug de sincronía: un conductor
  // creado desde este flujo quedaba SOLO en `conductores`, sin fila en
  // `usuarios` — no podía loguearse nunca, "Teléfono o PIN incorrectos"
  // aunque el teléfono fuera el correcto). Ahora usa el mismo hook que
  // ya usaba el auto-registro y el alta del Admin desde Usuarios
  // (useCrearConductorConUsuario.js), que crea las DOS filas juntas.
  crearConductorConUsuario,
  saving,
  error,
  paquetes = [],
  // Fase Neón — "Glow Realtime" (ver usePaquetes.js): true un ratito
  // cada vez que el Admin edita/reordena el catálogo de paquetes,
  // mientras este formulario ya está abierto. Solo la pantalla del
  // Recolector lo pasa — en AdminDashboardPage.jsx, que reusa este
  // mismo formulario, se deja sin pasar (el Admin no necesita que le
  // avisen de sus propios cambios).
  glowPaquetes = false,
  // Saldo del recolector que vende ({ creditos_disponibles,
  // membresia_vencimiento }); null cuando vende el Admin (sin límite).
  saldoRecolector = null,
  // Cuando se abre desde el botón de recarga directa de una tarjeta
  // del Directorio (admin), ya se sabe para quién es — se salta el
  // combobox por completo y no se puede cambiar de conductor desde acá.
  lockedConductor = null,
  // Venta registrada: ({ venta, destinatario, montoRecibido }) — abre el
  // desplegable inferior (imprimir / resumen / boleta / copiar).
  onVentaRegistrada,
  // Dentro del gestor ⚡ (admin) el título ya lo pone el gestor.
  sinTitulo = false,
  // Don Peje: { conductorId, paqueteId, n } deja elegidos al conductor y la
  // membresía (n cambia en cada pedido). Cobrar y registrar sigue siendo suyo.
  preseleccion = null,
}) {
  // Fase 3b: el recolector vende con su membresía vigente y su cupo de
  // conductores distintos (la base lo vuelve a validar).
  const [membresiaRec, setMembresiaRec] = useState(null); // { activa, cupo, usado, vence }
  const [membresiaTick, setMembresiaTick] = useState(0);
  useEffect(() => {
    if (!saldoRecolector) return undefined;
    let vigente = true;
    supabase.rpc("taxi_mi_membresia_recolector").then(({ data, error: e }) => {
      if (vigente && !e && data) setMembresiaRec(data);
    });
    return () => {
      vigente = false;
    };
  }, [saldoRecolector, membresiaTick]);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [conductorId, setConductorId] = useState(lockedConductor?.id ?? "");
  const tipoItem = TIPO_ITEM_MEMBRESIA;
  const [duracion, setDuracion] = useState("mensual");
  // Imagen pegada ("Pegar comprobante"): va directo al lector.
  const [archivoPegado, setArchivoPegado] = useState(null);
  const [paqueteId, setPaqueteId] = useState("");
  const [metodoPago, setMetodoPago] = useState("");
  const [comprobante, setComprobante] = useState(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [montoRecibido, setMontoRecibido] = useState("");
  const [registroOpen, setRegistroOpen] = useState(false);
  const [localError, setLocalError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const conductor = lockedConductor || conductores.find((c) => c.id === conductorId) || null;
  const destinatario = conductor;

  // Búsqueda por DNI (Fase 6): el Recolector suele tener el DNI a mano
  // (documento físico del conductor) antes que el nombre o la placa —
  // se suma al mismo texto combinado en vez de armar un filtro aparte,
  // así una sola caja de búsqueda sirve para las tres formas de ubicar
  // al conductor.
  // El recolector solo recibe los últimos 3 dígitos del DNI (migración
  // 20261105110000): con los 8 dígitos completos, la base dice de quién es.
  const [idPorDni, setIdPorDni] = useState(null);
  useEffect(() => {
    const q = search.trim();
    if (!/^\d{8}$/.test(q)) {
      setIdPorDni(null);
      return undefined;
    }
    let vigente = true;
    supabase.rpc("taxi_conductor_por_dni", { p_dni: q }).then(({ data }) => {
      if (vigente) setIdPorDni(data || null);
    });
    return () => {
      vigente = false;
    };
  }, [search]);
  const resultados = !search.trim()
    ? []
    : conductores
        .filter(
          (c) =>
            c.id === idPorDni ||
            `${c.nombre} ${c.placa} ${c.dni ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())
        )
        .slice(0, 8);
  const sinResultados = search.trim().length > 0 && resultados.length === 0;

  // Paquetes reales del tipo elegido; si no hay ninguno configurado
  // todavía, cae a la lista demo (marcada "(demo)") SOLO para poder
  // probar el flujo — nunca se guarda en la base por sí sola, solo si
  // el usuario de verdad aprieta "Registrar Recarga" con una elegida.
  const paquetesReales = paquetes.filter((p) => p.tipo_item === tipoItem && p.activo !== false);
  const paquetesBase = paquetesReales.length > 0 ? paquetesReales : PAQUETES_DEMO[tipoItem];
  // Filtro Mensual / Anual / Otros para las membresías (mismo detalle
  // que la Recarga rápida del super admin de Caja). Acá la duración
  // viene en días: hasta 31 = mensual, desde 360 = anual.
  const duracionDe = (p) => {
    const d = Number(p.dias_membresia) || 0;
    // Dos grupos: "Por mes" (1, 2, 3… meses) y "Por año" (desde 360 días).
    return d >= 360 ? "anual" : "mensual";
  };
  const duracionesConPaquetes =
    tipoItem === TIPO_ITEM_MEMBRESIA
      ? DURACIONES_MEMBRESIA.filter((d) => paquetesBase.some((p) => duracionDe(p) === d.id))
      : [];
  const duracionActiva = duracionesConPaquetes.some((d) => d.id === duracion) ? duracion : duracionesConPaquetes[0]?.id;
  const paquetesDelTipo =
    tipoItem === TIPO_ITEM_MEMBRESIA && duracionActiva ? paquetesBase.filter((p) => duracionDe(p) === duracionActiva) : paquetesBase;
  const usandoDemo = paquetesReales.length === 0;
  const paquete = paquetesBase.find((p) => String(p.id) === String(paqueteId)) || null;
  const glowPaquetesActivo = glowPaquetes;

  // Al cambiar el tipo de venta, la lista de paquetes cambia entera —
  // la selección anterior ya no tiene sentido.
  useEffect(() => {
    setPaqueteId("");
  }, [tipoItem]);

  // Si cambia el conductor fijo (gestor ⚡), ninguna selección anterior
  // sigue siendo válida.
  useEffect(() => {
    setSearch("");
    setSearchOpen(false);
    setConductorId(lockedConductor?.id ?? "");
    setPaqueteId("");
    setLocalError("");
  }, [lockedConductor]);

  // Lo que dejó listo Don Peje ("recárgale la Básica a Juan").
  useEffect(() => {
    if (!preseleccion) return;
    setSearch("");
    setSearchOpen(false);
    if (preseleccion.conductorId && !lockedConductor) setConductorId(preseleccion.conductorId);
    const p = preseleccion.paqueteId ? paquetesBase.find((x) => String(x.id) === String(preseleccion.paqueteId)) : null;
    if (p) {
      setDuracion(duracionDe(p));
      setPaqueteId(String(p.id));
    } else setPaqueteId("");
    setLocalError("");
  }, [preseleccion?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const requiereComprobante = METODOS_CON_COMPROBANTE.includes(metodoPago);
  // Fase 3a: el conductor canjea sus gemas verdes (solo membresía),
  // encendido por defecto. Con el recolector, las gemas pasan a su caja.
  const [canje, setCanje] = useState(null);
  const [usarGemas, setUsarGemas] = useState(true);
  useEffect(() => {
    setCanje(null);
    setUsarGemas(true);
    if (!conductorId || !paquete || paquete.tipo_item !== TIPO_ITEM_MEMBRESIA || !paquete.id || String(paquete.id).startsWith("demo")) {
      return undefined;
    }
    let vigente = true;
    supabase
      .rpc("taxi_gemas_canje_conductor", { p_conductor_id: conductorId, p_paquete_id: String(paquete.id) })
      .then(({ data, error: e }) => {
        if (vigente && !e && data) setCanje(data);
      });
    return () => {
      vigente = false;
    };
  }, [conductorId, paquete?.id, paquete?.tipo_item]); // eslint-disable-line react-hooks/exhaustive-deps
  const descuentoGemas = usarGemas && Number(canje?.n) > 0 ? Number(canje.monto) || 0 : 0;
  const montoNum = Math.max(Math.round(((Number(paquete?.precio) || 0) - descuentoGemas) * 100) / 100, 0);
  const vuelto =
    metodoPago === METODO_PAGO_EFECTIVO && montoRecibido !== "" ? Number(montoRecibido) - montoNum : null;

  const elegirMetodo = (key) => {
    setMetodoPago(key);
    setComprobante(null);
    setMontoRecibido("");
    if (METODOS_CON_COMPROBANTE.includes(key)) setScannerOpen(true);
  };

  const resetForm = () => {
    setSearch("");
    setConductorId(lockedConductor?.id ?? "");
    setPaqueteId("");
    setMetodoPago("");
    setComprobante(null);
    setMontoRecibido("");
    setLocalError("");
  };

  // Un conductor con `aprobado: false` puede seguir apareciendo en el
  // buscador (a propósito — el recolector necesita encontrarlo para
  // saber que ya está cargado en el sistema) pero no puede cobrar nada
  // todavía: recién es "real" para la plata cuando el Admin lo aprueba
  // desde el Centro de Peticiones.
  const conductorNoAprobado = !!conductor && conductor.aprobado === false;
  const vencimientoActualStr = conductor?.vencimiento_suscripcion;
  // Bug/pedido: no se puede vender una membresía nueva mientras la
  // actual siga vigente — ver el mismo chequeo (fuente de la verdad)
  // en useRecargas.js. Esto acá es solo para avisar temprano y
  // deshabilitar el envío ANTES de hacer escanear un comprobante para
  // nada; el hook igual lo vuelve a validar por su cuenta.
  const membresiaActivaVigente = !!destinatario && !!vencimientoActualStr && new Date(vencimientoActualStr) > new Date();
  const bloqueadoPorMembresiaVigente = tipoItem === TIPO_ITEM_MEMBRESIA && membresiaActivaVigente;

  // Reglas del recolector (la base las vuelve a validar): cuenta aprobada
  // y membresía vigente. El cupo lo decide la base (venderle otra vez a un
  // conductor ya atendido en el periodo no usa cupo): acá solo se avisa.
  const bloqueoSaldo = (() => {
    if (saldoRecolector?.estado_verificacion && saldoRecolector.estado_verificacion !== ESTADO_VERIFICACION_PERMANENTE) {
      return "Tu cuenta debe estar aprobada por el Admin para registrar ventas.";
    }
    if (saldoRecolector && membresiaRec && !membresiaRec.activa) {
      return "Necesitas una membresía activa para vender. Cómprala en «Mi membresía».";
    }
    return "";
  })();
  const avisoCupo =
    saldoRecolector && membresiaRec?.activa && Number(membresiaRec.usado) >= Number(membresiaRec.cupo)
      ? "Se te acabó el cupo de conductores: solo puedes venderle a quien ya atendiste en este periodo. Compra otra membresía en «Mi membresía» para seguir."
      : "";

  const puedeEnviar =
    !!destinatario &&
    !conductorNoAprobado &&
    !bloqueadoPorMembresiaVigente &&
    !bloqueoSaldo &&
    !!paquete &&
    !!metodoPago &&
    (!requiereComprobante || !!comprobante);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError("");
    setSuccessMsg("");

    if (!destinatario) {
      setLocalError("Busca y selecciona un conductor.");
      return;
    }
    if (conductorNoAprobado) {
      setLocalError(
        "Este conductor está pendiente de aprobación en el Centro de Peticiones. No se pueden procesar pagos aún."
      );
      return;
    }
    if (bloqueadoPorMembresiaVigente) {
      setLocalError(
        `Ya tiene una membresía activa hasta el ${new Date(vencimientoActualStr).toLocaleDateString("es-PE")} — no se puede recargar otra hasta que esta termine.`
      );
      return;
    }
    if (bloqueoSaldo) {
      setLocalError(bloqueoSaldo);
      return;
    }
    if (!paquete) {
      setLocalError("Elige un paquete.");
      return;
    }
    if (!metodoPago) {
      setLocalError("Elige un método de pago.");
      return;
    }
    if (requiereComprobante && !comprobante) {
      setLocalError("Escanea el comprobante antes de registrar.");
      return;
    }

    const recibidoAlEnviar = metodoPago === METODO_PAGO_EFECTIVO && montoRecibido !== "" ? Number(montoRecibido) : null;
    const { error: submitError, venta: ventaCreada, destinatario: destinatarioActualizado } = await registrarRecarga({
      conductor,
      tipoItem,
      cantidadCreditos: Number(paquete.creditos) || 0,
      diasMembresia: Number(paquete.dias_membresia) || undefined,
      paqueteId: paquete.id,
      metodoPago,
      comprobante,
      usarGemas: descuentoGemas > 0,
    });

    if (!submitError) {
      setMembresiaTick((n) => n + 1);
      window.dispatchEvent(new Event("tz-cupo-cambio"));
      setSuccessMsg(`Membresía registrada para ${destinatario.nombre}.`);
      resetForm();
      if (ventaCreada) {
        onVentaRegistrada?.({
          venta: ventaCreada,
          destinatario: { ...destinatario, ...(destinatarioActualizado || {}) },
          montoRecibido: recibidoAlEnviar,
        });
      }
    }
  };

  return (
    <>
      <form className="tz-payment-modal" onSubmit={handleSubmit} style={{ maxWidth: 480, margin: "0 auto" }}>
        {!sinTitulo && (
          <h2>
            <Zap size={17} /> Recarga Rápida
          </h2>
        )}

        <label className="tz-field-label">Conductor</label>
        {destinatario && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid var(--border-soft)",
              background: "rgba(255,255,255,0.03)",
            }}
          >
            <span>
              <strong style={{ color: "var(--text)" }}>{destinatario.nombre}</strong>
              <>
                  <span style={{ color: "var(--text-dim)", marginLeft: 6 }}>{conductor.placa ? `Placa ${conductor.placa}` : ""}</span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      marginLeft: 8,
                      color: NIVEL_COLOR[conductor.nivel_servicio || NIVEL_SERVICIO_ECONOMICO] ?? "var(--text-dim)",
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: NIVEL_COLOR[conductor.nivel_servicio || NIVEL_SERVICIO_ECONOMICO] ?? "var(--text-dim)",
                      }}
                    />
                    {nivelLabel(conductor.nivel_servicio)}
                  </span>
              </>
            </span>
            {!lockedConductor && (
              <button type="button" className="tz-metodo-pago-change" onClick={() => setConductorId("")}>
                Cambiar
              </button>
            )}
          </div>
        )}
        {conductorNoAprobado && (
          <p className="tz-error" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <AlertTriangle size={14} />
            Este conductor está pendiente de aprobación en el Centro de Peticiones. No se pueden procesar
            pagos aún.
          </p>
        )}
        {!destinatario && (
          <div className="tz-global-search-wrap">
            <input
              type="text"
              className="tz-text-input"
              placeholder="Buscar por nombre, placa o DNI…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              role="combobox"
              aria-expanded={searchOpen}
              aria-autocomplete="list"
            />
            {searchOpen && resultados.length > 0 && (
              <div className="tz-global-search-dropdown">
                {resultados.map((c) => {
                      // Formato estricto pedido: "[DNI] - [Placa] - [Categoría]"
                      // — el nombre queda como subtítulo, no lo saco del todo
                      // (el Recolector también reconoce conductores por
                      // nombre), pero la línea principal es la que se pidió.
                      const categoriaNombre = categorias.find((cat) => String(cat.id) === String(c.categoria_id))?.nombre;
                      return (
                        <button
                          type="button"
                          key={c.id}
                          className="tz-global-search-item"
                          onClick={() => {
                            setConductorId(c.id);
                            setSearch("");
                            setSearchOpen(false);
                          }}
                        >
                          <span className="tz-global-search-item-name">
                            {c.dni ?? "sin DNI"} - {c.placa ? `Placa ${c.placa}` : "sin placa"} - {categoriaNombre ?? "sin categoría"}
                          </span>
                          <span className="tz-global-search-item-meta">
                            {c.nombre} · {c.estado ?? "pendiente"} ·{" "}
                            <span style={{ color: NIVEL_COLOR[c.nivel_servicio || NIVEL_SERVICIO_ECONOMICO] ?? "inherit" }}>
                              {nivelLabel(c.nivel_servicio)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
              </div>
            )}
            {searchOpen && sinResultados && (
              <div className="tz-global-search-dropdown">
                <button
                  type="button"
                  className="tz-global-search-item"
                  style={{ color: "var(--cyan)", fontWeight: 700 }}
                  onClick={() => setRegistroOpen(true)}
                >
                  <UserPlus size={14} style={{ marginRight: 6, verticalAlign: "-2px" }} />
                  Crear nuevo conductor "{search.trim()}"
                </button>
              </div>
            )}
          </div>
        )}

        {avisoCupo && (
          <p className="tz-camera-note" style={{ marginTop: 8, color: "var(--yellow)" }}>
            ⚠️ {avisoCupo}
          </p>
        )}
        {bloqueoSaldo && (
          <p className="tz-error" style={{ marginTop: 8 }}>
            ⚠️ {bloqueoSaldo}
          </p>
        )}

        {bloqueadoPorMembresiaVigente && (
          <p className="tz-error" style={{ marginTop: 8 }}>
            ⚠️ {destinatario.nombre} ya tiene una membresía activa hasta el{" "}
            {new Date(vencimientoActualStr).toLocaleDateString("es-PE")} — no se le puede vender otra hasta
            que esta termine.
          </p>
        )}

        {/* Paso 1: la membresía (mismas tarjetas que "Mi membresía",
            TarjetasPlanes.jsx). Recién al elegir una se despliega el resto. */}
        <label className="tz-field-label" style={{ marginTop: 12 }}>
          1. Elige la membresía
        </label>
        {!bloqueadoPorMembresiaVigente && (
          <TarjetasPlanes
            items={itemsDeMembresias(paquetesBase, (p) => (p.dias_membresia ? `${p.dias_membresia} días` : ""))}
            seleccionado={paqueteId}
            onElegir={(id) => setPaqueteId(String(id))}
            vacio={<p className="tz-stock-editor-sub">Ninguna por ahora.</p>}
          />
        )}
        {glowPaquetesActivo && (
          <p className="tz-camera-note" style={{ margin: "4px 0 0", color: "var(--pink)" }}>
            ✨ El Admin actualizó el catálogo — revisa las opciones.
          </p>
        )}
        {usandoDemo && (
          <p className="tz-camera-note" style={{ margin: "4px 0 0" }}>
            Sin paquetes configurados todavía — mostrando opciones de prueba. Configúralos en "Configurar
            Membresías" (Admin).
          </p>
        )}

        {paquete && (
          <div className="tz-paso" key={paqueteId}>
          {/* ---- Panel de resumen: aparece apenas hay un paquete elegido ---- */}
          {paquete && (
            <div className="tz-scan-result" style={{ marginTop: 10 }}>
              <p className="tz-scan-result-title">Resumen</p>
              <div className="tz-scan-result-row">
                <span>Paquete:</span>
                <strong>{paquete.nombre}</strong>
              </div>
              <div className="tz-scan-result-row">
                <span>Precio:</span>
                <strong>{formatSoles(paquete.precio)}</strong>
              </div>
              {descuentoGemas > 0 && (
                <div className="tz-scan-result-row">
                  <span>Gemas ({canje.n}):</span>
                  <strong style={{ color: "#39ffb0" }}>−{formatSoles(descuentoGemas)}</strong>
                </div>
              )}
              {descuentoGemas > 0 && (
                <div className="tz-scan-result-row">
                  <span>Cobras:</span>
                  <strong>{formatSoles(montoNum)}</strong>
                </div>
              )}
              <div className="tz-scan-result-row">
                <span>Otorga:</span>
                <strong>
                  {`${paquete.dias_membresia} días`}
                </strong>
              </div>
            </div>
          )}

          {paquete && (
            <CanjeGemas
              color="verde"
              quien="sus"
              canje={canje}
              precio={paquete.precio}
              activo={usarGemas}
              onCambiar={setUsarGemas}
            />
          )}

          <div className="tz-metodo-pago">
            <div className="tz-metodo-pago-head">
              <label className="tz-field-label">2. Método de pago</label>
            </div>
            <div className="tz-gasto-tipo-buttons">
              {/* Restricción de Recolector: "Fiado" queda afuera de ESTE
                 formulario (el de cobro directo del Recolector) — sigue
                 existiendo como método en `METODOS_PAGO` porque otras
                 pantallas SÍ lo necesitan (PagoFiadoModal.jsx para saldar
                 una deuda ya existente, CierreCajaModal.jsx para el
                 resumen histórico) — filtrar acá nomás no rompe nada de
                 eso. */}
              {METODOS_PAGO.filter((m) => m.key !== METODO_PAGO_FIADO).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  className={`tz-gasto-tipo-btn tz-metodo-btn tz-metodo-btn-${m.key} ${
                    metodoPago === m.key ? "tz-gasto-tipo-active" : ""
                  }`}
                  onClick={() => elegirMetodo(m.key)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {metodoPago && (
            <div className="tz-paso" key={metodoPago}>
          {/* ---- Efectivo: Calculadora de Vuelto ---- */}
            {metodoPago === METODO_PAGO_EFECTIVO && (
              <div className="tz-add-entry" style={{ marginTop: 4 }}>
                <label className="tz-field-label">Monto recibido (S/)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  className="tz-amount-input"
                  placeholder="0.00"
                  value={montoRecibido}
                  onChange={(e) => setMontoRecibido(e.target.value)}
                />
                <div className="tz-vuelto-quick-buttons">
                  {MONTOS_RAPIDOS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="tz-vuelto-quick-btn"
                      onClick={() => setMontoRecibido(String(m))}
                    >
                      S/ {m}
                    </button>
                  ))}
                </div>
                {vuelto != null &&
                  (vuelto < 0 ? (
                    <p className="tz-error">Falta {formatSoles(Math.abs(vuelto))}.</p>
                  ) : (
                    <p className="tz-vuelto-display">
                      VUELTO: <strong>{formatSoles(vuelto)}</strong>
                    </p>
                  ))}
              </div>
            )}
  
            {/* ---- Yape/Plin/Otros: comprobante escaneado obligatorio ---- */}
            {requiereComprobante && (
              <div className="tz-add-entry" style={{ marginTop: 4 }}>
                {comprobante ? (
                  <div className="tz-scan-result">
                    <p className="tz-scan-result-title">Comprobante listo</p>
                    <div className="tz-scan-result-row">
                      <span>ID operación:</span>
                      <strong>{comprobante.opId || "s/d"}</strong>
                    </div>
                    <div className="tz-scan-result-row">
                      <span>Fecha / Hora:</span>
                      <strong>
                        {comprobante.fecha} {comprobante.hora}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="tz-camera-cancel tz-image-manager-btn"
                      style={{ marginTop: 8 }}
                      onClick={() => setScannerOpen(true)}
                    >
                      <RotateCcw size={14} /> Volver a escanear
                    </button>
                  </div>
                ) : (
                  <div className="tz-pagoc-comprobante">
                    <button type="button" className="tz-scan-btn tz-pagoc-adjuntar" onClick={() => setScannerOpen(true)}>
                      <Camera size={16} /> Adjuntar comprobante
                    </button>
                    {/* Imagen copiada: va directo al lector del comprobante. */}
                    <BotonPegarComprobante
                      onArchivo={(f) => {
                        setArchivoPegado(f);
                        setScannerOpen(true);
                      }}
                    />
                  </div>
                )}
              </div>
            )}
  
            </div>
          )}
          </div>
        )}

        {(localError || error) && <p className="tz-error">{localError || error}</p>}
        {successMsg && <p className="tz-success">{successMsg}</p>}

        {paquete && metodoPago && (
        <button
          type="submit"
          className="tz-scan-btn tz-payment-save tz-paso"
          disabled={saving || !puedeEnviar}
          style={{ marginTop: 14 }}
        >
          {saving ? <Loader2 size={16} className="tz-spin" /> : <Zap size={16} />}
          {saving ? "Registrando…" : "Registrar Recarga"}
        </button>
        )}

        {/* ---- Fiado: atajo visible para dar de alta un conductor nuevo ---- */}
        {metodoPago === METODO_PAGO_FIADO && !conductor && (
          <button
            type="button"
            className="tz-camera-cancel"
            style={{ marginTop: 10 }}
            onClick={() => setRegistroOpen(true)}
          >
            <UserPlus size={15} style={{ marginRight: 6, verticalAlign: "-2px" }} />
            + Nuevo Conductor
          </button>
        )}
      </form>

      {registroOpen && (
        <RegistroConductorModal
          categorias={categorias}
          subgrupos={subgrupos}
          crearConductorConUsuario={crearConductorConUsuario}
          requiereLogin
          aprobado={false}
          initialNombre={search.trim()}
          onClose={() => setRegistroOpen(false)}
          onCreated={(nombre, nuevoConductor) => {
            if (nuevoConductor?.id) setConductorId(nuevoConductor.id);
            setSearch("");
            setSearchOpen(false);
            setSuccessMsg(`${nombre} fue registrado y ya está seleccionado.`);
          }}
        />
      )}

      {scannerOpen && (
        <ComprobanteScannerModal
          precioEsperado={paquete ? montoNum : undefined}
          archivoInicial={archivoPegado}
          onConfirm={(data) => {
            setComprobante(data);
            setScannerOpen(false);
            setArchivoPegado(null);
          }}
          onClose={() => {
            setScannerOpen(false);
            setArchivoPegado(null);
          }}
        />
      )}
    </>
  );
}
