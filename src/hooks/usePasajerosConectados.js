import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { CANAL_PRESENCIA_PASAJEROS } from "../lib/presencia";

// Se suscribe al canal de Presencia de Pasajeros (ver
// usePasajeroPresenciaTrack.js) SIN trackearse a sí mismo — solo escucha
// el evento "sync" para reconstruir quién está conectado ahora mismo.
// Devuelve un array de `{ usuarioId, nombreUsuario }`.
//
// UNA sola suscripción compartida por toda la app: supabase.channel() con
// el mismo nombre devuelve el MISMO canal, y si una segunda pantalla (la
// bandeja de Mensajes y la lista de clientes frecuentes a la vez) le
// agregaba su `on("presence")` después del subscribe, Supabase lanzaba
// «cannot add presence callbacks … after subscribe()» y rompía el chat.
let canal = null;
let lista = [];
const oyentes = new Set();

function conectar() {
  if (canal) return;
  canal = supabase.channel(CANAL_PRESENCIA_PASAJEROS);
  const sincronizar = () => {
    const estado = canal.presenceState();
    lista = Object.values(estado)
      .map((metas) => metas[0])
      .filter(Boolean)
      .map((meta) => ({ usuarioId: String(meta.usuario_id), nombreUsuario: meta.nombre_usuario ?? null }));
    oyentes.forEach((f) => f(lista));
  };
  try {
    canal.on("presence", { event: "sync" }, sincronizar);
    canal.subscribe();
  } catch {
    // El canal ya estaba suscrito por otro lado (p. ej. quien se trackea):
    // se lee su estado en cada cambio de quien sí escucha.
  }
}

export function usePasajerosConectados() {
  const [conectados, setConectados] = useState(lista);
  useEffect(() => {
    conectar();
    oyentes.add(setConectados);
    setConectados(lista);
    return () => {
      // El canal queda abierto (es uno solo y liviano): cerrarlo y volver a
      // abrirlo enseguida chocaba con el mismo error.
      oyentes.delete(setConectados);
    };
  }, []);
  return conectados;
}
