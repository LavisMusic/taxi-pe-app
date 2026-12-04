import { BarChart3, Lock, Bot, Minus, Plus } from "lucide-react";

// Dashboard que da un plan (Caja) o una membresía de conductor (Taxi-PE) —
// MISMO archivo en las dos apps (src/components/ConfigDashboard.jsx).
// valor = { activo, modulos: [keys], historial: '30d'|'6m'|'todo', donpeje }
// base: lo que siempre trae al encenderlo (texto). modulos: [{ key, label, desc }].
export const DASHBOARD_VACIO = { activo: false, modulos: [], historial: "30d", donpeje: 0 };
export const MODULOS_NEGOCIO = [
  { key: "productos", label: "Productos", desc: "Más vendidos, stock, insumos y órdenes" },
  { key: "clientes", label: "Clientes y fidelidad", desc: "Quién compra, cada cuánto y sus tarjetas" },
  { key: "pedidos", label: "Pedidos online", desc: "Pedidos y delivery" },
  { key: "finanzas", label: "Finanzas", desc: "Gastos, ganancia, garantías y mermas" },
  { key: "sucursales", label: "Comparar sucursales", desc: "Una al lado de la otra" },
  { key: "exportar", label: "Exportar", desc: "Descargar a Excel" },
];
export const MODULOS_CONDUCTOR = [
  { key: "ganancias", label: "Ganancias", desc: "Cuánto ganó por día, semana y mes" },
  { key: "calificaciones", label: "Calificaciones", desc: "Sus estrellas y reportes" },
  { key: "gemas", label: "Gemas", desc: "Las que cobró y su meta" },
  { key: "exportar", label: "Exportar", desc: "Descargar a Excel" },
];
// "Mi consumo" de los clientes (membresías de Caja, 0214).
export const MODULOS_CLIENTE = [
  { key: "productos", label: "Lo que más compra", desc: "Sus productos más comprados" },
  { key: "pedidos", label: "Pedidos y delivery", desc: "Sus pedidos, envíos y cancelados" },
  { key: "fiados", label: "Fiados", desc: "Lo que debe en cada tienda" },
  { key: "gemas", label: "Gemas", desc: "Las que ganó y usó" },
];
export const MODULOS_RECOLECTOR = [
  { key: "gemas", label: "Gemas", desc: "Las que recibió de los conductores" },
  { key: "exportar", label: "Exportar", desc: "Descargar a Excel" },
];
const HISTORIAL = [
  ["30d", "30 días"],
  ["6m", "6 meses"],
  ["todo", "Sin límite"],
];
export const limpiarDashboard = (v) => ({ ...DASHBOARD_VACIO, ...(v && typeof v === "object" ? v : {}) });
export const resumenDashboard = (v, modulos, conDonPeje = true) => {
  const d = limpiarDashboard(v);
  if (!d.activo) return "sin dashboard";
  const n = (d.modulos || []).filter((m) => modulos.some((x) => x.key === m)).length;
  const h = HISTORIAL.find(([k]) => k === d.historial)?.[1] || "30 días";
  return `dashboard${n ? ` + ${n} módulo${n === 1 ? "" : "s"}` : ""} · ${h}${conDonPeje && d.donpeje ? ` · Don Peje ${d.donpeje}/día` : ""}`;
};

