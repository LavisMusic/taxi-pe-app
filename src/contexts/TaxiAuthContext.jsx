import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { reiniciarBienvenidas } from "../hooks/useBienvenidaNeon";
import { ShieldAlert, Headset } from "lucide-react";
import { useContactoPlataforma } from "../hooks/useContactoPlataforma";
import { buildWhatsappLink } from "../lib/whatsapp";
import { supabase, moverSesionGuardada } from "../supabaseClient";
import { cerrarSesion, rolDeSesion, abrirSesion } from "../lib/sesionTaxi";
import { TAXI_ADMIN_KEY, TAXI_SESSION_KEY, leerTokenAdmin } from "../lib/taxiAuth";
import { datosDePestana } from "../lib/sesionPorPestana";

// La fila guardada (texto) es de la cuenta `id`.
const esDe = (id) => (texto) => {
  try {
    return JSON.parse(texto)?.id === id;
  } catch {
    return false;
  }
};
import TerminosAceptarModal from "../components/TerminosAceptarModal";
import { cancelarPushDispositivo } from "../lib/push";
import { TERMINOS_VERSION } from "../components/TerminosTexto";

// Aviso a pantalla completa cuando el Admin elimina la cuenta MIENTRAS
// la persona la sigue teniendo abierta en su dispositivo — sin esto,
// la sesión local seguía "viva" (usuario en localStorage) mostrando
// datos de una cuenta que ya no existe en la base, hasta que alguien
// recargara a mano. Mismas clases tz-modal-backdrop/tz-modal que
// cualquier otro modal de la app.
// `bloqueada`: la cuenta tiene un bloqueo de emergencia (Soporte,
// migración 20261021100000) — mismo aviso, otro texto.
function CuentaEliminadaOverlay({ onCerrar, bloqueada = false }) {
  const { whatsapp_soporte } = useContactoPlataforma();
  const linkSoporte = buildWhatsappLink(
    whatsapp_soporte,
    bloqueada ? "Hola, mi cuenta de Taxi-PE está bloqueada." : "Hola, eliminaron mi cuenta de Taxi-PE y creo que es un error."
  );
  return (
    <div className="tz-modal-backdrop" style={{ zIndex: 999999 }}>
      <div
        className="tz-modal tz-cuenta-eliminada-modal"
        style={{ textAlign: "center" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tz-cuenta-eliminada-icono">
          <ShieldAlert size={36} />
        </div>
        <h2 style={{ marginTop: 14, color: "var(--danger, #ff5470)" }}>
          {bloqueada ? "Tu cuenta está bloqueada" : "Tu cuenta ha sido eliminada"}
        </h2>
        <p className="tz-brand-sub" style={{ marginTop: 8 }}>
          {bloqueada
            ? 'Se activó el bloqueo de emergencia de esta cuenta. Para reactivarla, entra a Soporte → "Recuperar cuenta".'
            : "Un administrador eliminó esta cuenta. Si crees que es un error, comunícate con soporte."}
        </p>
        {linkSoporte && (
          <a
            href={linkSoporte}
            target="_blank"
            rel="noopener noreferrer"
            className="tz-scan-btn tz-payment-save"
            style={{
              marginTop: 16,
              width: "100%",
              boxSizing: "border-box",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              textDecoration: "none",
              whiteSpace: "normal",
              textAlign: "center",
            }}
          >
            <Headset size={16} /> Escribir a soporte
          </a>
        )}
        <button
          type="button"
          className="tz-scan-btn tz-cuenta-eliminada-salir-btn"
          style={{ marginTop: 12, width: "100%", boxSizing: "border-box" }}
          onClick={() => {
            onCerrar();
            window.location.href = "/";
          }}
        >
          Salir
        </button>
      </div>
    </div>
  );
}

const TaxiAuthContext = createContext(null);

// Sesión propia del sistema TaxiP, en paralelo a la de Supabase Auth
// (contexts/AuthContext.jsx, que sigue viva para /admin viejo mientras
// dura la migración). Acá "estar logueado" es tener una fila de
// `usuarios` guardada localmente, no un JWT — el checkbox "Mantener
// sesión iniciada" decide si va a localStorage (sobrevive reinicios) o
// sessionStorage (se borra al cerrar la pestaña), igual que hacía
// supabaseClient.js con la sesión vieja.
// Cada pestaña con su cuenta (lib/sesionPorPestana.js): primero la copia
// de esta pestaña; en una pestaña nueva, la última recordada.
function readStoredUsuario() {
  try {
    const raw = datosDePestana.leer(TAXI_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Bug reportado: la sesión de Admin se cerraba sola al reiniciar o
// salir un momento de la pestaña. Antes SIEMPRE quedaba en
// sessionStorage nomás (deliberado en su momento, para no dejar el
// panel abierto indefinidamente en un dispositivo compartido) —
// sessionStorage en teoría sobrevive un F5 y un cambio de pestaña,
// pero en el celular el sistema operativo puede descartar la pestaña
// en segundo plano y perderlo igual. Mismo checkbox "Mantener sesión"
// que ya tiene el login normal (ver loginUsuario/readStoredUsuario más
// arriba): ahora es el propio Admin quien elige, en /login-admin, si
// quiere que persista o no.
// Lo guardado es el token de sesión que entrega la base al comprobar el
// código (taxi_admin_login), no un simple "1": se vuelve a validar contra
// la base al abrir la app (ver más abajo), así que escribirlo a mano en
// el navegador no abre el panel.
function readStoredAdminMaster() {
  return Boolean(leerTokenAdmin());
}

export function TaxiAuthProvider({ children }) {
  const [usuario, setUsuario] = useState(readStoredUsuario);
  const [isAdminMaster, setIsAdminMaster] = useState(readStoredAdminMaster);
  const [cuentaEliminada, setCuentaEliminada] = useState(false);
  const [cuentaBloqueada, setCuentaBloqueada] = useState(false);
  // La cuenta todavía no aceptó la versión vigente de los Términos
  // (migración 20261022100000): se bloquea la app con la ventana para
  // aceptarlos.
  const [requiereTerminos, setRequiereTerminos] = useState(false);

  // Login por DNI + Teléfono + PIN (recolector/conductor/pasajero).
  const loginUsuario = useCallback((row, remember = true) => {
    // La sesión real de Supabase (ya abierta al validar el PIN) sigue la
    // misma elección de "Mantener sesión iniciada".
    moverSesionGuardada(remember);
    // Inicio de sesión: le toca su bienvenida.
    reiniciarBienvenidas(row.id);
    setUsuario(row);
    // Sin «Mantener sesión»: la copia para pestañas nuevas solo se borra
    // si era de esta misma cuenta (la de otra cuenta, en otra pestaña, no).
    if (!remember) datosDePestana.borrar(TAXI_SESSION_KEY, esDe(row.id));
    datosDePestana.guardar(TAXI_SESSION_KEY, JSON.stringify(row), remember);
  }, []);

  // Login por código maestro (/login-admin) — `remember` default false
  // (más restrictivo que loginUsuario, sigue siendo una puerta
  // administrativa): sessionStorage salvo que el propio Admin marque
  // "Mantener sesión iniciada" en el checkbox de /login-admin.
  const loginAdminMaster = useCallback((token, remember = false) => {
    setIsAdminMaster(true);
    reiniciarBienvenidas("admin-master");
    datosDePestana.guardar(TAXI_ADMIN_KEY, token, remember);
    moverSesionGuardada(remember);
  }, []);

  const olvidarAdmin = useCallback(() => {
    const propio = leerTokenAdmin();
    setIsAdminMaster(false);
    datosDePestana.borrar(TAXI_ADMIN_KEY, (t) => t === propio);
  }, []);

  const updateUsuario = useCallback((patch) => {
    setUsuario((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      datosDePestana.actualizar(TAXI_SESSION_KEY, JSON.stringify(next), esDe(prev.id));
      return next;
    });
  }, []);

  const logout = useCallback(() => {
    const tokenAdmin = leerTokenAdmin();
    if (tokenAdmin) supabase.rpc("taxi_admin_salir", { p_token: tokenAdmin }).then(() => {}, () => {});
    // Este dispositivo deja de recibir los avisos de esta cuenta.
    cancelarPushDispositivo();
    cerrarSesion();
    // Solo lo de esta pestaña (y la copia recordada si es de esta cuenta).
    const propio = datosDePestana.leer(TAXI_SESSION_KEY);
    let idPropio = null;
    try {
      idPropio = propio ? JSON.parse(propio)?.id ?? null : null;
    } catch {
      /* fila ilegible */
    }
    if (idPropio) reiniciarBienvenidas(idPropio);
    if (tokenAdmin) reiniciarBienvenidas("admin-master");
    setUsuario(null);
    setIsAdminMaster(false);
    datosDePestana.borrar(TAXI_SESSION_KEY, idPropio ? esDe(idPropio) : undefined);
    datosDePestana.borrar(TAXI_ADMIN_KEY, (t) => t === tokenAdmin);
  }, []);

  // Único punto de entrada para "esta cuenta ya no existe" — lo usan
  // TANTO el listener de Realtime (se borra MIENTRAS esta pestaña
  // sigue abierta) COMO la validación al montar (la cuenta YA estaba
  // borrada de antes: alguien reabre la app días después con el
  // usuario todavía guardado en localStorage — un DELETE que ya pasó
  // es invisible para un canal de Realtime que recién se suscribe
  // ahora, así que antes esto quedaba con la sesión local "viva" para
  // siempre, sin avisar nada).
  const marcarCuentaEliminada = useCallback(() => {
    cerrarSesion();
    setUsuario((prev) => {
      datosDePestana.borrar(TAXI_SESSION_KEY, prev?.id ? esDe(prev.id) : undefined);
      return null;
    });
    setIsAdminMaster(false);
    setCuentaEliminada(true);
  }, []);

  // Bloqueo de emergencia (Soporte): mismo cierre que una cuenta borrada.
  const marcarCuentaBloqueada = useCallback(() => {
    cerrarSesion();
    setUsuario((prev) => {
      datosDePestana.borrar(TAXI_SESSION_KEY, prev?.id ? esDe(prev.id) : undefined);
      return null;
    });
    setCuentaBloqueada(true);
  }, []);

  // Cuenta eliminada por el Admin (cualquier rol: pasajero, conductor,
  // recolector) MIENTRAS esta sesión sigue abierta en este
  // dispositivo — eliminarUsuario() (useUsuarios.js) siempre borra la
  // fila de 'usuarios' primero (para conductor, también la de
  // 'conductores' después), así que basta con escuchar el DELETE de
  // 'usuarios' acá, una sola vez, para cubrir los 3 roles por igual.
  useEffect(() => {
    if (!usuario?.id) return undefined;
    const channel = supabase
      .channel(`usuario-eliminado-${usuario.id}`)
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "usuarios", filter: `id=eq.${usuario.id}` },
        marcarCuentaEliminada
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [usuario?.id, marcarCuentaEliminada]);

  // Validación al montar/reabrir: acá NO hay sesión de Supabase Auth
  // ni fetch de servidor de por medio (readStoredUsuario es 100%
  // local), así que sin este chequeo una cuenta borrada mientras la
  // pestaña estaba cerrada quedaba "logueada" indefinidamente en este
  // dispositivo, mostrando datos de una cuenta que ya no existe.
  useEffect(() => {
    if (!usuario?.id) return undefined;
    let active = true;

    const validarCuentaExiste = () => {
      supabase
        .from("usuarios")
        .select("id, terminos_version")
        .eq("id", usuario.id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (!active || error) return;
          if (!data) return marcarCuentaEliminada();
          setRequiereTerminos(data.terminos_version !== TERMINOS_VERSION);
        });
      supabase.rpc("taxi_cuenta_bloqueada", { p_usuario_id: usuario.id }).then(({ data, error }) => {
        if (active && !error && data === true) marcarCuentaBloqueada();
      });
    };

    validarCuentaExiste();

    // Con dos pestañas abiertas a la vez, probado en vivo: el navegador
    // suspende/cierra el WebSocket de Realtime de la pestaña que queda
    // en segundo plano (o entra al back-forward cache), así que esa
    // pestaña se pierde el DELETE en vivo. Sin este re-chequeo al
    // volver a mirarla, se quedaba mostrando la cuenta borrada como si
    // nada — visibilitychange cubre volver a la pestaña, pageshow
    // cubre el caso de bfcache (Safari/Firefox no siempre disparan
    // visibilitychange al restaurar desde bfcache).
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") validarCuentaExiste();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", validarCuentaExiste);
    window.addEventListener("focus", validarCuentaExiste);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", validarCuentaExiste);
      window.removeEventListener("focus", validarCuentaExiste);
    };
  }, [usuario?.id, marcarCuentaEliminada, marcarCuentaBloqueada]);

  // Paso a sesión real (fase 2A) de quien ya estaba dentro antes de esta
  // versión: el Admin con su token válido la obtiene solo; una cuenta sin
  // PIN (registro exprés) también; quien tiene PIN vuelve a entrar con
  // él (se cierra su sesión local). Si ya hay una sesión del mismo tipo,
  // no se hace nada.
  useEffect(() => {
    if (!usuario?.id && !isAdminMaster) return undefined;
    let active = true;
    (async () => {
      const rol = await rolDeSesion();
      if (!active) return;
      if (usuario?.id) {
        if (rol) return;
        const { data: ticket, error } = await supabase.rpc("taxi_ticket_sin_pin", { p_usuario_id: usuario.id });
        if (!active || error) return;
        if (ticket) abrirSesion(ticket);
        else logout();
        return;
      }
      if (rol === "admin") return;
      const { data: ticket } = await supabase.rpc("taxi_ticket_admin", { p_token: leerTokenAdmin() });
      if (active && ticket) abrirSesion(ticket);
    })();
    return () => {
      active = false;
    };
  }, [usuario?.id, isAdminMaster, logout]);

  // La sesión de Admin se comprueba en la base al abrir la app y al
  // volver a la pestaña: si el token no existe, venció o se cambió el
  // código (eso cierra todas las sesiones), se sale del panel.
  useEffect(() => {
    if (!isAdminMaster) return undefined;
    let active = true;
    const validar = () => {
      const token = leerTokenAdmin();
      if (!token) return olvidarAdmin();
      supabase.rpc("taxi_admin_sesion_valida", { p_token: token }).then(({ data, error }) => {
        // Un corte de red no saca a nadie; solo un "no válido" de la base
        // (o un token con formato viejo, como el "1" de antes).
        if (!active) return;
        if (error ? error.code === "22P02" : data !== true) olvidarAdmin();
      });
    };
    validar();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") validar();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isAdminMaster, olvidarAdmin]);

  const value = {
    usuario,
    rol: usuario?.rol ?? null,
    isAdminMaster,
    loginUsuario,
    loginAdminMaster,
    updateUsuario,
    logout,
  };

  return (
    <TaxiAuthContext.Provider value={value}>
      {cuentaEliminada && <CuentaEliminadaOverlay onCerrar={() => setCuentaEliminada(false)} />}
      {usuario && requiereTerminos && !cuentaEliminada && !cuentaBloqueada && (
        <TerminosAceptarModal
          onAceptar={async () => {
            const { data, error } = await supabase.rpc("taxi_aceptar_terminos", { p_version: TERMINOS_VERSION });
            if (error || data !== true) return false;
            setRequiereTerminos(false);
            updateUsuario({ terminos_version: TERMINOS_VERSION });
            return true;
          }}
          onSalir={() => {
            setRequiereTerminos(false);
            logout();
            window.location.href = "/";
          }}
        />
      )}
      {cuentaBloqueada && !cuentaEliminada && (
        <CuentaEliminadaOverlay bloqueada onCerrar={() => setCuentaBloqueada(false)} />
      )}
      {children}
    </TaxiAuthContext.Provider>
  );
}

export function useTaxiAuth() {
  const ctx = useContext(TaxiAuthContext);
  if (!ctx) throw new Error("useTaxiAuth debe usarse dentro de <TaxiAuthProvider>");
  return ctx;
}
