import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Car, ChevronRight, MessageCircle, UserRound, Users, X } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { usePasajerosConectados } from "../../hooks/usePasajerosConectados";
import { useSolicitudesCarrera } from "../../hooks/useSolicitudesCarrera";
import { SEGUNDOS_SOLICITUD, TarjetaSolicitud } from "../SolicitudViaje";
import NombrePasajero from "../FichaPasajero";
import { eliminarAmistad } from "../../lib/amigos";
import FilaEtiquetas from "./FilaEtiquetas";

// Cara Viajes del conductor, bajo el contador de gemas (como la cara
// Delivery): arriba sus clientes frecuentes en chips pequeños (solo si los
// hay; tocar uno abre su chat, vibra si tiene mensajes sin leer) y debajo
// las carreras: las solicitudes llegan como barras oscuras que se vacían
// con el tiempo; tocar una abre el mapa con Aceptar / Rechazar. Las
// aceptadas quedan como «Carrera en curso».
const MENSAJE_VACIO = "Aquí saldrán tus carreras";

function vibrar(patron) {
  try {
    navigator.vibrate?.(patron);
  } catch {
    /* sin vibración */
  }
}

function useNombres(ids) {
  const clave = [...new Set(ids.map(String))].sort().join(",");
  const [nombres, setNombres] = useState({});
  useEffect(() => {
    if (!clave) return undefined;
    let vivo = true;
    supabase.rpc("taxi_usuarios_de_mis_chats", { p_ids: clave.split(",") }).then(({ data, error }) => {
      if (!vivo || error) return;
      setNombres((prev) => ({
        ...prev,
        ...Object.fromEntries(
          (data || []).map((u) => [
            String(u.id),
            { nombre: u.nombre_usuario && !/^\d{6,}$/.test(u.nombre_usuario) ? `@${u.nombre_usuario}` : u.nombre, foto: u.foto_url },
          ])
        ),
      }));
    });
    return () => {
      vivo = false;
    };
  }, [clave]);
  return nombres;
}

// Cuánto queda de la solicitud (1 → 0) para el relleno de la barra.
function useAhora(activo) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activo) return undefined;
    const t = setInterval(() => setAhora(Date.now()), 500);
    return () => clearInterval(t);
  }, [activo]);
  return ahora;
}

