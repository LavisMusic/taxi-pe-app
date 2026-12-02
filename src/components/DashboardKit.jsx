import { useState } from "react";
import { ChevronLeft, ChevronRight, Crown } from "lucide-react";
import { useContador, Delta } from "./DashboardPiezas";

/* Piezas del dashboard personal (fase 11: conductor y recolector) — copiadas
   del dashboard de los negocios en Caja (DashboardCaja, DashboardNegocioPage
   y DashboardModulos) para que se vean igual. Si cambias una allá, cópiala. */

export const MS_DIA = 86400000;
const LIMA = 5 * 3600000;
export const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Set", "Oct", "Nov", "Dic"];
const MESES_LARGO = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const PERIODOS = [
  { id: "hoy", label: "Hoy" },
  { id: "7", label: "7 días" },
  { id: "mes", label: "Este mes" },
  { id: "anterior", label: "Mes anterior" },
  { id: "30", label: "30 días" },
  { id: "rango", label: "Elegir fechas" },
];
export const soles = (n, dec = 2) => `S/ ${Number(n || 0).toLocaleString("es-PE", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
export const entero = (n) => Math.round(Number(n || 0)).toLocaleString("es-PE");
export const num = (n, dec = 2) => Number(n || 0).toLocaleString("es-PE", { maximumFractionDigits: dec });
export const diaLima = (t) => new Date(t - LIMA).toISOString().slice(0, 10);
const inicioDiaLima = (iso) => new Date(`${iso}T00:00:00-05:00`);
const hoyIso = () => diaLima(Date.now());

export function rango(id, desdeIso, hastaIso) {
  const ahora = Date.now();
  const lima = new Date(ahora - LIMA);
  const y = lima.getUTCFullYear();
  const m = lima.getUTCMonth();
  const inicioMes = (yy, mm) => new Date(Date.UTC(yy, mm, 1) + LIMA);
  const hoy = Date.UTC(y, m, lima.getUTCDate()) + LIMA;
  if (id === "hoy") return { desde: new Date(hoy), hasta: new Date(ahora) };
  if (id === "7") return { desde: new Date(hoy - 6 * MS_DIA), hasta: new Date(ahora) };
  if (id === "30") return { desde: new Date(hoy - 29 * MS_DIA), hasta: new Date(ahora) };
  if (id === "anterior") return { desde: inicioMes(y, m - 1), hasta: inicioMes(y, m) };
  if (id === "rango" && desdeIso && hastaIso) {
    return { desde: inicioDiaLima(desdeIso), hasta: new Date(Math.min(inicioDiaLima(hastaIso).getTime() + MS_DIA, ahora)) };
  }
  return { desde: inicioMes(y, m), hasta: new Date(ahora) };
}

export function CalendarioRango({ desde, hasta, min, onCambiar }) {
  const hoy = hoyIso();
  const [mes, setMes] = useState(() => (hasta || hoy).slice(0, 7));
  const [a, mm] = mes.split("-").map(Number);
  const offset = (new Date(Date.UTC(a, mm - 1, 1)).getUTCDay() + 6) % 7;
  const diasMes = new Date(Date.UTC(a, mm, 0)).getUTCDate();
  const celdas = [...Array(offset).fill(null), ...Array.from({ length: diasMes }, (_, i) => i + 1)];
  const mover = (n) => setMes(new Date(Date.UTC(a, mm - 1 + n, 1)).toISOString().slice(0, 7));
  const elegir = (iso) => {
    if (!desde || (desde && hasta)) return onCambiar(iso, null);
    if (iso < desde) return onCambiar(iso, desde);
    onCambiar(desde, iso);
  };
  return (
    <div className="tz-dn-cal">
      <div className="tz-dn-cal-cab">
        <button type="button" onClick={() => mover(-1)} disabled={min && mes <= min.slice(0, 7)} aria-label="Mes anterior">
          <ChevronLeft size={16} />
        </button>
        <strong key={mes}>
          {MESES_LARGO[mm - 1]} {a}
        </strong>
        <button type="button" onClick={() => mover(1)} disabled={mes >= hoy.slice(0, 7)} aria-label="Mes siguiente">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="tz-dn-cal-grid" key={mes}>
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <span key={`s${i}`} className="tz-dn-cal-sem">
            {d}
          </span>
        ))}
        {celdas.map((d, i) => {
          if (!d) return <span key={`v${i}`} />;
          const iso = `${mes}-${String(d).padStart(2, "0")}`;
          const fuera = iso > hoy || (min && iso < min);
          const dentro = desde && hasta && iso >= desde && iso <= hasta;
          const borde = iso === desde || iso === hasta;
          return (
            <button
              key={iso}
              type="button"
              disabled={fuera}
              className={`tz-dn-cal-dia${dentro ? " is-dentro" : ""}${borde ? " is-borde" : ""}${iso === hoy ? " is-hoy" : ""}`}
              onClick={() => elegir(iso)}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Kpi({ icono: Icono, titulo, valor, formato = soles, actual, anterior, invertido, nota, tono = "cyan", i = 0 }) {
  const v = useContador(valor);
  return (
    <div className={`tz-dc-kpi tono-${tono}`} style={{ animationDelay: `${i * 70}ms` }}>
      <span className="tz-dc-kpi-icono"><Icono size={18} /></span>
      <span className="tz-dc-kpi-titulo">{titulo}</span>
      <strong className="tz-dc-kpi-valor">{formato(v)}</strong>
      <span className="tz-dc-kpi-pie">
        {anterior !== undefined && <Delta actual={actual ?? valor} anterior={anterior} invertido={invertido} />}
        {nota && <span className="tz-dc-kpi-nota">{nota}</span>}
      </span>
    </div>
  );
}

export function GraficoVentas({ serie }) {
  const [hover, setHover] = useState(null);
  const W = 640, H = 210, P = { l: 8, r: 8, t: 26, b: 22 };
  const max = Math.max(...serie.map((d) => d.total), 1);
  const paso = serie.length > 1 ? (W - P.l - P.r) / (serie.length - 1) : 0;
  const pts = serie.map((d, i) => [P.l + i * paso, P.t + (1 - d.total / max) * (H - P.t - P.b)]);
  const linea = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = pts.length ? `${linea} L${pts[pts.length - 1][0]},${H - P.b} L${pts[0][0]},${H - P.b} Z` : "";
  const marcas = serie.length > 12 ? Math.ceil(serie.length / 6) : 1;
  const h = hover != null ? serie[hover] : null;
  return (
    <div className="tz-dc-grafico" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} key={serie.length + ":" + max}>
        <defs>
          <linearGradient id="tz-dc-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--cyan)" stopOpacity="0.38" />
            <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} className="tz-dc-guia" x1={P.l} x2={W - P.r} y1={P.t + f * (H - P.t - P.b)} y2={P.t + f * (H - P.t - P.b)} />
        ))}
        <path className="tz-dc-area" d={area} fill="url(#tz-dc-area)" />
        <path className="tz-dc-linea" d={linea} pathLength="1" />
        {pts.map((p, i) => (
          <g key={i}>
            <rect
              x={p[0] - paso / 2} y={0} width={Math.max(paso, 6)} height={H}
              fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}
            />
            {(hover === i || serie[i].total === max) && serie[i].total > 0 && (
              <circle className={`tz-dc-punto ${hover === i ? "is-activo" : ""}`} cx={p[0]} cy={p[1]} r={hover === i ? 5 : 4} />
            )}
          </g>
        ))}
        {serie.map((d, i) =>
          i % marcas === 0 ? (
            <text key={d.dia} className="tz-dc-eje" x={P.l + i * paso} y={H - 6} textAnchor={i === 0 ? "start" : "middle"}>
              {Number(d.dia.slice(8))}/{Number(d.dia.slice(5, 7))}
            </text>
          ) : null
        )}
      </svg>
      {h && (
        <div className="tz-dc-tip" style={{ left: `${(pts[hover][0] / W) * 100}%`, top: `${(pts[hover][1] / H) * 100}%` }}>
          <span>{Number(h.dia.slice(8))} {MESES[Number(h.dia.slice(5, 7)) - 1]}</span>
          <strong>{soles(h.total)}</strong>
        </div>
      )}
    </div>
  );
}

export function ListaTop({ items, valor, monto, sub, vacio, corona = true, extra }) {
  if (!items?.length) return <p className="tz-dc-vacio">{vacio}</p>;
  const max = Math.max(...items.map((t) => Math.abs(Number(valor(t)) || 0)), 0.0001);
  return (
    <ol className="tz-dc-top">
      {items.map((t, i) => (
        <li key={`${t.nombre}-${i}`} className={corona && i === 0 ? "is-estrella" : ""} style={{ animationDelay: `${i * 60}ms` }}>
          <span className="tz-dc-top-pos">{corona && i === 0 ? <Crown size={15} /> : i + 1}</span>
          <span className="tz-dc-top-info">
            <b>{t.nombre}</b>
            <span className="tz-dc-top-pista">
              <span style={{ width: `${(Math.abs(Number(valor(t)) || 0) / max) * 100}%`, animationDelay: `${i * 60 + 150}ms` }} />
            </span>
          </span>
          <span className="tz-dc-top-monto">
            {monto(t)}
            {sub && <small>{sub(t)}</small>}
          </span>
          {extra && extra(t)}
        </li>
      ))}
    </ol>
  );
}

export function Tarjeta({ icono: Icono, titulo, children, ancha, className = "" }) {
  return (
    <div className={`tz-dc-tarjeta${ancha ? " tz-dc-ancha" : ""} ${className}`}>
      <h3>
        {Icono && <Icono size={15} />} {titulo}
      </h3>
      {children}
    </div>
  );
}

export function Mini({ items }) {
  return (
    <div className="tz-dn-mini">
      {items.map(([I, l, n, tono], i) => (
        <span key={l} className={tono ? `is-${tono}` : ""} style={{ animationDelay: `${i * 50}ms` }}>
          {I && <I size={16} />}
          <b>{n}</b>
          <small>{l}</small>
        </span>
      ))}
    </div>
  );
}

export const ESTILO_KIT = `
.tz-dc { margin: 26px 0 18px; }
.tz-dc-cabecera { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.tz-dc-cabecera .tz-cuentas-verificadas-titulo { margin: 0; }
.tz-dc-periodos { display: inline-flex; align-items: center; gap: 4px; padding: 4px; border-radius: 999px;
  background: rgba(var(--fg-rgb), 0.04); border: 1px solid rgba(var(--fg-rgb), 0.1); flex-wrap: wrap; }
.tz-dc-periodo { border: 0; background: transparent; color: var(--text-dim); font-weight: 700; font-size: 12.5px;
  padding: 7px 13px; border-radius: 999px; cursor: pointer;
  transition: color .25s ease, background .35s cubic-bezier(.34,1.56,.64,1), box-shadow .35s ease, transform .35s cubic-bezier(.34,1.56,.64,1); }
.tz-dc-periodo:hover { color: var(--text); transform: translateY(-1px); }
.tz-dc-periodo.is-activo { color: var(--on-cyan, #03141a); background: linear-gradient(110deg, var(--cyan), var(--green));
  box-shadow: 0 0 16px rgba(var(--cyan-rgb), 0.45); }
.tz-dc-cargando { color: var(--cyan); margin: 0 6px; }
.tz-dc-error { color: var(--danger); font-size: 13px; }
.tz-dc-vacio { color: var(--text-dim); font-size: 13px; margin: 10px 0; }

.tz-dc-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 12px; }
.tz-dc-kpi { --tono: var(--cyan); --tono-rgb: var(--cyan-rgb); position: relative; overflow: hidden;
  display: flex; flex-direction: column; gap: 4px; padding: 14px 14px 12px; border-radius: 18px;
  background: var(--panel); border: 1px solid rgba(var(--tono-rgb), 0.28);
  box-shadow: 0 0 22px rgba(var(--tono-rgb), 0.08), inset 0 1px 0 rgba(var(--fg-rgb), 0.05);
  animation: tz-dc-in .6s cubic-bezier(.34,1.56,.64,1) both;
  transition: transform .35s cubic-bezier(.34,1.56,.64,1), box-shadow .35s ease; }
.tz-dc-kpi:hover { transform: translateY(-3px); box-shadow: 0 0 28px rgba(var(--tono-rgb), 0.25); }
.tz-dc-kpi::after { content: ""; position: absolute; inset: -40% -60%; pointer-events: none;
  background: linear-gradient(105deg, transparent 40%, rgba(var(--tono-rgb), 0.16) 50%, transparent 60%);
  animation: tz-dc-brillo 5.5s ease-in-out infinite; }
.tz-dc-kpi.tono-green { --tono: var(--green); --tono-rgb: var(--green-rgb); }
.tz-dc-kpi.tono-pink { --tono: var(--pink); --tono-rgb: var(--pink-rgb); }
.tz-dc-kpi.tono-yellow { --tono: var(--yellow); --tono-rgb: var(--yellow-rgb); }
.tz-dc-kpi.tono-danger { --tono: var(--danger); --tono-rgb: var(--danger-rgb); }
.tz-dc-kpi-icono { width: 32px; height: 32px; border-radius: 11px; display: grid; place-items: center;
  color: var(--tono); background: rgba(var(--tono-rgb), 0.12); box-shadow: 0 0 14px rgba(var(--tono-rgb), 0.3); }
.tz-dc-kpi-titulo { font-size: 12px; font-weight: 700; color: var(--text-dim); letter-spacing: .03em; }
.tz-dc-kpi-valor { font-size: 24px; font-weight: 900; color: var(--text); font-variant-numeric: tabular-nums;
  text-shadow: 0 0 16px rgba(var(--tono-rgb), 0.45); line-height: 1.15; }
.tz-dc-kpi-pie { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-height: 20px; }
.tz-dc-kpi-nota { font-size: 11.5px; color: var(--text-dim); }
.tz-dc-fila { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 12px; margin-bottom: 12px; }
.tz-dc-fila > .tz-dc-ancha:first-child { order: 0; }
.tz-dc-fila:has(> .tz-dc-ancha:first-child) { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
.tz-dc-fila.is-unica { grid-template-columns: minmax(0, 1fr); }
@media (max-width: 760px) { .tz-dc-fila, .tz-dc-fila:has(> .tz-dc-ancha:first-child) { grid-template-columns: minmax(0, 1fr); } }
.tz-dc-tarjeta { padding: 14px; border-radius: 18px; background: var(--panel); border: 1px solid rgba(var(--fg-rgb), 0.09);
  animation: tz-dc-in .65s .1s cubic-bezier(.34,1.56,.64,1) both; min-width: 0; }
.tz-dc-tarjeta h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 10px; font-size: 13px; font-weight: 800;
  letter-spacing: .06em; text-transform: uppercase; color: var(--text-dim); }

.tz-dc-grafico { position: relative; }
.tz-dc-grafico svg { width: 100%; height: auto; display: block; overflow: visible; }
.tz-dc-guia { stroke: rgba(var(--fg-rgb), 0.07); stroke-dasharray: 3 5; }
.tz-dc-area { animation: tz-dc-fade 1.1s .35s ease both; }
.tz-dc-linea { fill: none; stroke: var(--cyan); stroke-width: 2.4; stroke-linejoin: round; stroke-linecap: round;
  vector-effect: non-scaling-stroke; filter: drop-shadow(0 0 6px rgba(var(--cyan-rgb), 0.8));
  stroke-dasharray: 1; stroke-dashoffset: 1; animation: tz-dc-trazo 1.4s cubic-bezier(.65,0,.35,1) forwards; }
.tz-dc-punto { fill: var(--text); stroke: var(--cyan); stroke-width: 2; vector-effect: non-scaling-stroke;
  filter: drop-shadow(0 0 6px var(--cyan)); animation: tz-dc-pop .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dc-punto.is-activo { fill: var(--cyan); }
.tz-dc-eje { fill: var(--text-dim); font-size: 10px; }
.tz-dc-tip { position: absolute; transform: translate(-50%, calc(-100% - 12px)); pointer-events: none; white-space: nowrap;
  display: flex; flex-direction: column; align-items: center; padding: 6px 10px; border-radius: 10px;
  background: var(--panel-solid); border: 1px solid rgba(var(--cyan-rgb), 0.45); box-shadow: 0 0 16px rgba(var(--cyan-rgb), 0.35);
  font-size: 11px; color: var(--text-dim); animation: tz-dc-pop .3s cubic-bezier(.34,1.56,.64,1) both;
  transition: left .25s cubic-bezier(.34,1.56,.64,1), top .25s cubic-bezier(.34,1.56,.64,1); }
.tz-dc-tip strong { color: var(--text); font-size: 13px; }

.tz-dc-barras { display: flex; align-items: stretch; gap: 8px; height: 210px; }
.tz-dc-barra { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; min-width: 0; }
.tz-dc-barra-valor { font-size: 10px; color: var(--text-dim); white-space: nowrap; }
.tz-dc-barra-pista { flex: 1; width: 100%; max-width: 34px; display: flex; align-items: flex-end; border-radius: 10px;
  background: rgba(var(--fg-rgb), 0.04); overflow: hidden; }
.tz-dc-barra-relleno { width: 100%; border-radius: 10px; transform-origin: bottom;
  background: linear-gradient(to top, rgba(var(--green-rgb), 0.35), var(--green));
  box-shadow: 0 0 14px rgba(var(--green-rgb), 0.5); animation: tz-dc-crece .9s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dc-barra.is-actual .tz-dc-barra-relleno { background: linear-gradient(to top, rgba(var(--cyan-rgb), 0.35), var(--cyan));
  box-shadow: 0 0 18px rgba(var(--cyan-rgb), 0.7); }
.tz-dc-barra-mes { font-size: 11px; font-weight: 700; color: var(--text-dim); }
.tz-dc-barra.is-actual .tz-dc-barra-mes { color: var(--cyan); }

.tz-dc-top, .tz-dc-vencen { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.tz-dc-top li, .tz-dc-vencen li { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: 14px;
  background: rgba(var(--fg-rgb), 0.03); border: 1px solid rgba(var(--fg-rgb), 0.08);
  animation: tz-dc-in .5s cubic-bezier(.34,1.56,.64,1) both; transition: transform .3s cubic-bezier(.34,1.56,.64,1), border-color .3s ease; }
.tz-dc-top li:hover, .tz-dc-vencen li:hover { transform: translateX(3px); border-color: rgba(var(--cyan-rgb), 0.35); }
.tz-dc-top li.is-estrella { border-color: rgba(var(--yellow-rgb), 0.5); background: rgba(var(--yellow-rgb), 0.06);
  box-shadow: 0 0 20px rgba(var(--yellow-rgb), 0.15); }
.tz-dc-top-pos { width: 24px; text-align: center; font-weight: 900; color: var(--text-dim); display: grid; place-items: center; }
.is-estrella .tz-dc-top-pos { color: var(--yellow); filter: drop-shadow(0 0 6px var(--yellow)); animation: tz-dc-flota 2.4s ease-in-out infinite; }
.tz-dc-top-logo { width: 32px; height: 32px; border-radius: 10px; object-fit: cover; background: var(--img-bg, rgba(255,255,255,.06)); flex-shrink: 0; }
.tz-dc-top-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.tz-dc-top-info b { font-size: 13.5px; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tz-dc-top-pista { height: 5px; border-radius: 99px; background: rgba(var(--fg-rgb), 0.06); overflow: hidden; }
.tz-dc-top-pista span { display: block; height: 100%; border-radius: 99px; transform-origin: left;
  background: linear-gradient(90deg, var(--pink), var(--cyan)); box-shadow: 0 0 10px rgba(var(--cyan-rgb), 0.5);
  animation: tz-dc-crece-x .9s cubic-bezier(.34,1.56,.64,1) both; }
.is-estrella .tz-dc-top-pista span { background: linear-gradient(90deg, var(--orange), var(--yellow)); }
.tz-dc-top-monto { display: flex; flex-direction: column; align-items: flex-end; font-weight: 800; color: var(--text); font-size: 13px; white-space: nowrap; }
.tz-dc-top-monto small, .tz-dc-vencen-info small { font-weight: 600; font-size: 11px; color: var(--text-dim); }

.tz-dc-vencen li { flex-wrap: wrap; }
.tz-dc-vencen-dias { display: flex; flex-direction: column; align-items: center; min-width: 42px; font-size: 10px; color: var(--text-dim); }
.tz-dc-vencen-dias b { font-size: 20px; color: var(--yellow); line-height: 1; text-shadow: 0 0 10px rgba(var(--yellow-rgb), 0.5); }
.tz-dc-vencen li.is-urgente { border-color: rgba(var(--danger-rgb), 0.45); }
.tz-dc-vencen li.is-urgente .tz-dc-vencen-dias b { color: var(--danger); text-shadow: 0 0 10px rgba(var(--danger-rgb), 0.6); animation: tz-dc-late 1.6s ease-in-out infinite; }
.tz-dc-vencen-info { flex: 1; min-width: 140px; display: flex; flex-direction: column; gap: 2px; }
.tz-dc-vencen-info b { font-size: 13.5px; color: var(--text); }
.tz-dc-btn { display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 999px; cursor: pointer;
  font-size: 12px; font-weight: 700; text-decoration: none; color: var(--cyan); background: rgba(var(--cyan-rgb), 0.08);
  border: 1px solid rgba(var(--cyan-rgb), 0.35); transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
.tz-dc-btn:hover { transform: translateY(-2px) scale(1.04); box-shadow: 0 0 14px rgba(var(--cyan-rgb), 0.4); }
.tz-dc-btn.is-wa { color: var(--green); background: rgba(var(--green-rgb), 0.08); border-color: rgba(var(--green-rgb), 0.4); }
.tz-dc-btn.is-wa:hover { box-shadow: 0 0 14px rgba(var(--green-rgb), 0.45); }

.tz-dc-gemas { display: flex; flex-direction: column; gap: 10px; }
.tz-dc-gema-dato { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 2px; padding: 12px; border-radius: 14px;
  background: rgba(var(--cyan-rgb), 0.06); border: 1px solid rgba(var(--cyan-rgb), 0.25); }
.tz-dc-gema-dato::after { content: ""; position: absolute; inset: -40% -60%; pointer-events: none;
  background: linear-gradient(105deg, transparent 42%, rgba(var(--cyan-rgb), 0.18) 50%, transparent 58%);
  animation: tz-dc-brillo 4.5s ease-in-out infinite; }
.tz-dc-gema-dato span { font-size: 12px; color: var(--text-dim); font-weight: 700; }
.tz-dc-gema-dato strong { font-size: 24px; color: var(--cyan); text-shadow: 0 0 14px rgba(var(--cyan-rgb), 0.6); }
.tz-dc-gema-dato small { font-size: 11.5px; color: var(--text-dim); }

@keyframes tz-dc-in { from { opacity: 0; transform: translateY(12px) scale(.97); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes tz-dc-pop { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: scale(1); } }
@keyframes tz-dc-trazo { to { stroke-dashoffset: 0; } }
@keyframes tz-dc-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes tz-dc-crece { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes tz-dc-crece-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes tz-dc-brillo { 0%, 70% { transform: translateX(-60%); } 100% { transform: translateX(60%); } }
@keyframes tz-dc-flota { 0%, 100% { transform: translateY(0) rotate(-6deg); } 50% { transform: translateY(-3px) rotate(6deg); } }
@keyframes tz-dc-late { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.15); } }

.tz-dn { margin-top: 8px; }
.tz-dn-tabs-wrap { overflow-x: auto; scrollbar-width: none; margin: 0 -4px; padding: 0 4px; }
.tz-dn-tabs-wrap::-webkit-scrollbar { display: none; }
@media (max-width: 620px) { .tz-dn-tabs { min-width: calc(var(--dn-n, 4) * 86px); } }
.tz-dn-excel { display: inline-flex; align-items: center; gap: 5px; margin-left: 4px; padding: 6px 12px; border-radius: 999px; cursor: pointer;
  font-family: inherit; font-size: 12px; font-weight: 900; color: #032016; border: 0;
  background: linear-gradient(110deg, #39ffb0, #2be8ff); box-shadow: 0 0 14px rgba(57,255,176,.45);
  transition: transform .25s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, opacity .25s ease; }
.tz-dn-excel:hover:not(:disabled) { transform: translateY(-1px) scale(1.04); box-shadow: 0 0 22px rgba(57,255,176,.65); }
.tz-dn-excel.is-bloqueado { color: var(--text-dim); background: rgba(var(--fg-rgb), .06); box-shadow: none; border: 1px dashed rgba(var(--fg-rgb), .2); }
.tz-dn-excel:disabled { opacity: .55; cursor: default; }
.tz-dn-sucursales { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; margin: -2px 0 12px; }
.tz-dn-despliega { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .45s cubic-bezier(.34,1.2,.64,1), opacity .3s ease; }
.tz-dn-despliega > div { overflow: hidden; min-height: 0; }
.tz-dn-despliega.is-abierta { grid-template-rows: 1fr; opacity: 1; margin-bottom: 12px; }
.tz-dn-nota { margin: 6px 0 0; text-align: center; font-size: 12.5px; color: var(--text-dim); }
.tz-dn-cal { max-width: 340px; margin: 0 auto; padding: 10px; border-radius: 16px; background: var(--panel); border: 1px solid rgba(var(--cyan-rgb), .3); }
.tz-dn-cal-cab { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.tz-dn-cal-cab strong { animation: tz-dc-in .3s ease both; }
.tz-dn-cal-cab button { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(var(--cyan-rgb), .3);
  background: none; color: var(--cyan); cursor: pointer; }
.tz-dn-cal-cab button:disabled { opacity: .3; cursor: default; }
.tz-dn-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; animation: tz-dc-in .3s ease both; }
.tz-dn-cal-sem { text-align: center; font-size: 11px; font-weight: 800; color: var(--text-dim); padding: 2px 0; }
.tz-dn-cal-dia { aspect-ratio: 1; border-radius: 10px; border: 0; background: none; color: var(--text); font-family: inherit; font-weight: 700; cursor: pointer;
  transition: background .2s ease, transform .2s cubic-bezier(.34,1.56,.64,1), box-shadow .25s ease; }
.tz-dn-cal-dia:hover:not(:disabled) { background: rgba(var(--cyan-rgb), .12); }
.tz-dn-cal-dia:disabled { opacity: .22; cursor: default; }
.tz-dn-cal-dia.is-hoy { box-shadow: inset 0 0 0 1px rgba(var(--cyan-rgb), .5); }
.tz-dn-cal-dia.is-dentro { background: rgba(var(--cyan-rgb), .14); border-radius: 6px; }
.tz-dn-cal-dia.is-borde { background: linear-gradient(110deg, var(--cyan), var(--green)); color: var(--on-cyan, #03141a); box-shadow: 0 0 12px rgba(var(--cyan-rgb), .6);
  transform: scale(1.06); border-radius: 10px; }
.tz-dn-modulos { display: flex; flex-direction: column; gap: 6px; }
.tz-dn-modulo { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; background: rgba(var(--fg-rgb), .03);
  border: 1px dashed rgba(var(--fg-rgb), .14); opacity: .75; animation: tz-dc-in .45s cubic-bezier(.34,1.56,.64,1) both;
  font-family: inherit; text-align: left; cursor: pointer; width: 100%;
  transition: opacity .25s ease, border-color .25s ease, transform .25s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
.tz-dn-modulo:not(.is-tiene):hover { opacity: 1; border-color: rgba(var(--pink-rgb), .55); transform: translateX(3px); box-shadow: 0 0 14px rgba(var(--pink-rgb), .2); }
.tz-dn-modulo:disabled { cursor: default; }
.tz-dn-modulo.is-tiene:not(:disabled):hover { border-color: rgba(var(--green-rgb), .8); transform: translateX(3px); box-shadow: 0 0 14px rgba(var(--green-rgb), .25); }
.tz-dn-recomendado { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 14px !important; color: var(--text) !important; }
.tz-dn-recomendado b { color: var(--cyan); text-shadow: 0 0 10px rgba(var(--cyan-rgb), .5); }
.tz-dn-recomendado small { font-size: 12px; color: var(--text-dim); }
.tz-dn-modulo.is-tiene { opacity: 1; border-style: solid; border-color: rgba(var(--green-rgb), .45); background: rgba(var(--green-rgb), .06); }
.tz-dn-modulo-icono { width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; color: var(--text-dim); background: rgba(var(--fg-rgb), .06); }
.tz-dn-modulo.is-tiene .tz-dn-modulo-icono { color: var(--green); background: rgba(var(--green-rgb), .12); box-shadow: 0 0 12px rgba(var(--green-rgb), .3); }
.tz-dn-modulo-txt { display: flex; flex-direction: column; min-width: 0; }
.tz-dn-modulo-txt b { font-size: 13px; color: var(--text); }
.tz-dn-modulo-txt small { font-size: 11px; color: var(--text-dim); }
.tz-dn-mejorar { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 18px; border-radius: 999px; cursor: pointer;
  border: 0; font-family: inherit; font-weight: 900; font-size: 14px; color: var(--on-cyan, #03141a); background: linear-gradient(110deg, var(--pink), var(--cyan));
  box-shadow: 0 0 22px rgba(var(--pink-rgb), .45); animation: tz-dc-in .6s .2s cubic-bezier(.34,1.56,.64,1) both;
  transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
.tz-dn-mejorar:hover { transform: translateY(-2px) scale(1.03); box-shadow: 0 0 30px rgba(var(--pink-rgb), .6); }
.tz-dn-mejorar.is-chico { padding: 8px 14px; font-size: 12.5px; align-self: center; margin-top: 4px; }
.tz-dn-mejorar.is-centro { display: flex; margin: 8px auto 0; }
.tz-dn-bloqueado { position: relative; margin-top: 12px; }
.tz-dn-borroso { filter: blur(7px) saturate(.6); opacity: .55; pointer-events: none; user-select: none; }
.tz-dn-candado { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  text-align: center; padding: 20px; animation: tz-dc-in .6s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dn-candado h2 { margin: 0; font-size: 20px; color: var(--text); }
.tz-dn-candado p { margin: 0; max-width: 360px; font-size: 13.5px; color: var(--text-dim); }
.tz-dn-candado-icono { width: 58px; height: 58px; border-radius: 18px; display: grid; place-items: center; color: var(--yellow);
  background: rgba(var(--yellow-rgb), .12); box-shadow: 0 0 26px rgba(var(--yellow-rgb), .4); animation: tz-dc-flota 2.6s ease-in-out infinite; }

.tz-dn-aviso { margin: -4px 0 12px !important; color: var(--yellow) !important; }
.tz-dn-cascada { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
.tz-dn-cas-fila { display: grid; grid-template-columns: 150px minmax(0, 1fr) auto; align-items: center; gap: 10px;
  animation: tz-dc-in .5s cubic-bezier(.34,1.56,.64,1) both; animation-delay: calc(var(--cas-i) * 90ms); }
.tz-dn-cas-label { font-size: 12.5px; font-weight: 800; color: var(--text-dim); }
.tz-dn-cas-fila.is-total .tz-dn-cas-label { color: var(--text); }
.tz-dn-cas-pista { position: relative; height: 16px; border-radius: 6px; background: rgba(var(--fg-rgb), .05); overflow: hidden; }
.tz-dn-cas-barra { position: absolute; top: 0; bottom: 0; border-radius: 6px; transition: width .9s cubic-bezier(.34,1.3,.64,1); }
.tz-dn-cas-monto { font-size: 13px; white-space: nowrap; color: var(--text); }
.tz-dn-cas-fila.is-resta .tz-dn-cas-monto { color: var(--text-dim); }
.tz-dn-cas-fila.is-negativo .tz-dn-cas-monto { color: var(--pink); }
.tz-dn-cas-fila:last-child { padding-top: 10px; border-top: 1px dashed rgba(var(--fg-rgb), .15); }
@media (max-width: 520px) { .tz-dn-cas-fila { grid-template-columns: 96px minmax(0, 1fr) auto; gap: 6px; } .tz-dn-cas-label { font-size: 11px; } }
.tz-dn-mini > span.is-pink { color: var(--pink); background: rgba(var(--pink-rgb), .06); border-color: rgba(var(--pink-rgb), .25); }
.tz-dn-mini > span.is-green { color: var(--green); background: rgba(var(--green-rgb), .06); border-color: rgba(var(--green-rgb), .25); }
.tz-dn-mini > span.is-yellow { color: var(--yellow); background: rgba(var(--yellow-rgb), .06); border-color: rgba(var(--yellow-rgb), .25); }
.tz-dn-mini + .tz-dc-top, .tz-dn-mini + .tz-dc-vacio { margin-top: 12px; }
.tz-dn-solo { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 34px 16px; text-align: center; color: var(--cyan); }
.tz-dn-solo p { margin: 0; color: var(--text-dim); }
.tz-dn-linea-suc { fill: none; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1;
  animation: tz-dc-trazo 1.4s cubic-bezier(.65,0,.35,1) forwards; }
.tz-dn-cursor { stroke: rgba(var(--fg-rgb), .35); stroke-dasharray: 3 4; }
.tz-dn-tip-suc { display: flex; flex-direction: column; gap: 2px; transform: translateX(-50%); }
.tz-dn-tip-suc strong { font-size: 12px; }
.tz-dn-leyenda { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: 6px; font-size: 12px; font-weight: 700; color: var(--text-dim); }
.tz-dn-leyenda i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; vertical-align: -1px; }
.tz-dn-metricas { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-bottom: 12px; }
.tz-dn-metrica { animation: tz-dc-in .5s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dn-metrica ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.tz-dn-metrica li { display: grid; grid-template-columns: minmax(0, 110px) minmax(0, 1fr) auto; align-items: center; gap: 8px; font-size: 12.5px; }
.tz-dn-met-nombre { display: inline-flex; align-items: center; gap: 4px; font-weight: 800; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tz-dn-metrica li.is-mejor .tz-dn-met-nombre { color: var(--yellow); }
.tz-dn-metrica li.is-mejor .tz-dn-met-nombre svg { filter: drop-shadow(0 0 6px var(--yellow)); animation: tz-dc-flota 2.4s ease-in-out infinite; }
.tz-dn-met-pista { height: 8px; border-radius: 99px; background: rgba(var(--fg-rgb), .06); overflow: hidden; }
.tz-dn-met-pista span { display: block; height: 100%; border-radius: 99px; transform-origin: left; animation: tz-dc-crece-x .9s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dn-metrica li b { font-size: 12.5px; color: var(--text); white-space: nowrap; }
.tz-dn-tabs { position: relative; display: grid; grid-template-columns: repeat(var(--dn-n, 4), 1fr); padding: 4px; margin: 0 auto 14px;
  max-width: 620px; border-radius: 999px; border: 1px solid rgba(var(--cyan-rgb), .3); background: rgba(12,9,26,.55); }
.tz-dn-tabs-luz { position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / var(--dn-n, 4)); border-radius: 999px;
  background: linear-gradient(110deg, rgba(var(--cyan-rgb), .32), rgba(var(--cyan-rgb), .12)); border: 1px solid var(--cyan);
  box-shadow: 0 0 16px rgba(var(--cyan-rgb), .45); transform: translateX(calc(var(--dn-i, 0) * 100%));
  transition: transform .55s cubic-bezier(.34,1.56,.64,1); }
.tz-dn-tab { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 5px; padding: 8px 4px;
  border: 0; background: none; cursor: pointer; font-family: inherit; font-size: 12.5px; font-weight: 800; color: var(--text-dim);
  transition: color .3s ease, text-shadow .3s ease; min-width: 0; }
.tz-dn-tab span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tz-dn-tab.is-activa { color: var(--cyan); text-shadow: 0 0 8px rgba(var(--cyan-rgb), .6); }
.tz-dn-tab .tz-dn-tab-candado { opacity: .7; }
@media (max-width: 520px) { .tz-dn-tab { font-size: 11px; gap: 3px; } .tz-dn-tab > svg:first-child { display: none; } }
.tz-dn-panel { animation: tz-dn-panel .5s cubic-bezier(.34,1.3,.64,1) both; }
@keyframes tz-dn-panel { from { opacity: 0; transform: translateY(14px) scale(.985); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
.tz-dn-cargando { display: grid; place-items: center; min-height: 240px; color: var(--cyan); }
.tz-dn-modulo-panel { transition: opacity .3s ease; }
.tz-dn-modulo-panel.is-cargando { opacity: .6; }
.tz-dn-tres { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
@media (max-width: 900px) { .tz-dn-tres { grid-template-columns: 1fr !important; } }
.tz-dn-chips { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 5px; margin-top: 10px; font-size: 12px; color: var(--text-dim); }
.tz-dn-chips em { font-style: normal; font-weight: 800; padding: 3px 9px; border-radius: 999px; color: var(--pink); background: rgba(var(--pink-rgb), .1);
  border: 1px solid rgba(var(--pink-rgb), .4); animation: tz-dc-pop .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dn-mini { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
.tz-dn-mini > span { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 12px 8px; border-radius: 14px; text-align: center;
  background: rgba(var(--cyan-rgb), .05); border: 1px solid rgba(var(--cyan-rgb), .18); color: var(--cyan);
  animation: tz-dc-in .45s cubic-bezier(.34,1.56,.64,1) both; }
.tz-dn-mini b { font-size: 20px; color: var(--text); text-shadow: 0 0 12px rgba(var(--cyan-rgb), .35); }
.tz-dn-mini small { font-size: 11.5px; color: var(--text-dim); font-weight: 700; }
.tz-dn-invitar { display: grid; place-items: center; width: 30px; height: 30px; margin-left: 6px; border-radius: 50%; flex-shrink: 0;
  color: #39ffb0; border: 1px solid rgba(57,255,176,.45); background: rgba(57,255,176,.08);
  transition: transform .25s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
.tz-dn-invitar:hover { transform: scale(1.12); box-shadow: 0 0 14px rgba(57,255,176,.5); }
`;
