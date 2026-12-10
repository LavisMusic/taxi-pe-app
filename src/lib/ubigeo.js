import { useEffect, useState } from "react";
import { direccionDe } from "./direccionGoogle";

// Departamento › Provincia › Distrito con los ubigeos del INEI — MISMO
// archivo en Taxi-PE y Caja (src/lib/ubigeo.js).
//
// Un lugar se guarda como su código de ubigeo y el filtro trabaja por
// PREFIJO: "" = todo el Perú, "12" = Junín, "1203" = Chanchamayo,
// "120305" = San Ramón. Así «Todo Junín» es simplemente ubigeo que
// empieza con "12".
//
//   cargarUbigeo() / useUbigeo()  → índice (la lista va aparte, se carga
//                                   recién cuando hace falta)
//   lugarDe(ind, cod)             → { dep, prov, dist } (nodos con nombre)
//   etiquetaUbigeo(ind, cod)      → «Junín › Chanchamayo › San Ramón»
//   ubigeoDePunto(client, lat, lng) → código de distrito de un punto
//     (con la dirección de Google si está; si no, la capital de distrito
//     más cercana).

let promesa = null;
let indice = null;

export function normalizarNombre(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[-–.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function armar(datos) {
  const porCod = new Map();
  const deps = datos.map(([cod, nombre, provs]) => {
    const dep = { cod, nombre, nivel: "dep", provs: [] };
    porCod.set(cod, dep);
    dep.provs = provs.map(([pc, pn, dists]) => {
      const prov = { cod: pc, nombre: pn, nivel: "prov", dep, dists: [] };
      porCod.set(pc, prov);
      prov.dists = dists.map(([dc, dn, lat, lon]) => {
        const dist = { cod: dc, nombre: dn, nivel: "dist", prov, dep, lat, lon, clave: normalizarNombre(dn) };
        porCod.set(dc, dist);
        return dist;
      });
      return prov;
    });
    return dep;
  });
  const distritos = deps.flatMap((d) => d.provs.flatMap((p) => p.dists));
  return { deps, porCod, distritos };
}

export function cargarUbigeo() {
  if (indice) return Promise.resolve(indice);
  if (!promesa) {
    promesa = import("./ubigeoDatos.js")
      .then((m) => {
        indice = armar(m.default);
        return indice;
      })
      .catch((e) => {
        promesa = null;
        throw e;
      });
  }
  return promesa;
}

export function useUbigeo() {
  const [ind, setInd] = useState(indice);
  useEffect(() => {
    if (ind) return undefined;
    let vivo = true;
    cargarUbigeo()
      .then((i) => vivo && setInd(i))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [ind]);
  return ind;
}

export function lugarDe(ind, cod) {
  const c = String(cod || "");
  if (!ind || !c) return { dep: null, prov: null, dist: null };
  return {
    dep: ind.porCod.get(c.slice(0, 2)) || null,
    prov: c.length >= 4 ? ind.porCod.get(c.slice(0, 4)) || null : null,
    dist: c.length >= 6 ? ind.porCod.get(c.slice(0, 6)) || null : null,
  };
}

// Sin repetir: «Lima › Lima › Lima» queda «Lima».
export function etiquetaUbigeo(ind, cod, { todo = "Todo el Perú", corta = false } = {}) {
  if (!cod) return todo;
  const { dep, prov, dist } = lugarDe(ind, cod);
  const partes = [dep?.nombre, prov?.nombre, dist?.nombre].filter(Boolean);
  const sinRepetir = partes.filter((p, i) => i === 0 || normalizarNombre(p) !== normalizarNombre(partes[i - 1]));
  if (!sinRepetir.length) return todo;
  return (corta ? sinRepetir.slice(-2) : sinRepetir).join(" › ");
}

// El nombre más concreto del lugar (para textos cortos y búsquedas).
export function nombreUbigeo(ind, cod) {
  const { dep, prov, dist } = lugarDe(ind, cod);
  return (dist || prov || dep)?.nombre || "";
}

// Centro aproximado del lugar: la capital del distrito (o de la provincia
// / departamento, que es su primer distrito).
export function centroUbigeo(ind, cod) {
  const { dep, prov, dist } = lugarDe(ind, cod);
  const d = dist || prov?.dists?.[0] || dep?.provs?.[0]?.dists?.[0];
  return d && d.lat != null ? { lat: d.lat, lon: d.lon } : null;
}

function km(aLat, aLng, bLat, bLng) {
  const r = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}

function masCercano(lista, lat, lng) {
  let mejor = null;
  let dm = Infinity;
  for (const d of lista) {
    if (d.lat == null) continue;
    const k = km(lat, lng, d.lat, d.lon);
    if (k < dm) {
      dm = k;
      mejor = d;
    }
  }
  return mejor;
}

export function ubigeoMasCercano(ind, lat, lng) {
  if (!ind || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  return masCercano(ind.distritos, Number(lat), Number(lng))?.cod || null;
}

// La dirección de Google ({ departamento, provincia, distrito }) → ubigeo.
export function ubigeoDeDireccion(ind, dir, lat, lng) {
  if (!ind || !dir?.distrito) return null;
  const nd = normalizarNombre(dir.distrito);
  const ndep = normalizarNombre(dir.departamento);
  const nprov = normalizarNombre(dir.provincia);
  let cand = ind.distritos.filter((d) => d.clave === nd);
  if (!cand.length) return null;
  const conDep = cand.filter((d) => normalizarNombre(d.dep.nombre) === ndep);
  if (conDep.length) cand = conDep;
  const conProv = cand.filter((d) => normalizarNombre(d.prov.nombre) === nprov);
  if (conProv.length) cand = conProv;
  if (cand.length === 1) return cand[0].cod;
  return Number.isFinite(Number(lat)) ? masCercano(cand, Number(lat), Number(lng))?.cod || cand[0].cod : cand[0].cod;
}

export async function ubigeoDePunto(client, lat, lng) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  const ind = await cargarUbigeo().catch(() => null);
  if (!ind) return null;
  const dir = await direccionDe(client, lat, lng).catch(() => null);
  return ubigeoDeDireccion(ind, dir, lat, lng) || ubigeoMasCercano(ind, lat, lng);
}

// Completa el ubigeo de las filas con coordenadas que todavía no lo tienen
// (sucursales en la Caja, localidades en Taxi-PE). Una vez por sesión y
// tabla; no espera a nadie (si algo falla, se intenta la próxima vez).
const completadas = new Set();
// `guardar(id, cod)`: otra forma de escribir (p. ej. una función de la
// base); por defecto, update de la tabla.
export async function completarUbigeos(client, tabla, filas, { lat = "lat", lng = "lng", guardar = null } = {}) {
  const faltan = (filas || []).filter((f) => !f.ubigeo && f[lat] != null && f[lng] != null);
  if (!faltan.length || completadas.has(tabla)) return [];
  completadas.add(tabla);
  const hechas = [];
  for (const f of faltan.slice(0, 40)) {
    const cod = await ubigeoDePunto(client, Number(f[lat]), Number(f[lng]));
    if (!cod) continue;
    const { error } = guardar
      ? await guardar(f.id, cod)
      : await client.from(tabla).update({ ubigeo: cod }).eq("id", f.id);
    if (!error) hechas.push({ id: f.id, ubigeo: cod });
  }
  return hechas;
}
