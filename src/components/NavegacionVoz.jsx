import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { metros } from "../lib/googleMapas";

// Navegación por voz (conductor y repartidor): solo existe mientras el mapa
// está en pantalla grande (MapaGoogle la monta en `capas(true)`), y calla
// si la página se oculta. Lee las indicaciones de Google (ruta-google con
// `pasos`, en español) con la voz del teléfono (speechSynthesis): sin costo
// extra. Mientras habla, el aura del micrófono brilla en el cartel.
//   - Al abrir: la primera indicación, de inmediato.
//   - A ~250 m de cada giro: «En 200 metros, …»; al llegar (~45 m): la
//     indicación.
// El botón del cartel la silencia (se recuerda en este teléfono).

const AVISO_M = 250;
const AHORA_M = 45;
const CLAVE_MUDO = "tz-nav-voz-mudo";

let vozCache = null;
function vozEspanol() {
  const s = window.speechSynthesis;
  const voces = s?.getVoices?.() || [];
  if (vozCache && voces.includes(vozCache)) return vozCache;
  vozCache =
    voces.find((v) => /^es[-_]PE/i.test(v.lang)) ||
    voces.find((v) => /^es[-_](419|US|MX|CO|AR|CL)/i.test(v.lang)) ||
    voces.find((v) => /^es/i.test(v.lang)) ||
    null;
  return vozCache;
}

const redondeo = (m) => (m >= 150 ? Math.round(m / 50) * 50 : Math.round(m / 10) * 10);
const clave = (p, i) => `${p.t}|${p.lat.toFixed(4)},${p.lng.toFixed(4)}|${i === 0 ? "0" : "n"}`;

export default function NavegacionVoz({ pasos, desde, oculta = false }) {
  const [mudo, setMudo] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_MUDO) === "1";
    } catch {
      return false;
    }
  });
  const [hablando, setHablando] = useState(false);
  const [texto, setTexto] = useState("");
  const dichos = useRef(new Set()); // indicaciones ya dichas (al llegar)
  const avisados = useRef(new Set()); // «En X metros…» ya dichos
  const inicio = useRef(false);
  const pendiente = useRef(""); // iOS: si no arrancó, se dice al primer toque
  const mudoRef = useRef(mudo);
  mudoRef.current = mudo;
  const soporta = typeof window !== "undefined" && "speechSynthesis" in window;

  const decir = (t) => {
    setTexto(t);
    if (!soporta || mudoRef.current || document.hidden) return;
    const s = window.speechSynthesis;
    s.cancel();
    const u = new SpeechSynthesisUtterance(t);
    const v = vozEspanol();
    if (v) u.voice = v;
    u.lang = v?.lang || "es-PE";
    u.rate = 1.02;
    u.onstart = () => {
      pendiente.current = "";
      setHablando(true);
    };
    u.onend = () => setHablando(false);
    u.onerror = () => setHablando(false);
    pendiente.current = t;
    s.speak(u);
  };
  const decirRef = useRef(decir);
  decirRef.current = decir;

  // Al salir del mapa grande o al ocultar la página: silencio.
  useEffect(() => {
    if (!soporta) return undefined;
    const s = window.speechSynthesis;
    s.getVoices();
    const alVisibilidad = () => {
      if (document.hidden) {
        s.cancel();
        setHablando(false);
      }
    };
    // iOS solo deja hablar tras un toque: si la primera no arrancó, va ahí.
    const alTocar = () => {
      if (pendiente.current && !s.speaking) decirRef.current(pendiente.current);
    };
    document.addEventListener("visibilitychange", alVisibilidad);
    document.addEventListener("pointerdown", alTocar, true);
    return () => {
      document.removeEventListener("visibilitychange", alVisibilidad);
      document.removeEventListener("pointerdown", alTocar, true);
      s.cancel();
    };
  }, [soporta]);

  // Cada posición nueva: ¿toca avisar o indicar?
  useEffect(() => {
    if (!Array.isArray(pasos) || !pasos.length || !desde) return;
    if (!inicio.current) {
      inicio.current = true;
      dichos.current.add(clave(pasos[0], 0));
      decirRef.current(pasos[0].t);
      return;
    }
    // La primera de cada ruta recalculada no se repite («Dirígete…»).
    dichos.current.add(clave(pasos[0], 0));
    let siguiente = -1;
    let cercano = -1;
    let dCercano = Infinity;
    for (let i = 1; i < pasos.length; i++) {
      if (dichos.current.has(clave(pasos[i], i))) continue;
      const d = metros(desde, pasos[i]);
      if (siguiente < 0) siguiente = i;
      if (d <= AHORA_M && d < dCercano) {
        cercano = i;
        dCercano = d;
      }
      if (siguiente >= 0 && i > siguiente + 3) break;
    }
    if (cercano >= 0) {
      for (let j = 0; j <= cercano; j++) dichos.current.add(clave(pasos[j], j));
      decirRef.current(pasos[cercano].t);
      return;
    }
    if (siguiente >= 0) {
      const p = pasos[siguiente];
      const d = metros(desde, p);
      const k = clave(p, siguiente);
      if (d <= AVISO_M && d > AHORA_M * 2 && !avisados.current.has(k)) {
        avisados.current.add(k);
        decirRef.current(`En ${redondeo(d)} metros, ${p.t.charAt(0).toLowerCase()}${p.t.slice(1)}`);
      }
    }
  }, [pasos, desde?.lat, desde?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!Array.isArray(pasos) || !pasos.length) return null;

  const alternar = () => {
    const nuevo = !mudo;
    setMudo(nuevo);
    mudoRef.current = nuevo;
    try {
      localStorage.setItem(CLAVE_MUDO, nuevo ? "1" : "0");
    } catch {
      /* sin almacenamiento */
    }
    if (nuevo) {
      if (soporta) window.speechSynthesis.cancel();
      setHablando(false);
    } else if (texto) decir(texto);
  };

  return (
    <div className={`tz-nav-voz ${hablando ? "is-hablando" : ""} ${mudo ? "is-mudo" : ""} ${oculta ? "is-oculta" : ""}`} role="status" aria-live="polite">
      <button
        type="button"
        className="tz-nav-voz-btn"
        onClick={alternar}
        aria-label={mudo ? "Activar la voz" : "Silenciar la voz"}
        title={mudo ? "Activar la voz" : "Silenciar la voz"}
      >
        <span className="tz-nav-voz-aura" aria-hidden="true" />
        {mudo ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
      {texto && (
        <span className="tz-nav-voz-texto" key={texto}>
          {texto}
        </span>
      )}
    </div>
  );
}
