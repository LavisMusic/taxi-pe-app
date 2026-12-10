import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";

// Distritos (ubigeo del INEI) con cuentas: donde salen conductores y las
// localidades que creó el admin. Es lo único que muestran el filtro del
// pasajero, los formularios de registro y las zonas de trabajo.
// null mientras carga (o si la base todavía no tiene la función).
export function useUbigeosConCuentas() {
  const [ubigeos, setUbigeos] = useState(null);
  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_ubigeos_con_cuentas").then(({ data }) => {
      if (vivo && Array.isArray(data)) setUbigeos([...new Set(data.map((f) => f.ubigeo).filter(Boolean))]);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return ubigeos;
}

// Zonas en las que sale un conductor (vista conductores_publicos): sin la
// columna `zonas` (migración 20270102100000 sin correr), su distrito.
export function zonasDe(c) {
  return Array.isArray(c?.zonas) && c.zonas.length ? c.zonas : c?.ubigeo ? [String(c.ubigeo)] : [];
}
