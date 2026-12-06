import { useEffect, useState } from "react";
import { Bot, Minus, Plus } from "lucide-react";
import { supabase } from "../supabaseClient";

// MISMO archivo en Caja y en Taxi-PE (src/components/ConfigDonPejePlan.jsx).
// para: "negocio" | "cliente" (Caja) · "conductor" | "recolector" | "pasajero" (Taxi).
// Don Peje (IA) en un plan de negocio o una membresía de cliente (0215):
// cuántos TOKENS al mes trae y su NIVEL de respuesta. Cada consulta gasta
// los tokens reales que cobra DeepSeek; a más nivel, respuestas más
// completas y más datos revisados (más tokens por consulta). Debajo: a
// cuántas consultas equivalen en cada nivel y el costo aproximado, con el
// promedio REAL de tokens por consulta de cada nivel cuando ya hay uso.
export const NIVELES_IA = [
  { id: "breve", label: "Breve", desc: "1–2 oraciones, directo al dato" },
  { id: "normal", label: "Normal", desc: "Hasta 4 oraciones, explica un poco" },
  { id: "detallado", label: "Detallado", desc: "Completo: compara y recomienda" },
];
export const nombreNivel = (n) => NIVELES_IA.find((x) => x.id === n)?.label.toLowerCase() || "breve";
const ESTIMADO = { breve: 2000, normal: 3500, detallado: 7000 };
// deepseek-flash (USD por token): ~90 % entrada a 0,15 y 10 % salida a 0,60
// por millón en horario normal; el doble en horario pico.
const USD_TOKEN = (0.9 * 0.15 + 0.1 * 0.6) / 1e6;
export const milesIA = (n) => {
  const f = (x) => x.toFixed(1).replace(/\.0$/, "").replace(".", ",");
  return n >= 1e6 ? `${f(n / 1e6)} M` : n >= 1e4 ? `${Math.round(n / 1000)} mil` : n >= 1000 ? `${f(n / 1000)} mil` : `${Math.round(n)}`;
};
const usd = (n) => (n < 0.01 ? "< US$ 0.01" : `US$ ${n.toFixed(2)}`);
// "≈ 150 consultas" de un nivel con esos tokens.
export const consultasAprox = (tokens, tpc) => Math.floor(Math.max(Number(tokens) || 0, 0) / Math.max(Number(tpc) || 1, 1));

let cache = null;
// Tokens por consulta de un nivel (el promedio real si ya se leyó).
export const tokensDeNivel = (nivel) => Number((cache || ESTIMADO)[nivel] || ESTIMADO[nivel] || ESTIMADO.breve);
// "100 mil tokens al mes (≈ 50 consultas breves)".
export const textoTokensIA = (tokens, nivel) => {
  const t = Number(tokens) || 0;
  const etq = { breve: "breves", normal: "normales", detallado: "detalladas" }[nivel] || "breves";
  return `${milesIA(t)} tokens al mes (≈ ${consultasAprox(t, tokensDeNivel(nivel))} consultas ${etq})`;
};
export function useTokensNivel() {
  const [t, setT] = useState(cache || ESTIMADO);
  useEffect(() => {
    if (cache) return;
    supabase.rpc("donpeje_ia_resumen").then(({ data, error }) => {
      if (!error && data?.niveles) {
        cache = { ...ESTIMADO, ...data.niveles };
        setT(cache);
      }
    });
  }, []);
  return t;
}

// Paso del +/- según el tamaño (en tokens).
const pasoDe = (n) => (n < 50000 ? 5000 : n < 500000 ? 25000 : n < 2000000 ? 100000 : 500000);
const MAX = 1000000000;

export default function ConfigDonPejePlan({ tokens, nivel, onCambiar, para = "negocio" }) {
  const tokensNivel = useTokensNivel();
  const n = Math.max(0, Number(tokens) || 0);
  const tpc = (k) => Number(tokensNivel[k] || ESTIMADO[k]);
  const poner = (c) => onCambiar({ tokens: n, nivel, ...c });
  // Se escribe en MILES de tokens (100 = 100 mil).
  const [texto, setTexto] = useState(String(Math.round(n / 1000)));
  useEffect(() => {
    setTexto(String(Math.round(n / 1000)));
  }, [n]);

  return (
    <div className={`tz-cdp${n > 0 ? " is-activo" : ""}`}>
      <div className="tz-cdp-cab">
        <span className="tz-cdp-titulo">
          <Bot size={15} /> Don Peje (IA)
        </span>
        <span className="tz-ajustes-contador">
          <button type="button" onClick={() => poner({ tokens: Math.max(0, n - pasoDe(n - 1)) })} disabled={n <= 0} aria-label="Menos">
            <Minus size={14} />
          </button>
          <input
            className="tz-cdp-num"
            inputMode="numeric"
            value={texto}
            onChange={(e) => {
              const t = e.target.value.replace(/\D/g, "").slice(0, 7);
              setTexto(t);
              poner({ tokens: Math.min(MAX, (Number(t) || 0) * 1000) });
            }}
            aria-label="Miles de tokens al mes"
          />
          <span className="tz-cdp-unidad">mil</span>
          <button type="button" onClick={() => poner({ tokens: Math.min(MAX, n + pasoDe(n)) })} aria-label="Más">
            <Plus size={14} />
          </button>
        </span>
      </div>
      <small className="tz-cdp-nota">
        {n > 0
          ? `${milesIA(n)} tokens al mes ${para === "negocio" ? "para todo el negocio (admin y cajeros)" : `por ${para}`} · cada consulta gasta los suyos · ≈ ${usd(
              n * USD_TOKEN
            )}–${usd(n * USD_TOKEN * 2).replace("US$ ", "")} al mes`
          : `Sin tokens: Don Peje solo entiende órdenes simples${para === "pasajero" ? "." : " y lo invita a mejorar."}`}
      </small>
      <div className="tz-cdp-niveles" role="radiogroup" aria-label="Nivel de respuesta">
        {NIVELES_IA.map((x) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={nivel === x.id}
            className={`tz-cdp-nivel${nivel === x.id ? " is-on" : ""}`}
            onClick={() => poner({ nivel: x.id })}
          >
            <b>{x.label}</b>
            <small>{x.desc}</small>
            <small className="tz-cdp-tok">≈ {milesIA(tpc(x.id))} tokens/consulta</small>
            {n > 0 && <span className="tz-cdp-equiv">≈ {consultasAprox(n, tpc(x.id))} consultas</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
