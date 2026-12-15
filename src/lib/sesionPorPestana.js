/* Sesión por pestaña — MISMO archivo en Taxi-PE y Caja
   (src/lib/sesionPorPestana.js): mantener iguales.

   Antes había UNA sola sesión de Supabase para todo el navegador y
   supabase-js la sincronizaba entre pestañas (BroadcastChannel con el
   nombre de la clave): entrar con otra cuenta en una pestaña cambiaba de
   cuenta a todas las demás (un cliente que borraba su historial veía
   aparecer el panel del negocio; la bienvenida volvía a salir).

   Ahora cada pestaña recuerda SU cuenta (sessionStorage) y la sesión se
   guarda por cuenta (`<clave>:<id>`):
   - una pestaña nueva arranca con la última cuenta usada (si se marcó
     «Mantener sesión iniciada»);
   - entrar o salir en una pestaña no cambia a las de otras cuentas;
   - las pestañas de la MISMA cuenta comparten la sesión y se avisan entre
     sí (canal `<clave>:<id>`), así renuevan el token sin pisarse.
   Nunca lanza: con el storage bloqueado (modo privado, webviews) la
   sesión vive en memoria dentro de la pestaña. */

const CUENTA_PESTANA = "tz-sesion-cuenta"; // sessionStorage
const ULTIMA_CUENTA = "tz-sesion-ultima-cuenta"; // localStorage

const memoria = new Map();
let base = null; // clave de la sesión de supabase (sb-<ref>-auth-token)
let cuenta = null; // id de la cuenta de ESTA pestaña
let recordar = true;
let recordarFijado = false; // elegido en un login de esta carga de página
let auth = null;
let canal = null;

const ls = () => window.localStorage;
const ss = () => window.sessionStorage;

function seguro(fn, siFalla = null) {
  try {
    return fn();
  } catch {
    return siFalla;
  }
}

function idDe(valor) {
  try {
    return JSON.parse(valor)?.user?.id ?? null;
  } catch {
    return null;
  }
}

const claveDe = (c) => `${base}:${c}`;

function hayDatos(c) {
  return seguro(() => ss().getItem(claveDe(c)) ?? ls().getItem(claveDe(c))) != null;
}

function iniciar(clave) {
  if (base) return;
  base = clave;
  const propia = seguro(() => ss().getItem(CUENTA_PESTANA));
  const ultima = seguro(() => ls().getItem(ULTIMA_CUENTA));
  cuenta = propia || (ultima && hayDatos(ultima) ? ultima : null);
  // Sesión guardada por la versión anterior (una para todo el navegador).
  const enLocal = seguro(() => ls().getItem(base));
  const enSesion = seguro(() => ss().getItem(base));
  const vieja = enLocal ?? enSesion;
  const id = vieja ? idDe(vieja) : null;
  if (id && !hayDatos(id)) {
    seguro(() => (enLocal != null ? ls() : ss()).setItem(claveDe(id), vieja));
    if (enLocal != null && !ultima) seguro(() => ls().setItem(ULTIMA_CUENTA, id));
    if (!cuenta) cuenta = id;
  }
  if (vieja) {
    seguro(() => ls().removeItem(base));
    seguro(() => ss().removeItem(base));
  }
  if (cuenta) seguro(() => ss().setItem(CUENTA_PESTANA, cuenta));
}

function conectarCanal() {
  if (!auth) return;
  seguro(() => canal?.close());
  canal = null;
  if (cuenta && typeof BroadcastChannel !== "undefined") {
    try {
      const nuevo = new BroadcastChannel(claveDe(cuenta));
      nuevo.addEventListener("message", async (e) => {
        const { event, session } = e.data || {};
        if (!event) return;
        // Lo mismo que hace supabase-js con su canal propio.
        if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") auth.lastRefreshFailure = null;
        try {
          await auth._notifyAllSubscribers(event, session, false);
        } catch {
          /* aviso de otra pestaña que no se pudo aplicar */
        }
      });
      canal = nuevo;
    } catch {
      canal = null;
    }
  }
  auth.broadcastChannel = canal;
}

function cambiarCuenta(id) {
  cuenta = id || null;
  seguro(() => (cuenta ? ss().setItem(CUENTA_PESTANA, cuenta) : ss().removeItem(CUENTA_PESTANA)));
  conectarCanal();
}

