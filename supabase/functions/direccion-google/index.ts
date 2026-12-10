// Edge Function: direccion-google
//
// Dirección real de un punto con Google (Geocoding API, geocodificación
// inversa). MISMO archivo en Taxi-PE y Caja. La llama lib/direccionGoogle.js:
//   supabase.functions.invoke('direccion-google', { body: { lat, lng } })
// Responde { direccion: { calle, distrito, provincia, departamento, texto,
// place_id } } o { fuera: 'sin_clave' | 'limite' | 'nada' | 'error' } (la app
// muestra entonces lo de antes: la distancia o lo que escribió el cliente).
//
// En Perú Google da: administrative_area_level_1 = departamento,
// level_2 = provincia, level_3 = distrito (y a veces locality = distrito).
//
// Secretos: GOOGLE_MAPS_SERVER_KEY (clave de servidor: Routes + Geocoding;
// nunca va en el frontend).
// Deploy: npx supabase functions deploy direccion-google --no-verify-jwt --project-ref <proyecto>
//   Taxi-PE: silfhbdmfdryjdzpwzvh · Caja: xaerfywydzwifohjsvwa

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

// Límite por persona (por instancia): la app guarda lo que ya preguntó.
const usos = new Map<string, number[]>();
function permitido(uid: string, max = 20) {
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

// Lo ya preguntado (~11 m de redondeo), para no volver a pagar el mismo punto.
const cache = new Map<string, { t: number; d: unknown }>();
const CACHE_MS = 24 * 60 * 60 * 1000;

type Componente = { long_name: string; short_name: string; types: string[] };
type Resultado = { address_components?: Componente[]; formatted_address?: string; place_id?: string; types?: string[] };

const limpiar = (s: string) =>
  s
    .replace(/^(departamento|regi[oó]n|provincia|distrito|municipalidad (metropolitana |provincial |distrital )?)de\s+/i, "")
    .replace(/\s+(province|department|region)$/i, "")
    .trim();

function buscar(res: Resultado[], tipo: string) {
  for (const r of res) {
    const c = (r.address_components ?? []).find((x) => x.types.includes(tipo));
    if (c?.long_name) return c.long_name;
  }
  return "";
}

function armar(res: Resultado[]) {
  const departamento = limpiar(buscar(res, "administrative_area_level_1"));
  const provincia = limpiar(buscar(res, "administrative_area_level_2"));
  const distrito = limpiar(buscar(res, "administrative_area_level_3") || buscar(res, "locality"));
  // La calle: el primer resultado que la tenga (con su número si hay).
  let calle = "";
  for (const r of res) {
    const cs = r.address_components ?? [];
    const via = cs.find((x) => x.types.includes("route"))?.long_name;
    if (!via || via === "Unnamed Road") continue;
    const num = cs.find((x) => x.types.includes("street_number"))?.long_name;
    calle = num ? `${via} ${num}` : via;
    break;
  }
  if (!calle) {
    const lugar = buscar(res, "premise") || buscar(res, "neighborhood") || buscar(res, "sublocality");
    calle = lugar;
  }
  const primero = res[0] ?? {};
  return {
    calle: calle.slice(0, 120),
    distrito: distrito.slice(0, 80),
    provincia: provincia.slice(0, 80),
    departamento: departamento.slice(0, 80),
    texto: String(primero.formatted_address ?? "").replace(/,\s*Per[uú]$/i, "").slice(0, 200),
    place_id: String(primero.place_id ?? ""),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const clave = Deno.env.get("GOOGLE_MAPS_SERVER_KEY");
  if (!clave) return json(200, { fuera: "sin_clave" });

  // Quién llama (la función se despliega con --no-verify-jwt).
  const URL_SB = Deno.env.get("SUPABASE_URL")!;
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
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  // Solo Perú (con margen).
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -19.5 || lat > 0.5 || lng < -82.5 || lng > -68) {
    return json(400, { error: "punto inválido" });
  }

  const k = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const visto = cache.get(k);
  if (visto && Date.now() - visto.t < CACHE_MS) return json(200, { direccion: visto.d });

  if (!permitido(uid)) return json(200, { fuera: "limite" });

  try {
    const url =
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}` +
      `&language=es&region=pe&key=${encodeURIComponent(clave)}`;
    const r = await fetch(url);
    if (!r.ok) {
      console.error("[direccion-google] http", r.status);
      return json(200, { fuera: "error" });
    }
    const d = await r.json();
    if (d?.status === "ZERO_RESULTS") return json(200, { fuera: "nada" });
    if (d?.status !== "OK" || !Array.isArray(d.results) || !d.results.length) {
      console.error("[direccion-google]", d?.status, String(d?.error_message ?? "").slice(0, 200));
      return json(200, { fuera: "error" });
    }
    const direccion = armar(d.results as Resultado[]);
    cache.set(k, { t: Date.now(), d: direccion });
    if (cache.size > 3000) cache.clear();
    return json(200, { direccion });
  } catch (e) {
    console.error("[direccion-google]", e);
    return json(200, { fuera: "error" });
  }
});
