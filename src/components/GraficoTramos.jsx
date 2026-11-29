import { useRef } from "react";

// Gráfico de tramos de gemas — MISMO archivo en Caja y Taxi-PE
// (src/components/GraficoTramos.jsx): mantener iguales.
//
// Escalones "gemas → descuento": cada punto es un tramo. Marca cuántas gemas
// tiene la cuenta y su META. Se toca o se arrastra para elegir un punto:
//   modo "canje": elige el tramo a canjear (solo los alcanzables).
//   modo "meta":  elige una meta nueva (solo tramos más altos que la actual).
// Props:
//   tramos: [{ indice, gemas, monto, alcanzable? }]
//   tiene, meta, elegido (indice), onElegir(indice) (sin él, solo se mira)
//   color: "celeste" | "verde"
const COLOR = {
  celeste: { a: "#2be8ff", rgb: "43,232,255" },
  verde: { a: "#39ffb0", rgb: "57,255,176" },
};
const W = 340;
const H = 176;
const L = 30;
const R = 18;
const T = 30;
const B = 30;

export default function GraficoTramos({ tramos = [], tiene = 0, meta = 0, elegido = null, onElegir, modo = "canje", color = "celeste" }) {
  const svg = useRef(null);
  const c = COLOR[color] || COLOR.celeste;
  const lista = [...tramos].sort((a, b) => a.gemas - b.gemas);
  if (lista.length === 0) return null;

  const maxG = Math.max(...lista.map((t) => t.gemas), tiene, meta, 1) * 1.06;
  const maxM = Math.max(...lista.map((t) => Number(t.monto) || 0), 0.01) * 1.18;
  const x = (g) => L + (Math.max(0, g) / maxG) * (W - L - R);
  const y = (m) => H - B - ((Number(m) || 0) / maxM) * (H - T - B);
  const elegible = (t) => (modo === "meta" ? t.gemas > meta : !!t.alcanzable);

  // Escalones desde (0, 0): a cada tramo se sube al llegar a sus gemas.
  let d = `M ${x(0)} ${y(0)}`;
  let prevY = y(0);
  lista.forEach((t) => {
    d += ` H ${x(t.gemas)} V ${y(t.monto)}`;
    prevY = y(t.monto);
  });
  d += ` H ${W - R}`;
  const area = `${d} V ${y(0)} H ${x(0)} Z`;
  void prevY;

  const sel = lista.find((t) => t.indice === elegido) || null;

  const desdePuntero = (e) => {
    if (!onElegir || !svg.current) return;
    if (e.type === "pointermove" && !(e.buttons & 1)) return;
    const r = svg.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let mejor = null;
    lista.forEach((t) => {
      if (!elegible(t)) return;
      const dist = Math.abs(x(t.gemas) - px);
      if (!mejor || dist < mejor.dist) mejor = { dist, t };
    });
    if (mejor && mejor.t.indice !== elegido) onElegir(mejor.t.indice);
  };

  return (
    <div className="tz-graf-tramos" style={{ "--gt": c.a, "--gt-rgb": c.rgb }}>
      <style>{ESTILO}</style>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className={onElegir ? "is-interactivo" : ""}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          desdePuntero(e);
        }}
        onPointerMove={desdePuntero}
        role="img"
        aria-label="Tramos de gemas y su descuento"
      >
        <defs>
          <linearGradient id={`gt-area-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c.a} stopOpacity="0.28" />
            <stop offset="100%" stopColor={c.a} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Eje */}
        <line className="gt-eje" x1={x(0)} y1={y(0)} x2={W - R} y2={y(0)} />

        {/* Lo que ya tiene: zona iluminada hasta sus gemas */}
        <rect className="gt-tiene-zona" x={x(0)} y={T - 8} width={Math.max(0, x(Math.min(tiene, maxG)) - x(0))} height={y(0) - T + 8} />

        <path className="gt-area" d={area} fill={`url(#gt-area-${color})`} />
        <path className="gt-linea" d={d} pathLength="1" />

        {/* Meta */}
        {meta > 0 && (
          <g className="gt-meta" style={{ transform: `translateX(${x(meta)}px)` }}>
            <line x1="0" y1={T - 14} x2="0" y2={y(0)} />
            <g transform={`translate(0 ${T - 18})`}>
              <rect x="-20" y="-11" width="40" height="15" rx="7" />
              <text x="0" y="0" textAnchor="middle">
                META
              </text>
            </g>
          </g>
        )}

        {/* Gemas que tiene */}
        <g className="gt-tiene" style={{ transform: `translateX(${x(Math.min(tiene, maxG))}px)` }}>
          <line x1="0" y1={T - 6} x2="0" y2={y(0)} />
          <text x="0" y={y(0) + 24} textAnchor="middle">
            Tienes {tiene}
          </text>
        </g>

        {/* Tramos */}
        {lista.map((t, i) => {
          const ok = elegible(t);
          const es = sel && sel.indice === t.indice;
          return (
            <g
              key={t.indice}
              className={`gt-punto${ok ? " is-ok" : " is-lejos"}${es ? " is-elegido" : ""}${t.gemas === meta ? " is-meta" : ""}`}
              style={{ transform: `translate(${x(t.gemas)}px, ${y(t.monto)}px)`, animationDelay: `${0.25 + i * 0.08}s` }}
              onClick={(e) => {
                e.stopPropagation();
                if (ok && onElegir) onElegir(t.indice);
              }}
            >
              {es && <circle className="gt-onda" r="9" />}
              <circle className="gt-circ" r={es ? 7 : 5} />
              <text className="gt-monto" y="-12" textAnchor="middle">
                −S/ {Number(t.monto || 0).toFixed(2)}
              </text>
              <text className="gt-gemas" y={y(0) - y(t.monto) + 13} textAnchor="middle">
                {t.gemas}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const ESTILO = `
.tz-graf-tramos { position: relative; margin: 6px 0 2px; animation: gt-entra .5s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes gt-entra { from { opacity: 0; transform: translateY(6px) scale(.98); } to { opacity: 1; transform: none; } }
.tz-graf-tramos svg { display: block; width: 100%; height: auto; overflow: visible; touch-action: none; user-select: none; }
.tz-graf-tramos svg.is-interactivo { cursor: pointer; }
.tz-graf-tramos .gt-eje { stroke: rgba(255,255,255,.18); stroke-width: 1; }
.tz-graf-tramos .gt-tiene-zona { fill: rgba(var(--gt-rgb), .07); transition: width .9s cubic-bezier(.2,.9,.3,1); }
.tz-graf-tramos .gt-area { animation: gt-fade .9s ease .2s both; }
@keyframes gt-fade { from { opacity: 0; } to { opacity: 1; } }
.tz-graf-tramos .gt-linea { fill: none; stroke: var(--gt); stroke-width: 2.4; stroke-linejoin: round;
  filter: drop-shadow(0 0 5px rgba(var(--gt-rgb), .8)); stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: gt-dibuja 1.1s cubic-bezier(.4,0,.2,1) .1s forwards; }
@keyframes gt-dibuja { to { stroke-dashoffset: 0; } }
.tz-graf-tramos .gt-meta { transition: transform .7s cubic-bezier(.34,1.56,.64,1); }
.tz-graf-tramos .gt-meta line { stroke: #ffbe50; stroke-width: 1.4; stroke-dasharray: 4 3; }
.tz-graf-tramos .gt-meta rect { fill: rgba(255,190,80,.16); stroke: #ffbe50; stroke-width: 1; }
.tz-graf-tramos .gt-meta text { fill: #ffbe50; font-size: 9px; font-weight: 800; letter-spacing: .08em; }
.tz-graf-tramos .gt-tiene { transition: transform .9s cubic-bezier(.2,.9,.3,1); }
.tz-graf-tramos .gt-tiene line { stroke: rgba(var(--gt-rgb), .55); stroke-width: 1.2; }
.tz-graf-tramos .gt-tiene text { fill: var(--gt); font-size: 9.5px; font-weight: 700; }
.tz-graf-tramos .gt-punto { transition: transform .5s cubic-bezier(.34,1.56,.64,1); animation: gt-punto .5s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes gt-punto { from { opacity: 0; } to { opacity: 1; } }
.tz-graf-tramos .gt-circ { fill: #0b0818; stroke: var(--gt); stroke-width: 2; transition: r .35s cubic-bezier(.34,1.56,.64,1), fill .3s; }
.tz-graf-tramos .gt-punto.is-ok { cursor: pointer; }
.tz-graf-tramos .gt-punto.is-ok .gt-circ { fill: rgba(var(--gt-rgb), .35); }
.tz-graf-tramos .gt-punto.is-lejos { opacity: .42; }
.tz-graf-tramos .gt-punto.is-lejos .gt-circ { stroke-dasharray: 3 2; }
.tz-graf-tramos .gt-punto.is-elegido { opacity: 1; }
.tz-graf-tramos .gt-punto.is-elegido .gt-circ { fill: var(--gt); filter: drop-shadow(0 0 8px var(--gt)); }
.tz-graf-tramos .gt-onda { fill: none; stroke: var(--gt); stroke-width: 2; animation: gt-onda 1.6s ease-out infinite; transform-origin: center; transform-box: fill-box; }
@keyframes gt-onda { from { opacity: .9; transform: scale(1); } to { opacity: 0; transform: scale(2.4); } }
.tz-graf-tramos .gt-monto { fill: var(--text-dim, #9aa3b5); font-size: 9.5px; font-weight: 700; transition: fill .3s; }
.tz-graf-tramos .gt-punto.is-elegido .gt-monto { fill: var(--gt); font-size: 11px; font-weight: 900; text-shadow: 0 0 8px rgba(var(--gt-rgb), .8); }
.tz-graf-tramos .gt-punto.is-meta .gt-circ { stroke: #ffbe50; }
.tz-graf-tramos .gt-gemas { fill: var(--text-dim, #9aa3b5); font-size: 9.5px; font-weight: 700; }
.tz-graf-tramos .gt-punto.is-elegido .gt-gemas { fill: var(--gt); }
`;
