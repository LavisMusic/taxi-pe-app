// Edge Function: donpeje-ia (Taxi PE)
//
// El "cerebro" de Don Peje con IA (DeepSeek, modelo deepseek-flash). Mismo
// formato que la de Caja: la llama el chat y el micrófono de Don Peje
// (GuiaDonPeje.jsx, archivo compartido):
//   supabase.functions.invoke('donpeje-ia', { body: {
//     mensajes: [{ de: 'yo' | 'peje', texto }],
//     imagen: 'data:image/jpeg;base64,...' | null,
//     voz: boolean,
//     contexto: { nombre, pantalla, modo, paso, pasos: [{ id, texto, hecho, abre }] },
//   } })
// Responde { texto, emocion, accion, efecto, paso, invitar_mejora, mejorar,
// uso: { consultas, limite, tokens, restantes, gastados, consultas_aprox } }
// o { fuera: 'apagada' | 'cupo' | 'error', ... } para que la app use su
// cerebro local (nunca se queda mudo).
//
// Cuánto puede usar (TOKENS al mes, migración 20261227100000) lo dice
// donpeje_ia_mi_uso() con la sesión del propio usuario: el admin y los
// pasajeros desde Ajustes; conductores y recolectores desde su MEMBRESÍA
// (vigente). El NIVEL decide lo largo de la respuesta y cuántas veces puede
// revisar sus datos en una misma pregunta.
//
// Datos (solo lectura, con los permisos del propio usuario: cada uno ve
// solo lo suyo y lo que su membresía incluye):
//   conductor  → mi_dashboard (taxi_dashboard_conductor)
//   recolector → mi_dashboard (taxi_dashboard_recolector)
//   admin      → datos_plataforma (taxi_dashboard_admin)
//
// Secretos: DEEPSEEK_API_KEY (y los de Supabase que ya trae la función).
// Deploy: npx supabase functions deploy donpeje-ia --no-verify-jwt --project-ref silfhbdmfdryjdzpwzvh

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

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

const MODELO = "deepseek-flash";
const EMOCIONES = ["normal", "feliz", "sorpresa", "triste", "molesto"];
const ACCIONES = ["asentir", "saludar", "celebrar", "negar", "sorpresa", "senalar"];
const EFECTOS = ["siguiente", "guia", "dormir", "paso", "abrir"];
const MAX_MENSAJES = 12;

const NIVELES: Record<string, { max_tokens: number; rondas: number; datos: number; estilo: string }> = {
  breve: {
    max_tokens: 260,
    rondas: 1,
    datos: 3500,
    estilo: "1 o 2 oraciones (máximo 40 palabras). Ve directo al dato o a la respuesta correcta, sin explicar cálculos ni dar listas.",
  },
  normal: {
    max_tokens: 550,
    rondas: 3,
    datos: 8000,
    estilo: "hasta 4 oraciones (máximo 90 palabras). Puedes explicar brevemente de dónde sale el número.",
  },
  detallado: {
    max_tokens: 1100,
    rondas: 5,
    datos: 16000,
    estilo:
      "respuesta completa (máximo 200 palabras): números exactos, comparaciones con otros periodos y una recomendación práctica. Puedes separar en líneas que empiecen con «•».",
  },
};

