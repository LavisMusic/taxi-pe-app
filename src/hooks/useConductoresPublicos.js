import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { subscribeTable } from "../lib/realtime";
import { ESTADO_CONDUCTOR_ACTIVO, ESTADO_CONDUCTOR_OCUPADO } from "../lib/taxiEnums";

// Fetch público (sin sesión) para la Home del pasajero.
//
// Filtros hechos en la query — no en el render:
//   1) .in("estado", [activo, ocupado]) — un conductor 'desconectado'
//      (o 'pendiente'/'rechazado') nunca sale del servidor.
//   2) Sin filtro de `aprobado`: un conductor con la cuenta temporal o en
//      revisión también trabaja (como Económico) y sale en la Home.
//   3) select() explícito SIN `creditos` ni `vencimiento_suscripcion`
//      — privacidad real, esos campos ni siquiera llegan al navegador,
//      no es solo "no mostrarlos" en la tarjeta.
const COLS_PUBLICOS =
  "id, nombre, placa, foto_url, foto_portada_url, descripcion, estado, categoria_id, localidad, ubigeo, nivel_servicio, subgrupo_id, asientos_totales, asientos_ocupados, ultima_actualizacion, ultima_lat, ultima_lng, aprobado";
const leerPublicos = (cols) =>
  supabase.from("conductores_publicos").select(cols).in("estado", [ESTADO_CONDUCTOR_ACTIVO, ESTADO_CONDUCTOR_OCUPADO]);

export function useConductoresPublicos() {
  const [conductores, setConductores] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Bug reportado: cada evento de Realtime volvía a mostrar la
  // pantalla completa "Buscando conductores…" — porque `refresh()`
  // prendía `loading` en CADA llamada, no solo la primera. Con esto,
  // un conductor que pasa de Libre a En Carrera actualiza el DOM al
  // toque sin tapar la lista con el spinner de nuevo.
  const yaCargoUnaVez = useRef(false);

  const refresh = useCallback(async () => {
    if (!yaCargoUnaVez.current) setLoading(true);
    setError("");
    const [conductoresRes, categoriasRes] = await Promise.all([
      // Vista pública (migración 20261104110000): solo lo del directorio,
      // sin teléfono ni saldo, y la ubicación solo si es reciente.
      // `zonas` (20270102100000): zonas de trabajo en las que sale.
      leerPublicos(`${COLS_PUBLICOS}, zonas`).then((r) =>
        r.error && /zonas/.test(r.error.message || "") ? leerPublicos(COLS_PUBLICOS) : r
      ),
      supabase.from("categorias").select("id, nombre, orden, icono_url").order("orden", { ascending: true }),
    ]);

    if (conductoresRes.error || categoriasRes.error) {
      setError("No se pudo cargar el directorio de conductores.");
    } else {
      // Conductores Fantasma: mismo bug ya resuelto en useRadarPublico.js
      // y en rpc_conductores_para_reparto — un conductor que cerró la
      // app de golpe (se quedó sin señal, mató el proceso, etc.) sin
      // pasar por el apagado limpio queda con 'estado' activo/ocupado en
      // la base indefinidamente. Si no actualizó `ultima_actualizacion`
      // en los últimos 2 minutos, no está realmente conectado — no debe
      // aparecer en el catálogo del pasajero.
      const dosMinAtras = Date.now() - 2 * 60 * 1000;
      const vivos = (conductoresRes.data ?? []).filter(
        (c) => c.ultima_actualizacion && new Date(c.ultima_actualizacion).getTime() >= dosMinAtras
      );
      setConductores(vivos);
      setCategorias(categoriasRes.data ?? []);
    }
    yaCargoUnaVez.current = true;
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Un pasajero mirando la Home tiene que ver "Libre" <-> "En carrera"
  // en vivo, sin F5 — mismo canal que useConductores.js, esta vez del
  // lado público.
  useEffect(() => subscribeTable("conductores", () => refresh()), [refresh]);

  // Cuando un conductor se DESCONECTA su fila deja de ser pública y
  // Realtime ya no avisa (tanda 3b) — la base manda además un aviso
  // propio por este canal (solo el id) y con eso se vuelve a pedir la
  // lista. Ver migración 20261013110000_aviso_publico_conductores.sql.
  useEffect(() => {
    const channel = supabase
      .channel("conductores-publico")
      .on("broadcast", { event: "cambio" }, () => refresh())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [refresh]);

  // Fix Contador Congelado (Fase 5): la publicación de Realtime de
  // `conductores` ya está confirmada activa — el "stale" reportado
  // específicamente en pestañas de escritorio dejadas abiertas mucho
  // tiempo encaja con un patrón conocido de los WebSockets de Supabase
  // Realtime: pueden desconectarse en silencio (suspensión del SO,
  // cambio de red, laptop que durmió) SIN disparar ningún evento de
  // error visible — el canal queda "suscrito" en apariencia, pero
  // ningún evento nuevo vuelve a llegar nunca. Un celular tiende a
  // recargar la pestaña solo con más frecuencia (background del
  // navegador/app), lo que disimula el mismo bug — por eso se nota más
  // en PC. Este listener es la red de seguridad: sin importar qué le
  // pasó al WebSocket mientras la pestaña estuvo en segundo plano, un
  // refresh manual (fetch normal, no depende de Realtime) corre apenas
  // el pasajero vuelve a mirarla.
  useEffect(() => {
    const alVolverVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", alVolverVisible);
    return () => document.removeEventListener("visibilitychange", alVolverVisible);
  }, [refresh]);

  return { conductores, categorias, loading, error, refresh };
}
