import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { SEGUNDOS_SOLICITUD } from "../components/SolicitudViaje";

// Solicitudes de carrera pendientes del conductor (las filas 'oferta' que
// manda el pasajero desde el Radar). Salen como barras en la cara Viajes:
// tocarlas abre el mapa con Aceptar / Rechazar. Se refrescan con cualquier
// cambio en sus chats (realtime) y cada pocos segundos mientras haya alguna.
const CAMPOS =
  "id, conductor_id, pasajero_id, remitente, mensaje, tipo, estado_oferta, destino_lat, destino_lng, origen_lat, origen_lng, created_at, gemas_cantidad, viaje_km, destino_nombre, cierre";

let instancia = 0;

export function useSolicitudesCarrera(conductorId) {
  const [solicitudes, setSolicitudes] = useState([]);
  const idRef = useRef(++instancia);

  const refrescar = useCallback(async () => {
    if (!conductorId) return;
    const desde = new Date(Date.now() - (SEGUNDOS_SOLICITUD + 30) * 1000).toISOString();
    const { data, error } = await supabase
      .from("chat_mensajes")
      .select(CAMPOS)
      .eq("conductor_id", conductorId)
      .eq("tipo", "oferta")
      .eq("remitente", "pasajero")
      .eq("estado_oferta", "pendiente")
      .gte("created_at", desde)
      .order("created_at", { ascending: true });
    if (!error) setSolicitudes(data || []);
  }, [conductorId]);

  useEffect(() => {
    if (!conductorId) return undefined;
    refrescar();
    const canal = supabase
      .channel(`carreras-${conductorId}-${idRef.current}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_mensajes", filter: `conductor_id=eq.${conductorId}` }, (p) => {
        const fila = p.new || {};
        if (fila.tipo === "oferta" || p.eventType === "DELETE") refrescar();
      })
      .subscribe();
    const alVolver = () => document.visibilityState === "visible" && refrescar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      supabase.removeChannel(canal);
    };
  }, [conductorId, refrescar]);

  // Mientras haya alguna, se relee (para que las vencidas se vayan solas).
  const hay = solicitudes.length > 0;
  useEffect(() => {
    if (!hay) return undefined;
    const t = setInterval(refrescar, 5000);
    return () => clearInterval(t);
  }, [hay, refrescar]);

  const responder = useCallback(
    async (mensajeId, aceptar) => {
      try {
        const { data, error } = await supabase.rpc("taxi_responder_solicitud", { p_mensaje_id: mensajeId, p_aceptar: !!aceptar });
        if (error) return { error };
        window.dispatchEvent(new Event("tz-gemas-cambio"));
        setSolicitudes((l) => l.filter((s) => s.id !== mensajeId));
        refrescar();
        return { status: data?.status ?? "ok", ...(data || {}) };
      } catch (error) {
        return { error };
      }
    },
    [refrescar]
  );

  const vencer = useCallback(async () => {
    await supabase.rpc("taxi_vencer_solicitudes", {});
    refrescar();
  }, [refrescar]);

  return { solicitudes, responder, vencer, refrescar };
}
