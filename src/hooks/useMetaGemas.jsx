import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import MetaGemasModal from "../components/MetaGemasModal";
import { debeMostrarAviso, marcarAvisoCerrado, marcarAvisoEntendido } from "../lib/avisoVisto";

// Meta de gemas del conductor o del recolector (20261214100000).
// Devuelve { abrirMeta, modalMeta }: abrirMeta() la muestra desde la tarjeta
// de gemas; al entrar con las gemas activas se abre sola con la explicación
// hasta que la cuenta da «Entendido» (en cualquier dispositivo); cerrarla
// sin «Entendido» la calla solo en esta sesión.
// onCanjear: si llegó a su meta y su membresía vence en `diasCanje` días o
// menos (o está en días de gracia), el modal muestra "Canjear mis gemas".
export function useMetaGemas({ rol, cuentaId, activo, onCanjear, diasCanje = 3 }) {
  const [modo, setModo] = useState(null); // "ver" | "intro" | null
  // Descuento (S/) del tramo de su meta, para la tarjeta de gemas.
  const [montoMeta, setMontoMeta] = useState(null);
  useEffect(() => {
    if (!cuentaId || !activo) return undefined;
    let vigente = true;
    const leer = () =>
      supabase.rpc("taxi_gemas_meta", { p_rol: rol }).then(({ data, error }) => {
        if (!vigente) return;
        const t = !error && data ? (data.tramos || []).find((x) => Number(x.gemas) === Number(data.meta)) : null;
        setMontoMeta(t ? Number(t.monto) : null);
      });
    leer();
    window.addEventListener("tz-gemas-cambio", leer);
    return () => {
      vigente = false;
      window.removeEventListener("tz-gemas-cambio", leer);
    };
  }, [rol, cuentaId, activo]);
  const aviso = `meta-gemas-${rol}`;

  useEffect(() => {
    if (!cuentaId || !activo) return undefined;
    let vivo = true;
    let t = null;
    debeMostrarAviso(aviso, cuentaId).then((si) => {
      if (vivo && si) t = setTimeout(() => setModo((m) => m || "intro"), 1800);
    });
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [aviso, cuentaId, activo]);

  const cerrar = () => {
    if (modo === "intro") marcarAvisoCerrado(aviso, cuentaId);
    setModo(null);
  };
  const entendido = () => {
    marcarAvisoEntendido(aviso, cuentaId);
    setModo(null);
  };

  const modalMeta = modo ? (
    <MetaGemasModal
      color="verde"
      periodo="membresía"
      intro={modo === "intro"}
      diasCanje={diasCanje}
      onCanjear={
        onCanjear
          ? () => {
              cerrar();
              onCanjear();
            }
          : undefined
      }
      cargar={async () => {
        const { data, error } = await supabase.rpc("taxi_gemas_meta", { p_rol: rol });
        if (error) throw new Error(error.message);
        return data;
      }}
      subir={async (gemas) => {
        const { error } = await supabase.rpc("taxi_gemas_subir_meta", { p_rol: rol, p_gemas: gemas });
        if (error) throw new Error(error.message);
        window.dispatchEvent(new Event("tz-gemas-cambio"));
      }}
      onClose={cerrar}
      onEntendido={entendido}
    />
  ) : null;

  return { abrirMeta: () => setModo("ver"), modalMeta, montoMeta };
}
