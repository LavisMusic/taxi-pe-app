import { useEffect, useMemo, useRef, useState } from "react";
import { COLOR_META, ICONO_META } from "../lib/banderaMeta";
import { createPortal } from "react-dom";
import { Loader2, MapPin, Route, Clock, Wallet } from "lucide-react";
import { supabase } from "../supabaseClient";
import MapaGoogle from "./MapaGoogle";
import MapaNoDisponible from "./MapaNoDisponible";
import MapaFijarPunto from "./MapaFijarPunto";
import InterruptorGema, { gemasEfectivas } from "./InterruptorGema";
import IconoGema from "./IconoGema";
import { marcadorGoogle } from "./RutaNeon";
import { decodificarPolilinea, metros, pedirRutas, textoDistancia, textoMinutos, useGoogleMapas } from "../lib/googleMapas";
import { COLOR_PASAJERO_MAPA } from "../lib/nivelServicio";
import { formatTime } from "../utils/format";

/* ---- Viaje con precio fijo (20270106100000_viaje_precio_fijo.sql) ----
   El pasajero arma la solicitud (ComponerSolicitud): recojo por GPS (o
   marcado en el mapa), la ruta por calles de Google hasta su destino, el
   precio que sale de la tarifa del conductor y, si quiere, sus gemas. Al
   conductor le llega la tarjeta (TarjetaSolicitud) con el mapa de Google:
   él → el pasajero → el destino, distancias, tiempo de llegada, el precio y
   solo dos botones: Aceptar o Rechazar. Vence a los 60 s. */

export const SEGUNDOS_SOLICITUD = 60;

