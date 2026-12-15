import { useCallback, useEffect, useState } from "react";

const PREFIJO = "tz-bienvenida-neon-";

// Decide si a ESTE usuario le toca ver la Animación de Bienvenida — MISMO
// archivo en Taxi-PE y Caja (src/hooks/useBienvenidaNeon.js).
//
// Pedido (13-dic): la bienvenida sale SOLO al iniciar sesión. No al
// recargar, ni al volver a una pestaña después de un rato en otra, ni al
// reabrir la app con la sesión todavía abierta. Antes vivía en
// sessionStorage y se marcaba al TERMINAR la animación: si Safari
// recargaba la pestaña al volver (sobre todo en modo privado) o se salía
// a mitad de la animación, volvía a salir.
//
// Ahora:
// - lo visto se guarda en localStorage por cuenta (`storageKey`, el id) y
//   apenas EMPIEZA a mostrarse;
// - al iniciar sesión se borra lo de esa cuenta (reiniciarBienvenidas(id),
//   desde el login) y al cerrar sesión también: el próximo ingreso la
//   vuelve a mostrar.
// `disponible` es aparte porque suele depender de datos que todavía
// están cargando — mientras no haya nada que mostrar, no se "gasta".
//
// Empieza asumiendo "ya vista" a propósito: así no se alcanza a pintar
// un frame de animación antes de poder leer el storage.
function yaSeVio(clave) {
  try {
    if (window.localStorage.getItem(PREFIJO + clave) === "1") return true;
    // Marca de la versión anterior (por pestaña): se pasa a la nueva.
    if (window.sessionStorage.getItem(PREFIJO + clave) === "1") {
      window.localStorage.setItem(PREFIJO + clave, "1");
      return true;
    }
    return false;
  } catch {
    // Storage bloqueado: mejor no mostrarla a que rompa algo.
    return true;
  }
}

function guardarVista(clave) {
  try {
    window.localStorage.setItem(PREFIJO + clave, "1");
  } catch {
    // No es crítico.
  }
}

export function useBienvenidaNeon(storageKey, disponible) {
  const [yaVista, setYaVista] = useState(true);

  useEffect(() => {
    if (!storageKey) return;
    setYaVista(yaSeVio(storageKey));
  }, [storageKey]);

  const mostrar = !!disponible && !!storageKey && !yaVista;

  // Se guarda apenas empieza: recargar o volver a la pestaña a mitad de la
  // animación ya no la repite.
  useEffect(() => {
    if (mostrar) guardarVista(storageKey);
  }, [mostrar, storageKey]);

  const marcarVista = useCallback(() => {
    if (!storageKey) return;
    setYaVista(true);
    guardarVista(storageKey);
  }, [storageKey]);

  return { mostrar, marcarVista };
}

// Al iniciar o cerrar sesión: la próxima vez que esa cuenta entre vuelve a
// ver su bienvenida. Con `clave` (el id de la cuenta) solo la de esa
// cuenta — las de otras cuentas abiertas en otras pestañas no se tocan;
// sin `clave`, todas.
export function reiniciarBienvenidas(clave = null) {
  for (const s of ["localStorage", "sessionStorage"]) {
    try {
      const st = window[s];
      Object.keys(st)
        .filter((k) => (clave ? k === PREFIJO + clave : k.startsWith(PREFIJO)))
        .forEach((k) => st.removeItem(k));
    } catch {
      // Storage bloqueado: nada que limpiar.
    }
  }
}