// Storage para createClient({ auth: { storageKey, storage } }).
export function crearAlmacenSesion(clave) {
  iniciar(clave);
  return {
    getItem(key) {
      if (key !== base) {
        return seguro(() => ls().getItem(key) ?? ss().getItem(key), memoria.get(key) ?? null);
      }
      if (!cuenta) return null;
      const k = claveDe(cuenta);
      return seguro(() => ss().getItem(k) ?? ls().getItem(k), memoria.get(k) ?? null);
    },
    setItem(key, value) {
      if (key !== base) {
        try {
          (recordar ? ls() : ss()).setItem(key, value);
          (recordar ? ss() : ls()).removeItem(key);
        } catch {
          memoria.set(key, value);
        }
        return;
      }
      const id = idDe(value);
      if (id && id !== cuenta) cambiarCuenta(id);
      if (!cuenta) return;
      const k = claveDe(cuenta);
      try {
        // Tras recargar la página (sin login nuevo) sigue donde ya estaba.
        const local = recordarFijado ? recordar : ss().getItem(k) == null;
        (local ? ls() : ss()).setItem(k, value);
        (local ? ss() : ls()).removeItem(k);
        if (local) ls().setItem(ULTIMA_CUENTA, cuenta);
      } catch {
        memoria.set(k, value);
      }
    },
    removeItem(key) {
      if (key !== base) {
        seguro(() => ls().removeItem(key));
        seguro(() => ss().removeItem(key));
        memoria.delete(key);
        return;
      }
      if (!cuenta) return;
      const k = claveDe(cuenta);
      seguro(() => ls().removeItem(k));
      seguro(() => ss().removeItem(k));
      memoria.delete(k);
      if (seguro(() => ls().getItem(ULTIMA_CUENTA)) === cuenta) seguro(() => ls().removeItem(ULTIMA_CUENTA));
      cambiarCuenta(null);
    },
  };
}

// Llamar justo después de createClient: cambia el canal de supabase-js
// (uno para todo el navegador) por el de la cuenta de esta pestaña.
export function aislarPestanas(cliente) {
  auth = cliente.auth;
  seguro(() => auth.broadcastChannel?.close());
  conectarCanal();
}

// «Mantener sesión iniciada» del login que se está haciendo.
export function fijarRecordar(si) {
  recordar = !!si;
  recordarFijado = true;
}

// Cambia de storage la sesión de ESTA cuenta (no la de las demás).
export function moverSesionDeCuenta(si) {
  fijarRecordar(si);
  if (!cuenta) return;
  const k = claveDe(cuenta);
  seguro(() => {
    const desde = si ? ss() : ls();
    const hacia = si ? ls() : ss();
    const v = desde.getItem(k);
    if (v != null) {
      hacia.setItem(k, v);
      desde.removeItem(k);
    }
    if (si) ls().setItem(ULTIMA_CUENTA, cuenta);
    else if (ls().getItem(ULTIMA_CUENTA) === cuenta) ls().removeItem(ULTIMA_CUENTA);
  });
}

// Datos propios de la app que siguen a la cuenta de la pestaña (p. ej. la
// fila del usuario en Taxi): una copia en esta pestaña y, si se recuerda
// la sesión, otra para las pestañas nuevas.
export const datosDePestana = {
  // La primera lectura fija la copia en esta pestaña: si después otra
  // pestaña entra con otra cuenta y pisa la recordada, esta sigue con la suya.
  leer(clave) {
    const propia = seguro(() => ss().getItem(clave));
    if (propia != null) return propia;
    const recordada = seguro(() => ls().getItem(clave));
    if (recordada != null) seguro(() => ss().setItem(clave, recordada));
    return recordada;
  },
  guardar(clave, valor, recordarlo) {
    seguro(() => ss().setItem(clave, valor));
    if (recordarlo) seguro(() => ls().setItem(clave, valor));
  },
  // Solo pisa la copia de las pestañas nuevas si es de esta misma cuenta.
  actualizar(clave, valor, esMia) {
    seguro(() => ss().setItem(clave, valor));
    const enLocal = seguro(() => ls().getItem(clave));
    if (enLocal != null && esMia(enLocal)) seguro(() => ls().setItem(clave, valor));
  },
  borrar(clave, esMia) {
    seguro(() => ss().removeItem(clave));
    const enLocal = seguro(() => ls().getItem(clave));
    if (enLocal != null && (!esMia || esMia(enLocal))) seguro(() => ls().removeItem(clave));
  },
};