const QUE_HACE: Record<string, string> = {
  pasajero: `Es PASAJERO en Taxi PE. Puede: elegir su localidad, tocar el radar para marcar su destino en el mapa y ver los taxis cercanos, ver el perfil de un conductor (calificaciones, vehículo), pedirle el viaje tocando su taxi en el radar (con el destino ya marcado) y acordar el precio con él por Mensajes, juntar gemas con sus viajes y compras (y usarlas para pagar parte), calificar y reportar al terminar un viaje, y editar su perfil. El precio del viaje se acuerda con el conductor: tú no lo fijas ni pides taxis por él.`,
  conductor: `Es CONDUCTOR en Taxi PE. Puede: ponerse Activo con su interruptor para que los pasajeros lo vean, cambiar entre los paneles Viajes y Delivery (en Delivery le llegan pedidos de tiendas para repartir), conversar con pasajeros y tiendas en Mensajes, ver su perfil (foto, vehículo, membresía, calificaciones), juntar gemas, renovar o mejorar su membresía en un punto de recarga o por Yape/banco, ver su Dashboard (si su membresía lo incluye) y cerrar su turno al terminar el día. Tú no aceptas viajes ni pedidos por él.`,
  recolector: `Es un PUNTO DE RECARGA (en la app, «Punto P») de Taxi PE: vende membresías a los conductores. Puede: registrar a un conductor nuevo y verificar su número, hacer la recarga rápida (elige el plan, cobra y listo), ver lo cobrado hoy y el cupo de conductores que le queda, recargar su propio saldo de punto de recarga, ver su Dashboard (si su membresía lo incluye) y hacer el cierre de su turno. Tú no cobras ni recargas por él.`,
  admin: `Es el ADMINISTRADOR de Taxi PE (dueño de la plataforma). Puede: ver las ventas y usuarios conectados de hoy, manejar el directorio de conductores (membresía, estado, datos), aprobar en Peticiones los pagos de membresías y recargas por Yape o banco, revisar Reportes, administrar Usuarios (pasajeros, conductores, puntos de recarga), configurar membresías y paquetes, ver su Dashboard y cerrar la caja del día. En Ajustes prende la IA de Don Peje y decide los tokens. Tú no apruebas pagos ni cambias nada por él.`,
};

const FECHA = { type: "string", description: "Fecha en formato AAAA-MM-DD (hora de Perú)." };
function herramientas(rol: string) {
  if (rol === "conductor" || rol === "recolector")
    return [
      {
        type: "function",
        function: {
          name: "mi_dashboard",
          description:
            rol === "conductor"
              ? "Lee el dashboard del conductor en un rango de fechas: viajes y deliveries, lo que ganó, horas trabajadas, horas pico, calificaciones y gemas (solo los módulos e historial que incluye su membresía; si no lo incluye devuelve un error)."
              : "Lee el dashboard del punto de recarga en un rango de fechas: lo cobrado, membresías vendidas, conductores atendidos, métodos de pago, horas pico y gemas (solo los módulos e historial que incluye su membresía; si no lo incluye devuelve un error).",
          parameters: { type: "object", properties: { desde: FECHA, hasta: FECHA }, required: ["desde", "hasta"] },
        },
      },
    ];
  if (rol === "admin")
    return [
      {
        type: "function",
        function: {
          name: "datos_plataforma",
          description:
            "Lee el dashboard de Taxi PE en un rango de fechas: viajes, ventas de membresías y recargas, conductores, puntos de recarga y pasajeros activos, horas pico y zonas.",
          parameters: { type: "object", properties: { desde: FECHA, hasta: FECHA }, required: ["desde", "hasta"] },
        },
      },
    ];
  return [];
}

const limaDia = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(d);
const desdeIso = (d: string) => `${d}T00:00:00-05:00`;
const hastaIso = (d: string) => {
  const f = new Date(`${d}T00:00:00-05:00`);
  f.setUTCDate(f.getUTCDate() + 1);
  return f.toISOString();
};
const fechaOk = (d: unknown) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

async function ejecutar(nombre: string, args: Record<string, unknown>, rol: string, cliente: SupabaseClient, tope: number) {
  if (!fechaOk(args.desde) || !fechaOk(args.hasta)) return "Error: usa fechas AAAA-MM-DD.";
  const rango = { p_desde: desdeIso(String(args.desde)), p_hasta: hastaIso(String(args.hasta)) };
  let r: { data: unknown; error: { message?: string } | null };
  if (nombre === "mi_dashboard" && (rol === "conductor" || rol === "recolector")) {
    r = await cliente.rpc(rol === "conductor" ? "taxi_dashboard_conductor" : "taxi_dashboard_recolector", rango);
  } else if (nombre === "datos_plataforma" && rol === "admin") {
    r = await cliente.rpc("taxi_dashboard_admin", rango);
  } else return "Error: herramienta desconocida.";
  if (r.error) return `No disponible: ${r.error.message || "error"}. Si dice que su membresía no lo incluye, dilo y sugiere mejorarla.`;
  const texto = JSON.stringify(r.data);
  return texto.length > tope ? `${texto.slice(0, tope)}… (recortado)` : texto;
}

