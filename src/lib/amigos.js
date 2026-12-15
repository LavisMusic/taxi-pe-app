import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

// Amigos pasajero ↔ conductor (migración 20270110100000). Una sola lista
// compartida por toda la app (se lee una vez y se actualiza en vivo con los
// cambios de taxi_amistades); cada pantalla la usa con useAmigos().
//
// Cada amigo: { id, estado: 'pendiente'|'aceptada', yo_envie, otro_id,
// nombre, nombre_usuario, foto_url, activo, desde }.

let lista = [];
let cargada = false;
let canal = null;
let usuarioActual = null;
const oyentes = new Set();
const avisar = () => oyentes.forEach((f) => f(lista));

async function leer() {
  const { data, error } = await supabase.rpc("taxi_mis_amigos");
  if (error) return;
  lista = Array.isArray(data) ? data : [];
  cargada = true;
  avisar();
}

function conectar(usuarioId) {
  if (usuarioActual === usuarioId && canal) return;
  if (canal) supabase.removeChannel(canal);
  usuarioActual = usuarioId;
  lista = [];
  cargada = false;
  leer();
  // RLS deja ver solo las filas propias: cualquier cambio se vuelve a leer.
  canal = supabase
    .channel(`amigos-${usuarioId}-${Math.random().toString(36).slice(2, 8)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "taxi_amistades" }, () => leer())
    .subscribe();
}

export function refrescarAmigos() {
  return leer();
}

export function useAmigos(usuarioId) {
  const [valor, setValor] = useState(lista);
  useEffect(() => {
    if (!usuarioId) return undefined;
    conectar(usuarioId);
    oyentes.add(setValor);
    setValor(lista);
    // Los conductores amigos cambian de estado (Activo/Ocupado): cada minuto.
    const t = setInterval(leer, 60000);
    return () => {
      oyentes.delete(setValor);
      clearInterval(t);
    };
  }, [usuarioId]);
  return valor;
}

export const amigosCargados = () => cargada;

// 'ninguna' | 'enviada' | 'recibida' | 'amigos'
export function relacionCon(amigos, otroId) {
  const a = amigos.find((x) => String(x.otro_id) === String(otroId));
  if (!a) return { estado: "ninguna", fila: null };
  if (a.estado === "aceptada") return { estado: "amigos", fila: a };
  return { estado: a.yo_envie ? "enviada" : "recibida", fila: a };
}

const TEXTOS_ENVIO = {
  sin_calificar: "Primero califícalo: la solicitud se manda después de un viaje calificado.",
  ya_enviada: "Ya le enviaste una solicitud.",
  ya_amigos: "Ya son amigos.",
  invalido: "No se pudo enviar la solicitud.",
};

export async function enviarSolicitud(otroId) {
  const { data, error } = await supabase.rpc("taxi_amistad_enviar", { p_otro: otroId });
  if (error) return { error: "No se pudo enviar la solicitud. Intenta de nuevo." };
  await leer();
  const s = data?.status;
  if (s === "enviada" || s === "aceptada") return { status: s };
  return { error: TEXTOS_ENVIO[s] || TEXTOS_ENVIO.invalido, status: s };
}

export async function responderSolicitud(id, aceptar) {
  const { data, error } = await supabase.rpc("taxi_amistad_responder", { p_id: id, p_aceptar: aceptar });
  await leer();
  if (error) return { error: "No se pudo responder. Intenta de nuevo." };
  return { status: data?.status };
}

export async function eliminarAmistad(otroId) {
  const { error } = await supabase.rpc("taxi_amistad_eliminar", { p_otro: otroId });
  await leer();
  return error ? { error: "No se pudo eliminar. Intenta de nuevo." } : { status: "eliminada" };
}

export async function avisarAmigos() {
  const { data, error } = await supabase.rpc("taxi_amigos_avisar");
  if (error) return { error: "No se pudo avisar. Intenta de nuevo." };
  const s = data?.status;
  if (s === "ok") return { ok: true, texto: `Listo: avisamos a ${data.enviados} amigo${data.enviados === 1 ? "" : "s"}.` };
  if (s === "espera") return { error: `Ya avisaste hace poco: podrás volver a hacerlo en ${data.min} min.` };
  if (s === "no_activo") return { error: "Ponte en Activo para avisarles que estás disponible." };
  if (s === "sin_amigos") return { error: "Todavía no tienes amigos a quienes avisar." };
  return { error: "No se pudo avisar." };
}
