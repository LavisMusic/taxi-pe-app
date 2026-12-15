import { createClient } from '@supabase/supabase-js';
import { crearAlmacenSesion, aislarPestanas, fijarRecordar, moverSesionDeCuenta } from './lib/sesionPorPestana';

// La URL/key se leen de las variables de entorno de Vite (.env, ver
// .env.example) — el valor hardcodeado es solo un FALLBACK por si el
// build no las tuviera disponibles. Backend propio de taxi-pe-app
// (proyecto Supabase silfhbdmfdryjdzpwzvh); NO se comparte con
// caja-registradora-tonazo, que tiene su propio proyecto. La
// comunicación entre ambas apps va por webhooks/Edge Functions.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://silfhbdmfdryjdzpwzvh.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpbGZoYmRtZmRyeWpkenB3enZoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MDc5OTMsImV4cCI6MjEwMjM4Mzk5M30.4oceDaRyxMSPq6171TcHqcdssAxzrakkaNQdh0JiTyg';

// Una sesión por pestaña (lib/sesionPorPestana.js): antes había una sola
// para todo el navegador y entrar con otra cuenta en una pestaña cambiaba
// de cuenta a todas.
const CLAVE_SESION = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

export function setAuthPersistence(remember) {
  fijarRecordar(remember);
}

// Al terminar el login: la sesión de ESTA cuenta pasa a localStorage o a
// sessionStorage según «Mantener sesión iniciada» (las de otras cuentas,
// en otras pestañas, no se tocan).
export function moverSesionGuardada(remember) {
  moverSesionDeCuenta(remember);
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storageKey: CLAVE_SESION,
    storage: crearAlmacenSesion(CLAVE_SESION),
    persistSession: true,
    autoRefreshToken: true,
  },
});
// Cada pestaña con su cuenta (lib/sesionPorPestana.js).
aislarPestanas(supabase);
