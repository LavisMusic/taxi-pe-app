import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";

// Lado repartidor del delivery Caja Tonazo ↔ Taxi-PE (ver DELIVERY.md).
// Todo pasa por RPCs `security definer` — este proyecto no tiene RLS por
// usuario para el conductor (identidad a nivel app), así que el hook
// manda siempre `p_conductor_id`.
//
// - `ofertas`: entregas en estado 'buscando' que el cajero le ofreció a
//   ESTE conductor (varias a la vez; gana el primero que acepta).
// - `entregasActivas`: TODAS sus entregas en curso ('aceptado' o
//   'en_ruta'), de la más antigua a la más reciente — hasta MAX_REPARTOS
//   a la vez (migración 20261014170000).
//
// Polling cada 8 s + al volver el foco a la pestaña (mismo criterio que
// el resto de la app — ver useConductorSesion.js). Mientras haya
// entregas activas, además se suscribe al canal Broadcast `entrega-<id>`
// DE CADA UNA para refrescar al toque ante cambios de estado / mensajes.

const POLL_MS = 8000;
// Pedidos de reparto aceptados a la vez (lo valida la base con
// taxi_max_repartos(), migración 20261014200000).
export const MAX_REPARTOS = 3;

export function canalEntrega(entregaId) {
  return `entrega-${entregaId}`;
}

