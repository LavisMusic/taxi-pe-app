import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, BarChart3, Wallet, Car, Package, Timer, Target, CheckCircle2, Clock, Flame, Loader2, Lock, Sparkles,
  CalendarRange, LayoutDashboard, TrendingUp, Star, Gem, Download, Receipt, Users, Crown, MessageSquare, ShieldAlert, CalendarDays, Ban,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import Styles from "../components/Styles";
import logo from "../assets/logo.webp";
import {
  PERIODOS, MESES, MS_DIA, rango, CalendarioRango, Kpi, GraficoVentas, ListaTop, Tarjeta, Mini, soles, entero, num, diaLima, ESTILO_KIT,
} from "../components/DashboardKit";
import { HorasPico, TarjetaDesglose, DIAS_SEMANA, PALETA, ESTILO_PIEZAS } from "../components/DashboardPiezas";
import GemasRecolectadas from "../components/GemasRecolectadas";
import { formatMinutos, useEstadisticasConductor } from "../hooks/useTurnoConductor";
import { downloadXLSX } from "../lib/xlsxExport";
import { sugerirMembresia } from "../lib/mejoraMembresia";
import PreguntaDonPeje from "../components/PreguntaDonPeje";
import GuiaDonPeje, { EVENTO_CHAT_DONPEJE, EVENTO_MEJORAR_DONPEJE } from "../components/mascota/GuiaDonPeje";

/* Fase 11 — dashboard personal: /conductor/dashboard y /recolector/dashboard.
   Mismo aspecto que el de los negocios (Caja). Lo que se ve depende de la
   membresía (paquetes.dashboard / paquetes_recolectores.dashboard): Resumen
   siempre; Ganancias, Calificaciones, Gemas y Exportar si la membresía los
   da. Sin dashboard: el conductor ve gratis sus estadísticas de siempre (hoy,
   semana, mes) y lo demás con candado y "Mejorar membresía". */

const METODOS = { EFECTIVO: "Efectivo", YAPE: "Yape", PLIN: "Plin", OTROS: "Otros", TRANSFERENCIA: "Transferencia" };
const COLOR_METODO = { EFECTIVO: "#39ffb0", YAPE: "#b621ff", PLIN: "#2be8ff", OTROS: "#d7ff3b" };
const TIPOS = { membresia: "Membresías", creditos: "Créditos", recarga: "Recargas" };
const PESTANAS = {
  conductor: [
    { id: "resumen", label: "Resumen", icono: LayoutDashboard },
    { id: "ganancias", label: "Ganancias", icono: TrendingUp },
    { id: "calificaciones", label: "Calificaciones", icono: Star },
    { id: "gemas", label: "Gemas", icono: Gem },
  ],
  recolector: [
    { id: "resumen", label: "Resumen", icono: LayoutDashboard },
    { id: "gemas", label: "Gemas", icono: Gem },
  ],
};
const MEDIDORES = [
  { key: "viajes", label: "Viajes", icono: Car, f: (v) => entero(v) },
  { key: "ganado_viajes", label: "Ganado en viajes", icono: Car, f: (v) => soles(v) },
  { key: "entregas", label: "Repartos", icono: Package, f: (v) => entero(v) },
  { key: "ganado_envios", label: "Ganado en envíos", icono: Package, f: (v) => soles(v) },
  { key: "minutos_taxi", label: "Tiempo como taxi", icono: Clock, f: (v) => formatMinutos(v) },
  { key: "minutos_delivery", label: "Tiempo en delivery", icono: Clock, f: (v) => formatMinutos(v) },
];

// Días vacíos en cero (para el gráfico).
function rellenar(serie, desde, hasta, valor) {
  const mapa = new Map((serie || []).map((x) => [x.dia, valor(x)]));
  const out = [];
  const fin = Math.min(new Date(hasta).getTime(), Date.now());
  for (let t = new Date(desde).getTime(); t < fin; t += MS_DIA) {
    const dia = diaLima(t + 1);
    out.push({ dia, total: mapa.get(dia) || 0 });
  }
  return out;
}

const TITULO_REQ = {
  dashboard: "Tu membresía no incluye el dashboard",
  ganancias: "Tu membresía no incluye Ganancias",
  calificaciones: "Tu membresía no incluye Calificaciones",
  gemas: "Tu membresía no incluye Gemas",
  exportar: "Tu membresía no incluye Exportar",
  donpeje: "Tu membresía no incluye preguntas a Don Peje",
};