// conDonPeje = false: las preguntas a Don Peje van aparte (Caja, 0214).
export default function ConfigDashboard({ valor, onCambiar, modulos = MODULOS_NEGOCIO, base = "Resumen y Ventas", conDonPeje = true }) {
  const d = limpiarDashboard(valor);
  const poner = (cambio) => onCambiar({ ...d, ...cambio });
  const tiene = (k) => (d.modulos || []).includes(k);
  const alternar = (k) => poner({ modulos: tiene(k) ? d.modulos.filter((m) => m !== k) : [...d.modulos, k] });
  const idxHist = Math.max(0, HISTORIAL.findIndex(([k]) => k === d.historial));

  return (
    <div className={`tz-cdash${d.activo ? " is-activo" : ""}`}>
      <style>{ESTILO}</style>
      <div className="tz-cdash-cab">
        <label className="tz-toggle">
          <input type="checkbox" checked={d.activo} onChange={(e) => poner({ activo: e.target.checked })} aria-label="Dashboard" />
          <span className="tz-toggle-slider" />
        </label>
        <span className="tz-cdash-titulo">
          <BarChart3 size={15} /> {d.activo ? `Dashboard (incluye ${base})` : "Sin dashboard"}
        </span>
      </div>
      <div className="tz-cdash-despliega">
        <div>
          <div className="tz-cdash-cuerpo">
            <p className="tz-cdash-sub">Módulos extra</p>
            <div className="tz-cdash-modulos">
              <span className="tz-cdash-mod is-fijo">
                <Lock size={11} /> {base}
              </span>
              {modulos.map((m, i) => (
                <button
                  key={m.key}
                  type="button"
                  className={`tz-cdash-mod${tiene(m.key) ? " is-on" : ""}`}
                  style={{ animationDelay: `${i * 0.04}s` }}
                  onClick={() => alternar(m.key)}
                  aria-pressed={tiene(m.key)}
                  title={m.desc}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="tz-cdash-sub">Historial que puede ver</p>
            <div className="tz-cdash-pill" role="radiogroup" style={{ "--cd-i": idxHist }}>
              <span className="tz-cdash-pill-luz" aria-hidden="true" />
              {HISTORIAL.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={d.historial === k}
                  className={`tz-cdash-pill-op${d.historial === k ? " is-activo" : ""}`}
                  onClick={() => poner({ historial: k })}
                >
                  {label}
                </button>
              ))}
            </div>
            {conDonPeje && (
            <div className="tz-cdash-donpeje">
              <span>
                <span className="tz-cdash-dp">
                  <Bot size={14} /> Preguntas a Don Peje
                </span>
                <small>{d.donpeje ? `${d.donpeje} al día` : "Apagado"}</small>
              </span>
              <span className="tz-cdash-contador">
                <button type="button" onClick={() => poner({ donpeje: Math.max(0, (d.donpeje || 0) - 5) })} disabled={!d.donpeje} aria-label="Menos">
                  <Minus size={13} />
                </button>
                <b key={d.donpeje}>{d.donpeje || 0}</b>
                <button type="button" onClick={() => poner({ donpeje: Math.min(200, (d.donpeje || 0) + 5) })} aria-label="Más">
                  <Plus size={13} />
                </button>
              </span>
            </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const ESTILO = `
.tz-cdash { margin-top: 10px; padding: 10px 12px; border-radius: 16px; border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .22);
  background: rgba(12,9,26,.45); transition: border-color .3s ease, box-shadow .3s ease; }
.tz-cdash.is-activo { border-color: rgba(var(--cyan-rgb, 43,232,255), .55); box-shadow: 0 0 16px rgba(var(--cyan-rgb, 43,232,255), .18); }
.tz-cdash-cab { display: flex; align-items: center; gap: 10px; }
.tz-cdash-titulo { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 800; color: var(--text-dim, #9aa3b5); }
.tz-cdash.is-activo .tz-cdash-titulo { color: var(--cyan, #2be8ff); }
.tz-cdash-despliega { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .45s cubic-bezier(.34,1.2,.64,1), opacity .3s ease; }
.tz-cdash-despliega > div { overflow: hidden; min-height: 0; }
.tz-cdash.is-activo .tz-cdash-despliega { grid-template-rows: 1fr; opacity: 1; }
.tz-cdash-cuerpo { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; }
.tz-cdash-sub { margin: 0; font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--text-dim, #9aa3b5); text-align: center; }
.tz-cdash-modulos { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.tz-cdash-mod { display: inline-flex; align-items: center; gap: 4px; padding: 6px 11px; border-radius: 999px; cursor: pointer; font-family: inherit;
  font-size: 12px; font-weight: 800; color: var(--text-dim, #9aa3b5); border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .25); background: rgba(12,9,26,.5);
  animation: tz-cdash-in .35s cubic-bezier(.34,1.56,.64,1) both;
  transition: color .25s ease, border-color .25s ease, background .25s ease, box-shadow .3s ease, transform .2s cubic-bezier(.34,1.56,.64,1); }
.tz-cdash-mod.is-on { color: var(--cyan, #2be8ff); border-color: var(--cyan, #2be8ff); background: rgba(var(--cyan-rgb, 43,232,255), .14);
  box-shadow: 0 0 12px rgba(var(--cyan-rgb, 43,232,255), .35); }
.tz-cdash-mod:active { transform: scale(.95); }
.tz-cdash-mod.is-fijo { cursor: default; color: #39ffb0; border-color: rgba(57,255,176,.5); background: rgba(57,255,176,.08); }
@keyframes tz-cdash-in { from { opacity: 0; transform: translateY(6px) scale(.92); } to { opacity: 1; transform: none; } }
.tz-cdash-pill { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); padding: 4px; border-radius: 999px;
  border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .3); background: rgba(12,9,26,.55); }
.tz-cdash-pill-luz { position: absolute; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / 3); border-radius: 999px;
  background: linear-gradient(110deg, rgba(var(--cyan-rgb, 43,232,255), .32), rgba(var(--cyan-rgb, 43,232,255), .14));
  border: 1px solid var(--cyan, #2be8ff); box-shadow: 0 0 14px rgba(var(--cyan-rgb, 43,232,255), .4);
  transform: translateX(calc(var(--cd-i, 0) * 100%)); transition: transform .5s cubic-bezier(.34,1.56,.64,1); }
.tz-cdash-pill-op { position: relative; z-index: 1; padding: 7px 6px; border: 0; border-radius: 999px; background: none; cursor: pointer;
  color: var(--text-dim, #9aa3b5); font-family: inherit; font-size: 12px; font-weight: 800; transition: color .3s ease; }
.tz-cdash-pill-op.is-activo { color: var(--cyan, #2be8ff); text-shadow: 0 0 8px rgba(var(--cyan-rgb, 43,232,255), .6); }
.tz-cdash-donpeje { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 12px;
  border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .2); }
.tz-cdash-donpeje > span:first-child { display: flex; flex-direction: column; gap: 1px; font-size: 13px; font-weight: 800; text-align: left; }
.tz-cdash-dp { display: inline-flex; align-items: center; gap: 6px; }
.tz-cdash-donpeje small { font-size: 11.5px; font-weight: 600; color: var(--text-dim, #9aa3b5); }
.tz-cdash-contador { display: inline-flex; align-items: center; gap: 8px; }
.tz-cdash-contador button { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; cursor: pointer;
  border: 1px solid rgba(var(--cyan-rgb, 43,232,255), .35); background: none; color: var(--cyan, #2be8ff); }
.tz-cdash-contador button:disabled { opacity: .35; cursor: default; }
.tz-cdash-contador b { min-width: 26px; text-align: center; font-size: 15px; animation: tz-cdash-in .3s ease both; }
`;
