import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Store, X } from "lucide-react";
import { supabase } from "../../supabaseClient";
import FilaEtiquetas from "./FilaEtiquetas";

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

// Entregas en curso de un negocio con contrato: por su id (las nuevas,
// 20270115100000) o, en las de antes, por su logo (el mismo de Caja) o el
// nombre en la sucursal.
const norm = (s) => String(s || "").trim().toLowerCase();
function entregasDe(contrato, entregas) {
  return (entregas || []).filter((e) =>
    e.negocio_id
      ? e.negocio_id === contrato.negocio_id
      : contrato.negocio_logo && e.caja_logo_url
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
  // Sin pedido en curso, la etiqueta abre el chat de la última entrega con
  // ese negocio (taxi_ultimas_entregas_contratos).
  const [ultimas, setUltimas] = useState({});
  const [sinChat, setSinChat] = useState(null);
  const idsActivos = activos.map((c) => c.id).join(",");
  useEffect(() => {
    if (!idsActivos) return undefined;
    let vivo = true;
    supabase.rpc("taxi_ultimas_entregas_contratos").then(({ data, error: e }) => {
      if (vivo && !e) setUltimas(Object.fromEntries((data || []).filter((f) => f.entrega_id).map((f) => [f.contrato_id, f.entrega_id])));
    });
    return () => {
      vivo = false;
    };
  }, [idsActivos, entregas.length]);
  useEffect(() => {
    if (!sinChat) return undefined;
    const t = setTimeout(() => setSinChat(null), 2600);
    return () => clearTimeout(t);
  }, [sinChat]);
  if (pendientes.length === 0 && activos.length === 0 && !error) return null;
  const abrirChat = (id, c) =>
    window.dispatchEvent(
      new CustomEvent("tz-abrir-chat-entrega", {
        detail: { id, hilo: "cajero_conductor", nombre: c.negocio_nombre || null, logo: c.negocio_logo || null },
      })
    );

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
          <FilaEtiquetas
            items={activos.map((c) => {
              const suyas = entregasDe(c, entregas);
              const sinLeer = suyas.reduce((n, e) => n + (noLeidos[e.id]?.cajero_conductor || 0), 0);
              // El chat a abrir: el de la entrega con mensajes sin leer, la
              // que está en curso o, si no hay, la última con este negocio.
              const chatId = (suyas.find((e) => noLeidos[e.id]?.cajero_conductor > 0) || suyas[0])?.id || ultimas[c.id] || null;
              return {
                key: String(c.id),
                // Pendiente: un pedido en curso con él o mensajes sin leer.
                pendiente: suyas.length > 0 || sinLeer > 0,
                nodo: (i) =>
                  confirmarFin === c.id ? (
                    <span className="tz-contrato-chip tz-contrato-chip-confirmar">
                      ¿Dejar a {c.negocio_nombre}?
                      <button type="button" onClick={() => terminar(c.id)} disabled={busyId === c.id}>
                        Sí
                      </button>
                      <button type="button" onClick={() => setConfirmarFin(null)}>
                        No
                      </button>
                    </span>
                  ) : (
                <span
                  role="button"
                  tabIndex={0}
                  className={`tz-contrato-chip tz-frec-chip${suyas.length || sinLeer ? " is-encendida" : ""}${sinLeer ? " is-pendiente" : ""}`}
                  style={{ "--d": `${i * 50}ms` }}
                  onClick={() => (chatId ? abrirChat(chatId, c) : setSinChat(c.id))}
                  title={sinLeer ? "Tiene mensajes sin leer" : "Abrir su chat"}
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
                  ),
              };
            })}
          />
          {sinChat && (
            <p className="tz-fila-etq-aviso">
              Todavía no tienes pedidos con {activos.find((c) => c.id === sinChat)?.negocio_nombre || "este negocio"}: su chat se
              abre con tu primer pedido.
            </p>
          )}
        </div>
      )}
      {error && <p className="tz-error">{error}</p>}
    </div>
  );
}
