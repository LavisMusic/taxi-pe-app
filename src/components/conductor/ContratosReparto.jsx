import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Store, X } from "lucide-react";
import { supabase } from "../../supabaseClient";

// Contrato negocio–repartidor (migración 20261107100000): invitaciones de
// negocios de Caja Tonazo para ser su repartidor y la lista de negocios
// con los que ya trabaja. Va en el panel de Delivery del conductor,
// esté prendido o no el modo delivery.
const SIETE_DIAS = 7 * 86400000;

// Datos y acciones de los contratos (lo usan esta sección y el botón de
// solicitudes de abajo a la derecha, SolicitudesFlotantes.jsx).
export function useContratosReparto(conductorId) {
  const [contratos, setContratos] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [confirmarFin, setConfirmarFin] = useState(null);

  const cargar = useCallback(async () => {
    if (!conductorId) return;
    const { data } = await supabase
      .from("taxi_contratos_reparto")
      .select("id, negocio_nombre, negocio_logo, estado, created_at")
      .eq("conductor_id", conductorId)
      .in("estado", ["pendiente", "activo"])
      .order("created_at", { ascending: false });
    setContratos(
      (data || []).filter((c) => c.estado === "activo" || Date.now() - new Date(c.created_at).getTime() < SIETE_DIAS)
    );
  }, [conductorId]);

  useEffect(() => {
    cargar();
    if (!conductorId) return undefined;
    const ch = supabase
      .channel(`contratos-${conductorId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "taxi_contratos_reparto", filter: `conductor_id=eq.${conductorId}` },
        cargar
      )
      .subscribe();
    const sondeo = setInterval(() => document.visibilityState === "visible" && cargar(), 30000);
    const alVolver = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(sondeo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [conductorId, cargar]);

  const responder = async (id, aceptar) => {
    setBusyId(id);
    setError("");
    const { error: e } = await supabase.rpc("taxi_responder_contrato", { p_id: id, p_aceptar: aceptar });
    setBusyId(null);
    if (e) setError(e.message || "No se pudo responder la invitación.");
    cargar();
  };

  const terminar = async (id) => {
    setBusyId(id);
    setError("");
    const { error: e } = await supabase.rpc("taxi_terminar_contrato", { p_id: id });
    setBusyId(null);
    setConfirmarFin(null);
    if (e) setError(e.message || "No se pudo terminar.");
    cargar();
  };

  const pendientes = contratos.filter((c) => c.estado === "pendiente");
  const activos = contratos.filter((c) => c.estado === "activo");
  return { contratos, pendientes, activos, busyId, error, confirmarFin, setConfirmarFin, responder, terminar };
}

// Entregas en curso de un negocio con contrato. Las entregas no guardan el
// id del negocio: se reconocen por su logo (el mismo de Caja) o, si no
// tiene, por el nombre en la sucursal.
const norm = (s) => String(s || "").trim().toLowerCase();
function entregasDe(contrato, entregas) {
  return (entregas || []).filter((e) =>
    contrato.negocio_logo && e.caja_logo_url
      ? e.caja_logo_url === contrato.negocio_logo
      : !!norm(contrato.negocio_nombre) && norm(e.caja_sucursal).includes(norm(contrato.negocio_nombre))
  );
}

// `conInvitaciones`: false cuando las invitaciones van en el botón de
// solicitudes (abajo a la derecha); aquí quedan solo los negocios activos.
// `entregas` (en curso) y `noLeidos` ({ [entregaId]: { total, cajero_conductor } }):
// la etiqueta de un negocio con mensajes sin leer tiembla, como la de un
// cliente frecuente, y tocarla abre el chat con ese negocio.
export default function ContratosReparto({ conductorId, conInvitaciones = true, entregas = [], noLeidos = {} }) {
  const { pendientes: todasPendientes, activos, busyId, error, confirmarFin, setConfirmarFin, responder, terminar } =
    useContratosReparto(conductorId);
  const pendientes = conInvitaciones ? todasPendientes : [];
  if (pendientes.length === 0 && activos.length === 0 && !error) return null;
  const abrirChat = (e) =>
    window.dispatchEvent(new CustomEvent("tz-abrir-chat-entrega", { detail: { id: e.id, hilo: "cajero_conductor" } }));

  return (
    <div className="tz-contratos">
      {pendientes.map((c) => (
        <div key={c.id} className="tz-contrato-invitacion">
          <div className="tz-contrato-cab">
            <span className="tz-contrato-logo">
              {c.negocio_logo ? <img src={c.negocio_logo} alt="" /> : <Store size={18} />}
            </span>
            <div>
              <p className="tz-contrato-nombre">{c.negocio_nombre || "Un negocio"}</p>
              <p className="tz-contrato-sub">Te invita a ser su repartidor</p>
            </div>
          </div>
          <p className="tz-contrato-texto">Verás sus pedidos primero. Te paga el envío al recoger cada pedido.</p>
          <div className="tz-contrato-acciones">
            <button type="button" className="tz-contrato-btn" disabled={busyId === c.id} onClick={() => responder(c.id, false)}>
              <X size={14} /> Rechazar
            </button>
            <button
              type="button"
              className="tz-contrato-btn tz-contrato-btn-si"
              disabled={busyId === c.id}
              onClick={() => responder(c.id, true)}
            >
              {busyId === c.id ? <Loader2 size={14} className="tz-spin" /> : <Check size={14} />} Aceptar
            </button>
          </div>
        </div>
      ))}

      {activos.length > 0 && (
        <div className="tz-contratos-mios">
          <p className="tz-contratos-titulo">Repartes para</p>
          <div className="tz-contratos-chips">
            {activos.map((c, i) => {
              if (confirmarFin === c.id) {
                return (
                  <span key={c.id} className="tz-contrato-chip tz-contrato-chip-confirmar">
                    ¿Dejar de repartir para {c.negocio_nombre}?
                    <button type="button" onClick={() => terminar(c.id)} disabled={busyId === c.id}>
                      Sí
                    </button>
                    <button type="button" onClick={() => setConfirmarFin(null)}>
                      No
                    </button>
                  </span>
                );
              }
              const suyas = entregasDe(c, entregas);
              const sinLeer = suyas.reduce((n, e) => n + (noLeidos[e.id]?.cajero_conductor || 0), 0);
              // El chat a abrir: el de la entrega con mensajes sin leer, o la primera.
              const chat = suyas.find((e) => noLeidos[e.id]?.cajero_conductor > 0) || suyas[0] || null;
              return (
                <span
                  key={c.id}
                  role={chat ? "button" : undefined}
                  tabIndex={chat ? 0 : undefined}
                  className={`tz-contrato-chip tz-frec-chip${sinLeer ? " is-pendiente" : ""}${chat ? "" : " sin-chat"}`}
                  style={{ "--d": `${i * 50}ms` }}
                  onClick={() => chat && abrirChat(chat)}
                  title={chat ? (sinLeer ? "Tiene mensajes sin leer" : "Abrir su chat") : "Sin pedidos en curso con este negocio"}
                >
                  <span className="tz-frec-chip-foto">{c.negocio_logo ? <img src={c.negocio_logo} alt="" /> : <Store size={13} />}</span>
                  {c.negocio_nombre}
                  {sinLeer > 0 && <b className="tz-frec-chip-n">{sinLeer}</b>}
                  <button
                    type="button"
                    className="tz-frec-chip-x"
                    aria-label={`Terminar con ${c.negocio_nombre}`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setConfirmarFin(c.id);
                    }}
                  >
                    <X size={12} />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
      {error && <p className="tz-error">{error}</p>}
    </div>
  );
}
