import { useCallback, useEffect, useState } from "react";
import { Mic, MapPin, Check, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { esIOS } from "../lib/push";
import PruebaDictado from "./PruebaDictado";

// Permisos de este dispositivo: micrófono (hablarle a Don Peje, notas de
// voz) y ubicación (mapas, radar, delivery) — MISMO archivo en Taxi-PE y
// Caja (src/components/PermisosDispositivo.jsx). Va en «Configuraciones y
// permisos» de todos los roles. Muestra el estado y un botón para pedirlo;
// si quedó bloqueado, explica dónde activarlo (el navegador ya no vuelve a
// preguntar).

const PERMISOS = [
  { id: "microphone", nombre: "Micrófono", icono: Mic, para: "Para hablarle a Don Peje y mandar notas de voz." },
  { id: "geolocation", nombre: "Ubicación", icono: MapPin, para: "Para los mapas, el radar y el delivery." },
];

const COMO_ACTIVAR = {
  microphone: esIOS()
    ? "En el iPhone: Ajustes › Safari › Micrófono › Permitir (o «aA» en la barra › Ajustes del sitio web). Para dictar también: Ajustes › General › Teclado › Activar Dictado."
    : "Toca el candado junto a la dirección › Permisos › Micrófono › Permitir, y recarga la página.",
  geolocation: esIOS()
    ? "En el iPhone: Ajustes › Privacidad y seguridad › Localización › activada, y Ajustes › Safari › Ubicación › Permitir."
    : "Toca el candado junto a la dirección › Permisos › Ubicación › Permitir, y recarga la página.",
};

async function consultar(id) {
  try {
    const r = await navigator.permissions?.query({ name: id });
    return r?.state || "prompt";
  } catch {
    return "prompt"; // el navegador no deja consultarlo: se puede pedir
  }
}

function pedir(id) {
  if (id === "microphone") {
    if (!navigator.mediaDevices?.getUserMedia) return Promise.resolve("denied");
    return navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        s.getTracks().forEach((t) => t.stop());
        return "granted";
      })
      .catch(() => "denied");
  }
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok("denied");
    navigator.geolocation.getCurrentPosition(
      () => ok("granted"),
      (e) => ok(e?.code === 1 ? "denied" : "prompt"),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  });
}

function FilaPermiso({ p }) {
  const [estado, setEstado] = useState(null); // granted | denied | prompt
  const [pidiendo, setPidiendo] = useState(false);
  const leer = useCallback(() => consultar(p.id).then(setEstado), [p.id]);
  useEffect(() => {
    leer();
    window.addEventListener("focus", leer);
    return () => window.removeEventListener("focus", leer);
  }, [leer]);

  const alPedir = async () => {
    setPidiendo(true);
    const r = await pedir(p.id);
    setPidiendo(false);
    setEstado(r === "granted" ? "granted" : await consultar(p.id).then((s) => (s === "prompt" && r === "denied" ? "denied" : s)));
  };

  const Icono = p.icono;
  return (
    <div className={`tz-permiso ${estado === "granted" ? "is-ok" : estado === "denied" ? "is-no" : ""}`}>
      <span className="tz-permiso-icono">
        <Icono size={16} />
      </span>
      <span className="tz-permiso-texto">
        <strong>{p.nombre}</strong>
        <small>{p.para}</small>
      </span>
      {estado === "granted" ? (
        <span className="tz-permiso-estado">
          <Check size={13} /> Permitido
        </span>
      ) : (
        <button type="button" className="tz-chatfijo-avisos tz-permiso-btn" onClick={alPedir} disabled={pidiendo || estado == null}>
          {pidiendo ? <Loader2 size={13} className="tz-spin" /> : null} {estado === "denied" ? "Reintentar" : "Permitir"}
        </button>
      )}
      {estado === "denied" && (
        <p className="tz-permiso-ayuda">
          <ShieldAlert size={13} /> Está bloqueado. {COMO_ACTIVAR[p.id]}
        </p>
      )}
    </div>
  );
}

export default function PermisosDispositivo() {
  return (
    <div className="tz-permisos">
      <style>{CSS_PERMISOS}</style>
      {PERMISOS.map((p) => (
        <FilaPermiso key={p.id} p={p} />
      ))}
      {esIOS() && (
        <p className="tz-permiso-nota">
          En iPhone, Safari vuelve a preguntar por el micrófono cada vez que recargas la página. Para que lo recuerde:
          Ajustes › Apps › Safari › Micrófono › <b>Permitir</b>.
        </p>
      )}
      {/* Si el dictado no funciona: qué responde el teléfono, sin la app de por medio. */}
      <PruebaDictado />
    </div>
  );
}

// Con su título, para los modales que no tienen «Este dispositivo».
export function SeccionPermisos() {
  return (
    <section className="tz-config-seccion">
      <h3>
        <ShieldCheck size={15} /> Permisos de este dispositivo
      </h3>
      <PermisosDispositivo />
    </section>
  );
}

const CSS_PERMISOS = `
.tz-permisos { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; text-align: left; }
.tz-permiso { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px;
  background: rgba(255,255,255,0.03); border: 1px solid var(--border-soft, rgba(255,255,255,0.08));
  animation: tz-permiso-in .45s cubic-bezier(.34,1.56,.64,1) both; transition: border-color .3s ease, box-shadow .3s ease; }
.tz-permiso + .tz-permiso { animation-delay: .07s; }
@keyframes tz-permiso-in { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
.tz-permiso.is-ok { border-color: rgba(57,255,172,0.45); box-shadow: 0 0 14px rgba(57,255,172,0.12); }
.tz-permiso.is-no { border-color: rgba(255,157,61,0.5); }
.tz-permiso-icono { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; color: var(--cyan, #2be8ff);
  background: rgba(43,232,255,0.1); border: 1px solid rgba(43,232,255,0.35); }
.tz-permiso.is-ok .tz-permiso-icono { color: #39ffac; background: rgba(57,255,172,0.1); border-color: rgba(57,255,172,0.45); }
.tz-permiso.is-no .tz-permiso-icono { color: #ff9d3d; background: rgba(255,157,61,0.1); border-color: rgba(255,157,61,0.5); }
.tz-permiso-texto { display: flex; flex-direction: column; min-width: 0; }
.tz-permiso-texto strong { font-size: 14px; color: var(--text, #fff); }
.tz-permiso-texto small { font-size: 12px; color: var(--text-dim, #a9a3c9); }
.tz-permiso-estado { display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; font-weight: 800; color: #39ffac;
  animation: tz-permiso-in .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-permiso-btn { white-space: nowrap; }
.tz-permiso-nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--text-dim, #a9a3c9); }
.tz-permiso-ayuda { grid-column: 1 / -1; margin: 0; display: flex; gap: 6px; align-items: flex-start; font-size: 12px; line-height: 1.4; color: #ffc48a; }
.tz-permiso-ayuda svg { flex-shrink: 0; margin-top: 1px; }
`;
