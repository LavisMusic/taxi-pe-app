import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// Google Maps — MISMO archivo en Taxi-PE (src/lib/googleMapas.js) y Caja
// (src/lib/googleMapas.js): mantener las dos copias iguales.
//
// - Clave del navegador (VITE_GOOGLE_MAPS_KEY): restringida por dominio,
//   solo Maps JavaScript + Places. Sin clave, los mapas siguen con Leaflet
//   + Mapbox como antes (y sin ruta por calles: Google solo permite mostrar
//   sus rutas sobre sus propios mapas).
// - Map ID (VITE_GOOGLE_MAP_ID): el estilo oscuro del mapa.
// - Las rutas salen de la Edge Function `ruta-google` (clave de servidor,
//   nunca en el frontend).

export const GOOGLE_MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY || "";
export const GOOGLE_MAP_ID = import.meta.env.VITE_GOOGLE_MAP_ID || "6cc6bfbf93959bbd1981a888";
export const GOOGLE_ACTIVO = !!GOOGLE_MAPS_KEY;

// ---------- Carga del script (una sola vez) ---------------------------------

let promesa = null;
let rechazada = false; // la clave no sirve en este dominio (gm_authFailure)
const oyentes = new Set();

export function cargarGoogle() {
  if (!GOOGLE_ACTIVO || rechazada) return Promise.reject(new Error("Google Maps no disponible"));
  if (promesa) return promesa;
  promesa = new Promise((resolver, rechazar) => {
    if (window.google?.maps?.importLibrary) {
      resolver(window.google);
      return;
    }
    const cb = "__tzGoogleListo";
    window[cb] = () => resolver(window.google);
    // Clave rechazada (dominio no permitido, facturación, etc.): Google lo
    // avisa por este callback global; los mapas vuelven a Leaflet.
    window.gm_authFailure = () => {
      rechazada = true;
      oyentes.forEach((f) => f());
    };
    const s = document.createElement("script");
    s.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}` +
      `&v=weekly&loading=async&language=es&region=PE&callback=${cb}`;
    s.async = true;
    s.onerror = () => {
      promesa = null;
      rechazar(new Error("No cargó Google Maps"));
    };
    document.head.appendChild(s);
  }).then(async (g) => {
    await g.maps.importLibrary("maps");
    return g;
  });
  return promesa;
}

// Por qué no hay Google: 'sin_clave' (no se configuró), 'rechazada' (la
// clave no acepta esta dirección: p. ej. la IP de la WiFi al probar desde el
// celular) o null (sí hay).
export function motivoSinGoogle() {
  if (!GOOGLE_ACTIVO) return "sin_clave";
  if (rechazada) return "rechazada";
  return null;
}

// 'no' (usar Leaflet) | 'cargando' | 'ok'
export function useGoogleMapas() {
  const [estado, setEstado] = useState(() => (!GOOGLE_ACTIVO || rechazada ? "no" : window.google?.maps?.Map ? "ok" : "cargando"));
  useEffect(() => {
    if (estado === "no") return undefined;
    let vivo = true;
    const caer = () => vivo && setEstado("no");
    oyentes.add(caer);
    cargarGoogle().then(
      () => vivo && !rechazada && setEstado("ok"),
      caer
    );
    return () => {
      vivo = false;
      oyentes.delete(caer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return estado;
}

// ---------- Geometría ----------------------------------------------------------

// Polilínea codificada de Google → [{lat, lng}].
export function decodificarPolilinea(txt) {
  const puntos = [];
  if (!txt) return puntos;
  let i = 0;
  let lat = 0;
  let lng = 0;
  while (i < txt.length) {
    for (const eje of [0, 1]) {
      let res = 0;
      let corr = 0;
      let b;
      do {
        b = txt.charCodeAt(i++) - 63;
        res |= (b & 0x1f) << corr;
        corr += 5;
      } while (b >= 0x20 && i < txt.length + 1);
      const d = res & 1 ? ~(res >> 1) : res >> 1;
      if (eje === 0) lat += d;
      else lng += d;
    }
    puntos.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return puntos;
}

export function metros(a, b) {
  const r = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}

// Proyección local en metros (plana: alcanza para unas cuadras).
function plano(origen) {
  const kx = 111320 * Math.cos((origen.lat * Math.PI) / 180);
  return (p) => ({ x: (p.lng - origen.lng) * kx, y: (p.lat - origen.lat) * 110540 });
}

// El tramo más cercano a `p`: índice del segmento, distancia y el punto.
function masCercano(puntos, p) {
  const a2 = plano(p);
  let mejor = { i: 0, d: Infinity, t: 0 };
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = a2(puntos[i]);
    const b = a2(puntos[i + 1]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / l2)) : 0;
    const x = a.x + t * dx;
    const y = a.y + t * dy;
    const d = Math.hypot(x, y);
    if (d < mejor.d) mejor = { i, d, t };
  }
  return mejor;
}

export function distanciaARuta(puntos, p) {
  if (!p || !puntos || puntos.length < 2) return Infinity;
  return masCercano(puntos, p).d;
}

function largo(puntos) {
  let m = 0;
  for (let i = 1; i < puntos.length; i++) m += metros(puntos[i - 1], puntos[i]);
  return m;
}

// Lo que falta de la ruta desde donde está el vehículo: la línea arranca
// en el ícono (entre recálculos "sigue al ícono").
export function recortarRuta(puntos, desde) {
  if (!puntos || puntos.length < 2) return puntos || [];
  if (!desde) return puntos;
  const { i, d } = masCercano(puntos, desde);
  if (d > 120) return [desde, ...puntos]; // se salió: hasta el recálculo, conecta igual
  return [desde, ...puntos.slice(i + 1)];
}

export function textoMinutos(seg) {
  if (seg == null || !Number.isFinite(seg)) return "";
  const min = Math.max(1, Math.round(seg / 60));
  if (min < 60) return `~${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `~${h} h ${m} min` : `~${h} h`;
}

export function textoDistancia(m) {
  if (m == null || !Number.isFinite(m)) return "";
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

// ---------- Rutas (Edge Function ruta-google) ---------------------------------

// { origen, destino, paradas?, alternativas?, trafico? } → [ruta] | null
export async function pedirRutas(client, cuerpo) {
  try {
    const { data, error } = await Promise.race([
      client.functions.invoke("ruta-google", { body: cuerpo }),
      new Promise((r) => setTimeout(() => r({ data: null, error: new Error("tiempo") }), 15000)),
    ]);
    if (error || !data || !Array.isArray(data.rutas) || !data.rutas.length) return null;
    return data.rutas;
  } catch {
    return null;
  }
}

const cerca = (a, b, m) => !!(a && b && metros(a, b) <= m);
// Lo que se comparte por el canal va sin las indicaciones de voz.
const sinPasos = (r) => {
  if (!r?.pasos) return r;
  const { pasos: _pasos, ...resto } = r;
  return resto;
};

// Ruta de Google → lo que se dibuja y se comparte por el canal.
function armar(r, etapa, hasta, despues, fijada = false) {
  const tramo = Array.isArray(r.tramos) && r.tramos.length >= 2 ? r.tramos : null;
  return {
    polilinea: tramo ? tramo[0].polilinea : r.polilinea,
    previa: tramo ? tramo[1].polilinea : null,
    distancia_m: tramo ? tramo[0].distancia_m : r.distancia_m,
    duracion_s: tramo ? tramo[0].duracion_s : r.duracion_s,
    previa_s: tramo ? tramo[1].duracion_s : null,
    sin_trafico_s: tramo ? null : r.sin_trafico_s ?? null,
    descripcion: r.descripcion || "",
    // Indicaciones para la voz (solo el emisor; no van por el canal).
    pasos: Array.isArray(r.pasos) ? r.pasos : null,
    etapa,
    hasta,
    despues: despues || null,
    fijada,
    at: Date.now(),
  };
}

const MOVIDO_M = 150; // se movió ~150 m…
const CADA_MS = 60_000; // …o pasó 1 min (moviéndose)
const MIN_GAP_MS = 15_000;
const FUERA_M = 100; // con una ruta elegida: solo si se sale de ella…
const FUERA_VECES = 2; // …en dos lecturas seguidas (el GPS de una PC salta cientos de metros)
const ESPERA_AJENA_MS = 8_000;
const DESTINO_MOVIDO_M = 80; // el destino se mueve (pasajero / cliente en vivo)
// Sin ruta de Google todavía: no se dibuja la línea recta (para que no
// aparezca un instante antes de la de las calles) salvo que Google no
// responda en este tiempo.
const ESPERA_EMISOR_MS = 16_000;
const ESPERA_QUIEN_MIRA_MS = 26_000;
const FIJADA_VIGENTE_MS = 45 * 60_000;
const MAX_RUTAS = 3; // «Rutas»: hasta 3 opciones, sin repetidas
const MISMA_RUTA_M = 25; // dos rutas a menos de esto (en promedio) son la misma
const EN_USO_M = 60; // la en uso: la más parecida a la actual, si está a menos de esto

// Qué tan distinta es la ruta `b` de la `a` (promedio de metros de una
// muestra de puntos de `b` a la línea `a`): para seguir por la elegida.
function separacion(a, b) {
  if (!a?.length || !b?.length) return Infinity;
  const paso = Math.max(1, Math.floor(b.length / 20));
  let suma = 0;
  let n = 0;
  for (let i = 0; i < b.length; i += paso) {
    suma += Math.min(distanciaARuta(a, b[i]), 2000);
    n++;
  }
  return n ? suma / n : Infinity;
}

// La ruta elegida se recuerda (por entrega / viaje y etapa) aunque se
// cierre y se vuelva a abrir el mapa.
function guardarFijada(clave, r) {
  try {
    if (r) sessionStorage.setItem(clave, JSON.stringify(r));
    else sessionStorage.removeItem(clave);
  } catch {
    /* sin almacenamiento: solo no se recuerda */
  }
}
function leerFijada(clave) {
  try {
    const r = JSON.parse(sessionStorage.getItem(clave) || "null");
    return r && typeof r.polilinea === "string" && Date.now() - (r.fijada_at || 0) < FIJADA_VIGENTE_MS ? r : null;
  } catch {
    return null;
  }
}

// Ruta viva entre `desde` (el vehículo) y `hasta`, con un tramo previo
// opcional `despues` (p. ej. pasajero → destino) en la misma consulta.
// `etapa` (texto: 'recojo', 'destino'…): al cambiar, la ruta empieza de
// cero; si `hasta` se mueve (pasajero caminando) se recalcula como si el
// vehículo se hubiera movido.
//   - `emisor` (conductor / repartidor): la calcula y la comparte con
//     `alPublicar(payload)` — quien mira la recibe con `recibir(payload)`
//     sin gastar otra consulta.
//   - quien mira la calcula por su cuenta solo si nadie se la manda
//     (el conductor cerró el chat, etc.).
//   - `clave` (id de la entrega / viaje): recuerda la ruta elegida.
// Devuelve la vista recortada desde el vehículo y el tiempo que falta;
// `esperando`: todavía no llegó la de Google (no dibujar la recta).
export function useRutaViva({ client, activo, etapa: etapaBase = "", desde, hasta, despues = null, emisor = true, alPublicar, clave = null }) {
  const [ruta, setRuta] = useState(null);
  const [alternativas, setAlternativas] = useState(null); // null | 'cargando' | 'error' | [ruta]
  const [vencida, setVencida] = useState(false);
  const est = useRef({ calc: null, recibida: 0, vuelo: false, falla: 0, inicio: 0, fuera: 0 });
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const publicarRef = useRef(alPublicar);
  publicarRef.current = alPublicar;
  const rutaRef = useRef(null);
  rutaRef.current = ruta;
  const pos = useRef({ desde, hasta, despues });
  pos.current = { desde, hasta, despues };

  const etapa = activo && hasta ? `${etapaBase || "ruta"}|${despues ? "+" : ""}` : "";
  const etapaRef = useRef(etapa);
  etapaRef.current = etapa;
  const claveFija = clave && etapa ? `tz-ruta-fija:${clave}:${etapa}` : null;
  const claveFijaRef = useRef(claveFija);
  claveFijaRef.current = claveFija;

  // Etapa nueva (otro destino, ya recogió, se apagó): empieza de cero, o
  // con la ruta que se había elegido para esta etapa.
  useEffect(() => {
    const guardada = emisor && claveFija ? leerFijada(claveFija) : null;
    const inicial = guardada && guardada.etapa === etapa ? { ...guardada, at: Date.now() } : null;
    setRuta(inicial);
    setAlternativas(null);
    setVencida(false);
    est.current = {
      calc: inicial ? { at: Date.now(), desde: pos.current.desde } : null,
      recibida: 0,
      vuelo: false,
      falla: 0,
      inicio: Date.now(),
      fuera: 0,
    };
    if (inicial) publicarRef.current?.(sinPasos(inicial));
    if (!etapa) return undefined;
    const t = setTimeout(() => setVencida(true), emisor ? ESPERA_EMISOR_MS : ESPERA_QUIEN_MIRA_MS);
    return () => clearTimeout(t);
  }, [etapa]); // eslint-disable-line react-hooks/exhaustive-deps

  // `preferir`: la ruta elegida a mano — se pide con alternativas y se
  // sigue por la más parecida (no vuelve a la recomendada de Google).
  const calcular = useCallback(
    async (preferir = null) => {
      const { desde: d, hasta: h, despues: x } = pos.current;
      if (!d || !h || est.current.vuelo) return;
      const suEtapa = etapaRef.current;
      est.current.vuelo = true;
      est.current.calc = { at: Date.now(), desde: d };
      const rutas = await pedirRutas(
        client,
        preferir
          ? { origen: d, destino: h, alternativas: true, trafico: true, pasos: emisor }
          : { origen: d, destino: x || h, paradas: x ? [h] : [], trafico: true, pasos: emisor }
      );
      est.current.vuelo = false;
      if (!vivo.current) return;
      if (!rutas) {
        est.current.falla = Date.now();
        setVencida(true);
        return;
      }
      // La etapa pudo cambiar mientras tanto.
      if (etapaRef.current !== suEtapa) return;
      let nueva;
      if (preferir) {
        const base = decodificarPolilinea(preferir.polilinea);
        let elegida = rutas[0];
        let mejor = Infinity;
        rutas.forEach((r) => {
          const s =
            preferir.descripcion && r.descripcion === preferir.descripcion ? -1 : separacion(base, decodificarPolilinea(r.polilinea));
          if (s < mejor) {
            mejor = s;
            elegida = r;
          }
        });
        nueva = {
          ...armar(elegida, suEtapa, h, x, true),
          previa: preferir.previa ?? null,
          previa_s: preferir.previa_s ?? null,
          fijada_at: preferir.fijada_at || Date.now(),
        };
        if (claveFijaRef.current) guardarFijada(claveFijaRef.current, nueva);
      } else {
        nueva = armar(rutas[0], suEtapa, h, x);
      }
      setRuta(nueva);
      if (emisor) publicarRef.current?.(sinPasos(nueva));
    },
    [client, emisor]
  );

  // ¿Toca recalcular? Con cada punto nuevo y cada 15 s.
  const revisar = useCallback(() => {
    if (!etapa) return;
    const { desde: d } = pos.current;
    if (!d) return;
    const e = est.current;
    const ahora = Date.now();
    if (e.vuelo || (e.falla && ahora - e.falla < CADA_MS)) return;
    const r = rutaRef.current;
    if (!emisor) {
      // Quien mira: solo si el emisor no la manda.
      const ultimaAjena = e.recibida || e.inicio;
      if (ahora - ultimaAjena < (e.recibida ? CADA_MS * 1.5 : ESPERA_AJENA_MS)) return;
    }
    if (!r || !e.calc) {
      if (!e.calc || ahora - e.calc.at > MIN_GAP_MS) calcular();
      return;
    }
    if (ahora - e.calc.at < MIN_GAP_MS) return;
    const preferir = r.fijada ? r : null;
    if (!cerca(r.hasta, pos.current.hasta, DESTINO_MOVIDO_M)) {
      calcular(preferir);
      return;
    }
    if (r.fijada) {
      // Elegida a mano: se respeta mientras siga por ella.
      const fuera = distanciaARuta(decodificarPolilinea(r.polilinea), d) > FUERA_M;
      e.fuera = fuera ? (e.fuera || 0) + 1 : 0;
      if (e.fuera >= FUERA_VECES) {
        e.fuera = 0;
        calcular(r);
      }
      return;
    }
    const movido = metros(e.calc.desde, d);
    if (movido >= MOVIDO_M || (ahora - e.calc.at >= CADA_MS && movido >= 25)) calcular();
  }, [etapa, emisor, calcular]);

  useEffect(() => {
    revisar();
  }, [revisar, desde?.lat, desde?.lng, hasta?.lat, hasta?.lng]);
  useEffect(() => {
    if (!etapa) return undefined;
    const t = setInterval(revisar, 15_000);
    return () => clearInterval(t);
  }, [etapa, revisar]);

  // Llega por el canal (la calculó el conductor / repartidor).
  const recibir = useCallback((p) => {
    if (!p || typeof p.polilinea !== "string" || !p.hasta) return;
    if (p.etapa !== etapaRef.current) return; // de otra etapa
    est.current.recibida = Date.now();
    setRuta({ ...p, at: Date.now() });
  }, []);

  // Alguien entró tarde y la pide.
  const republicar = useCallback(() => {
    if (emisor && rutaRef.current) publicarRef.current?.(sinPasos(rutaRef.current));
  }, [emisor]);

  // Botón «Rutas» (conductor): la actual y las sugeridas, con detalles.
  const pedirAlternativas = useCallback(async () => {
    const { desde: d, hasta: h } = pos.current;
    if (!d || !h) return;
    setAlternativas("cargando");
    const rutas = await pedirRutas(client, { origen: d, destino: h, alternativas: true, trafico: true, pasos: emisor });
    if (!vivo.current) return;
    if (!rutas) return setAlternativas("error");
    // Sin repetidas (Google a veces devuelve el mismo camino dos veces) y
    // hasta 3.
    const unicas = [];
    for (const r of rutas) {
      const puntos = decodificarPolilinea(r.polilinea);
      if (unicas.some((u) => separacion(u.puntos, puntos) < MISMA_RUTA_M && separacion(puntos, u.puntos) < MISMA_RUTA_M)) continue;
      unicas.push({ ...r, puntos });
      if (unicas.length >= MAX_RUTAS) break;
    }
    setAlternativas(unicas);
  }, [client, emisor]);

  const fijar = useCallback(
    (r) => {
      const { hasta: h, despues: x } = pos.current;
      const previa = rutaRef.current?.previa ?? null;
      const nueva = {
        ...armar(r, etapaRef.current, h, x, true),
        previa,
        previa_s: rutaRef.current?.previa_s ?? null,
        fijada_at: Date.now(),
      };
      est.current.calc = { at: Date.now(), desde: pos.current.desde };
      est.current.fuera = 0;
      if (claveFijaRef.current) guardarFijada(claveFijaRef.current, nueva);
      setRuta(nueva);
      if (emisor) publicarRef.current?.(sinPasos(nueva));
    },
    [emisor]
  );
  const cerrarAlternativas = useCallback(() => setAlternativas(null), []);

  const puntos = useMemo(() => (ruta ? decodificarPolilinea(ruta.polilinea) : null), [ruta]);
  // Cuál de las sugeridas es la que se usa: UNA sola, la más parecida al
  // trazo actual (antes se comparaban solo distancia y tiempo, y dos
  // caminos distintos de 550 m y ~2 min salían «En uso» a la vez).
  const alternativasMarcadas = useMemo(() => {
    if (!Array.isArray(alternativas)) return alternativas;
    let mejor = -1;
    let menor = Infinity;
    if (puntos?.length) {
      alternativas.forEach((r, i) => {
        const d = r.polilinea === ruta?.polilinea ? 0 : separacion(puntos, r.puntos);
        if (d < menor) {
          menor = d;
          mejor = i;
        }
      });
    }
    return alternativas.map((r, i) => ({ ...r, enUso: i === mejor && menor < EN_USO_M }));
  }, [alternativas, puntos, ruta?.polilinea]);
  const puntosPrevia = useMemo(() => (ruta?.previa ? decodificarPolilinea(ruta.previa) : null), [ruta]);
  const vista = useMemo(() => {
    if (!ruta || !puntos || puntos.length < 2) return null;
    const recorte = recortarRuta(puntos, desde);
    const total = largo(puntos) || ruta.distancia_m || 1;
    const resta = largo(recorte);
    const fraccion = Math.max(0, Math.min(1, resta / total));
    return {
      puntos: recorte,
      previa: puntosPrevia,
      restante_m: Math.round((ruta.distancia_m || total) * fraccion),
      eta_s: Math.round((ruta.duracion_s || 0) * fraccion),
      previa_s: ruta.previa_s,
      descripcion: ruta.descripcion,
    };
  }, [ruta, puntos, puntosPrevia, desde?.lat, desde?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const esperando = !!etapa && !ruta && !vencida;
  return { ruta, vista, esperando, recibir, republicar, alternativas: alternativasMarcadas, pedirAlternativas, fijar, cerrarAlternativas };
}