const num = (v) => (v == null || v === "" ? null : Number(v));
const punto = (lat, lng) => (Number.isFinite(num(lat)) && Number.isFinite(num(lng)) ? { lat: num(lat), lng: num(lng) } : null);
const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`;

// Íconos (mismos que el mapa del viaje, MapaViaje.jsx).
function iconoPunto(color, emoji) {
  return {
    className: "tz-radar-marker-wrap",
    html: `<span class="tz-radar-marker" style="--tz-marker-color:${color}">${emoji}</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  };
}
function iconoPuntoImagen(color, url) {
  return {
    className: "tz-radar-marker-wrap",
    html: `<img class="tz-radar-marker-mini-img" src="${url}" alt="" style="--tz-marker-color:${color}" />`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  };
}
// Recojo fijado = bandera; llegada = bandera de cuadros. (La persona solo
// aparece en el viaje aceptado, con «Tiempo real».)
const ICONO_RECOJO = {
  className: "tz-radar-marker-wrap",
  html: `<span class="tz-radar-marker tz-radar-marker-destino" style="--tz-marker-color:${COLOR_PASAJERO_MAPA}">🚩</span>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
};
// Bandera de meta animada (lib/banderaMeta.js).
const ICONO_DESTINO = ICONO_META;

// GPS de una sola vez (best-effort: null si no hay permiso o tarda).
export function obtenerPosicionActual() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  });
}

// ---------- Ruta (Google, con caché por puntos) -----------------------------
const cacheRutas = new Map();
const clavePunto = (p) => (p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : "-");

// { desde, parada?, hasta } → { estado: 'cargando'|'ok'|'recta', tramos: [{puntos, distancia_m, duracion_s}] }
// Sin Google (o sin respuesta) los tramos son líneas rectas con su distancia.
export function useRutaSolicitud({ desde, parada = null, hasta }) {
  const clave = desde && hasta ? `${clavePunto(desde)}|${clavePunto(parada)}|${clavePunto(hasta)}` : null;
  const [res, setRes] = useState(() => (clave && cacheRutas.get(clave)) || { estado: "cargando", tramos: [] });
  useEffect(() => {
    if (!clave) return undefined;
    const enCache = cacheRutas.get(clave);
    if (enCache) {
      setRes(enCache);
      return undefined;
    }
    setRes({ estado: "cargando", tramos: [] });
    let vivo = true;
    pedirRutas(supabase, { origen: desde, destino: hasta, paradas: parada ? [parada] : [], trafico: true }).then((rutas) => {
      if (!vivo) return;
      const r = rutas?.[0];
      let fin;
      if (r) {
        const tramos = Array.isArray(r.tramos) && r.tramos.length ? r.tramos : [r];
        fin = {
          estado: "ok",
          tramos: tramos.map((t) => ({ puntos: decodificarPolilinea(t.polilinea), distancia_m: t.distancia_m, duracion_s: t.duracion_s })),
        };
      } else {
        const pts = [desde, parada, hasta].filter(Boolean);
        const tramos = [];
        for (let i = 1; i < pts.length; i++) tramos.push({ puntos: [pts[i - 1], pts[i]], distancia_m: metros(pts[i - 1], pts[i]) * 1.3, duracion_s: null });
        fin = { estado: "recta", tramos };
      }
      cacheRutas.set(clave, fin);
      if (cacheRutas.size > 60) cacheRutas.delete(cacheRutas.keys().next().value);
      setRes(fin);
    });
    return () => {
      vivo = false;
    };
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return res;
}

// ---------- Mapa (solo Google: los viajes ya no usan Leaflet) ----------------
export function MapaRutaViaje({ conductor = null, origen, destino, tramos = [], color = "#2be8ff", iconoCategoriaUrl = null }) {
  const google = useGoogleMapas();
  const encuadre = useMemo(() => [conductor, origen, destino].filter(Boolean), [conductor, origen, destino]);
  if (google !== "ok") {
    if (google === "cargando") return <div className="tz-solicitud-mapa tz-solicitud-mapa-cargando"><Loader2 size={16} className="tz-spin" /></div>;
    return <MapaNoDisponible className="tz-solicitud-mapa" />;
  }
  // "cargando": el ícono todavía no llegó (sin 🚖 un momento).
  const specConductor =
    iconoCategoriaUrl && iconoCategoriaUrl !== "cargando"
      ? iconoPuntoImagen(color, iconoCategoriaUrl)
      : iconoPunto(color, iconoCategoriaUrl === "cargando" ? "" : "🚖");
  const marcadores = [
    destino && marcadorGoogle("destino", destino, ICONO_DESTINO, COLOR_META, true, 1),
    origen && marcadorGoogle("recojo", origen, ICONO_RECOJO, color, true, 2),
    conductor && marcadorGoogle("conductor", conductor, specConductor, color, true, 3),
  ].filter(Boolean);
  // Con conductor: la ruta hacia el pasajero y, después, la del viaje.
  const ruta = tramos[0]?.puntos || null;
  const previa = conductor ? tramos[1]?.puntos || null : null;
  return (
    <div className="tz-solicitud-mapa" onClick={(e) => e.stopPropagation()}>
      <MapaGoogle
        className="tz-solicitud-mapa-google"
        centro={origen || destino}
        marcadores={marcadores}
        ruta={ruta}
        previa={previa}
        color={color}
        encuadre={encuadre}
        modoEncuadre="siempre"
        gestos="cooperative"
      />
    </div>
  );
}

// Mensaje de señas con su recojo y destino: mismo mapa de Google con la ruta.
export function MapaSenas({ origen, destino }) {
  const ruta = useRutaSolicitud({ desde: origen, hasta: destino });
  return <MapaRutaViaje origen={origen} destino={destino} tramos={ruta.tramos} />;
}

// ---------- Tarjeta de la solicitud (los dos lados) -------------------------
function useCuentaAtras(createdAt, activo) {
  const fin = createdAt ? new Date(createdAt).getTime() + SEGUNDOS_SOLICITUD * 1000 : 0;
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (!activo) return undefined;
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(t);
  }, [activo]);
  return Math.max(0, Math.min(SEGUNDOS_SOLICITUD, (fin - ahora) / 1000));
}

function AnilloSegundos({ restante }) {
  const pct = restante / SEGUNDOS_SOLICITUD;
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <span className={`tz-solicitud-reloj ${restante <= 10 ? "is-urgente" : ""}`}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <circle cx="12" cy="12" r={r} className="tz-solicitud-reloj-fondo" />
        <circle cx="12" cy="12" r={r} className="tz-solicitud-reloj-arco" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
      </svg>
      <b>{Math.ceil(restante)} s</b>
    </span>
  );
}

const MENSAJES_RESPUESTA = {
  tomado: "El pasajero ya eligió a otro conductor.",
  vencida: "La solicitud ya venció.",
  sin_asientos: "No tienes asientos libres para este viaje.",
  no_disponible: "Ponte en línea (Libre) para tomar viajes.",
  suspendido: "Tu cuenta está suspendida: no puedes tomar viajes por ahora.",
  sin_permiso: "Esta solicitud no es para tu cuenta.",
  no_existe: "Esta solicitud ya no existe.",
};

function textoResultado(estado, cierre, soyConductor) {
  if (cierre === "vencida") return { t: "⌛ Venció sin respuesta", c: "" };
  if (cierre === "rechazada_conductor") return { t: soyConductor ? "❌ La rechazaste" : "❌ El conductor no puede tomar este viaje", c: "" };
  if (cierre === "otro_conductor") return { t: soyConductor ? "El pasajero eligió a otro conductor" : "Elegiste viajar con otro conductor", c: "" };
  if (cierre === "cancelada_pasajero") return { t: soyConductor ? "El pasajero retiró la solicitud" : "Retiraste la solicitud", c: "" };
  if (estado === "aceptada") return { t: soyConductor ? "✅ Aceptaste: ve a recoger al pasajero" : "✅ ¡Aceptada! Tu conductor va en camino", c: "is-ok" };
  if (estado === "en_transito") return { t: "🚗 En camino — ¡buen viaje!", c: "is-ok" };
  if (estado === "finalizado") return { t: "🏁 Viaje finalizado", c: "is-ok" };
  if (estado === "cancelada") return { t: "⚠️ Viaje cancelado", c: "" };
  if (estado === "rechazada") return { t: "❌ Rechazada", c: "" };
  return null;
}

// conMapa: en el chat ya no va el mapa (solo el aviso); el mapa sale al
// tocar la barra de la carrera en la cara Viajes (CarrerasConductor.jsx).
export function TarjetaSolicitud({ mensaje, estado, soyConductor, color = "#2be8ff", iconoCategoriaUrl = null, onResponder, onCancelar, onVencer, conMapa = true }) {
  const pendiente = estado === "pendiente";
  const restante = useCuentaAtras(mensaje?.created_at, pendiente);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const vencidaRef = useRef(false);
  const origen = punto(mensaje?.origen_lat, mensaje?.origen_lng);
  const destino = punto(mensaje?.destino_lat, mensaje?.destino_lng);
  const precio = Number(String(mensaje?.mensaje || "").replace(",", ".").match(/(\d+(?:\.\d+)?)/)?.[1]) || null;
  const gemas = Number(mensaje?.gemas_cantidad) || 0;
  const pagaCon = { YAPE: "Yape", PLIN: "Plin", OTROS: "transferencia", EFECTIVO: "efectivo" }[mensaje?.metodo_pago] || null;

  // El conductor ve la ruta desde donde está él.
  const [miPunto, setMiPunto] = useState(null);
  useEffect(() => {
    if (!soyConductor || !pendiente || !conMapa) return undefined;
    let vivo = true;
    obtenerPosicionActual().then((p) => vivo && p && setMiPunto(p));
    return () => {
      vivo = false;
    };
  }, [soyConductor, pendiente, conMapa]);
  const ruta = useRutaSolicitud({ desde: pendiente && conMapa ? (soyConductor ? miPunto || origen : origen) : null, parada: soyConductor && miPunto ? origen : null, hasta: destino });
  const tramoRecojo = soyConductor && miPunto ? ruta.tramos[0] : null;
  const tramoViaje = soyConductor && miPunto ? ruta.tramos[1] : ruta.tramos[0];

  // Al llegar a 0, cualquiera de los dos la cierra como vencida (la base decide).
  useEffect(() => {
    if (!pendiente || restante > 0 || vencidaRef.current) return;
    vencidaRef.current = true;
    onVencer?.();
  }, [pendiente, restante]); // eslint-disable-line react-hooks/exhaustive-deps

  const responder = async (aceptar) => {
    if (enviando) return;
    setEnviando(true);
    setError("");
    const r = (await onResponder?.(mensaje.id, aceptar)) || {};
    setEnviando(false);
    if (r.error) setError("No se pudo enviar tu respuesta. Intenta de nuevo.");
    else if (r.status && r.status !== "ok" && r.status !== "ya_resuelta") setError(MENSAJES_RESPUESTA[r.status] || "No se pudo enviar tu respuesta.");
  };
  const retirar = async () => {
    if (enviando) return;
    setEnviando(true);
    setError("");
    const r = (await onCancelar?.(mensaje.id)) || {};
    setEnviando(false);
    if (r.error) setError("No se pudo retirar la solicitud. Intenta de nuevo.");
  };

  const resultado = pendiente ? null : textoResultado(estado, mensaje?.cierre, soyConductor);
  const kmViaje = num(mensaje?.viaje_km);

  return (
    <div className={`tz-solicitud-card ${pendiente ? "is-pendiente" : "is-resuelta"} ${soyConductor ? "is-conductor" : "is-pasajero"}`} style={{ "--tz-sol-color": color }}>
      <div className="tz-solicitud-cab">
        <span className="tz-solicitud-titulo">🚕 {soyConductor ? "Solicitud de viaje" : "Tu solicitud de viaje"}</span>
        {pendiente && <AnilloSegundos restante={restante} />}
      </div>
      {pendiente && conMapa && (origen || destino) && (
        <MapaRutaViaje conductor={soyConductor ? miPunto : null} origen={origen} destino={destino} tramos={ruta.tramos} color={color} iconoCategoriaUrl={iconoCategoriaUrl} />
      )}
      <div className="tz-solicitud-datos">
        <div className="tz-solicitud-precio">
          <small>Precio fijo</small>
          <strong>{precio != null ? soles(precio) : mensaje?.mensaje}</strong>
        </div>
        <div className="tz-solicitud-filas">
          {mensaje?.destino_nombre && (
            <p>
              <MapPin size={13} /> <span>{mensaje.destino_nombre}</span>
            </p>
          )}
          {pagaCon && (
            <p className="tz-solicitud-paga">
              <Wallet size={13} /> <span>Paga con {pagaCon}</span>
            </p>
          )}
          <p>
            <Route size={13} />
            <span>
              Viaje: {kmViaje != null ? `${kmViaje.toFixed(1).replace(".", ",")} km` : tramoViaje ? textoDistancia(tramoViaje.distancia_m) : "—"}
              {pendiente && tramoViaje?.duracion_s ? ` · ${textoMinutos(tramoViaje.duracion_s)}` : ""}
            </span>
          </p>
          {tramoRecojo && (
            <p>
              <Clock size={13} />
              <span>
                Recojo: {textoDistancia(tramoRecojo.distancia_m)}
                {tramoRecojo.duracion_s ? ` · llegas en ${textoMinutos(tramoRecojo.duracion_s)}` : ""}
              </span>
            </p>
          )}
          {gemas > 0 && pendiente && (
            <p className="tz-solicitud-gemas">
              <IconoGema color="verde" size={13} />
              <span>
                {soyConductor ? `Paga con ${gemas} ${gemas === 1 ? "gema verde" : "gemas verdes"}` : `Usarás ${gemas} ${gemas === 1 ? "gema verde" : "gemas verdes"}`}
              </span>
            </p>
          )}
        </div>
      </div>
      {pendiente && soyConductor && (
        <div className="tz-solicitud-acciones">
          <button type="button" className="tz-solicitud-btn tz-solicitud-aceptar" disabled={enviando} onClick={() => responder(true)}>
            {enviando ? <Loader2 size={15} className="tz-spin" /> : "✅"} Aceptar
          </button>
          <button type="button" className="tz-solicitud-btn tz-solicitud-rechazar" disabled={enviando} onClick={() => responder(false)}>
            ❌ Rechazar
          </button>
        </div>
      )}
      {pendiente && !soyConductor && (
        <div className="tz-solicitud-espera">
          <span>
            <Loader2 size={13} className="tz-spin" /> Esperando que el conductor acepte…
          </span>
          <button type="button" className="tz-solicitud-retirar" disabled={enviando} onClick={retirar}>
            Retirar
          </button>
        </div>
      )}
      {error && <p className="tz-error tz-solicitud-error">{error}</p>}
      <div className={`tz-solicitud-pie ${resultado ? "con-resultado" : ""}`}>
        {resultado && <p className={`tz-solicitud-resultado ${resultado.c}`}>{resultado.t}</p>}
        <span className="tz-chat-bubble-time">{mensaje?.created_at ? formatTime(mensaje.created_at) : ""}</span>
      </div>
    </div>
  );
}

// ---------- El pasajero arma su solicitud ----------------------------------
const MENSAJES_SOLICITAR = {
  en_viaje: "Ya tienes un viaje en curso: termínalo antes de pedir otro.",
  no_disponible: "Este conductor ya no está disponible. Elige otro en el Radar.",
  sin_asientos: "Este vehículo ya no tiene asientos libres. Elige otro en el Radar.",
  max_solicitudes: "Ya tienes 3 solicitudes esperando respuesta. Espera a que alguna se responda o venza.",
  muy_lejos: "El destino está demasiado lejos para un viaje en taxi.",
  sin_tarifa: "Este conductor todavía no tiene una tarifa configurada. Elige otro en el Radar.",
  metodo_no_disponible: "Este conductor ya no recibe ese método de pago: elige otro.",
  puntos_invalidos: "No pudimos ubicar tu punto de recojo. Márcalo en el mapa.",
  sin_permiso: "Inicia sesión como pasajero para pedir un viaje.",
};

export function ComponerSolicitud({ conductor, destino, color = "#2be8ff", iconoCategoriaUrl = null }) {
  const destinoPt = destino ? { lat: Number(destino.lat), lng: Number(destino.lon ?? destino.lng) } : null;
  const [origen, setOrigen] = useState(null);
  const [origenManual, setOrigenManual] = useState(false);
  const [gps, setGps] = useState("buscando"); // buscando | ok | error
  const [fijarOpen, setFijarOpen] = useState(false);
  const [cotizacion, setCotizacion] = useState(null); // { precio, km } | { status }
  const [gema, setGema] = useState(null);
  const [usarGema, setUsarGema] = useState(false);
  const [cantidadGema, setCantidadGema] = useState(1);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  // Cómo le paga (20270119100000): efectivo o los que recibe ESTE conductor.
  const [metodos, setMetodos] = useState(null);
  const [metodo, setMetodo] = useState("EFECTIVO");

  const leerGps = async () => {
    setGps("buscando");
    const p = await obtenerPosicionActual();
    if (p) {
      setOrigen(p);
      setOrigenManual(false);
      setGps("ok");
    } else {
      setGps(origen ? "ok" : "error");
      if (!origen) setError("");
    }
  };
  useEffect(() => {
    leerGps();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_gema_para_oferta", { p_conductor_id: conductor.id }).then(({ data, error: e }) => {
      if (vivo && !e && data) setGema(data);
    });
    supabase.rpc("taxi_metodos_conductor", { p_conductor_id: conductor.id }).then(({ data, error: e }) => {
      if (vivo && !e && data) setMetodos(data);
    });
    return () => {
      vivo = false;
    };
  }, [conductor.id]);
  const opcionesPago = [
    { key: "EFECTIVO", label: "Efectivo" },
    ...(metodos?.yape ? [{ key: "YAPE", label: "Yape" }] : []),
    ...(metodos?.plin ? [{ key: "PLIN", label: "Plin" }] : []),
    ...(metodos?.transferencia ? [{ key: "OTROS", label: "Transferencia" }] : []),
  ];

  const ruta = useRutaSolicitud({ desde: origen, hasta: destinoPt });
  const tramo = ruta.tramos[0];
  const km = ruta.estado !== "cargando" && tramo ? tramo.distancia_m / 1000 : null;

  useEffect(() => {
    if (km == null) return undefined;
    let vivo = true;
    setCotizacion(null);
    supabase.rpc("taxi_cotizar_viaje", { p_conductor_id: conductor.id, p_km: Number(km.toFixed(2)) }).then(({ data, error: e }) => {
      if (!vivo) return;
      if (e) setCotizacion({ status: "error" });
      else setCotizacion(data?.status === "ok" ? { precio: Number(data.precio), km: Number(data.km) } : { status: data?.status || "error" });
    });
    return () => {
      vivo = false;
    };
  }, [km != null ? km.toFixed(2) : null, conductor.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const precio = cotizacion?.precio ?? null;
  const nGemas = gemasEfectivas(gema, precio, usarGema, cantidadGema);
  const listo = !!(origen && destinoPt && precio != null) && !enviando;

  const enviar = async () => {
    if (!listo) return;
    setEnviando(true);
    setError("");
    const { data, error: e } = await supabase.rpc("taxi_solicitar_viaje", {
      p_conductor_id: conductor.id,
      p_origen_lat: origen.lat,
      p_origen_lng: origen.lng,
      p_destino_lat: destinoPt.lat,
      p_destino_lng: destinoPt.lng,
      p_destino_nombre: destino?.nombre || null,
      p_km: ruta.estado === "ok" && km != null ? Number(km.toFixed(2)) : null,
      p_gemas: nGemas,
      p_metodo: metodo,
    });
    setEnviando(false);
    if (e) {
      const msg = e.message || "";
      setError(
        /fuera_de_radio/.test(msg)
          ? "Este conductor está muy lejos de tu punto de recojo. Elige uno más cerca en el Radar."
          : /suspendida/i.test(msg)
            ? msg
            : "No se pudo enviar la solicitud. Intenta de nuevo."
      );
      return;
    }
    if (data?.status !== "ok" && data?.status !== "ya_pendiente") setError(MENSAJES_SOLICITAR[data?.status] || "No se pudo enviar la solicitud.");
    // ok: la tarjeta llega por el chat en vivo y este borrador desaparece.
  };

  const textoRecojo =
    gps === "buscando" && !origen
      ? "Buscando tu ubicación…"
      : origen
        ? origenManual
          ? "Punto marcado en el mapa"
          : "Donde estás ahora"
        : "Marca tu punto de recojo en el mapa";

  return (
    <div className="tz-solicitud-card tz-solicitud-borrador" style={{ "--tz-sol-color": color }}>
      <div className="tz-solicitud-cab">
        <span className="tz-solicitud-titulo">🚕 Pide tu viaje</span>
      </div>
      <div className="tz-solicitud-puntos">
        <div className={`tz-solicitud-punto is-recojo ${origen ? "" : "is-falta"}`}>
          <span className="tz-solicitud-punto-ico">🚩</span>
          <span className="tz-solicitud-punto-texto">
            <small>Recojo</small>
            {textoRecojo}
          </span>
          {gps === "buscando" && !origen && <Loader2 size={14} className="tz-spin" />}
          <button type="button" className="tz-solicitud-mini-btn" onClick={() => setFijarOpen(true)} aria-label="Marcar en el mapa" title="Marcar en el mapa">
            <MapPin size={14} />
          </button>
        </div>
        <div className="tz-solicitud-punto is-destino">
          <span className="tz-solicitud-punto-ico">🏁</span>
          <span className="tz-solicitud-punto-texto">
            <small>Destino</small>
            {destino?.nombre || "Tu destino"}
          </span>
        </div>
      </div>
      {origen && destinoPt && <MapaRutaViaje origen={origen} destino={destinoPt} tramos={ruta.tramos} color={color} iconoCategoriaUrl={iconoCategoriaUrl} />}
      <div className="tz-solicitud-datos">
        <div className="tz-solicitud-precio">
          <small>Precio fijo</small>
          <strong>{precio != null ? soles(precio) : origen ? <Loader2 size={18} className="tz-spin" /> : "—"}</strong>
        </div>
        <div className="tz-solicitud-filas">
          <p>
            <Route size={13} />
            <span>
              {tramo ? `${ruta.estado === "recta" ? "≈ " : ""}${textoDistancia(tramo.distancia_m)}` : "Calculando la ruta…"}
              {tramo?.duracion_s ? ` · ${textoMinutos(tramo.duracion_s)}` : ""}
            </span>
          </p>
          {nGemas > 0 && precio != null && gema && (
            <p className="tz-solicitud-gemas">
              <IconoGema color="verde" size={13} />
              <span>Pagas {soles(Math.max(precio - (Number(gema.valor) || 0.1) * nGemas, 0))} en mano</span>
            </p>
          )}
        </div>
      </div>
      {gema?.activo && precio != null && (
        <InterruptorGema gema={gema} tarifa={precio} activo={usarGema} onCambiar={setUsarGema} cantidad={cantidadGema} onCantidad={setCantidadGema} />
      )}
      {opcionesPago.length > 1 && (
        <div className="tz-solicitud-metodos" role="radiogroup" aria-label="Cómo pagas">
          <small>¿Cómo le pagas?</small>
          <div>
            {opcionesPago.map((o) => (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={metodo === o.key}
                className={`tz-solicitud-metodo ${metodo === o.key ? "is-activo" : ""}`}
                onClick={() => setMetodo(o.key)}
              >
                {o.label}
              </button>
            ))}
          </div>
          {metodo !== "EFECTIVO" && <p>Al terminar el viaje te aparece el botón para copiar su número.</p>}
        </div>
      )}
      {cotizacion?.status && <p className="tz-error tz-solicitud-error">{MENSAJES_SOLICITAR[cotizacion.status] || "No se pudo calcular el precio. Intenta de nuevo."}</p>}
      <button type="button" className="tz-solicitud-enviar" disabled={!listo} onClick={enviar}>
        {enviando ? <Loader2 size={16} className="tz-spin" /> : null}
        {precio != null ? `Enviar solicitud · ${soles(precio)}` : "Enviar solicitud"}
      </button>
      <small className="tz-solicitud-nota">El precio es fijo, según los km del recorrido. El conductor tiene {SEGUNDOS_SOLICITUD} s para aceptarla.</small>
      {error && <p className="tz-error tz-solicitud-error">{error}</p>}
      {fijarOpen &&
        createPortal(
          <MapaFijarPunto
            titulo="Punto de recojo"
            inicial={origen}
            centro={origen ? [origen.lat, origen.lng] : destinoPt ? [destinoPt.lat, destinoPt.lng] : undefined}
            onGuardar={(p) => {
              setOrigen({ lat: p.lat, lng: p.lng });
              setOrigenManual(true);
              setGps("ok");
              setFijarOpen(false);
              return null;
            }}
            onCerrar={() => setFijarOpen(false)}
          />,
          document.body
        )}
    </div>
  );
}
