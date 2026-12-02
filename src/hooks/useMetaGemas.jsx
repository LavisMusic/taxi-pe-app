import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import MetaGemasModal from "../components/MetaGemasModal";

// Meta de gemas del conductor o del recolector (20261214100000).
// Devuelve { abrirMeta, modalMeta }: abrirMeta() la muestra desde la tarjeta
// de gemas; la primera vez que entra con las gemas activas se abre sola con
// la explicación (se recuerda en este navegador, por cuenta).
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
  const clave = cuentaId ? `tz-meta-gemas-intro-${rol}-${cuentaId}` : null;

  useEffect(() => {
    if (!clave || !activo) return undefined;
    let visto = false;
    try {
      visto = window.localStorage.getItem(clave) === "1";
    } catch {
      visto = false;
    }
    if (visto) return undefined;
    const t = setTimeout(() => setModo((m) => m || "intro"), 1800);
    return () => clearTimeout(t);
  }, [clave, activo]);

  const cerrar = () => {
    if (modo === "intro" && clave) {
      try {
        window.localStorage.setItem(clave, "1");
      } catch {
        // Sin almacenamiento: se vuelve a explicar la próxima vez.
      }
    }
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
    />
  ) : null;

  return { abrirMeta: () => setModo("ver"), modalMeta, montoMeta };
}