export function useEntregasRepartidor(conductorId) {
  const [ofertas, setOfertas] = useState([]);
  const [entregasActivas, setEntregasActivas] = useState([]);
  // Entregas con un mensaje nuevo de la tienda o del cliente sin abrir.
  const [mensajesNuevos, setMensajesNuevos] = useState(() => new Set());
  // Mensajes sin leer guardados en la base, por entrega y por hilo:
  // { [entregaId]: { cliente_conductor, cajero_conductor, total } }.
  const [noLeidos, setNoLeidos] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const yaCargo = useRef(false);

  const activasPrevias = useRef([]);
  const [reasignada, setReasignada] = useState(null);
  const cerrarReasignada = useCallback(() => setReasignada(null), []);
  const refresh = useCallback(async () => {
    if (!conductorId) {
      setOfertas((o) => (o.length ? [] : o));
      setEntregasActivas((e) => (e.length ? [] : e));
      setLoading(false);
      return;
    }
    if (!yaCargo.current) setLoading(true);

    const [ofertasRes, activaRes, noLeidosRes] = await Promise.all([
      supabase.rpc("rpc_entrega_ofertas_conductor", { p_conductor_id: conductorId }),
      supabase.rpc("rpc_entrega_activa_conductor", { p_conductor_id: conductorId }),
      supabase.rpc("rpc_entrega_no_leidos_conductor", { p_conductor_id: conductorId }),
    ]);
    if (!noLeidosRes.error) {
      const m = {};
      for (const f of noLeidosRes.data ?? []) {
        const x = m[f.entrega_id] ?? (m[f.entrega_id] = { total: 0 });
        x[f.hilo] = f.no_leidos;
        x.total += f.no_leidos;
      }
      setNoLeidos(m);
    }

    if (ofertasRes.error || activaRes.error) {
      setError("No se pudieron cargar las entregas.");
    } else {
      setError("");
      setOfertas(ofertasRes.data ?? []);
      const nuevas = activaRes.data ?? [];
      // ¿Desapareció una entrega en curso? Puede ser que la tienda la
      // reasignó a otro repartidor (20261230120000): se le avisa.
      const ids = new Set(nuevas.map((e) => e.id));
      const idas = activasPrevias.current.filter((id) => !ids.has(id));
      activasPrevias.current = nuevas.map((e) => e.id);
      setEntregasActivas(nuevas);
      if (idas.length) {
        supabase.rpc("rpc_entrega_reasignadas_conductor", { p_conductor_id: conductorId }).then(({ data }) => {
          const r = (data || []).find((f) => idas.includes(f.entrega_id));
          if (r) setReasignada({ id: r.entrega_id, sucursal: r.caja_sucursal || "La tienda" });
        });
      }
    }
    yaCargo.current = true;
    setLoading(false);
  }, [conductorId]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  // Refresco instantáneo por Broadcast — un canal por cada entrega
  // activa (misma clave estable por ids que useEntregaGpsBroadcaster.js,
  // para no reabrir canales en cada poll si el conjunto no cambió).
  const idsActivasKey = [...new Set(entregasActivas.map((e) => e.id))].sort().join(",");
  useEffect(() => {
    const ids = idsActivasKey ? idsActivasKey.split(",") : [];
    if (ids.length === 0) return undefined;
    const canales = ids.map((id) =>
      supabase
        .channel(canalEntrega(id))
        .on("broadcast", { event: "estado" }, refresh)
        .on("broadcast", { event: "mensaje" }, ({ payload }) => {
          refresh();
          // Mensaje de la tienda o del cliente: punto en la tarjeta de esa
          // entrega (y vibración) hasta que el repartidor abre su chat.
          if (payload?.rol === "conductor") return;
          setMensajesNuevos((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
          navigator.vibrate?.(120);
        })
        .subscribe()
    );
    return () => {
      canales.forEach((ch) => supabase.removeChannel(ch));
    };
  }, [idsActivasKey, refresh]);

  const tieneEnRuta = entregasActivas.some((e) => e.estado === "en_ruta");

  const marcarMensajesVistos = useCallback((entregaId) => {
    setMensajesNuevos((prev) => {
      if (!prev.has(entregaId)) return prev;
      const s = new Set(prev);
      s.delete(entregaId);
      return s;
    });
  }, []);

  const aceptar = useCallback(
    async (ofertaId) => {
      const { data, error: e } = await supabase.rpc("rpc_entrega_aceptar", {
        p_oferta_id: ofertaId,
        p_conductor_id: conductorId,
      });
      // Bug: era la ÚNICA acción del conductor que no avisaba por
      // Broadcast — rechazar/avanzar/finalizar sí lo hacen. El radar del
      // cajero (useEntregaCaja.js) escucha el evento 'estado' en
      // `entrega-<id>`, así que sin esto se enteraba recién en su
      // siguiente poll (hasta 8s de demora en vez de al toque).
      if (!e && data?.status === "ok" && data?.entrega_id) {
        await supabase
          .channel(canalEntrega(data.entrega_id))
          .send({ type: "broadcast", event: "estado", payload: { estado: "aceptado" } })
          .catch(() => {});
      }
      await refresh();
      return { status: e ? "error" : data?.status, error: e };
    },
    [conductorId, refresh]
  );

  // Timeout de 30s de una oferta sin responder (ver DELIVERY.md §9) — lo
  // llama el propio conductor cuando su cuenta regresiva local llega a
  // 0. Mismo patrón que rechazar(): RPC (idempotente, ignora si ya no
  // está pendiente) + broadcast para que el radar del cajero se entere
  // al toque.
  const expirarOferta = useCallback(
    async (ofertaId, entregaId) => {
      const { data, error: e } = await supabase.rpc("rpc_entrega_oferta_expirar", { p_oferta_id: ofertaId });
      if (!e && data?.status === "ok" && entregaId) {
        await supabase
          .channel(canalEntrega(entregaId))
          .send({ type: "broadcast", event: "oferta", payload: { estado: "expirada", conductor_id: conductorId } })
          .catch(() => {});
      }
      await refresh();
      return { status: e ? "error" : data?.status, error: e };
    },
    [conductorId, refresh]
  );

  const rechazar = useCallback(
    async (ofertaId, entregaId) => {
      const { data, error: e } = await supabase.rpc("rpc_entrega_rechazar", {
        p_oferta_id: ofertaId,
        p_conductor_id: conductorId,
      });
      // Avisa al cajero (radar) que este conductor rechazó.
      if (!e && entregaId) {
        await supabase
          .channel(canalEntrega(entregaId))
          .send({ type: "broadcast", event: "oferta", payload: { estado: "rechazada", conductor_id: conductorId } })
          .catch(() => {});
      }
      await refresh();
      return { status: e ? "error" : data?.status, error: e };
    },
    [conductorId, refresh]
  );

  const avanzar = useCallback(
    async (entregaId, nuevo) => {
      const { data, error: e } = await supabase.rpc("rpc_entrega_avanzar", {
        p_entrega_id: entregaId,
        p_conductor_id: conductorId,
        p_nuevo: nuevo,
      });
      if (!e) {
        await supabase.channel(canalEntrega(entregaId)).send({
          type: "broadcast",
          event: "estado",
          payload: { estado: nuevo },
        }).catch(() => {});
      }
      await refresh();
      return { status: e ? "error" : data?.status, error: e };
    },
    [conductorId, refresh]
  );

  const finalizar = useCallback(
    async (entregaId, pin) => {
      const { data, error: e } = await supabase.rpc("rpc_entrega_finalizar", {
        p_entrega_id: entregaId,
        p_conductor_id: conductorId,
        p_pin: String(pin || "").trim(),
      });
      if (!e && data?.status === "ok") {
        await supabase.channel(canalEntrega(entregaId)).send({
          type: "broadcast",
          event: "estado",
          payload: { estado: "entregado" },
        }).catch(() => {});
      }
      await refresh();
      return { status: e ? "error" : data?.status, error: e };
    },
    [conductorId, refresh]
  );

  return {
    reasignada,
    cerrarReasignada,
    ofertas,
    entregasActivas,
    tieneEnRuta,
    mensajesNuevos,
    marcarMensajesVistos,
    noLeidos,
    loading,
    error,
    refresh,
    aceptar,
    rechazar,
    expirarOferta,
    avanzar,
    finalizar,
  };
}
