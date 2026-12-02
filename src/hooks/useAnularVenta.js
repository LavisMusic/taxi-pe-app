import { useCallback, useState } from "react";
import { supabase } from "../supabaseClient";

// Anular una venta: UNA operación de la base (taxi_anular_venta,
// migración 20261011130000). Le quita al conductor lo que recibió (los
// créditos, sin bajar de 0, o los días de membresía), le devuelve al
// recolector los créditos que gastó en esa venta y marca
// `ventas.anulado = true` — no se borra la fila, queda en el Historial con
// su badge. Si fue Fiado, la deuda vinculada queda 'anulado'.
//
// El Admin anula cualquier venta; cada recolector solo las suyas (la base
// lo hace cumplir). Si la venta era Fiado y no apareció la deuda (datos de
// antes de que existiera venta_id), se avisa para revisarla a mano.
//
// (`conductor` / `cliente` se siguen recibiendo para no cambiar a quien
// llama, pero la base ya sabe a quién revertir.)
const MENSAJES = {
  sin_permiso: "Solo puedes anular tus propias ventas.",
  no_existe: "No se encontró la venta.",
  ya_anulada: "Esta venta ya estaba anulada.",
  ya_cerrada: "Esta venta ya entró en un cierre de caja: ya no se puede anular.",
  membresia_recolector: "Corre la migración 20261224100000 para anular membresías de recolectores.",
  no_es_ultima: "Solo se puede anular la última membresía que compró este recolector.",
  falta_motivo: "Escribe el motivo de la anulación.",
  pide_pin: "Esta venta pasa el límite: confírmala con tu PIN.",
  pin_incorrecto: "PIN incorrecto.",
  pin_bloqueado: "Demasiados intentos con el PIN. Espera 15 minutos.",
};

export function useAnularVenta({ onDone }) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const anular = useCallback(
    // { motivo, pin }: siempre con motivo; el PIN solo si la base lo pide
    // (recolector, venta de más de S/ 25 — 20261226100000).
    async (venta, _conductor, _cliente, { motivo = "", pin = null } = {}) => {
      setBusyId(venta.id);
      setError("");

      let { data, error: rpcError } = await supabase.rpc("taxi_anular_venta", {
        p_venta_id: String(venta.id),
        p_motivo: motivo,
        p_pin: pin,
      });
      // Sin la migración 20261226100000: la versión de antes (sin motivo).
      if (rpcError && /PGRST202|p_motivo|function/i.test(`${rpcError.code} ${rpcError.message}`)) {
        ({ data, error: rpcError } = await supabase.rpc("taxi_anular_venta", { p_venta_id: String(venta.id) }));
      }
      setBusyId(null);
      if (rpcError || data?.estado !== "ok") {
        const message = rpcError ? "No se pudo anular la venta." : MENSAJES[data?.estado] || "No se pudo anular la venta.";
        setError(message);
        return { error: rpcError || new Error(data?.estado || "error"), message, estado: data?.estado };
      }

      onDone?.();
      return { error: null, eraFiado: !!data.era_fiado, fiadoEncontrado: data.fiado_encontrado !== false };
    },
    [onDone]
  );

  return { anular, busyId, error };
}