// ---- Directorio (conductores y membresías que ve en su pantalla). La IA
// ve ids cortos (k1…, p1…) y solo PREPARA: abrir el radar con el destino,
// tarjetas de conductores, la recarga con conductor y membresía elegidos.
type ItemDir = { id: string; a: string; n: string; d: string };
function leerItems(v: unknown, prefijo: string, max: number): ItemDir[] {
  return (Array.isArray(v) ? v : [])
    .slice(0, max)
    .map((x: Record<string, unknown>) => ({
      id: String(x?.id ?? "").slice(0, 60),
      n: String(x?.n ?? "").slice(0, 80),
      d: String(x?.d ?? "").slice(0, 100),
      a: "",
    }))
    .filter((x) => x.id && x.n)
    .map((x, i) => ({ ...x, a: `${prefijo}${i + 1}` }));
}
function leerDirectorio(ctx: Record<string, unknown>) {
  const d = ctx?.directorio as Record<string, unknown> | undefined;
  if (!d || typeof d !== "object") return null;
  return {
    conductores: leerItems(d.conductores, "k", 40),
    paquetes: leerItems(d.paquetes, "p", 20),
    destino: String(d.destino ?? "").slice(0, 120),
    localidad: String(d.localidad ?? "").slice(0, 60),
    peticiones: Number(d.peticiones) || 0,
  };
}
function textoDirectorio(rol: string, d: NonNullable<ReturnType<typeof leerDirectorio>>) {
  const conductores = d.conductores.map((x) => `- ${x.a} | ${x.n} | ${x.d}`).join("\n") || "- (ninguno)";
  const paquetes = d.paquetes.map((x) => `- ${x.a} | ${x.n} | ${x.d}`).join("\n") || "- (ninguna)";
  if (rol === "pasajero")
    return `
Conductores de su zona${d.localidad ? ` (${d.localidad})` : ""} (id | nombre | estado · placa · categoría):
${conductores}
${d.destino ? `Su destino marcado: ${d.destino}.` : "Todavía no marcó su destino."}
Cómo lo ayudas:
- Si quiere ir a un lugar ("busca un taxi hacia la Plaza de Armas", "llévame al aeropuerto"): "ir": {"radar": "Plaza de Armas"} (solo el lugar, como se buscaría en un mapa). Se abre el radar con eso escrito y ÉL elige la dirección y su taxi.
- Si nombra a un conductor o pide ver conductores: "opciones": {"texto": "Elige a tu conductor", "conductores": ["k1", "k2"]}. Se le muestran como TARJETAS y él toca el que quiere.
- Nunca digas que ya pediste el taxi, que contactaste a alguien ni que acordaste un precio: él lo hace.
- NUNCA escribas la lista de conductores en "texto": van en "opciones".`;
  const comoRecarga =
    rol === "admin"
      ? `- "Recárgale a Juan la Básica": "ir": {"conductor": "k1", "paquete": "p1", "recargar": true} → se abre su ficha en Recarga con esa membresía elegida. Sin membresía: "ir": {"conductor": "k1", "recargar": true}.
- "Busca al conductor Juan", "abre la ficha de Juan": "ir": {"conductor": "k1"} → se abre su ficha (estado, recarga, vencimiento).
- Peticiones pendientes ahora: ${d.peticiones}. Si pregunta por ellas, dile cuántas y ábrelas con "efecto": "abrir", "paso": "peticiones". Aprobar o rechazar lo hace él.`
      : `- "Recárgale la Básica a Juan Pérez": "ir": {"conductor": "k1", "paquete": "p1"} → la recarga rápida queda con ese conductor y esa membresía elegidos. Sin membresía: "ir": {"conductor": "k1"}.
- Los teléfonos de los conductores no se ven: si le dan un teléfono, pide el nombre, la placa o el DNI.`;
  return `
Conductores (id | nombre | detalle):
${conductores}
Membresías a la venta (id | nombre | precio · días):
${paquetes}
Cómo lo ayudas:
${comoRecarga}
- Si varios conductores coinciden, NO elijas tú: "opciones": {"texto": "¿A cuál?", "conductores": ["k1", "k2"]${rol === "admin" ? ', "recargar": true' : ""}, "paquete": "p1" o null}. Se muestran como TARJETAS.
- Nunca digas que ya recargaste, cobraste o aprobaste: él cobra y confirma.
- NUNCA escribas la lista de conductores en "texto": van en "opciones".`;
}

