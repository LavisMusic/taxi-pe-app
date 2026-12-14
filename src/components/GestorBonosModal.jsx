import { useCallback, useEffect, useMemo, useState } from "react";
import { X, Plus, Pencil, Trash2, Loader2, Gift, Pause, Play, Users, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "../supabaseClient";
import Dropdown from "./Dropdown";

/* ---- Bonos de bienvenida — MISMO archivo en Taxi-PE y Caja
   (src/components/GestorBonosModal.jsx). El superadmin los arma desde su pie
   de página, aparte de los planes/membresías:
     rol · nombre · días · plan base (con sus herramientas) · meta de gemas
     para canjear el mes siguiente gratis · fechas de la campaña.
   La cuenta nueva recibe el bono vigente de su rol (el más nuevo dentro de
   su campaña) una sola vez. Las tablas y la regla viven en la base:
   Taxi 20270122100000_bonos_bienvenida.sql · Caja 0226_bonos_bienvenida.sql.
   `roles`: [{ key, label, planes: [{ id, nombre }] }]
   `campoPlan`: columna del plan base ("paquete_id" en Taxi, "plan_id" en Caja). ---- */

const hoyLima = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);

const aTexto = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_SEMANA = ["L", "M", "M", "J", "V", "S", "D"];
const isoDe = (a, m, d) => `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const fechaLarga = (iso) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;

// Programación de la campaña con un calendario propio (sin el del
// navegador): «Inicio» y «Fin» como dos casillas; la elegida se fija
// tocando un día y el rango se pinta entre las dos. Sin fecha = sin límite.
function CalendarioCampana({ desde, hasta, onCambiar }) {
  const [campo, setCampo] = useState(null); // "desde" | "hasta" | null
  const base = (campo === "hasta" ? hasta || desde : desde || hasta) || hoyLima();
  const [mes, setMes] = useState({ a: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
  const [dir, setDir] = useState(0);
  const hoy = hoyLima();

  const abrir = (c) => {
    if (campo === c) return setCampo(null);
    const ref = (c === "hasta" ? hasta || desde : desde || hasta) || hoy;
    setMes({ a: Number(ref.slice(0, 4)), m: Number(ref.slice(5, 7)) - 1 });
    setDir(0);
    setCampo(c);
  };
  const mover = (n) => {
    setDir(n);
    setMes(({ a, m }) => {
      const t = m + n;
      return { a: a + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });
  };
  const elegir = (iso) => {
    if (campo === "desde") {
      onCambiar({ desde: iso, hasta: hasta && hasta < iso ? null : hasta });
      setCampo("hasta");
    } else {
      onCambiar({ desde: desde && desde > iso ? iso : desde, hasta: desde && desde > iso ? desde : iso });
      setCampo(null);
    }
  };

  const primero = new Date(Date.UTC(mes.a, mes.m, 1)).getUTCDay(); // 0 = domingo
  const vacios = (primero + 6) % 7;
  const total = new Date(Date.UTC(mes.a, mes.m + 1, 0)).getUTCDate();
  const celdas = [...Array(vacios).fill(null), ...Array.from({ length: total }, (_, i) => isoDe(mes.a, mes.m, i + 1))];

  const casilla = (c, valor, vacio) => (
    <button type="button" className={`tz-bono-fecha ${campo === c ? "is-abierta" : ""} ${valor ? "" : "is-vacia"}`} onClick={() => abrir(c)}>
      <CalendarDays size={15} />
      <span>
        <small>{c === "desde" ? "Inicio" : "Fin"}</small>
        {valor ? fechaLarga(valor) : vacio}
      </span>
      {valor && (
        <i
          role="button"
          tabIndex={0}
          aria-label={`Quitar la fecha de ${c === "desde" ? "inicio" : "fin"}`}
          className="tz-bono-fecha-quitar"
          onClick={(e) => {
            e.stopPropagation();
            onCambiar(c === "desde" ? { desde: null, hasta } : { desde, hasta: null });
          }}
        >
          <X size={13} />
        </i>
      )}
    </button>
  );

  return (
    <div className="tz-bono-campana">
      <div className="tz-bono-fechas">
        {casilla("desde", desde, "Desde ya")}
        {casilla("hasta", hasta, "Sin fin")}
      </div>
      {campo && (
        <div className="tz-bono-cal" key={campo}>
          <div className="tz-bono-cal-cabeza">
            <button type="button" className="tz-bono-mini" onClick={() => mover(-1)} aria-label="Mes anterior">
              <ChevronLeft size={15} />
            </button>
            <strong key={`${mes.a}-${mes.m}`} className={dir < 0 ? "is-izq" : dir > 0 ? "is-der" : ""}>
              {MESES[mes.m]} {mes.a}
            </strong>
            <button type="button" className="tz-bono-mini" onClick={() => mover(1)} aria-label="Mes siguiente">
              <ChevronRight size={15} />
            </button>
          </div>
          <p className="tz-bono-cal-ayuda">{campo === "desde" ? "Toca el día en que empieza la campaña." : "Toca el último día de la campaña."}</p>
          <div className="tz-bono-cal-grid" key={`g-${mes.a}-${mes.m}`}>
            {DIAS_SEMANA.map((d, i) => (
              <span key={`s${i}`} className="tz-bono-cal-sem">
                {d}
              </span>
            ))}
            {celdas.map((iso, i) =>
              iso ? (
                <button
                  key={iso}
                  type="button"
                  className={[
                    "tz-bono-cal-dia",
                    iso === hoy ? "is-hoy" : "",
                    iso === desde || iso === hasta ? "is-borde" : "",
                    desde && hasta && iso > desde && iso < hasta ? "is-rango" : "",
                  ].join(" ")}
                  style={{ animationDelay: `${(i % 7) * 18 + Math.floor(i / 7) * 22}ms` }}
                  onClick={() => elegir(iso)}
                >
                  {Number(iso.slice(8, 10))}
                </button>
              ) : (
                <span key={`v${i}`} />
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export const bonoVigente = (bonos, rol, hoy = hoyLima()) =>
  bonos
    .filter((b) => b.rol === rol && b.activo && (!b.desde || b.desde <= hoy) && (!b.hasta || b.hasta >= hoy))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;

function BonoForm({ bono, roles, campoPlan, onGuardar, onCancelar }) {
  const [rol, setRol] = useState(bono?.rol ?? roles[0]?.key ?? "");
  const [nombre, setNombre] = useState(bono?.nombre ?? "");
  const [plan, setPlan] = useState(bono?.[campoPlan] ?? "");
  const [dias, setDias] = useState(bono ? String(bono.dias) : "30");
  const [meta, setMeta] = useState(bono?.meta_gemas ? String(bono.meta_gemas) : "");
  const [campana, setCampana] = useState({ desde: bono?.desde ?? null, hasta: bono?.hasta ?? null });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const planes = roles.find((r) => r.key === rol)?.planes ?? [];

  const guardar = async () => {
    const n = nombre.trim();
    const d = Number(dias);
    const m = meta.trim() ? Number(meta) : null;
    const de = campana.desde;
    const ha = campana.hasta;
    if (!n) return setError("Ponle un nombre al bono.");
    if (!Number.isInteger(d) || d < 1 || d > 365) return setError("Los días van de 1 a 365.");
    if (m !== null && (!Number.isInteger(m) || m < 1)) return setError("La meta de gemas es un número entero (o déjala vacía).");
    if (de && ha && ha < de) return setError("La campaña termina antes de empezar.");
    setSaving(true);
    setError("");
    const { error: e } = await onGuardar({
      rol,
      nombre: n,
      [campoPlan]: plan || null,
      dias: d,
      meta_gemas: m,
      desde: de,
      hasta: ha,
    });
    setSaving(false);
    if (e) setError("No se pudo guardar. Intenta de nuevo.");
  };

  return (
    <div className="tz-bono-form">
      {roles.length > 1 && (
        <div className="tz-bono-chips" role="radiogroup" aria-label="Para quién">
          {roles.map((r) => (
            <button
              key={r.key}
              type="button"
              role="radio"
              aria-checked={rol === r.key}
              className={`tz-bono-chip ${rol === r.key ? "is-activo" : ""}`}
              onClick={() => {
                setRol(r.key);
                setPlan("");
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
      <div className="tz-bono-grid">
        <label className="tz-bono-campo tz-bono-ancho">
          <span>Nombre</span>
          <input type="text" className="tz-text-input" maxLength={40} placeholder="Bienvenida de diciembre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="tz-bono-campo tz-bono-ancho">
          <span>Plan base (sus herramientas)</span>
          <Dropdown
            value={String(plan ?? "")}
            onChange={setPlan}
            options={[{ value: "", label: "Sin plan base" }, ...planes.map((p) => ({ value: String(p.id), label: p.nombre }))]}
            triggerClassName="tz-text-input"
            ariaLabel="Plan base"
          />
        </label>
        <label className="tz-bono-campo">
          <span>Días gratis</span>
          <input type="text" inputMode="numeric" className="tz-text-input" value={dias} onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        </label>
        <label className="tz-bono-campo">
          <span>Meta de gemas (mes gratis)</span>
          <input type="text" inputMode="numeric" className="tz-text-input" placeholder="Sin meta" value={meta} onChange={(e) => setMeta(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
      </div>
      <div className="tz-bono-campo">
        <span>Campaña</span>
        <CalendarioCampana desde={campana.desde} hasta={campana.hasta} onCambiar={setCampana} />
      </div>
      <p className="tz-bono-nota">
        Con meta de gemas: si la cuenta la junta antes de su primera compra, canjea el mes siguiente gratis (una vez).
      </p>
      {error && <p className="tz-error" style={{ margin: 0 }}>{error}</p>}
      <div className="tz-bono-form-acciones">
        <button type="button" className="tz-camera-cancel" onClick={onCancelar} disabled={saving}>
          Cancelar
        </button>
        <button type="button" className="tz-scan-btn tz-payment-save" onClick={guardar} disabled={saving}>
          {saving && <Loader2 size={14} className="tz-spin" />} Guardar
        </button>
      </div>
    </div>
  );
}

export default function GestorBonosModal({ tabla, tablaCanjes, campoPlan, roles, subtitulo, onClose }) {
  const [bonos, setBonos] = useState([]);
  const [canjes, setCanjes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editando, setEditando] = useState(null); // id | 'nuevo' | null
  const [borrando, setBorrando] = useState(null);

  const cargar = useCallback(async () => {
    setError("");
    const { data, error: e } = await supabase.from(tabla).select("*").order("created_at", { ascending: false });
    setLoading(false);
    if (e) {
      setError(e.code === "42P01" || new RegExp(tabla).test(e.message || "") ? "Falta correr la migración de los bonos de bienvenida." : "No se pudieron cargar los bonos.");
      return;
    }
    setBonos(data ?? []);
    const { data: cs } = await supabase.from(tablaCanjes).select("bono_id");
    const cuenta = {};
    (cs ?? []).forEach((c) => {
      if (c.bono_id) cuenta[c.bono_id] = (cuenta[c.bono_id] || 0) + 1;
    });
    setCanjes(cuenta);
  }, [tabla, tablaCanjes]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const vigentes = useMemo(() => new Set(roles.map((r) => bonoVigente(bonos, r.key)?.id).filter(Boolean)), [bonos, roles]);
  const nombrePlan = (b) => {
    const id = b[campoPlan];
    if (!id) return "Sin plan base";
    return roles.find((r) => r.key === b.rol)?.planes.find((p) => String(p.id) === String(id))?.nombre || "Plan";
  };
  const nombreRol = (k) => roles.find((r) => r.key === k)?.label || k;
  const campana = (b) =>
    !b.desde && !b.hasta ? "Siempre" : `${b.desde ? aTexto(b.desde) : "…"} → ${b.hasta ? aTexto(b.hasta) : "sin fin"}`;

  const guardar = async (id, fila) => {
    const q = id
      ? supabase.from(tabla).update({ ...fila, actualizado: new Date().toISOString() }).eq("id", id)
      : supabase.from(tabla).insert(fila);
    const { error: e } = await q;
    if (!e) {
      setEditando(null);
      cargar();
    }
    return { error: e };
  };
  const alternar = async (b) => {
    const { error: e } = await supabase.from(tabla).update({ activo: !b.activo, actualizado: new Date().toISOString() }).eq("id", b.id);
    if (e) setError("No se pudo cambiar el bono.");
    else cargar();
  };
  const eliminar = async (id) => {
    const { error: e } = await supabase.from(tabla).delete().eq("id", id);
    setBorrando(null);
    if (e) setError("No se pudo eliminar el bono.");
    else cargar();
  };

  return (
    <div className="tz-modal-backdrop">
      <div className="tz-modal tz-bonos-modal" onClick={(e) => e.stopPropagation()}>
        <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tz-payment-modal">
          <h2>
            <Gift size={17} /> Bonos de bienvenida
          </h2>
          <p className="tz-stock-editor-sub">
            {subtitulo ||
              "Cada cuenta nueva recibe el bono vigente de su rol una sola vez. Si hay varios dentro de su campaña, va el más nuevo."}
          </p>

          {editando === "nuevo" ? (
            <BonoForm roles={roles} campoPlan={campoPlan} onGuardar={(f) => guardar(null, f)} onCancelar={() => setEditando(null)} />
          ) : (
            <button type="button" className="tz-camera-cancel tz-scanner-upload-btn" onClick={() => setEditando("nuevo")}>
              <Plus size={15} /> Nuevo bono
            </button>
          )}

          {error && <p className="tz-error">{error}</p>}
          {loading ? (
            <div className="tz-loading" style={{ minHeight: 100 }}>
              <Loader2 className="tz-spin" size={22} />
            </div>
          ) : bonos.length === 0 ? (
            <p className="tz-method-history-empty">Todavía no hay bonos: las cuentas nuevas empiezan sin días gratis.</p>
          ) : (
            <ul className="tz-bonos-lista">
              {bonos.map((b, k) =>
                editando === b.id ? (
                  <li key={b.id} className="tz-bono-fila is-editando">
                    <BonoForm bono={b} roles={roles} campoPlan={campoPlan} onGuardar={(f) => guardar(b.id, f)} onCancelar={() => setEditando(null)} />
                  </li>
                ) : (
                  <li
                    key={b.id}
                    className={`tz-bono-fila ${vigentes.has(b.id) ? "is-vigente" : ""} ${b.activo ? "" : "is-pausado"}`}
                    style={{ animationDelay: `${k * 60}ms` }}
                  >
                    <div className="tz-bono-quien">
                      <strong>
                        {b.nombre}
                        {vigentes.has(b.id) && <em className="tz-bono-badge">Vigente</em>}
                        {!b.activo && <em className="tz-bono-badge is-pausa">Pausado</em>}
                      </strong>
                      <span>
                        {roles.length > 1 ? `${nombreRol(b.rol)} · ` : ""}
                        {b.dias} días · {nombrePlan(b)}
                      </span>
                      <span>
                        {b.meta_gemas ? `Mes gratis con ${b.meta_gemas} gemas` : "Sin mes gratis"} · {campana(b)}
                      </span>
                      <span className="tz-bono-canjes">
                        <Users size={12} /> {canjes[b.id] || 0} {canjes[b.id] === 1 ? "cuenta lo recibió" : "cuentas lo recibieron"}
                      </span>
                    </div>
                    <div className="tz-bono-acciones">
                      {borrando === b.id ? (
                        <>
                          <button type="button" className="tz-bono-confirmar" onClick={() => eliminar(b.id)}>
                            Eliminar
                          </button>
                          <button type="button" className="tz-bono-mini" onClick={() => setBorrando(null)} aria-label="No eliminar">
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="tz-bono-mini" onClick={() => alternar(b)} aria-label={b.activo ? "Pausar bono" : "Activar bono"} title={b.activo ? "Pausar" : "Activar"}>
                            {b.activo ? <Pause size={14} /> : <Play size={14} />}
                          </button>
                          <button type="button" className="tz-bono-mini" onClick={() => setEditando(b.id)} aria-label="Editar bono" title="Editar">
                            <Pencil size={14} />
                          </button>
                          <button type="button" className="tz-bono-mini is-peligro" onClick={() => setBorrando(b.id)} aria-label="Eliminar bono" title="Eliminar">
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                )
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