export default function CarrerasConductor({ conductorId, hilos = [], pasajerosEnCarrera = [], amigos = [], onAbrir, color = "#2be8ff", iconoCategoriaUrl = null }) {
  const { solicitudes, responder, vencer } = useSolicitudesCarrera(conductorId);
  const enCurso = (pasajerosEnCarrera || []).map(String);
  const nombres = useNombres([...enCurso, ...solicitudes.map((s) => s.pasajero_id)]);
  const conectados = usePasajerosConectados();
  const enLinea = new Set(conectados.map((c) => String(c.usuarioId)));
  const frecuentes = amigos.filter((a) => a.estado === "aceptada");
  const noLeidosDe = (pid) => (hilos || []).find((h) => String(h?.pasajeroId) === String(pid))?.noLeidos || 0;
  const ahora = useAhora(solicitudes.length > 0);
  const [abiertaId, setAbiertaId] = useState(null);
  // X de un cliente frecuente: confirma antes de quitarlo.
  const [quitarId, setQuitarId] = useState(null);
  const [quitando, setQuitando] = useState(false);
  const quitar = async (otroId) => {
    setQuitando(true);
    await eliminarAmistad(otroId).catch(() => {});
    setQuitando(false);
    setQuitarId(null);
  };
  const abierta = solicitudes.find((s) => s.id === abiertaId) || null;

  // Llega una solicitud nueva: vibra.
  const vistas = useRef(new Set());
  useEffect(() => {
    let nueva = false;
    for (const s of solicitudes) {
      if (!vistas.current.has(s.id)) {
        vistas.current.add(s.id);
        nueva = true;
      }
    }
    if (nueva) vibrar([90, 50, 90, 50, 160]);
  }, [solicitudes]);

  // Un cliente frecuente con mensajes sin leer: el chip vibra.
  const pendientesFrec = frecuentes.filter((a) => noLeidosDe(a.otro_id) > 0).length;
  const antesFrec = useRef(0);
  useEffect(() => {
    if (pendientesFrec > antesFrec.current) vibrar(60);
    antesFrec.current = pendientesFrec;
  }, [pendientesFrec]);

  // Si la que estaba abierta se resolvió o venció, se cierra el modal.
  useEffect(() => {
    if (abiertaId && !abierta) setAbiertaId(null);
  }, [abiertaId, abierta]);

  const hayCarreras = solicitudes.length > 0 || enCurso.length > 0;

  return (
    <>
      {frecuentes.length > 0 && (
        <div className="tz-frec-mini">
          <p className="tz-contratos-titulo">
            <Users size={12} /> Clientes frecuentes
          </p>
          <FilaEtiquetas
            items={frecuentes.map((a) => {
              const sinLeer = noLeidosDe(a.otro_id) > 0;
              const pid = String(a.otro_id);
              // Pendiente: mensajes sin leer, una solicitud suya o una carrera en curso.
              const pendiente =
                sinLeer || enCurso.includes(pid) || solicitudes.some((s) => String(s.pasajero_id) === pid);
              const nombre = a.nombre_usuario ? `@${a.nombre_usuario}` : a.nombre;
              return {
                key: String(a.id),
                pendiente,
                conectado: enLinea.has(pid),
                nodo: (i) =>
                  quitarId === a.otro_id ? (
                    <span className="tz-contrato-chip tz-contrato-chip-confirmar">
                      ¿Quitar a {nombre}?
                      <button type="button" onClick={() => quitar(a.otro_id)} disabled={quitando}>
                        Sí
                      </button>
                      <button type="button" onClick={() => setQuitarId(null)}>
                        No
                      </button>
                    </span>
                  ) : (
                <span
                  role="button"
                  tabIndex={0}
                  className={`tz-contrato-chip tz-frec-chip${pendiente ? " is-encendida" : ""}${sinLeer ? " is-pendiente" : ""}`}
                  style={{ "--d": `${i * 50}ms` }}
                  onClick={() => onAbrir?.(a.otro_id)}
                  title={sinLeer ? "Tiene mensajes sin leer" : "Abrir su chat"}
                >
                  <span className="tz-frec-chip-foto">
                    {a.foto_url ? <img src={a.foto_url} alt="" /> : <UserRound size={13} />}
                    {enLinea.has(String(a.otro_id)) && <i className="tz-punto-activo" aria-label="Conectado ahora" />}
                  </span>
                  {nombre}
                  {sinLeer && <b className="tz-frec-chip-n">{noLeidosDe(a.otro_id)}</b>}
                  <button
                    type="button"
                    className="tz-frec-chip-x"
                    aria-label={`Quitar a ${nombre} de tus clientes frecuentes`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setQuitarId(a.otro_id);
                    }}
                  >
                    <X size={12} />
                  </button>
                </span>
                  ),
              };
            })}
          />
        </div>
      )}

      <section className="tz-carreras">
        <span className="tz-method-history-label">
          <Car size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} /> Carreras
          {hayCarreras && ` · ${solicitudes.length + enCurso.length}`}
        </span>

        {!hayCarreras && <p className="tz-reparto-vacio">{MENSAJE_VACIO}</p>}

        {enCurso.map((pid) => (
          <div key={pid} className="tz-entrega-item">
            <button
              type="button"
              className="tz-scan-btn tz-payment-save"
              onClick={() => onAbrir?.(pid)}
              style={{ width: "100%", justifyContent: "space-between", position: "relative" }}
            >
              {noLeidosDe(pid) > 0 && <span className="tz-chat-unread-dot" aria-label="Mensaje nuevo" />}
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Car size={16} /> Carrera en curso · {nombres[pid]?.nombre || "Pasajero"}
              </span>
              <span className="tz-entrega-badge tz-entrega-badge-en_ruta">en curso</span>
            </button>
          </div>
        ))}

        {solicitudes.map((s) => {
          const pasados = (ahora - new Date(s.created_at).getTime()) / 1000;
          const pct = Math.max(0, Math.min(1, 1 - pasados / SEGUNDOS_SOLICITUD));
          const precio = Number(String(s.mensaje || "").replace(",", ".").match(/(\d+(?:\.\d+)?)/)?.[1]) || null;
          return (
            <div key={s.id} className="tz-oferta-slot">
              <button type="button" className="tz-oferta-barra" style={{ "--pct": pct }} onClick={() => setAbiertaId(s.id)}>
                <span className="tz-oferta-barra-txt">
                  <Car size={16} /> Carrera · {nombres[String(s.pasajero_id)]?.nombre || "Pasajero"}
                </span>
                <span className="tz-oferta-barra-der">
                  {precio != null && <b>S/ {precio.toFixed(2)}</b>}
                  <ChevronRight size={16} />
                </span>
              </button>
            </div>
          );
        })}
      </section>

      {abierta &&
        createPortal(
          <div className="tz-modal-backdrop" onClick={() => setAbiertaId(null)}>
            <div className="tz-modal tz-carrera-modal" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="tz-modal-close" onClick={() => setAbiertaId(null)} aria-label="Cerrar">
                <X size={18} />
              </button>
              <h2 className="tz-carrera-modal-titulo">
                <Car size={18} /> <NombrePasajero pasajeroId={abierta.pasajero_id} nombre={nombres[String(abierta.pasajero_id)]?.nombre || "Pasajero"} />
              </h2>
              <TarjetaSolicitud
                mensaje={abierta}
                estado="pendiente"
                soyConductor
                color={color}
                iconoCategoriaUrl={iconoCategoriaUrl}
                onResponder={async (id, aceptar) => {
                  const r = await responder(id, aceptar);
                  if (!r.error && (r.status === "ok" || r.status === "ya_resuelta")) {
                    setAbiertaId(null);
                    // Aceptada: directo al chat con el pasajero.
                    if (aceptar && r.status === "ok") onAbrir?.(abierta.pasajero_id);
                  }
                  return r;
                }}
                onVencer={vencer}
              />
              <button
                type="button"
                className="tz-btn-ghost tz-carrera-ir-chat"
                onClick={() => {
                  setAbiertaId(null);
                  onAbrir?.(abierta.pasajero_id);
                }}
              >
                <MessageCircle size={15} /> Ir al chat con el pasajero
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
