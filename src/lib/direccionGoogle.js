import { useEffect, useState } from "react";
import { GOOGLE_ACTIVO } from "./googleMapas";

// Dirección real de un punto con Google (Edge Function direccion-google) —
// MISMO archivo en Taxi-PE y Caja (src/lib/direccionGoogle.js).
//
//   direccionDe(client, lat, lng) → { calle, distrito, provincia,
//     departamento, texto, place_id } o null (sin Google, sin sesión, etc.).
//   useDireccion(client, punto) → lo mismo como hook (null mientras busca).
//   textoCompleto(d) → «Junín, Chanchamayo, San Ramón, Jr. Junín 245»
//   textoCorto(d)    → «Jr. Junín 245, San Ramón»
//
// Solo se usa junto a mapas de Google (condiciones de Google): sin la clave
// del navegador (mapas en Leaflet) devuelve null.
// Lo ya preguntado se guarda en este navegador (redondeo ~11 m, hasta 30
// días) para no volver a pagar el mismo punto.

const PREFIJO = "tz-dir-g:";
const DURA_MS = 30 * 24 * 60 * 60 * 1000;
const memoria = new Map();
const enCurso = new Map();

const claveDe = (lat, lng) => `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;

function leer(k) {
  if (memoria.has(k)) return memoria.get(k);
  try {
    const v = JSON.parse(window.localStorage.getItem(PREFIJO + k) || "null");
    if (v && Date.now() - v.t < DURA_MS && v.d) {
      memoria.set(k, v.d);
      return v.d;
    }
  } catch {
    // Sin almacenamiento: se vuelve a preguntar.
  }
  return undefined;
}

function guardar(k, d) {
  memoria.set(k, d);
  try {
    window.localStorage.setItem(PREFIJO + k, JSON.stringify({ t: Date.now(), d }));
  } catch {
    // Sin almacenamiento: queda en memoria.
  }
}

export async function direccionDe(client, lat, lng) {
  if (!GOOGLE_ACTIVO || !client || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  const k = claveDe(lat, lng);
  const ya = leer(k);
  if (ya !== undefined) return ya;
  if (enCurso.has(k)) return enCurso.get(k);
  const p = (async () => {
    try {
      const { data, error } = await client.functions.invoke("direccion-google", {
        body: { lat: Number(lat), lng: Number(lng) },
      });
      if (error || !data?.direccion) return null;
      guardar(k, data.direccion);
      return data.direccion;
    } catch {
      return null;
    } finally {
      enCurso.delete(k);
    }
  })();
  enCurso.set(k, p);
  return p;
}

export function useDireccion(client, punto) {
  const lat = punto?.lat != null ? Number(punto.lat) : null;
  const lng = punto?.lng != null ? Number(punto.lng) : null;
  const k = lat != null && lng != null ? claveDe(lat, lng) : null;
  const [dir, setDir] = useState(() => (k ? leer(k) ?? null : null));
  useEffect(() => {
    if (!k) {
      setDir(null);
      return undefined;
    }
    let vivo = true;
    const ya = leer(k);
    if (ya !== undefined) {
      setDir(ya);
      return undefined;
    }
    setDir(null);
    direccionDe(client, lat, lng).then((d) => {
      if (vivo) setDir(d);
    });
    return () => {
      vivo = false;
    };
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return dir;
}

// Sin repetir (en provincias, distrito y provincia suelen llamarse igual
// que el departamento: «Lima, Lima, Lima»).
function unicos(partes) {
  const vistos = new Set();
  return partes.filter((p) => {
    const t = String(p || "").trim();
    if (!t) return false;
    const n = t.toLowerCase();
    if (vistos.has(n)) return false;
    vistos.add(n);
    return true;
  });
}

export function textoCompleto(d) {
  if (!d) return "";
  const t = unicos([d.departamento, d.provincia, d.distrito, d.calle]).join(", ");
  return t || d.texto || "";
}

export function textoCorto(d) {
  if (!d) return "";
  const t = unicos([d.calle, d.distrito]).join(", ");
  return t || d.texto || "";
}
