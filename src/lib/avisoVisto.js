import { supabase } from "../supabaseClient";

/* Avisos que, con «Entendido», no vuelven a salir para esa cuenta en
   ningún dispositivo (tabla avisos_vistos) — MISMO archivo en Taxi-PE y
   Caja (src/lib/avisoVisto.js). Cerrar el aviso sin «Entendido» solo lo
   calla en esta sesión de la pestaña (vuelve a salir en la próxima).
   localStorage guarda una copia para no consultar la base cada vez. */

const local = (aviso, cuenta) => `tz-aviso-visto-${aviso}-${cuenta}`;
const deSesion = (aviso, cuenta) => `tz-aviso-cerrado-${aviso}-${cuenta}`;

function leer(st, k) {
  try {
    return window[st].getItem(k) === "1";
  } catch {
    return false;
  }
}
function guardar(st, k) {
  try {
    window[st].setItem(k, "1");
  } catch {
    // sin almacenamiento: se consulta la base
  }
}

// ¿Hay que mostrarlo? (false si ya dio «Entendido» o lo cerró en esta sesión).
export async function debeMostrarAviso(aviso, cuenta) {
  if (!cuenta) return false;
  if (leer("localStorage", local(aviso, cuenta)) || leer("sessionStorage", deSesion(aviso, cuenta))) return false;
  const { data, error } = await supabase.from("avisos_vistos").select("aviso").eq("aviso", aviso).maybeSingle();
  if (!error && data) {
    guardar("localStorage", local(aviso, cuenta));
    return false;
  }
  return true;
}

// «Entendido»: no vuelve a salir para esta cuenta.
export function marcarAvisoEntendido(aviso, cuenta) {
  if (!cuenta) return;
  guardar("localStorage", local(aviso, cuenta));
  supabase.rpc("marcar_aviso_visto", { p_aviso: aviso }).then(
    () => {},
    () => {}
  );
}

// Cerrado sin «Entendido»: se calla hasta la próxima sesión.
export function marcarAvisoCerrado(aviso, cuenta) {
  if (cuenta) guardar("sessionStorage", deSesion(aviso, cuenta));
}