// Membresías del rol (con su dashboard) y la que tiene hoy.
function useMembresias(rol) {
  const [lista, setLista] = useState(null);
  const [actualId, setActualId] = useState(null);
  useEffect(() => {
    let vigente = true;
    const tabla = rol === "recolector" ? "paquetes_recolectores" : "paquetes";
    const cols = "id, nombre, precio, dias_membresia, tipo_item, activo, orden";
    supabase
      .from(tabla)
      .select(`${cols}, dashboard, donpeje_tokens`)
      .then((r) => (r.error ? supabase.from(tabla).select(`${cols}, dashboard`) : r))
      .then(({ data, error }) => (error ? supabase.from(tabla).select(cols) : { data }))
      .then(({ data }) => vigente && setLista(data || []));
    supabase.rpc("taxi_mi_dashboard", { p_rol: rol }).then(({ data }) => vigente && setActualId(data?.paquete_id || null));
    return () => {
      vigente = false;
    };
  }, [rol]);
  return { lista, actualId };
}

function Bloqueado({ titulo, texto, onMejorar, sugerido = null, cargando = false }) {
  return (
    <div className="tz-dn-bloqueado">
      <div className="tz-dn-borroso" aria-hidden="true">
        <div className="tz-dc-kpis">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="tz-dc-kpi">
              <span className="tz-dc-kpi-titulo">— — —</span>
              <strong className="tz-dc-kpi-valor">S/ 0,000.00</strong>
            </div>
          ))}
        </div>
        <div className="tz-dc-tarjeta" style={{ height: 220 }} />
      </div>
      <div className="tz-dn-candado">
        <span className="tz-dn-candado-icono"><Lock size={26} /></span>
        <h2>{titulo}</h2>
        {texto && <p>{texto}</p>}
        {cargando ? (
          <Loader2 size={18} className="tz-spin" />
        ) : sugerido ? (
          <>
            <p className="tz-dn-recomendado">
              Te recomendamos <b>{sugerido.nombre}</b> · {soles(sugerido.precio)}
              <small>Si tu membresía sigue vigente, lo que no usaste se descuenta del precio.</small>
            </p>
            <button type="button" className="tz-dn-mejorar" onClick={onMejorar}>
              <Sparkles size={15} /> Mejorar membresía
            </button>
          </>
        ) : (
          <p className="tz-dn-recomendado">Por ahora ninguna membresía lo incluye. Escríbenos a soporte si lo necesitas.</p>
        )}
      </div>
    </div>
  );
}

