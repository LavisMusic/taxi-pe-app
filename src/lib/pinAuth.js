import { supabase } from "../supabaseClient";
import { leerTokenAdmin } from "./taxiAuth";
import { abrirSesion } from "./sesionTaxi";

// El PIN nunca sale de la base: el hash vive en `usuarios_credenciales`
// (sin acceso para la app) y `usuarios.pin` es solo una marca
// ('protegido' = tiene PIN, null = todavía no). Crear, comprobar y
// cambiar el PIN pasa por estas funciones de la base (security definer),
// que además frenan la fuerza bruta: 5 intentos fallidos por teléfono
// cada 15 min. Ver la migración 20261009100000.

// Si la base devolvió un ticket (entrada correcta), abre la sesión real
// de Supabase antes de seguir (ver lib/sesionTaxi.js).
async function conSesion(resultado) {
  if (resultado?.estado === "ok" && resultado.ticket) await abrirSesion(resultado.ticket);
  return resultado;
}

export const MENSAJE_BLOQUEADO = "Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo.";

// Cuenta con bloqueo de emergencia (Soporte, migración 20261021100000):
// taxi_login devuelve 'bloqueada' (solo a quien dio el PIN correcto).
export const MENSAJE_CUENTA_BLOQUEADA =
  'Tu cuenta está bloqueada por seguridad. Para reactivarla, entra a Soporte → "Recuperar cuenta".';

// Inicio de sesión por teléfono + PIN. Devuelve { estado, usuario }:
// 'ok' | 'sin_pin' (la cuenta todavía no tiene PIN: hay que crearlo) |
// 'incorrecto' | 'bloqueado'.
export async function loginConPin(telefono, pin, roles) {
  const { data, error } = await supabase.rpc("taxi_login", { p_telefono: telefono, p_pin: pin || "", p_roles: roles });
  if (error) throw error;
  return conSesion(data);
}

// Primer PIN de una cuenta que nació sin uno. Exige el código de
// activación de un solo uso que generó el Admin o el recolector (antes
// bastaba el id de la cuenta). `datos` (opcional) guarda a la vez los
// datos de verificación; la base decide el estado de verificación.
// Devuelve { estado, usuario }: 'ok' | 'ya_tiene_pin' | 'no_existe' |
// 'requiere_codigo' | 'codigo_invalido' | 'codigo_vencido' |
// 'codigo_bloqueado' | 'pin_invalido' | 'dni_duplicado' | 'ruc_invalido'.
export async function crearPin(usuarioId, pin, datos = null, codigo = null) {
  const { data, error } = await supabase.rpc("taxi_crear_pin", {
    p_usuario_id: usuarioId,
    p_pin: pin,
    p_datos: datos,
    p_codigo: codigo,
  });
  if (error) throw error;
  return conSesion(data);
}

// Mensaje para el usuario según lo que respondió taxi_crear_pin.
export function mensajeCrearPin(estado) {
  return (
    {
      requiere_codigo: "Tu cuenta necesita un código de activación. Pídeselo a quien creó tu cuenta.",
      codigo_invalido: "El código de activación no es correcto.",
      codigo_vencido: "Tu código de activación venció. Pide uno nuevo.",
      codigo_bloqueado: "Demasiados intentos con ese código. Pide uno nuevo.",
      pin_invalido: "El PIN debe tener 6 dígitos.",
      ya_tiene_pin: "Esta cuenta ya tiene PIN. Ingresa normalmente.",
      dni_duplicado: "Ese DNI ya está registrado en otra cuenta.",
      ruc_invalido: "El RUC debe tener 11 dígitos.",
    }[estado] || "No se pudo guardar el PIN. Intenta de nuevo."
  );
}

// Registro exprés (pasajero o conductor temporal, sin PIN todavía): la
// base crea la cuenta y devuelve el ticket de la sesión. Devuelve
// { estado, usuario }: 'ok' | 'duplicado'.
export async function registrarTemporal({
  rol,
  telefono,
  nombre = null,
  nombreUsuario = null,
  expiraEn = null,
  pin = null,
  localidad = null,
  ubigeo = null,
}) {
  const { data, error } = await supabase.rpc("taxi_registrar_temporal", {
    p_rol: rol,
    p_telefono: telefono,
    p_nombre: nombre,
    p_nombre_usuario: nombreUsuario,
    p_expira_en: expiraEn,
    p_pin: pin,
    p_localidad: localidad,
    p_ubigeo: ubigeo,
  });
  if (error) throw error;
  return conSesion(data);
}

// Conductor que reclama el pre-registro que le hizo un recolector
// (/registro-conductor): la base crea su cuenta con su PIN y devuelve el
// ticket de la sesión. Devuelve { estado, usuario }: 'ok' | 'duplicado' |
// 'sin_preregistro'.
export async function registrarConductorVinculado({ dni, telefono, nombre, pin }) {
  const { data, error } = await supabase.rpc("taxi_registrar_conductor_vinculado", {
    p_dni: dni,
    p_telefono: telefono,
    p_nombre: nombre,
    p_pin: pin,
  });
  if (error) throw error;
  return conSesion(data);
}

// El Admin sobrescribe el PIN de alguien (pide su sesión de Admin).
export async function adminFijarPin(usuarioId, pin) {
  const { data, error } = await supabase.rpc("taxi_admin_fijar_pin", {
    p_token: leerTokenAdmin(),
    p_usuario_id: usuarioId,
    p_pin: pin,
  });
  if (error) throw error;
  if (data?.estado !== "ok") throw new Error("Tu sesión de Admin venció. Vuelve a entrar.");
  return data;
}

// `generarPinAleatorio` existió acá para el viejo "Generar y Enviar
// PIN" del Centro de Peticiones — el Admin generaba el PIN nuevo y se
// lo mandaba él mismo. Se eliminó (bug reportado: el dueño de la
// cuenta debe elegir su propio PIN, no el Admin) junto con esa función
// — hoy lo elige él mismo con un código en /restablecer-pin.
