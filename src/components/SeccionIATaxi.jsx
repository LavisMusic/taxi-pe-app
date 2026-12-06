import { useEffect, useMemo, useState } from "react";
import { Bot, Power, Loader2, Minus, Plus, Crown, Car, Package, UserRound } from "lucide-react";
import { supabase } from "../supabaseClient";
import { useAjustesPlataforma, guardarAjustesPlataforma } from "../lib/ajustesPlataforma";
import ConfigDonPejePlan, { milesIA } from "./ConfigDonPejePlan";

/* IA de Don Peje en Taxi PE (Ajustes del admin, 20261227100000).
   Un interruptor para toda la app, los tokens al mes del admin y de cada
   pasajero (con su nivel), y el gasto del mes: por rol y por persona (los
   que más gastan arriba). Conductores y recolectores reciben sus tokens de
   su membresía (Configurar membresías). */

const USD = (te, ts, tc) => ((Number(te || 0) - Number(tc || 0)) * 0.15 + Number(tc || 0) * 0.003 + Number(ts || 0) * 0.6) / 1e6;
const usd = (n) => (n <= 0 ? "US$ 0" : n < 0.01 ? "< US$ 0.01" : `US$ ${n.toFixed(2)}`);
const ROLES = [
  { id: "todos", nombre: "Todos", icono: Bot },
  { id: "conductor", nombre: "Conductores", icono: Car },
  { id: "recolector", nombre: "Recolectores", icono: Package },
  { id: "pasajero", nombre: "Pasajeros", icono: UserRound },
  { id: "admin", nombre: "Admin", icono: Crown },
];
const pasoDe = (n) => (n < 50000 ? 5000 : n < 500000 ? 25000 : n < 2000000 ? 100000 : 500000);

function Interruptor({ activo, onClick }) {
  return (
    <button type="button" className={`tz-chatfijo-avisos ${activo ? "is-activo" : ""}`} onClick={onClick} aria-pressed={activo}>
      <Power size={13} />
      {activo ? "IA encendida" : "IA apagada"}
    </button>
  );
}

