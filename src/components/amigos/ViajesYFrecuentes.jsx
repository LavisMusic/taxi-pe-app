import { useEffect, useState } from "react";
import { Car, UserRound, Users } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { usePasajerosConectados } from "../../hooks/usePasajerosConectados";

// Pantalla del conductor, bajo el botón de estado (como los pedidos del
// repartidor): sus viajes en curso y sus clientes frecuentes (amigos), con
// el punto verde si están conectados. Tocar uno abre su chat en Mensajes.
export default function ViajesYFrecuentes({ hilos = [], pasajerosEnCarrera = [], amigos = [], onAbrir }) {
  const enCurso = (pasajerosEnCarrera || []).map(String);
  const idsKey = enCurso.slice().sort().join(",");
  const [nombres, setNombres] = useState({});
  useEffect(() => {
    if (!idsKey) return undefined;
    let vivo = true;
    supabase.rpc("taxi_usuarios_de_mis_chats", { p_ids: idsKey.split(",") }).then(({ data, error }) => {
      if (!vivo || error) return;
      setNombres(
        Object.fromEntries(
          (data || []).map((u) => [String(u.id), { nombre: u.nombre_usuario && !/^\d{6,}$/.test(u.nombre_usuario) ? `@${u.nombre_usuario}` : u.nombre, foto: u.foto_url }])
        )
      );
    });
    return () => {
      vivo = false;
    };
  }, [idsKey]);
  const conectados = usePasajerosConectados();
  const enLinea = new Set(conectados.map((c) => String(c.usuarioId)));
  const frecuentes = amigos.filter((a) => a.estado === "aceptada");
  const noLeidosDe = (pid) => (hilos || []).find((h) => String(h?.pasajeroId) === String(pid))?.noLeidos || 0;

  return (
    <>
      <section className="tz-method-history" style={{ marginTop: 18 }}>
        <span className="tz-method-history-label">
          <Car size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} /> Viajes
          {enCurso.length > 0 && ` · ${enCurso.length}`}
        </span>
        {enCurso.length === 0 ? (
          <p className="tz-camera-note" style={{ margin: "6px 0 0", textAlign: "center" }}>
            Cuando aceptes un viaje aparecerá aquí.
          </p>
        ) : (
          enCurso.map((pid) => (
            <div key={pid} className="tz-entrega-item">
              <button
                type="button"
                className="tz-scan-btn tz-payment-save"
                onClick={() => onAbrir?.(pid)}
                style={{ width: "100%", justifyContent: "space-between", position: "relative" }}
              >
                {noLeidosDe(pid) > 0 && <span className="tz-chat-unread-dot" aria-label="Mensaje nuevo" />}
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <Car size={16} /> Viaje en curso · {nombres[pid]?.nombre || "Pasajero"}
                </span>
                <span className="tz-entrega-badge tz-entrega-badge-en_ruta">en curso</span>
              </button>
            </div>
          ))
        )}
      </section>

      <section className="tz-method-history" style={{ marginTop: 18 }}>
        <span className="tz-method-history-label">
          <Users size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} /> Clientes frecuentes
          {frecuentes.length > 0 && ` · ${frecuentes.length}`}
        </span>
        {frecuentes.length === 0 ? (
          <p className="tz-camera-note" style={{ margin: "6px 0 0", textAlign: "center" }}>
            Al calificar a un pasajero puedes enviarle una solicitud de amistad: tus amigos aparecen aquí.
          </p>
        ) : (
          <div className="tz-frecuentes">
            {frecuentes.map((a, i) => (
              <button key={a.id} type="button" className="tz-frecuente" style={{ "--d": `${i * 50}ms` }} onClick={() => onAbrir?.(a.otro_id)}>
                <span className="tz-fila-chat-foto">
                  {a.foto_url ? (
                    <img src={a.foto_url} alt="" className="tz-chat-cara" />
                  ) : (
                    <span className="tz-chat-sticker">
                      <UserRound size={24} />
                    </span>
                  )}
                  {enLinea.has(String(a.otro_id)) && <i className="tz-punto-activo" aria-label="Conectado ahora" />}
                </span>
                <span className="tz-frecuente-nombre">{a.nombre_usuario ? `@${a.nombre_usuario}` : a.nombre}</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
