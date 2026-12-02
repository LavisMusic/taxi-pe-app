import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { subscribeTable } from "../lib/realtime";
import { ESTADO_RECARGA_PENDIENTE, ESTADO_RECARGA_RECHAZADO } from "../lib/taxiEnums";
import { copiarComprobantePrivado, subirComprobantePrivado } from "../lib/comprobantes";

// Saldo/membresía de un Recolector (columnas nuevas en `usuarios`):
// dos caminos posibles llegan acá con la MISMA lógica de "aplicar
// beneficio" —
//   1) Recarga Rápida del Admin sobre la tarjeta de un recolector en el
//      Directorio: crea la petición YA 'aprobada' (autoAprobar=true) y
//      aplica el beneficio en el mismo momento.
//   2) Autorecarga del propio recolector (/recolector, botón
//      "Recargar"): crea la petición 'pendiente' — el Admin la revisa
//      en el Centro de Peticiones (pestaña "Recargas de Recolectores")
//      y recién ahí, al aprobar, se aplica el beneficio.
// `tipo_item`/`creditos`/`dias_membresia` quedan grabados EN la
// petición (copiados del paquete al crearla) — mismo patrón que
// `ventas.detalle` con Recarga Rápida de conductores: si el admin edita
// o borra el paquete después, la petición vieja sigue siendo correcta.
export function useRecargasRecolector() {
  const [peticiones, setPeticiones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    const BASE =
      "id, recolector_id, paquete_id, paquete_nombre, tipo_item, dias_membresia, cupo_conductores, monto, metodo_pago, comprobante_url, estado, created_at, resuelto_at, gemas_usadas, gemas_monto";
    // tipo / credito: "Mejorar membresía" (20261220100000); sin ella, sin esas columnas.
    let { data, error: fetchError } = await supabase
      .from("peticiones_recarga_recolector")
      .select(`${BASE}, tipo, credito`)
      .order("created_at", { ascending: false });
    if (fetchError && /tipo|credito/.test(fetchError.message || "")) {
      ({ data, error: fetchError } = await supabase.from("peticiones_recarga_recolector").select(BASE).order("created_at", { ascending: false }));
    }

    if (fetchError) {
      setError("No se pudieron cargar las recargas de recolectores.");
      setPeticiones([]);
    } else {
      setPeticiones(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Una autorecarga nueva del recolector tiene que aparecer en el
  // Centro de Peticiones sin F5.
  useEffect(() => subscribeTable("peticiones_recarga_recolector", () => refresh(), { respaldo: true }), [refresh]);

  // Fase 3b: la membresía del recolector (días + cupo) la aplica la base
  // al aprobar (taxi_aprobar_peticion_recolector), nunca la pantalla.
  // voucherUrl: el comprobante ya copiado a ventas-comprobantes (para la venta).
  const aplicarBeneficio = async (peticionId, voucherUrl = null) => {
    let { data, error: rpcError } = await supabase.rpc("taxi_aprobar_peticion_recolector", {
      p_id: String(peticionId),
      ...(voucherUrl ? { p_voucher_url: voucherUrl } : {}),
    });
    // Sin la migracion 20261224100000: la version de un solo parametro.
    if (rpcError && voucherUrl && /p_voucher_url|function|PGRST202/i.test(`${rpcError.code} ${rpcError.message}`)) {
      ({ data, error: rpcError } = await supabase.rpc("taxi_aprobar_peticion_recolector", { p_id: String(peticionId) }));
    }
    if (rpcError) return { error: rpcError };
    if (data?.estado !== "ok") return { error: new Error(data?.estado === "ya_resuelta" ? "Esa petición ya fue resuelta." : "No se pudo aprobar.") };
    return { error: null, vence: data?.vence || null };
  };

  // `recolector` es la fila completa de `usuarios` (para leer su saldo
  // actual antes de sumarle el del paquete). `autoAprobar` es lo único
  // que distingue la Recarga Rápida del Admin (true) de la Autorecarga
  // del propio recolector (false, queda 'pendiente').
  const crearPeticion = useCallback(
    async ({ recolector, paquete, metodoPago, comprobanteUrl, archivo = null, usarGemas = false, gemasTramo = null, autoAprobar = false, mejora = false }) => {
      // La foto del comprobante que escaneo: al bucket privado (solo la ven
      // el admin y quien la subio), como en las recargas de conductores.
      if (!comprobanteUrl && archivo) {
        const { valor, error: errSubida } = await subirComprobantePrivado(archivo, `comprobantes/recolector-${recolector.id}`);
        if (errSubida) return { error: new Error("No se pudo subir el comprobante. Intenta de nuevo.") };
        comprobanteUrl = valor;
      }
      // La base copia el paquete, valida que pueda comprar y aparta las
      // gemas si canjea; siempre nace 'pendiente'.
      const row = {
        recolector_id: recolector.id,
        paquete_id: paquete.id,
        paquete_nombre: paquete.nombre,
        tipo_item: paquete.tipo_item,
        dias_membresia: paquete.dias_membresia || null,
        monto: paquete.precio,
        metodo_pago: metodoPago,
        comprobante_url: comprobanteUrl || null,
        usar_gemas: !!usarGemas,
        ...(usarGemas && gemasTramo ? { gemas_tramo: gemasTramo } : {}),
        // Mejora: la base cobra la nueva menos el crédito (sin gemas).
        ...(mejora ? { tipo: "mejora", usar_gemas: false } : {}),
        estado: ESTADO_RECARGA_PENDIENTE,
      };

      const { data: peticionCreada, error: insertError } = await supabase
        .from("peticiones_recarga_recolector")
        .insert(row)
        .select()
        .single();
      if (insertError) return { error: insertError };

      if (autoAprobar) {
        const { error: beneficioError } = await aplicarBeneficio(peticionCreada.id);
        if (beneficioError) {
          return { error: new Error("La compra se registró, pero no se pudo activar la membresía del recolector.") };
        }
      }
      if (usarGemas) window.dispatchEvent(new Event("tz-gemas-cambio"));

      await refresh();
      return { error: null };
    },
    [refresh]
  );

  // Aprobar una petición 'pendiente' desde el Centro de Peticiones —
  // `recolector` viene de la lista `usuarios` que ya tiene cargada
  // PeticionesModal (no hace falta un fetch aparte).
  const aprobarPeticion = useCallback(
    async (peticion) => {
      // El comprobante privado se copia a los de ventas (Historial de ventas).
      const { url } = await copiarComprobantePrivado(peticion.comprobante_url, `admin/recolector-${peticion.recolector_id}`);
      const { error: beneficioError, vence } = await aplicarBeneficio(peticion.id, url || null);
      if (beneficioError) return { error: beneficioError };

      await refresh();
      // El nuevo vencimiento: para el resumen de la boleta por WhatsApp.
      return { error: null, vence };
    },
    [refresh]
  );

  const rechazarPeticion = useCallback(
    async (id) => {
      const { error: updateError } = await supabase
        .from("peticiones_recarga_recolector")
        .update({ estado: ESTADO_RECARGA_RECHAZADO, resuelto_at: new Date().toISOString() })
        .eq("id", id);
      if (!updateError) await refresh();
      return { error: updateError };
    },
    [refresh]
  );

  const pendientes = peticiones.filter((p) => p.estado === ESTADO_RECARGA_PENDIENTE);

  return {
    peticiones,
    pendientes,
    loading,
    error,
    refresh,
    crearPeticion,
    aprobarPeticion,
    rechazarPeticion,
  };
}