export default function SeccionIATaxi() {
  const plataforma = useAjustesPlataforma();
  const guardado = plataforma.donpeje_ia || { activa: false, tokens: { admin: 0, pasajero: 0 }, nivel: { pasajero: "breve" } };
  const [local, setLocal] = useState(null); // cambios aún sin guardar
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [resumen, setResumen] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const [verTodos, setVerTodos] = useState(false);
  const ia = local || guardado;
  const tokAdmin = Number(ia.tokens?.admin || 0);
  const tokPasajero = Number(ia.tokens?.pasajero || 0);

  useEffect(() => {
    supabase.rpc("donpeje_ia_resumen").then(({ data, error: e }) => setResumen(e ? null : data));
  }, []);

  // Guarda un momento después del último toque (no uno por clic).
  useEffect(() => {
    if (!local) return undefined;
    const t = setTimeout(async () => {
      setGuardando(true);
      const { error: e } = await guardarAjustesPlataforma({ donpeje_ia: local });
      setGuardando(false);
      if (e) setError(/does not exist|schema cache|column/i.test(e.message) ? "Falta correr la migración de la IA de Don Peje." : e.message);
      else setLocal(null);
    }, 700);
    return () => clearTimeout(t);
  }, [local]);

  const cambiar = (c) => {
    setError("");
    setLocal({
      activa: c.activa ?? !!ia.activa,
      tokens: { admin: tokAdmin, pasajero: tokPasajero, ...(c.tokens || {}) },
      nivel: { pasajero: ia.nivel?.pasajero || "breve", ...(c.nivel || {}) },
    });
  };

  const roles = resumen?.roles || {};
  const tot = Object.values(roles).reduce(
    (a, r) => ({
      personas: a.personas + Number(r.personas || 0),
      consultas: a.consultas + Number(r.consultas || 0),
      tokens: a.tokens + Number(r.tokens_entrada || 0) + Number(r.tokens_salida || 0),
      costo: a.costo + USD(r.tokens_entrada, r.tokens_salida, r.tokens_cache),
    }),
    { personas: 0, consultas: 0, tokens: 0, costo: 0 }
  );
  const cuentas = useMemo(() => (resumen?.cuentas || []).filter((c) => filtro === "todos" || c.rol === filtro), [resumen, filtro]);
  const maxTok = Math.max(1, ...cuentas.map((c) => Number(c.tokens || 0)));
  const visibles = verTodos ? cuentas : cuentas.slice(0, 8);

  return (
    <section className="tz-config-seccion">
      <h3>
        <Bot size={15} /> IA de Don Peje
      </h3>
      <p className="tz-config-nota">
        Don Peje responde con IA (DeepSeek) en su chat y por micrófono, lee el dashboard de cada uno y lleva a cada paso de la guía. Apagada, o sin
        tokens, solo entiende órdenes simples. Conductores y recolectores reciben sus tokens de su membresía (Configurar membresías).
      </p>
      <div className="tz-chatfijo-avisos-fila tz-ajustes-fila">
        <Interruptor activo={!!ia.activa} onClick={() => cambiar({ activa: !ia.activa })} />
        {guardando && <Loader2 size={14} className="tz-spin" />}
      </div>

      <div className={`tz-ia-roles ${ia.activa ? "" : "is-apagada"}`}>
        <div className="tz-ajustes-campo">
          <span>
            Tus tokens al mes (admin)
            <small>{tokAdmin > 0 ? `${milesIA(tokAdmin)} tokens · respuestas detalladas` : "Sin IA: solo órdenes simples."}</small>
          </span>
          <div className="tz-ajustes-contador">
            <button type="button" onClick={() => cambiar({ tokens: { admin: Math.max(0, tokAdmin - pasoDe(tokAdmin - 1)) } })} disabled={tokAdmin <= 0} aria-label="Menos">
              <Minus size={14} />
            </button>
            <strong key={tokAdmin}>{milesIA(tokAdmin)}</strong>
            <button type="button" onClick={() => cambiar({ tokens: { admin: Math.min(1e9, tokAdmin + pasoDe(tokAdmin)) } })} aria-label="Más">
              <Plus size={14} />
            </button>
          </div>
        </div>
        <p className="tz-ia-sub">Cada pasajero (no tienen membresía)</p>
        <ConfigDonPejePlan
          tokens={tokPasajero}
          nivel={ia.nivel?.pasajero || "breve"}
          para="pasajero"
          onCambiar={({ tokens, nivel }) => cambiar({ tokens: { pasajero: tokens }, nivel: { pasajero: nivel } })}
        />
      </div>

      {resumen && (
        <>
          <div className="tz-ia-resumen">
            <span>
              <b>{tot.personas}</b>
              <small>personas</small>
            </span>
            <span>
              <b>{tot.consultas}</b>
              <small>consultas</small>
            </span>
            <span>
              <b>{milesIA(tot.tokens)}</b>
              <small>tokens</small>
            </span>
            <span>
              <b>{usd(tot.costo)}</b>
              <small>≈ gasto del mes</small>
            </span>
          </div>
          <div className="tz-mian">
            <h4 className="tz-mian-titulo">Quién usa más a Don Peje este mes</h4>
            <div className="tz-ia-chips" role="tablist">
              {ROLES.map(({ id, nombre, icono: Icono }) => {
                const r = roles[id];
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={filtro === id}
                    className={`tz-ia-chip${filtro === id ? " is-on" : ""}`}
                    onClick={() => {
                      setFiltro(id);
                      setVerTodos(false);
                    }}
                  >
                    <Icono size={13} /> {nombre}
                    {id !== "todos" && r ? <small>{milesIA(Number(r.tokens_entrada || 0) + Number(r.tokens_salida || 0))}</small> : null}
                  </button>
                );
              })}
            </div>
            {cuentas.length === 0 ? (
              <p className="tz-config-nota">Nadie de este grupo le ha preguntado todavía este mes.</p>
            ) : (
              <div className="tz-mian-lista" key={filtro}>
                {visibles.map((c, i) => {
                  const t = Number(c.tokens || 0);
                  return (
                    <div key={c.id} className="tz-mian-fila is-fija" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
                      <span className="tz-mian-fila-cab">
                        <b>{c.nombre}</b>
                        <small>
                          {milesIA(t)} · {c.consultas} consulta{c.consultas === 1 ? "" : "s"} · {usd(USD(c.tokens_entrada, c.tokens_salida, c.tokens_cache))}
                        </small>
                      </span>
                      <div className="tz-mian-barra">
                        <span className="tz-mian-lleno" style={{ width: `${Math.max(3, (t / maxTok) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
                {cuentas.length > 8 && (
                  <button type="button" className="tz-mian-mas" onClick={() => setVerTodos((v) => !v)}>
                    {verTodos ? "Ver menos" : `Ver los ${cuentas.length}`}
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {error && <p className="tz-error">{error}</p>}
    </section>
  );
}