function sistema(o: { rol: string; nombre: string; ctx: Record<string, unknown>; cupo: Record<string, unknown>; conDatos: boolean; directorio: ReturnType<typeof leerDirectorio> }) {
  const { rol, nombre, ctx, cupo, conDatos, directorio } = o;
  const nivel = String(cupo.nivel || "breve");
  const pasos = Array.isArray(ctx?.pasos) ? (ctx.pasos as { id: string; texto: string; hecho?: boolean; abre?: boolean }[]) : [];
  const lista = pasos
    .slice(0, 20)
    .map(
      (p) =>
        `- ${String(p.id).slice(0, 30)}${p.hecho ? " (ya hecho)" : ""}${p.abre ? " [se abre directo]" : ""}: ${String(p.texto || "").slice(0, 120)}`
    )
    .join("\n");
  const restantes = Math.max(Number(cupo.consultas_aprox || 0) - 1, 0);
  const tokensRest = Number(cupo.restantes || 0);
  const mejorar = cupo.mejorar === "membresia" ? "mejorar su membresía (botón «Mejorar membresía»)" : "";
  return `Eres Don Peje, el robot-perro asistente de la app Taxi PE (Perú). Eres alegre, servicial y preciso. Hablas en español peruano sencillo, tuteando.

Hoy es ${limaDia()} (hora de Perú).
Con quién hablas: ${nombre || "el usuario"}.
${QUE_HACE[rol] || QUE_HACE.pasajero}

${cupo.plan ? `Su membresía: ${cupo.plan} · ` : ""}nivel de respuesta "${nivel}" · le quedan ${tokensRest} tokens este mes (≈ ${restantes} consultas como esta). Cada consulta gasta tokens según lo larga que sea: no gastes de más.

Dónde está: pantalla ${String(ctx?.pantalla || "?").slice(0, 60)}. ${ctx?.modo === "guia" ? `Están en la guía, en el paso "${String(ctx?.paso || "")}".` : "No están en la guía ahora."}
Pasos de la guía de su rol (id: qué se hace):
${lista || "- (sin guía)"}
${directorio ? textoDirectorio(rol, directorio) : ""}

Cómo respondes (nivel "${nivel}"): ${NIVELES[nivel]?.estilo || NIVELES.breve.estilo} Siempre acertado: si no estás seguro, dilo.
- Texto plano, sin markdown. Un emoji como mucho.
- A quienes venden membresías y recargas a los conductores llámalos siempre «puntos de recarga» (en la app: «Punto P»); nunca digas «recolector».
${
  conDatos
    ? "- Para preguntas sobre números (ganancias, viajes, cobros, horas, calificaciones, gemas…) usa la herramienta de datos con el rango de fechas correcto; combina varias consultas si hace falta. Nunca inventes números."
    : "- No tienes acceso a sus números: no inventes datos. Si te los piden, dile dónde verlos en la app."
}
- Nunca pidas contraseñas, PIN ni datos de tarjetas. No haces pagos, no aceptas viajes ni apruebas nada.
- Si te mandan una foto, descríbela o ayuda con ella.
- Si nombras 2 o más cosas, ponlas en LISTA: una por línea, empezando con "• " (con \\n entre líneas). Nunca de corrido.
${
  mejorar
    ? `- Si la pregunta necesita más detalle del que permite su nivel, o le quedan tokens para 2 consultas o menos, responde lo esencial y, con naturalidad, invítalo a ${mejorar} para tener más consultas y respuestas más completas. En ese caso pon "invitar_mejora": true.
- Si te pide algo que NO puedes hacer (una acción que no tienes, datos o una sección que su plan no incluye, o algo que tus herramientas no cubren), dile con claridad y en pocas palabras que con su plan actual no puedes, dile qué sí puedes hacer y anímalo a ${mejorar} para que Don Peje pueda ayudarle con más cosas. También ahí pon "invitar_mejora": true.`
    : ""
}

Puedes hacer cosas en la app con "efecto":
- "abrir" + "paso": id → abres DIRECTO esa pantalla (solo los marcados [se abre directo]).
- "paso" + "paso": id → le muestras SOLO ese paso (cuando quiere hacer o cambiar algo de la lista). Al terminarlo, vuelve a la charla.
- "siguiente" → pasa al siguiente paso (solo si están en la guía).
- "guia" → la guía COMPLETA desde el principio: SOLO si pide la guía o aprender a usar toda la app.
- "dormir" → te vas a dormir (si se despide o te pide descansar).
- null → solo respondes.
REGLA DE ORO: haz EXACTAMENTE lo que pidió, con UNA sola acción. Nunca lo cambies por un recorrido de la guía ni le muestres cosas que no pidió.

Tu respuesta final SIEMPRE es un objeto json así:
{"texto": "tu respuesta", "emocion": "normal|feliz|sorpresa|triste|molesto", "accion": "asentir|saludar|celebrar|negar|sorpresa|senalar" o null, "efecto": "abrir|paso|siguiente|guia|dormir" o null, "paso": "id del paso" o null, "invitar_mejora": true o false${
    directorio
      ? rol === "pasajero"
        ? ', "ir": {"radar": "lugar"} o null, "opciones": {"texto": "...", "conductores": ["k1"]} o null'
        : ', "ir": {"conductor": "k1", "paquete": "p1" o null' + (rol === "admin" ? ', "recargar": true o false' : "") + '} o null, "opciones": {"texto": "...", "conductores": ["k1", "k2"], "paquete": "p1" o null} o null'
      : ""
  }}`;
}