// Estadísticas gratis (las de siempre): hoy, semana y mes.
function EstadisticasGratis({ conductorId }) {
  const { estadisticas } = useEstadisticasConductor(conductorId);
  if (!estadisticas) {
    return (
      <div className="tz-dn-cargando">
        <Loader2 size={22} className="tz-spin" />
      </div>
    );
  }
  return (
    <div className="tz-dc-tarjeta tz-md-gratis">
      <h3>
        <BarChart3 size={15} /> Mis estadísticas
      </h3>
      <div className="tz-md-gratis-grid">
        {MEDIDORES.map((m, i) => {
          const I = m.icono;
          return (
            <div key={m.key} className="tz-md-gratis-card" style={{ animationDelay: `${i * 60}ms` }}>
              <span>
                <I size={13} /> {m.label}
              </span>
              <div>
                {[
                  ["Hoy", "hoy"],
                  ["Semana", "semana"],
                  ["Mes", "mes"],
                ].map(([etq, p]) => (
                  <p key={p}>
                    <small>{etq}</small>
                    <b>{m.f(estadisticas?.[p]?.[m.key])}</b>
                  </p>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function MiDashboardPage({ rol = "conductor" }) {
  const navigate = useNavigate();
  const volver = () => navigate(`/${rol}`);
  // "Mejorar membresía": la más barata que da eso; vuelve y abre la mejora.
  const { lista: membresias, actualId } = useMembresias(rol);
  const sugerido = (req) => (membresias ? sugerirMembresia(membresias, actualId, req) : null);
  const mejorar = (req = "dashboard") => {
    const s = sugerido(req);
    if (!s) return;
    navigate(`/${rol}`, { state: { mejorar: true, paqueteId: s.id, motivo: TITULO_REQ[req] || "" } });
  };
  // "Mejorar membresía" desde el chat de Don Peje.
  useEffect(() => {
    const f = () => mejorar("donpeje");
    window.addEventListener(EVENTO_MEJORAR_DONPEJE, f);
    return () => window.removeEventListener(EVENTO_MEJORAR_DONPEJE, f);
  });
  const [periodo, setPeriodo] = useState("mes");
  const [rangoDesde, setRangoDesde] = useState(null);
  const [rangoHasta, setRangoHasta] = useState(null);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [sinPlan, setSinPlan] = useState(false);
  const [pestana, setPestana] = useState("resumen");
  const [conductorId, setConductorId] = useState(null);
  const [exportando, setExportando] = useState(false);
  const { desde, hasta } = useMemo(() => rango(periodo, rangoDesde, rangoHasta), [periodo, rangoDesde, rangoHasta]);

  // Estadísticas gratis del conductor: taxi_estadisticas_conductor ya usa
  // su sesión; el hook solo necesita saber que hay un conductor.
  useEffect(() => {
    if (rol === "conductor") setConductorId("yo");
  }, [rol]);

  const leer = useCallback(async () => {
    if (periodo === "rango" && !(rangoDesde && rangoHasta)) return;
    setCargando(true);
    const { data, error: err } = await supabase.rpc(rol === "recolector" ? "taxi_dashboard_recolector" : "taxi_dashboard_conductor", {
      p_desde: desde.toISOString(),
      p_hasta: hasta.toISOString(),
    });
    setCargando(false);
    if (err) {
      if (/no incluye el dashboard/i.test(err.message || "")) {
        setSinPlan(true);
        return;
      }
      setError(/schema cache|taxi_dashboard_/.test(err.message || "") ? "Falta correr la migración 20261219100000." : err.message || "No se pudo leer.");
      return;
    }
    setSinPlan(false);
    setError("");
    setDatos(data);
  }, [rol, desde, hasta, periodo, rangoDesde, rangoHasta]);

  useEffect(() => {
    leer();
    const t = setInterval(leer, 120000);
    return () => clearInterval(t);
  }, [leer]);

  const d = datos || {};
  const plan = d.plan || {};
  const modulos = new Set(plan.modulos || []);
  const desdeMin = d.desde_min ? diaLima(new Date(d.desde_min).getTime()) : null;
  const pestanas = PESTANAS[rol] || PESTANAS.conductor;
  const idx = Math.max(0, pestanas.findIndex((x) => x.id === pestana));

  const exportar = async () => {
    if (!modulos.has("exportar")) return mejorar("exportar");
    setExportando(true);
    try {
      const { data, error: err } = await supabase.rpc("taxi_dashboard_detalle", {
        p_rol: rol,
        p_desde: desde.toISOString(),
        p_hasta: hasta.toISOString(),
      });
      if (err) throw new Error(err.message);
      const ini = diaLima(new Date(data.desde).getTime());
      const fin = diaLima(new Date(data.hasta).getTime());
      const lineas = data.lineas || [];
      const hojas =
        rol === "recolector"
          ? [
              { nombre: "Resumen", filas: [["Periodo", `${ini} al ${fin}`], ["Cobrado (S/)", Number(d.total || 0)], ["Ventas", Number(d.ventas || 0)], ["Conductores atendidos", Number(d.conductores || 0)]] },
              {
                nombre: "Ventas",
                filas: [
                  ["Fecha", "Código", "Conductor", "Tipo", "Detalle", "Monto (S/)", "Método", "Gemas", "Anulada"],
                  ...lineas.map((x) => [x.fecha, x.codigo, x.conductor, TIPOS[x.tipo] || x.tipo, x.detalle, Number(x.monto), METODOS[x.metodo] || x.metodo, Number(x.gemas), x.anulada ? "Sí" : ""]),
                ],
              },
            ]
          : [
              {
                nombre: "Resumen",
                filas: [
                  ["Periodo", `${ini} al ${fin}`],
                  ["Ganado (S/)", Number(d.ganado || 0)],
                  ["Viajes", Number(d.viajes || 0)],
                  ["Repartos", Number(d.repartos || 0)],
                  ["Minutos como taxi", Number(d.min_taxi || 0)],
                  ["Minutos en delivery", Number(d.min_delivery || 0)],
                ],
              },
              {
                nombre: "Viajes y repartos",
                filas: [["Fecha", "Tipo", "Detalle", "Monto (S/)", "Gemas"], ...lineas.map((x) => [x.fecha, x.tipo, x.detalle, Number(x.monto), Number(x.gemas)])],
              },
            ];
      downloadXLSX(`mi-dashboard-${ini}-al-${fin}.xlsx`, hojas);
    } catch (e) {
      setError(e.message || "No se pudo exportar.");
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="tz-root tz-dashboard-pagina">
      <Styles />
      <style>{ESTILO_PIEZAS + ESTILO_KIT + ESTILO}</style>
      <header className="tz-dashboard-cabecera">
        <button type="button" className="tz-dashboard-volver" onClick={volver}>
          <ArrowLeft size={16} /> Volver
        </button>
        <img src={logo} alt="Taxi PE" className="tz-dashboard-logo" />
        <h1 className="tz-dashboard-titulo">
          <BarChart3 size={20} /> Mi dashboard
        </h1>
      </header>
      <main className="tz-dashboard-contenido">
        {sinPlan ? (
          <>
            {rol === "conductor" && conductorId && <EstadisticasGratis conductorId={conductorId} />}
            <Bloqueado
              titulo="Tu membresía no incluye el dashboard"
              texto={
                rol === "conductor"
                  ? "Mira cuánto ganas por hora, tus mejores días y horas, tus calificaciones y tus gemas, con una membresía que lo incluya."
                  : "Mira cuánto cobras, a qué horas vendes más y qué conductores te compran, con una membresía que lo incluya."
              }
              onMejorar={() => mejorar("dashboard")}
              sugerido={sugerido("dashboard")}
              cargando={membresias == null}
            />
          </>
        ) : (
          <section className="tz-dc tz-dn">
            <div className="tz-dc-cabecera">
              <h2 className="tz-cuentas-verificadas-titulo">
                <BarChart3 size={17} /> {plan.paquete || (rol === "conductor" ? "Conductor" : "Recolector")}
              </h2>
              <div className="tz-dc-periodos" role="tablist">
                {PERIODOS.map((p) => (
                  <button
                    key={p.id} type="button" role="tab" aria-selected={periodo === p.id}
                    className={`tz-dc-periodo ${periodo === p.id ? "is-activo" : ""}`}
                    onClick={() => setPeriodo(p.id)}
                  >
                    {p.id === "rango" && <CalendarRange size={13} style={{ marginRight: 4, verticalAlign: -2 }} />}
                    {p.label}
                  </button>
                ))}
                {cargando && <Loader2 size={15} className="tz-spin tz-dc-cargando" />}
                <button
                  type="button"
                  className={`tz-dn-excel${modulos.has("exportar") ? "" : " is-bloqueado"}`}
                  onClick={exportar}
                  disabled={exportando}
                  title={modulos.has("exportar") ? "Descargar Excel del periodo" : "Tu membresía no incluye Exportar"}
                >
                  {exportando ? <Loader2 size={14} className="tz-spin" /> : modulos.has("exportar") ? <Download size={14} /> : <Lock size={13} />}
                  Excel
                </button>
              </div>
            </div>
            {/* Don Peje (IA, 20261227100000): tokens del mes de su membresía; abre su chat. */}
            <PreguntaDonPeje
              leer={() =>
                supabase.rpc("donpeje_ia_mi_uso").then(({ data, error: e }) => ({ data: data ? { ...data, periodo: "mes" } : data, error: e }))
              }
              onPreguntar={(texto) => window.dispatchEvent(new CustomEvent(EVENTO_CHAT_DONPEJE, { detail: { texto } }))}
              planTexto="membresía"
              sugerido={sugerido("donpeje")}
              onMejorar={() => mejorar("donpeje")}
              precio={(n) => soles(n)}
              ejemplos={
                rol === "recolector"
                  ? ["¿Cuánto cobré esta semana?", "¿Qué conductor me compra más?", "¿A qué hora vendo más?"]
                  : ["¿Cuánto gané esta semana?", "¿A qué hora me conviene salir?", "¿Cuánto gano por hora?"]
              }
            />
            <div className={`tz-dn-despliega${periodo === "rango" ? " is-abierta" : ""}`}>
              <div>
                <CalendarioRango
                  desde={rangoDesde}
                  hasta={rangoHasta}
                  min={desdeMin}
                  onCambiar={(a, b) => {
                    setRangoDesde(a);
                    setRangoHasta(b);
                  }}
                />
                <p className="tz-dn-nota">
                  {rangoDesde && rangoHasta
                    ? `Del ${Number(rangoDesde.slice(8))} ${MESES[Number(rangoDesde.slice(5, 7)) - 1]} al ${Number(rangoHasta.slice(8))} ${MESES[Number(rangoHasta.slice(5, 7)) - 1]}`
                    : rangoDesde
                      ? "Ahora toca el último día."
                      : "Toca el primer día y luego el último."}
                  {desdeMin ? ` · Tu membresía muestra desde el ${Number(desdeMin.slice(8))} ${MESES[Number(desdeMin.slice(5, 7)) - 1]}.` : ""}
                </p>
              </div>
            </div>
            {error && <p className="tz-dc-error">{error}</p>}

            {pestanas.length > 1 && (
              <div className="tz-dn-tabs-wrap">
                <div className="tz-dn-tabs" role="tablist" style={{ "--dn-n": pestanas.length, "--dn-i": idx }}>
                  <span className="tz-dn-tabs-luz" aria-hidden="true" />
                  {pestanas.map((t) => {
                    const I = t.icono;
                    return (
                      <button
                        key={t.id} type="button" role="tab" aria-selected={pestana === t.id}
                        className={`tz-dn-tab${pestana === t.id ? " is-activa" : ""}`}
                        onClick={() => setPestana(t.id)}
                      >
                        <I size={14} />
                        <span>{t.label}</span>
                        {t.id !== "resumen" && !modulos.has(t.id) && <Lock size={11} className="tz-dn-tab-candado" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!datos ? (
              <div className="tz-dn-cargando">
                <Loader2 size={22} className="tz-spin" />
              </div>
            ) : (
              <div className="tz-dn-panel" key={pestana}>
                {pestana !== "resumen" && !modulos.has(pestana) ? (
                  <Bloqueado
                    titulo={`Tu membresía no incluye ${pestanas[idx]?.label}`}
                    onMejorar={() => mejorar(pestana)}
                    sugerido={sugerido(pestana)}
                    cargando={membresias == null}
                  />
                ) : rol === "recolector" ? (
                  pestana === "gemas" ? <GemasRecolector d={d} /> : <ResumenRecolector d={d} />
                ) : pestana === "ganancias" ? (
                  <Ganancias d={d} />
                ) : pestana === "calificaciones" ? (
                  <Calificaciones d={d} />
                ) : pestana === "gemas" ? (
                  <GemasConductor d={d} />
                ) : (
                  <ResumenConductor d={d} />
                )}
              </div>
            )}
          </section>
        )}
      </main>
      <GuiaDonPeje rol={rol} nombre="" sinGuia />
    </div>
  );
}

/* ------------------------------------------------------------- Conductor */
function ResumenConductor({ d }) {
  const min = Number(d.min_taxi || 0) + Number(d.min_delivery || 0);
  const porHora = min > 0 ? Number(d.ganado || 0) / (min / 60) : 0;
  const porHoraAnt = Number(d.min_ant || 0) > 0 ? Number(d.ganado_ant || 0) / (Number(d.min_ant) / 60) : 0;
  const serie = rellenar(d.serie, d.desde, d.hasta, (x) => Number(x.viajes || 0) + Number(x.repartos || 0));
  const meta = d.meta || {};
  return (
    <>
      <div className="tz-dc-kpis">
        <Kpi i={0} icono={Wallet} titulo="Ganado" valor={d.ganado} anterior={d.ganado_ant} tono="cyan" nota="viajes + repartos" />
        <Kpi i={1} icono={Car} titulo="Viajes" valor={d.viajes} formato={entero} anterior={d.viajes_ant} tono="green" nota="finalizados" />
        <Kpi i={2} icono={Package} titulo="Repartos" valor={d.repartos} formato={entero} anterior={d.repartos_ant} tono="pink" nota="entregados" />
        <Kpi i={3} icono={Timer} titulo="Por hora conectado" valor={porHora} anterior={porHoraAnt} tono="yellow" nota={`${formatMinutos(min)} conectado`} />
      </div>
      <div className="tz-dc-fila">
        <div className="tz-dc-tarjeta tz-dc-ancha">
          <h3>Ganancia por día</h3>
          {serie.length ? <GraficoVentas serie={serie} /> : <p className="tz-dc-vacio">Sin días en el periodo.</p>}
        </div>
        <Tarjeta icono={Target} titulo="Tu meta del día">
          <Mini
            items={[
              [Target, "Meta diaria", Number(meta.diaria) > 0 ? soles(meta.diaria, 0) : "Sin meta", "cyan"],
              [CheckCircle2, "Días que la cumpliste", Number(meta.diaria) > 0 ? `${entero(meta.dias_cumplidos)} de ${entero(meta.dias_activos)}` : "—", "green"],
              [Car, "Conectado como taxi", formatMinutos(d.min_taxi)],
              [Package, "Conectado en delivery", formatMinutos(d.min_delivery)],
            ]}
          />
          {!(Number(meta.diaria) > 0) && <p className="tz-dn-nota">Ponte una meta en "Meta del día" para ver cuántos días la cumples.</p>}
        </Tarjeta>
      </div>
      <div className="tz-dc-fila is-unica">
        <Tarjeta icono={Flame} titulo="Tus horas pico">
          <HorasPico datos={d.horas_pico} unidad="servicios" vacio="Sin viajes en el periodo." />
        </Tarjeta>
      </div>
    </>
  );
}

function Ganancias({ d }) {
  const g = d.ganancias || {};
  const viajes = Number(d.viajes || 0);
  const repartos = Number(d.repartos || 0);
  const m = g.membresia || {};
  const ganado = Number(d.ganado || 0);
  const costo = Number(m.costo_periodo || 0);
  const rinde = costo > 0 ? ganado / costo : 0;
  const porDow = DIAS_SEMANA.map((x) => {
    const f = (g.por_dow || []).find((y) => Number(y.dow) === x.dow);
    return { nombre: x.label, monto: Number(f?.monto || 0), n: Number(f?.n || 0) };
  }).sort((a, b) => b.monto - a.monto);
  return (
    <>
      <div className="tz-dc-fila is-unica">
        <TarjetaDesglose
          i={0}
          icono={Wallet}
          titulo="Taxi y delivery"
          partes={[
            { key: "taxi", label: "Viajes en taxi", color: "#2be8ff", monto: Number(g.viajes_monto || 0), ant: Number(g.viajes_monto_ant || 0), cantidad: viajes, detalle: "viajes" },
            { key: "del", label: "Repartos", color: "#ff2f9e", monto: Number(g.repartos_monto || 0), ant: Number(g.repartos_monto_ant || 0), cantidad: repartos, detalle: "repartos" },
          ]}
        />
      </div>
      <div className="tz-dc-fila">
        <Tarjeta icono={Sparkles} titulo="Tu membresía te rinde" ancha>
          <Mini
            items={[
              [Receipt, "Costo de tu membresía en el periodo", soles(costo), "pink"],
              [Wallet, "Ganaste", soles(ganado), "green"],
              [TrendingUp, "Te rindió", costo > 0 ? `${num(rinde, 1)} veces` : "—", "yellow"],
              [CalendarDays, "Pagaste en membresías en el periodo", soles(m.pagado_periodo)],
            ]}
          />
          <p className="tz-dn-nota">
            {costo > 0
              ? `Tu membresía cuesta ${soles(m.por_dia)} por día (${soles(m.precio, 0)} por ${entero(m.dias)} días).`
              : "Aún no tienes una membresía comprada."}
          </p>
        </Tarjeta>
        <Tarjeta icono={Receipt} titulo="Promedios">
          <Mini
            items={[
              [Car, "Por viaje", soles(viajes ? Number(g.viajes_monto || 0) / viajes : 0), "cyan"],
              [Package, "Por reparto", soles(repartos ? Number(g.repartos_monto || 0) / repartos : 0), "pink"],
            ]}
          />
        </Tarjeta>
      </div>
      <div className="tz-dc-fila">
        <Tarjeta icono={CalendarDays} titulo="Tus mejores días" ancha>
          <ListaTop items={porDow.filter((x) => x.monto > 0)} valor={(t) => t.monto} monto={(t) => soles(t.monto)} sub={(t) => `${entero(t.n)} servicios`} vacio="Sin servicios en el periodo." />
        </Tarjeta>
        <Tarjeta icono={Clock} titulo="Tus mejores horas">
          <ListaTop
            items={(g.por_hora || []).map((x) => ({ ...x, nombre: `${String(x.hora).padStart(2, "0")}:00 – ${String((Number(x.hora) + 1) % 24).padStart(2, "0")}:00` }))}
            valor={(t) => t.monto}
            monto={(t) => soles(t.monto)}
            sub={(t) => `${entero(t.n)} servicios`}
            vacio="Sin servicios en el periodo."
          />
        </Tarjeta>
      </div>
    </>
  );
}

function Estrellas({ n }) {
  return (
    <span className="tz-md-estrellas" aria-label={`${n} estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={13} className={i <= n ? "is-llena" : ""} />
      ))}
    </span>
  );
}

function Calificaciones({ d }) {
  const c = d.calificaciones || {};
  const rep = c.reputacion || {};
  const rp = c.reportes || {};
  const dist = c.distribucion || {};
  const fmt = (x) => (Number(x) > 0 ? `${num(x, 2)} ★` : "—");
  return (
    <>
      <div className="tz-dc-kpis">
        <Kpi i={0} icono={Star} titulo="Promedio del periodo" valor={c.promedio || 0} formato={fmt} anterior={c.promedio_ant != null ? Number(c.promedio_ant) : undefined} tono="yellow" nota={`${entero(c.n)} calificaciones`} />
        <Kpi i={1} icono={Crown} titulo="Tu reputación" valor={rep.promedio || 0} formato={fmt} tono="cyan" nota={`${entero(rep.total)} en total · ${rep.etiqueta || "nuevo"}`} />
        <Kpi i={2} icono={ShieldAlert} titulo="Reportes" valor={rp.n} formato={entero} invertido tono="pink" nota={`${entero(rp.con_accion)} con sanción`} />
        <Kpi i={3} icono={MessageSquare} titulo="Comentarios" valor={(c.comentarios || []).length} formato={entero} tono="green" nota="en el periodo" />
      </div>
      <div className="tz-dc-fila">
        <Tarjeta icono={Star} titulo="Cuántas estrellas te dan">
          <ListaTop
            corona={false}
            items={[5, 4, 3, 2, 1].map((n) => ({ nombre: "★".repeat(n), n: Number(dist[n] || 0) }))}
            valor={(t) => t.n}
            monto={(t) => entero(t.n)}
            vacio="Sin calificaciones."
          />
        </Tarjeta>
        <Tarjeta icono={MessageSquare} titulo="Lo que dicen de ti" ancha>
          {(c.comentarios || []).length === 0 ? (
            <p className="tz-dc-vacio">Sin comentarios en el periodo.</p>
          ) : (
            <ul className="tz-md-comentarios">
              {c.comentarios.map((x, i) => (
                <li key={`${x.fecha}-${i}`} style={{ animationDelay: `${i * 60}ms` }}>
                  <Estrellas n={Number(x.estrellas)} />
                  <p>{x.comentario}</p>
                  <small>
                    {new Date(x.fecha).toLocaleDateString("es-PE", { day: "numeric", month: "short" })} · {x.servicio === "entrega" ? "reparto" : "viaje"}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </>
  );
}

function useMisGemas(rol) {
  const [g, setG] = useState(null);
  const [monto, setMonto] = useState(null);
  useEffect(() => {
    let vigente = true;
    Promise.all([
      supabase.rpc(rol === "recolector" ? "taxi_mis_gemas_recolector" : "taxi_mis_gemas_conductor"),
      supabase.rpc("taxi_gemas_meta", { p_rol: rol }),
    ]).then(([a, b]) => {
      if (!vigente) return;
      if (!a.error) setG(a.data);
      const t = !b.error && b.data ? (b.data.tramos || []).find((x) => Number(x.gemas) === Number(b.data.meta)) : null;
      setMonto(t ? Number(t.monto) : null);
    });
    return () => {
      vigente = false;
    };
  }, [rol]);
  return { g, monto };
}

function GemasConductor({ d }) {
  const gm = d.gemas || {};
  const cj = gm.canjes || {};
  const { g, monto } = useMisGemas("conductor");
  return (
    <>
      {g && (
        <GemasRecolectadas color="verde" recolectadas={g.recolectadas} apartadas={g.apartadas} tope={g.tope} valor={Number(g.valor) || 0.1} activo={g.activo} montoMeta={monto} />
      )}
      <div className="tz-dc-kpis">
        <Kpi i={0} icono={Gem} titulo="Gemas cobradas" valor={gm.cobradas} formato={entero} anterior={gm.cobradas_ant} tono="green" nota="en el periodo" />
        <Kpi i={1} icono={Sparkles} titulo="Canjes" valor={cj.n} formato={entero} tono="cyan" nota={`${entero(cj.gemas)} gemas canjeadas`} />
        <Kpi i={2} icono={Wallet} titulo="Ahorraste en el periodo" valor={cj.monto} tono="yellow" nota="en tus membresías" />
        <Kpi i={3} icono={Crown} titulo="Ahorro total" valor={gm.ahorro_total} tono="pink" nota="desde que usas gemas" />
      </div>
      <div className="tz-dc-fila is-unica">
        <Tarjeta icono={CalendarDays} titulo="Gemas por día">
          <ListaTop
            corona={false}
            items={[...(gm.serie || [])].reverse().map((x) => ({ nombre: `${Number(x.dia.slice(8))} ${MESES[Number(x.dia.slice(5, 7)) - 1]}`, g: Number(x.gemas) }))}
            valor={(t) => t.g}
            monto={(t) => `${entero(t.g)} gemas`}
            vacio="Sin gemas cobradas en el periodo."
          />
        </Tarjeta>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ Recolector */
function ResumenRecolector({ d }) {
  const serie = rellenar(d.serie, d.desde, d.hasta, (x) => Number(x.total || 0));
  const ticket = Number(d.ventas) ? Number(d.total) / Number(d.ventas) : 0;
  const ticketAnt = Number(d.ventas_ant) ? Number(d.total_ant) / Number(d.ventas_ant) : 0;
  const partes = (d.metodos || []).map((x, k) => ({
    key: x.metodo,
    label: METODOS[x.metodo] || x.metodo,
    color: COLOR_METODO[x.metodo] || PALETA[k % PALETA.length],
    monto: Number(x.total || 0),
    ant: Number(x.total_ant || 0),
    cantidad: Number(x.ventas || 0),
    detalle: Number(x.ventas) === 1 ? "venta" : "ventas",
  }));
  return (
    <>
      <div className="tz-dc-kpis">
        <Kpi i={0} icono={Wallet} titulo="Cobrado" valor={d.total} anterior={d.total_ant} tono="cyan" nota="a conductores" />
        <Kpi i={1} icono={Receipt} titulo="Ventas" valor={d.ventas} formato={entero} anterior={d.ventas_ant} tono="green" nota="recargas y membresías" />
        <Kpi i={2} icono={Users} titulo="Conductores atendidos" valor={d.conductores} formato={entero} anterior={d.conductores_ant} tono="pink" nota="distintos" />
        <Kpi i={3} icono={TrendingUp} titulo="Ticket promedio" valor={ticket} anterior={ticketAnt} tono="yellow" nota="por venta" />
        {d.anulaciones && (
          <Kpi i={4} icono={Ban} titulo="Ventas anuladas" valor={Number(d.anulaciones.monto || 0)}
            anterior={Number(d.anulaciones.monto_ant || 0)} invertido tono="danger"
            nota={`${entero(d.anulaciones.n)} anulada${Number(d.anulaciones.n) === 1 ? "" : "s"}`} />
        )}
      </div>
      <div className="tz-dc-fila">
        <div className="tz-dc-tarjeta tz-dc-ancha">
          <h3>Cobrado por día</h3>
          {serie.length ? <GraficoVentas serie={serie} /> : <p className="tz-dc-vacio">Sin días en el periodo.</p>}
        </div>
        <Tarjeta icono={Receipt} titulo="Qué vendes">
          <ListaTop
            corona={false}
            items={(d.tipos || []).map((x) => ({ ...x, nombre: TIPOS[x.tipo] || x.tipo }))}
            valor={(t) => t.total}
            monto={(t) => soles(t.total)}
            sub={(t) => `${entero(t.ventas)} ventas`}
            vacio="Sin ventas en el periodo."
          />
        </Tarjeta>
      </div>
      <div className="tz-dc-fila is-unica">
        <TarjetaDesglose
          i={4}
          icono={Wallet}
          titulo="Métodos de pago"
          partes={partes.length ? partes : [{ key: "nada", label: "Sin ventas", color: "#9c93c2", monto: 0, ant: 0, cantidad: 0, detalle: "ventas" }]}
        />
      </div>
      <div className="tz-dc-fila">
        <Tarjeta icono={Crown} titulo="Conductores que más te compran" ancha>
          <ListaTop items={d.top} valor={(t) => t.total} monto={(t) => soles(t.total)} sub={(t) => `${entero(t.ventas)} compras`} vacio="Sin ventas en el periodo." />
        </Tarjeta>
        <Tarjeta icono={Flame} titulo="Tus horas pico">
          <HorasPico datos={d.horas_pico} unidad="ventas" vacio="Sin ventas en el periodo." />
        </Tarjeta>
      </div>
    </>
  );
}

function GemasRecolector({ d }) {
  const gm = d.gemas || {};
  const { g, monto } = useMisGemas("recolector");
  return (
    <>
      {g && (
        <GemasRecolectadas color="verde" recolectadas={g.recolectadas} apartadas={g.apartadas} tope={g.tope} valor={Number(g.valor) || 0.1} activo={g.activo} montoMeta={monto} />
      )}
      <div className="tz-dc-kpis">
        <Kpi i={0} icono={Gem} titulo="Gemas recibidas" valor={gm.recibidas} formato={entero} anterior={gm.recibidas_ant} tono="green" nota="de los conductores" />
        <Kpi i={1} icono={Receipt} titulo="Ventas pagadas con gemas" valor={gm.ventas_con_gemas} formato={entero} tono="cyan" nota="en el periodo" />
      </div>
      <div className="tz-dc-fila is-unica">
        <Tarjeta icono={CalendarDays} titulo="Gemas por día">
          <ListaTop
            corona={false}
            items={[...(gm.serie || [])].reverse().map((x) => ({ nombre: `${Number(x.dia.slice(8))} ${MESES[Number(x.dia.slice(5, 7)) - 1]}`, g: Number(x.gemas) }))}
            valor={(t) => t.g}
            monto={(t) => `${entero(t.g)} gemas`}
            vacio="Sin gemas en el periodo."
          />
        </Tarjeta>
      </div>
    </>
  );
}

const ESTILO = `
.tz-md-gratis { margin-bottom: 14px; }
.tz-md-gratis-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
.tz-md-gratis-card { padding: 10px 12px; border-radius: 14px; background: rgba(var(--cyan-rgb), .05); border: 1px solid rgba(var(--cyan-rgb), .18);
  animation: tz-dc-in .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-md-gratis-card > span { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 800; color: var(--cyan); }
.tz-md-gratis-card > div { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px; }
.tz-md-gratis-card p { margin: 0; display: flex; flex-direction: column; align-items: center; text-align: center; }
.tz-md-gratis-card small { font-size: 11px; color: var(--text-dim); font-weight: 700; }
.tz-md-gratis-card b { font-size: 14px; color: var(--text); }
.tz-md-estrellas { display: inline-flex; gap: 2px; color: rgba(var(--fg-rgb), .2); }
.tz-md-estrellas .is-llena { color: var(--yellow); fill: var(--yellow); filter: drop-shadow(0 0 4px rgba(var(--yellow-rgb), .7)); }
.tz-md-comentarios { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.tz-md-comentarios li { padding: 10px 12px; border-radius: 14px; background: rgba(var(--fg-rgb), .03); border: 1px solid rgba(var(--fg-rgb), .08);
  animation: tz-dc-in .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-md-comentarios p { margin: 4px 0 2px; font-size: 13.5px; color: var(--text); }
.tz-md-comentarios small { font-size: 11px; color: var(--text-dim); }
`;
