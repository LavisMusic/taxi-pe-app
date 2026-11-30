import { useEffect, useId, useMemo, useRef, useState } from "react";

// Curva de recolección de gemas — MISMO archivo en Caja y Taxi-PE
// (src/components/GraficoMeta.jsx): mantener iguales.
//
// Gráfico estadístico del periodo: de izquierda (inicio) a derecha (fecha de
// vencimiento). La curva muestra cuántas gemas fue juntando día a día; el
// punto pulsante es hoy y la línea punteada va hasta la META, fijada a la
// derecha en la fecha en que vence. Al previsualizar otra meta (`metaVista`),
// el eje se estira con un resorte para hacerle espacio; al volver, se
// encoge igual.
// Props:
//   color: "celeste" | "verde"
//   desde, vence: fechas (ISO) del periodo
//   inicio: gemas al empezar el periodo
//   serie: [{ d: "AAAA-MM-DD", n: gemas cobradas ese día }]
//   tiene: gemas de hoy (el último punto coincide siempre con esto)
//   meta: meta actual · metaVista: la meta que se está mirando (opcional)

const W = 340;
const H = 196;
const PAD = { l: 12, r: 40, t: 26, b: 30 };
const DIA = 86400000;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fecha = (t) => {
  const d = new Date(t);
  return `${d.getDate()} ${MESES[d.getMonth()]}`;
};

