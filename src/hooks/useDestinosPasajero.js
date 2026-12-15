import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

// Casa, Trabajo y destinos frecuentes del pasajero (migración
// 20270104100000): chips debajo del buscador del radar. Se guardan en su
// cuenta. Sin la migración las funciones fallan y los chips no aparecen.
const VACIO = { casa: null, trabajo: null, frecuentes: [] };

export function useDestinosPasajero(activo) {
  const [datos, setDatos] = useState(VACIO);

  const cargar = useCallback(async () => {
    if (!activo) return;
    const { data, error } = await supabase.rpc("taxi_mis_destinos");
    if (error || !data) return;
    setDatos({
      casa: data.casa || null,
      trabajo: data.trabajo || null,
      frecuentes: Array.isArray(data.frecuentes) ? data.frecuentes : [],
    });
  }, [activo]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const borrar = async (id) => {
    setDatos((d) => ({
      casa: d.casa?.id === id ? null : d.casa,
      trabajo: d.trabajo?.id === id ? null : d.trabajo,
      frecuentes: d.frecuentes.filter((f) => f.id !== id),
    }));
    const { error } = await supabase.rpc("taxi_borrar_destino", { p_id: id });
    if (error) cargar();
    return error || null;
  };

  // tipo: 'casa' | 'trabajo'; punto: { lat, lon, nombre }.
  const fijar = async (tipo, punto) => {
    const { error } = await supabase.rpc("taxi_fijar_destino", {
      p_tipo: tipo,
      p_nombre: punto.nombre || "",
      p_lat: punto.lat,
      p_lng: punto.lon,
    });
    if (!error) cargar();
    return error || null;
  };

  return { ...datos, borrar, fijar };
}

// Cada viaje pedido con un destino suma un uso (HomePage, al contactar).
export function registrarDestino(destino) {
  if (!destino || !Number.isFinite(Number(destino.lat)) || !Number.isFinite(Number(destino.lon))) return;
  supabase
    .rpc("taxi_registrar_destino", { p_nombre: destino.nombre || "", p_lat: Number(destino.lat), p_lng: Number(destino.lon) })
    .then(({ error }) => {
      if (error) console.warn("No se guardó el destino frecuente:", error.message);
    });
}
