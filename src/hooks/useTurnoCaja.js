import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

// Turno de caja de quien tiene la sesión (Admin o recolector), según la
// base (taxi_estado_caja, migración 20261012110000): empieza al cerrar el
// anterior y debe cerrarse a las 00:00 (hora de Perú); se puede extender
// de 30 en 30 minutos (el recolector hasta 3 veces, el Admin hasta 5;
// agotadas, `obligatorio`: solo queda cerrar el turno). `vencido` se recalcula solo cada 30 s para que el
// aviso salga a la hora, y el estado se vuelve a pedir cada minuto y al
// volver a la pestaña.
// `estadoRpc` / `extenderRpc`: por defecto la caja del Admin o el recolector;
// el conductor usa taxi_estado_turno_conductor / taxi_extender_turno_conductor
// (migración 20261105130000).
export function useTurnoCaja({ estadoRpc = "taxi_estado_caja", extenderRpc = "taxi_extender_turno" } = {}) {
  const [estado, setEstado] = useState(null);
  const [ahora, setAhora] = useState(() => Date.now());

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.rpc(estadoRpc);
    if (!error) setEstado(data ?? null);
  }, [estadoRpc]);

  useEffect(() => {
    refresh();
    const reloj = setInterval(() => setAhora(Date.now()), 30000);
    const sondeo = setInterval(refresh, 60000);
    const alVolver = () => {
      if (document.visibilityState === "visible") {
        setAhora(Date.now());
        refresh();
      }
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(reloj);
      clearInterval(sondeo);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [refresh]);

  const extender = useCallback(async () => {
    const { data, error } = await supabase.rpc(extenderRpc);
    if (data?.estado === "limite") setEstado(data);
    if (error || data?.estado !== "ok") return { error: error || new Error(data?.estado || "error") };
    setEstado(data);
    setAhora(Date.now());
    return { error: null };
  }, [extenderRpc]);

  const limite = estado
    ? Math.max(new Date(estado.vence).getTime(), estado.extendido_hasta ? new Date(estado.extendido_hasta).getTime() : 0)
    : null;
  const vencido = limite != null && ahora >= limite;
  const extensiones = estado?.extensiones ?? 0;
  const maxExtensiones = estado?.max_extensiones ?? 0;
  const obligatorio = vencido && extensiones >= maxExtensiones;

  // El aviso que abre solo "Cerrar turno": si la persona lo cierra, no se
  // vuelve a abrir solo en esta sesión (p. ej. al volver de su dashboard)
  // hasta que el turno venza otra vez (otro límite, tras extenderlo). Se lee
  // al dibujar, así nunca se abre "un instante" antes de saberlo.
  const [, setDescartes] = useState(0);
  const claveAviso = limite != null ? `tz-aviso-turno-${estadoRpc}-${limite}` : null;
  let descartado = false;
  try {
    descartado = !!claveAviso && window.sessionStorage.getItem(claveAviso) === "1";
  } catch {
    descartado = false;
  }
  const avisar = vencido && !descartado;
  const descartarAviso = useCallback(() => {
    if (!claveAviso) return;
    try {
      window.sessionStorage.setItem(claveAviso, "1");
    } catch {
      // Sin almacenamiento: el aviso puede volver a abrirse al recargar.
    }
    setDescartes((n) => n + 1);
  }, [claveAviso]);

  return {
    avisar,
    descartarAviso,
    estado,
    desde: estado?.desde ?? null,
    limite,
    vencido,
    extensiones,
    maxExtensiones,
    obligatorio,
    refresh,
    extender,
  };
}