// Resorte: sigue al valor nuevo con un pequeño rebote.
function useResorte(valor, ms = 900) {
  const [v, setV] = useState(valor);
  const actual = useRef(valor);
  useEffect(() => {
    const de = actual.current;
    if (de === valor) return undefined;
    const inicio = performance.now();
    let cuadro = 0;
    const c1 = 1.4;
    const c3 = c1 + 1;
    const paso = (t) => {
      const p = Math.min((t - inicio) / ms, 1);
      const e = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); // easeOutBack
      const x = de + (valor - de) * e;
      actual.current = x;
      setV(x);
      if (p < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [valor, ms]);
  return v;
}

// Curva suave que no se pasa de los puntos (monótona, Fritsch–Carlson).
function curva(p) {
  if (p.length < 2) return p.length ? `M${p[0][0]},${p[0][1]}` : "";
  const n = p.length;
  const d = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  let s = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    s += ` C${(p[i][0] + h).toFixed(1)},${(p[i][1] + m[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - m[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`;
  }
  return s;
}

export default function GraficoMeta({ color = "celeste", desde, vence, inicio = 0, serie = [], tiene = 0, meta = 0, metaVista = null }) {
  const id = useId().replace(/:/g, "");
  const hoy = Date.now();
  const t0 = desde ? new Date(desde).getTime() : hoy - 30 * DIA;
  const tv = vence ? new Date(vence).getTime() : t0 + 30 * DIA;
  const t1 = Math.max(tv, hoy, t0 + DIA);
  const objetivo = Math.max(1, metaVista || meta);

  // Puntos acumulados día a día (desde el inicio hasta hoy).
  const acumulado = useMemo(() => {
    const porDia = new Map((Array.isArray(serie) ? serie : []).map((s) => [String(s.d).slice(0, 10), Number(s.n) || 0]));
    const pts = [];
    let g = Math.max(0, Number(inicio) || 0);
    const dias = Math.max(1, Math.ceil((hoy - t0) / DIA));
    const paso = Math.max(1, Math.ceil(dias / 40)); // como mucho ~40 puntos
    pts.push([t0, g]);
    for (let i = 0; i <= dias; i++) {
      const t = t0 + i * DIA;
      const clave = new Date(t - 5 * 3600000).toISOString().slice(0, 10); // día en Lima
      g += porDia.get(clave) || 0;
      if (i % paso === 0 && t > t0 && t < hoy) pts.push([t, g]);
    }
    pts.push([hoy, Number(tiene) || 0]);
    return pts;
  }, [serie, inicio, tiene, t0, hoy]);

  const yMax = useResorte(Math.max(objetivo, Number(tiene) || 0, 1) * 1.2);
  const metaY = useResorte(objetivo);

  const x = (t) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (g) => H - PAD.b - (Math.max(0, g) / yMax) * (H - PAD.t - PAD.b);
  const pts = acumulado.map(([t, g]) => [x(t), y(g)]);
  const linea = curva(pts);
  const base = H - PAD.b;
  const area = pts.length ? `${linea} L${pts[pts.length - 1][0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base} Z` : "";
  const [hx, hy] = pts[pts.length - 1] || [PAD.l, base];
  const mx = x(tv);
  const my = y(metaY);
  const proyeccion = `M${hx.toFixed(1)},${hy.toFixed(1)} Q${((hx + mx) / 2).toFixed(1)},${(hy - (hy - my) * 0.15).toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`;
  const llego = (Number(tiene) || 0) >= objetivo;
  const subiendo = metaVista != null && metaVista !== meta;
  const metaVieja = subiendo ? y(meta) : null;
  const guias = [0.25, 0.5, 0.75, 1].map((f) => base - f * (H - PAD.t - PAD.b));
  const hoyLejosDeBordes = hx - PAD.l > 34 && mx - hx > 34;

  return (
    <div className={`tz-gmeta tz-gmeta-${color}`}>
      <style>{ESTILO}</style>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Tienes ${tiene} de ${objetivo} gemas`}>
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--gm)" stopOpacity=".42" />
            <stop offset="1" stopColor="var(--gm)" stopOpacity="0" />
          </linearGradient>
          <filter id={`b${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        {guias.map((gy, i) => (
          <line key={i} x1={PAD.l} x2={W - PAD.r + 14} y1={gy} y2={gy} className="tz-gmeta-guia" />
        ))}
        <line x1={mx} x2={mx} y1={PAD.t - 10} y2={base} className="tz-gmeta-vence" />

        <path d={area} fill={`url(#a${id})`} className="tz-gmeta-area" />
        <path d={linea} className="tz-gmeta-brillo" filter={`url(#b${id})`} />
        <path d={linea} className="tz-gmeta-linea" pathLength="1" />
        {!llego && <path d={proyeccion} className="tz-gmeta-proy" />}

        {metaVieja != null && <circle cx={mx} cy={metaVieja} r="5" className="tz-gmeta-vieja" />}
        <g className={`tz-gmeta-meta${llego ? " is-llego" : ""}${subiendo ? " is-sube" : ""}`}>
          <circle cx={mx} cy={my} r="13" className="tz-gmeta-aura" />
          <circle cx={mx} cy={my} r="7.5" className="tz-gmeta-anillo" />
          <circle cx={mx} cy={my} r="3" className="tz-gmeta-centro" />
          <text x={mx + 12} y={my + 4} className="tz-gmeta-num">
            {Math.round(metaY)}
          </text>
        </g>

        <g className="tz-gmeta-hoy">
          <circle cx={hx} cy={hy} r="9" className="tz-gmeta-pulso" />
          <circle cx={hx} cy={hy} r="4.5" className="tz-gmeta-punto" />
          <text x={Math.min(Math.max(hx, 30), mx - 30)} y={Math.max(hy - 12, 12)} textAnchor="middle" className="tz-gmeta-tiene">
            {tiene}
          </text>
        </g>

        <text x={PAD.l} y={H - 9} className="tz-gmeta-eje">
          {fecha(t0)}
        </text>
        {hoyLejosDeBordes && (
          <text x={hx} y={H - 9} textAnchor="middle" className="tz-gmeta-eje">
            hoy
          </text>
        )}
        <text x={mx} y={H - 9} textAnchor="middle" className="tz-gmeta-eje is-vence">
          {fecha(tv)}
        </text>
      </svg>
    </div>
  );
}

const ESTILO = `
.tz-gmeta { --gm: #2be8ff; --gm-rgb: 43,232,255; position: relative; margin: 10px 0 4px; border-radius: 16px; padding: 4px 2px 0;
  background: radial-gradient(120% 90% at 85% 10%, rgba(var(--gm-rgb), .1), transparent 60%), rgba(255,255,255,.02);
  border: 1px solid rgba(var(--gm-rgb), .18); animation: tz-gmeta-in .55s cubic-bezier(.34,1.56,.64,1) both; }
.tz-gmeta-verde { --gm: #39ffb0; --gm-rgb: 57,255,176; }
@keyframes tz-gmeta-in { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
.tz-gmeta svg { display: block; width: 100%; height: auto; overflow: visible; }
.tz-gmeta-guia { stroke: rgba(255,255,255,.06); stroke-width: 1; }
.tz-gmeta-vence { stroke: rgba(var(--gm-rgb), .25); stroke-width: 1; stroke-dasharray: 2 4; }
.tz-gmeta-area { animation: tz-gmeta-fade 1.1s ease .25s both; }
@keyframes tz-gmeta-fade { from { opacity: 0; } to { opacity: 1; } }
.tz-gmeta-linea { fill: none; stroke: var(--gm); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round;
  stroke-dasharray: 1; stroke-dashoffset: 1; animation: tz-gmeta-traza 1.2s cubic-bezier(.4,.1,.2,1) .1s forwards; }
@keyframes tz-gmeta-traza { to { stroke-dashoffset: 0; } }
.tz-gmeta-brillo { fill: none; stroke: var(--gm); stroke-width: 6; opacity: .35; animation: tz-gmeta-fade 1.2s ease .4s both; }
.tz-gmeta-proy { fill: none; stroke: rgba(var(--gm-rgb), .55); stroke-width: 1.6; stroke-dasharray: 3 5; stroke-linecap: round;
  animation: tz-gmeta-fade .6s ease 1.1s both, tz-gmeta-corre 1.6s linear infinite; }
@keyframes tz-gmeta-corre { to { stroke-dashoffset: -16; } }
.tz-gmeta-meta { animation: tz-gmeta-fade .5s ease .9s both; }
.tz-gmeta-aura { fill: rgba(var(--gm-rgb), .14); transform-box: fill-box; transform-origin: center; animation: tz-gmeta-late 2.2s ease-in-out infinite; }
.tz-gmeta-anillo { fill: #0d0a1c; stroke: var(--gm); stroke-width: 2.4; filter: drop-shadow(0 0 6px var(--gm)); }
.tz-gmeta-centro { fill: var(--gm); }
.tz-gmeta-meta.is-llego .tz-gmeta-anillo { fill: var(--gm); }
.tz-gmeta-meta.is-llego .tz-gmeta-centro { fill: #0d0a1c; }
.tz-gmeta-meta.is-sube .tz-gmeta-anillo { stroke: #ffbe50; filter: drop-shadow(0 0 8px #ffbe50); }
.tz-gmeta-meta.is-sube .tz-gmeta-aura { fill: rgba(255,190,80,.18); }
.tz-gmeta-meta.is-sube .tz-gmeta-num { fill: #ffbe50; }
.tz-gmeta-vieja { fill: none; stroke: rgba(var(--gm-rgb), .45); stroke-width: 1.5; stroke-dasharray: 2 2; }
.tz-gmeta-num { fill: var(--gm); font-size: 13px; font-weight: 900; font-family: inherit; }
@keyframes tz-gmeta-late { 0%,100% { transform: scale(1); opacity: .9; } 50% { transform: scale(1.35); opacity: .35; } }
.tz-gmeta-pulso { fill: rgba(var(--gm-rgb), .25); transform-box: fill-box; transform-origin: center; animation: tz-gmeta-late 1.6s ease-in-out infinite; }
.tz-gmeta-punto { fill: #fff; stroke: var(--gm); stroke-width: 2.5; filter: drop-shadow(0 0 5px var(--gm)); }
.tz-gmeta-hoy { animation: tz-gmeta-fade .45s ease 1.1s both; }
.tz-gmeta-tiene { fill: #fff; font-size: 12px; font-weight: 900; font-family: inherit; }
.tz-gmeta-eje { fill: var(--text-dim, #9aa3b5); font-size: 10.5px; font-family: inherit; }
.tz-gmeta-eje.is-vence { fill: var(--gm); font-weight: 800; }
`;
