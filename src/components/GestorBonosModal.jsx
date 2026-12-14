import { useCallback, useEffect, useMemo, useState } from "react";
import { X, Plus, Pencil, Trash2, Loader2, Gift, Pause, Play, Users } from "lucide-react";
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

// dd/mm/aaaa <-> aaaa-mm-dd, con las barras puestas al escribir.
const aTexto = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const conBarras = (v) => {
  const d = String(v).replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8)].filter(Boolean).join("/");
};
const aIso = (t) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
};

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
  const [desde, setDesde] = useState(aTexto(bono?.desde));
  const [hasta, setHasta] = useState(aTexto(bono?.hasta));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const planes = roles.find((r) => r.key === rol)?.planes ?? [];

  const guardar = async () => {
    const n = nombre.trim();
    const d = Number(dias);
    const m = meta.trim() ? Number(meta) : null;
    const de = desde.trim() ? aIso(desde) : null;
    const ha = hasta.trim() ? aIso(hasta) : null;
    if (!n) return setError("Ponle un nombre al bono.");
    if (!Number.isInteger(d) || d < 1 || d > 365) return setError("Los días van de 1 a 365.");
    if (m !== null && (!Number.isInteger(m) || m < 1)) return setError("La meta de gemas es un número entero (o déjala vacía).");
    if (desde.trim() && !de) return setError("La fecha «desde» va como dd/mm/aaaa.");
    if (hasta.trim() && !ha) return setError("La fecha «hasta» va como dd/mm/aaaa.");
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
        <label className="tz-bono-campo">
          <span>Campaña desde</span>
          <input type="text" inputMode="numeric" className="tz-text-input" placeholder="dd/mm/aaaa" value={desde} onChange={(e) => setDesde(conBarras(e.target.value))} />
        </label>
        <label className="tz-bono-campo">
          <span>Hasta</span>
          <input type="text" inputMode="numeric" className="tz-text-input" placeholder="Sin fin" value={hasta} onChange={(e) => setHasta(conBarras(e.target.value))} />
        </label>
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
