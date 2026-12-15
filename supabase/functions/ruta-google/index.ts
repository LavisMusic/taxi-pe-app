// Edge Function: ruta-google
//
// Rutas por las calles con Google (Routes API, computeRoutes en auto) para
// los mapas en vivo: el viaje (MapaViaje), la entrega (repartidor/MapaEntrega)
// y el botón «Rutas» del conductor (alternativas). La llama lib/googleMapas.js:
//   supabase.functions.invoke('ruta-google', { body: {
//     origen: {lat, lng}, destino: {lat, lng}, paradas?: [{lat, lng}],
//     alternativas?: boolean, trafico?: boolean, pasos?: boolean } })
// pasos: las indicaciones del primer tramo (navegación por voz del
// conductor / repartidor, NavegacionVoz.jsx).
// Responde { rutas: [{ distancia_m, duracion_s, sin_trafico_s, polilinea,
// descripcion, etiquetas, tramos? }] } o { fuera: 'sin_clave' | 'limite' | 'error' }
// (la app dibuja entonces la línea recta, como antes).
//
// MISMO núcleo que ruta-google de Caja (allá además cotiza el envío).
//
// Secretos: GOOGLE_MAPS_SERVER_KEY (clave de servidor: Routes + Geocoding;
// nunca va en el frontend) y SB_SECRET_KEY.
// Deploy: npx supabase functions deploy ruta-google --no-verify-jwt --project-ref silfhbdmfdryjdzpwzvh

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type Punto = { lat: number; lng: number };

// Solo Perú (con margen): nadie usa la clave para rutear otro país.
function punto(v: unknown): Punto | null {
  const p = v as Record<string, unknown> | null;
  const lat = Number(p?.lat);
  const lng = Number(p?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -19.5 || lat > 0.5 || lng < -82.5 || lng > -68) return null;
  return { lat, lng };
}

function km(a: Punto, b: Punto) {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}

// Límite por persona (por instancia; la app ya recalcula poco: ~1 por minuto).
const usos = new Map<string, number[]>();
function permitido(uid: string, max = 15) {
  const ahora = Date.now();
  const lista = (usos.get(uid) ?? []).filter((t) => ahora - t < 60_000);
  if (lista.length >= max) {
    usos.set(uid, lista);
    return false;
  }
  lista.push(ahora);
  usos.set(uid, lista);
  if (usos.size > 5000) usos.clear();
  return true;
}

const segundos = (s: unknown) => {
  const n = parseFloat(String(s ?? "").replace(/s$/, ""));
  return Number.isFinite(n) ? Math.round(n) : null;
};

const ubicacion = (p: Punto) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });

async function calcularRutas(
  clave: string,
  origen: Punto,
  destino: Punto,
  paradas: Punto[],
  alternativas: boolean,
  trafico: boolean,
  pasos = false
) {
  const cuerpo: Record<string, unknown> = {
    origin: ubicacion(origen),
    destination: ubicacion(destino),
    travelMode: "DRIVE",
    routingPreference: trafico ? "TRAFFIC_AWARE" : "TRAFFIC_UNAWARE",
    // Google no da alternativas cuando hay paradas intermedias.
    computeAlternativeRoutes: alternativas && paradas.length === 0,
    languageCode: "es-419",
    units: "METRIC",
  };
  if (paradas.length) cuerpo.intermediates = paradas.map(ubicacion);
  const r = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": clave,
      "X-Goog-FieldMask":
        "routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline,routes.description,routes.routeLabels" +
          (paradas.length ? ",routes.legs.distanceMeters,routes.legs.duration,routes.legs.polyline.encodedPolyline" : "") +
          (pasos
            ? ",routes.legs.steps.navigationInstruction,routes.legs.steps.startLocation,routes.legs.steps.distanceMeters"
            : ""),
    },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) {
    console.error("[ruta-google] routes:", r.status, (await r.text()).slice(0, 300));
    return null;
  }
  const d = await r.json();
  const rutas = (Array.isArray(d?.routes) ? d.routes : [])
    .map((x: Record<string, unknown>) => ({
      distancia_m: Number(x.distanceMeters) || 0,
      duracion_s: segundos(x.duration) ?? 0,
      sin_trafico_s: segundos(x.staticDuration),
      polilinea: String((x.polyline as Record<string, unknown>)?.encodedPolyline ?? ""),
      descripcion: String(x.description ?? "").slice(0, 120),
      etiquetas: Array.isArray(x.routeLabels) ? x.routeLabels.map(String).slice(0, 4) : [],
      // Con paradas: cada tramo aparte (p. ej. conductor → pasajero → destino).
      tramos: paradas.length && Array.isArray(x.legs)
        ? x.legs.map((l: Record<string, unknown>) => ({
            distancia_m: Number(l.distanceMeters) || 0,
            duracion_s: segundos(l.duration) ?? 0,
            polilinea: String((l.polyline as Record<string, unknown>)?.encodedPolyline ?? ""),
          }))
        : undefined,
      pasos: pasos ? pasosDe(x) : undefined,
    }))
    .filter((x: { polilinea: string }) => x.polilinea)
    .slice(0, 3);
  return rutas;
}