function leerSalida(contenido: string): Record<string, unknown> {
  const t = (contenido || "").trim();
  if (!t) return {};
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch {
        /* sigue */
      }
    }
    const tx = t.match(/"texto"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (tx) {
      try {
        return { texto: JSON.parse(`"${tx[1]}"`) };
      } catch {
        return { texto: tx[1] };
      }
    }
    return t.startsWith("{") ? {} : { texto: t };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const clave = Deno.env.get("DEEPSEEK_API_KEY");
  if (!clave) return json(200, { fuera: "apagada", motivo: "sin_clave" });

  const URL_SB = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(URL_SB, (Deno.env.get("SB_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!);
  const publica = (Deno.env.get("SB_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY"))!;

  // Quién llama (la función se despliega con --no-verify-jwt): todo lo del
  // usuario se lee con SU sesión (su rol, su membresía, sus datos); si la
  // sesión no vale, la base la rechaza.
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json(401, { error: "sin sesión" });
  const comoUsuario = createClient(URL_SB, publica, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false },
  });

  const { data: cupo, error: errCupo } = await comoUsuario.rpc("donpeje_ia_mi_uso");
  if (errCupo || !cupo) {
    console.error("[donpeje-ia] cupo:", errCupo);
    if (/jwt|sesi[oó]n|token|42501|PGRST30/i.test(`${errCupo?.code || ""} ${errCupo?.message || ""}`)) return json(401, { error: "sin sesión" });
    return json(200, { fuera: "error" });
  }
  const uid = String(cupo.uid || "");
  if (!uid) return json(401, { error: "sin sesión" });
  const rol = String(cupo.rol || "");
  if (!cupo.ia_global) return json(200, { fuera: "apagada" });
  if (Number(cupo.limite || 0) <= 0)
    return json(200, { fuera: "cupo", limite: 0, sin_plan: true, mejorar: cupo.mejorar ?? null, plan: cupo.plan ?? null });
  if (Number(cupo.restantes || 0) <= 0)
    return json(200, { fuera: "cupo", limite: Number(cupo.limite), mejorar: cupo.mejorar ?? null, plan: cupo.plan ?? null });
  const nivel = NIVELES[String(cupo.nivel)] ? String(cupo.nivel) : "breve";
  const conf = NIVELES[nivel];

  const body = await req.json().catch(() => ({}));
  const ctx = (body?.contexto && typeof body.contexto === "object" ? body.contexto : {}) as Record<string, unknown>;

  // deno-lint-ignore no-explicit-any
  const historial: any[] = (Array.isArray(body?.mensajes) ? body.mensajes : [])
    .filter((m: { texto?: unknown }) => typeof m?.texto === "string" && m.texto.trim())
    .slice(-MAX_MENSAJES)
    .map((m: { de?: string; texto: string }) => ({
      role: m.de === "peje" ? "assistant" : "user",
      content: m.texto.slice(0, 800),
    }));
  const imagen =
    typeof body?.imagen === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(body.imagen) && body.imagen.length < 2_000_000
      ? body.imagen
      : null;
  if (imagen) {
    const ultimo = historial[historial.length - 1];
    const texto = ultimo?.role === "user" ? ultimo.content : "Mira esta foto.";
    if (ultimo?.role === "user") historial.pop();
    historial.push({
      role: "user",
      content: [
        { type: "text", text: texto },
        { type: "image_url", image_url: { url: imagen } },
      ],
    });
  }
  if (!historial.length || historial[historial.length - 1].role !== "user") return json(400, { error: "sin mensaje" });

  const tools = herramientas(rol);
  const conDatos = tools.length > 0;
  const directorio = ["pasajero", "recolector", "admin"].includes(rol) ? leerDirectorio(ctx) : null;

  // deno-lint-ignore no-explicit-any
  const mensajes: any[] = [
    { role: "system", content: sistema({ rol, nombre: String(ctx?.nombre || "").slice(0, 40), ctx, cupo, conDatos, directorio }) },
    ...historial,
  ];

  // DeepSeek (formato OpenAI). Sin "pensar" para que responda rápido.
  const uso = { entrada: 0, salida: 0, cache: 0 };
  let usadas = 0;
  let rondas = 0;
  let contenido = "";
  const inicio = Date.now();
  for (;;) {
    const conHerramientas = conDatos && rondas < conf.rondas && Date.now() - inicio < 40000;
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 25000);
    let r: Response;
    try {
      r = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODELO,
          messages: mensajes,
          thinking: { type: "disabled" },
          max_tokens: conf.max_tokens,
          temperature: 0.7,
          ...(conHerramientas ? { tools, tool_choice: "auto" } : { response_format: { type: "json_object" } }),
        }),
        signal: corte.signal,
      });
    } catch (e) {
      clearTimeout(reloj);
      console.error("[donpeje-ia] sin respuesta de DeepSeek:", e);
      return json(200, { fuera: "error" });
    }
    clearTimeout(reloj);
    if (!r.ok) {
      console.error("[donpeje-ia] DeepSeek", r.status, (await r.text()).slice(0, 500));
      return json(200, { fuera: "error" });
    }
    const datos = await r.json().catch(() => null);
    const u = datos?.usage || {};
    uso.entrada += Number(u.prompt_tokens || 0);
    uso.salida += Number(u.completion_tokens || 0);
    uso.cache += Number(u.prompt_cache_hit_tokens || 0);
    const msg = datos?.choices?.[0]?.message;
    if (conHerramientas && Array.isArray(msg?.tool_calls) && msg.tool_calls.length) {
      mensajes.push({ role: "assistant", content: msg.content || "", tool_calls: msg.tool_calls });
      for (const tc of msg.tool_calls.slice(0, 4)) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc?.function?.arguments || "{}");
        } catch {
          args = {};
        }
        const resultado = await ejecutar(String(tc?.function?.name), args, rol, comoUsuario, conf.datos).catch((e) => `Error: ${e}`);
        usadas += 1;
        mensajes.push({ role: "tool", tool_call_id: tc.id, content: resultado });
      }
      rondas += 1;
      continue;
    }
    contenido = String(msg?.content || "");
    if (!contenido.trim()) console.error("[donpeje-ia] respuesta vacía:", JSON.stringify(datos).slice(0, 500));
    break;
  }

  const salida = leerSalida(contenido);
  let texto = typeof salida.texto === "string" ? salida.texto.trim().slice(0, 1500) : "";
  if (!texto) texto = String(salida.respuesta || salida.mensaje || salida.message || salida.text || "").trim().slice(0, 1500);
  if (!texto) texto = "No te entendí bien 🤔 ¿Me lo dices de otra forma?";
  const pasosIds = (Array.isArray(ctx?.pasos) ? (ctx.pasos as { id: string }[]) : []).map((p) => String(p.id));
  let efecto = EFECTOS.includes(String(salida.efecto)) ? String(salida.efecto) : null;
  const conPaso = efecto === "paso" || efecto === "abrir";
  const paso = conPaso && pasosIds.includes(String(salida.paso)) ? String(salida.paso) : null;
  if (conPaso && !paso) efecto = null;

  // Directorio: ids cortos → reales.
  let ir: Record<string, unknown> | null = null;
  let opciones: Record<string, unknown> | null = null;
  if (directorio) {
    const real = (lista: ItemDir[], v: unknown) => {
      const s2 = String(v ?? "").trim().toLowerCase();
      return (lista.find((x) => x.a === s2) || lista.find((x) => x.id === String(v ?? "")))?.id || "";
    };
    const si = salida.ir as Record<string, unknown> | undefined;
    if (si && typeof si === "object") {
      const radar = rol === "pasajero" ? String(si.radar ?? "").trim().slice(0, 80) : "";
      const k = real(directorio.conductores, si.conductor);
      const p = real(directorio.paquetes, si.paquete);
      if (radar) ir = { radar };
      else if (k) ir = { conductor: k, ...(p ? { paquete: p } : {}), ...(rol === "admin" && (si.recargar || p) ? { recargar: true } : {}) };
    }
    const so = salida.opciones as Record<string, unknown> | undefined;
    if (!ir && so && typeof so === "object") {
      const ks = [...new Set((Array.isArray(so.conductores) ? so.conductores : []).map((v) => real(directorio.conductores, v)).filter(Boolean))].slice(0, 12);
      const p = real(directorio.paquetes, so.paquete);
      if (ks.length)
        opciones = {
          texto: String(so.texto ?? "Elige uno").slice(0, 120),
          conductores: ks,
          ...(p ? { paquete: p } : {}),
          ...(rol === "admin" && (so.recargar || p) ? { recargar: true } : {}),
        };
    }
  }

  // Se cuenta con los tokens reales que cobró DeepSeek (todas las vueltas).
  const { data: consultas } = await admin.rpc("taxi_donpeje_ia_anotar", {
    p_usuario: uid,
    p_rol: rol,
    p_nivel: nivel,
    p_voz: !!body?.voz,
    p_foto: !!imagen,
    p_entrada: uso.entrada,
    p_salida: uso.salida,
    p_cache: uso.cache,
    p_herramientas: usadas,
  });
  const tokensMes = Number(cupo.tokens || 0) + uso.entrada + uso.salida;
  const tokensQuedan = Math.max(Number(cupo.limite || 0) - tokensMes, 0);
  const tpc = Math.max(Number(cupo.tokens_por_consulta || 0), 1);

  return json(200, {
    texto,
    emocion: EMOCIONES.includes(String(salida.emocion)) ? salida.emocion : "normal",
    accion: ACCIONES.includes(String(salida.accion)) ? salida.accion : null,
    efecto,
    paso,
    ...(ir ? { ir } : {}),
    ...(opciones ? { opciones } : {}),
    invitar_mejora: !!salida.invitar_mejora && !!cupo.mejorar,
    mejorar: cupo.mejorar ?? null,
    uso: {
      consultas: Number(consultas || Number(cupo.consultas || 0) + 1),
      limite: Number(cupo.limite),
      tokens: tokensMes,
      restantes: tokensQuedan,
      gastados: uso.entrada + uso.salida,
      consultas_aprox: Math.floor(tokensQuedan / tpc),
    },
  });
});