// Indicaciones del primer tramo: { t: texto, m: maniobra, lat, lng, d: metros }.
function pasosDe(x: Record<string, unknown>) {
  const tramo = Array.isArray(x.legs) ? (x.legs[0] as Record<string, unknown>) : null;
  const lista = Array.isArray(tramo?.steps) ? (tramo!.steps as Record<string, unknown>[]) : [];
  return lista
    .map((s) => {
      const ni = (s.navigationInstruction ?? {}) as Record<string, unknown>;
      const ll = ((s.startLocation as Record<string, unknown>)?.latLng ?? {}) as Record<string, unknown>;
      return {
        t: String(ni.instructions ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
        m: String(ni.maneuver ?? ""),
        lat: Number(ll.latitude),
        lng: Number(ll.longitude),
        d: Number(s.distanceMeters) || 0,
      };
    })
    .filter((p) => p.t && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 80);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const clave = Deno.env.get("GOOGLE_MAPS_SERVER_KEY");
  if (!clave) return json(200, { fuera: "sin_clave" });

  const URL_SB = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(URL_SB, (Deno.env.get("SB_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!);

  // Quién llama (la función se despliega con --no-verify-jwt).
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json(401, { error: "sin sesión" });
  const publicaSB = (Deno.env.get("SB_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY"))!;
  const yo = await fetch(`${URL_SB}/auth/v1/user`, {
    headers: { apikey: publicaSB, Authorization: `Bearer ${jwt}` },
  }).catch(() => null);
  const usuario = yo && yo.ok ? await yo.json().catch(() => null) : null;
  const uid = String(usuario?.id ?? "");
  if (!uid) return json(401, { error: "sin sesión" });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "cuerpo inválido" });
  }

  const origen = punto(body.origen);
  const destino = punto(body.destino);
  if (!origen || !destino) return json(400, { error: "puntos inválidos" });
  const paradas = (Array.isArray(body.paradas) ? body.paradas : []).slice(0, 1).map(punto).filter(Boolean) as Punto[];
  const todos = [origen, ...paradas, destino];
  let total = 0;
  for (let i = 1; i < todos.length; i++) total += km(todos[i - 1], todos[i]);
  if (total > 400) return json(400, { error: "demasiado lejos" });

  if (!permitido(uid)) return json(200, { fuera: "limite" });

  try {
    const rutas = await calcularRutas(
      clave,
      origen,
      destino,
      paradas,
      body.alternativas === true,
      body.trafico !== false,
      body.pasos === true
    );
    if (!rutas || !rutas.length) return json(200, { fuera: "error" });
    return json(200, { rutas });
  } catch (e) {
    console.error("[ruta-google]", e);
    return json(200, { fuera: "error" });
  }
});
