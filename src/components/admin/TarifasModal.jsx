import { useCallback, useEffect, useMemo, useState } from "react";
import { X, Plus, Pencil, Trash2, Loader2, Calculator, Route } from "lucide-react";
import { supabase } from "../../supabaseClient";
import Dropdown from "../Dropdown";
import SelectorUbigeo from "../SelectorUbigeo";
import { NIVELES_SERVICIO } from "../../lib/taxiEnums";
import { nombreUbigeo, useUbigeo } from "../../lib/ubigeo";

/* ---- Tarifas del viaje con precio fijo (20270106100000_viaje_precio_fijo.sql)
   Precio = el mayor entre la tarifa mínima y km × precio por km, redondeado
   a S/ 0,50. Cada regla puede ser para una categoría, un nivel de servicio
   y una localidad (departamento, provincia o distrito) — o para «todas».
   A cada conductor le toca la más específica: primero la de su categoría,
   después la de su nivel y después la de la localidad más precisa. ---- */

const precioDe = (t, km) => Math.round(Math.max(Number(t.tarifa_minima), km * Number(t.precio_km)) * 2) / 2;
const soles = (n) => `S/ ${Number(n || 0).toFixed(2)}`;
const KM_EJEMPLO = [1, 3, 6];

function TarifaForm({ tarifa, categorias, onGuardar, onCancelar }) {
  const [categoria, setCategoria] = useState(tarifa?.categoria_id != null ? String(tarifa.categoria_id) : "");
  const [nivel, setNivel] = useState(tarifa?.nivel_servicio ?? "");
  const [ubigeo, setUbigeo] = useState(tarifa?.ubigeo ?? "");
  const [minima, setMinima] = useState(tarifa ? String(tarifa.tarifa_minima) : "");
  const [porKm, setPorKm] = useState(tarifa ? String(tarifa.precio_km) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const guardar = async () => {
    const m = Number(String(minima).replace(",", "."));
    const k = Number(String(porKm).replace(",", "."));
    if (!Number.isFinite(m) || m < 0.5 || m > 500) return setError("La tarifa mínima va de S/ 0.50 a S/ 500.");
    if (!Number.isFinite(k) || k < 0 || k > 100) return setError("El precio por km va de S/ 0 a S/ 100.");
    setSaving(true);
    setError("");
    const cat = categorias.find((c) => String(c.id) === categoria);
    const { error: e } = await onGuardar({
      categoria_id: cat ? cat.id : null,
      nivel_servicio: nivel || null,
      ubigeo: ubigeo || null,
      tarifa_minima: Math.round(m * 100) / 100,
      precio_km: Math.round(k * 100) / 100,
    });
    setSaving(false);
    if (e) setError(e.code === "23505" ? "Ya hay una regla para esa misma combinación: edítala." : "No se pudo guardar. Intenta de nuevo.");
  };

  const ejemplo = Number(String(minima).replace(",", ".")) >= 0 && Number(String(porKm).replace(",", ".")) >= 0
    ? { tarifa_minima: Number(String(minima).replace(",", ".")) || 0, precio_km: Number(String(porKm).replace(",", ".")) || 0 }
    : null;

  return (
    <div className="tz-tarifa-form">
      <div className="tz-tarifa-form-grid">
        <label className="tz-tarifa-campo">
          <span>Categoría</span>
          <Dropdown
            value={categoria}
            onChange={setCategoria}
            options={[{ value: "", label: "Todas" }, ...categorias.map((c) => ({ value: String(c.id), label: c.nombre }))]}
            triggerClassName="tz-text-input"
            ariaLabel="Categoría"
          />
        </label>
        <label className="tz-tarifa-campo">
          <span>Nivel de servicio</span>
          <Dropdown
            value={nivel}
            onChange={setNivel}
            options={[{ value: "", label: "Todos" }, ...NIVELES_SERVICIO.map((n) => ({ value: n.value, label: n.label }))]}
            triggerClassName="tz-text-input"
            ariaLabel="Nivel de servicio"
          />
        </label>
        <div className="tz-tarifa-campo tz-tarifa-campo-ancho">
          <span>Localidad</span>
          <SelectorUbigeo valor={ubigeo} onCambiar={setUbigeo} disponibles={null} ariaLabel="Localidad de la tarifa" />
        </div>
        <label className="tz-tarifa-campo">
          <span>Tarifa mínima (S/)</span>
          <input type="text" inputMode="decimal" className="tz-text-input" placeholder="3.00" value={minima} onChange={(e) => setMinima(e.target.value)} />
        </label>
        <label className="tz-tarifa-campo">
          <span>Precio por km (S/)</span>
          <input type="text" inputMode="decimal" className="tz-text-input" placeholder="1.50" value={porKm} onChange={(e) => setPorKm(e.target.value)} />
        </label>
      </div>
      {ejemplo && (
        <p className="tz-tarifa-ejemplo">
          <Calculator size={13} /> {KM_EJEMPLO.map((km) => `${km} km → ${soles(precioDe(ejemplo, km))}`).join(" · ")}
        </p>
      )}
      {error && <p className="tz-error" style={{ margin: 0 }}>{error}</p>}
      <div className="tz-tarifa-form-acciones">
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

export default function TarifasModal({ categorias = [], onClose }) {
  const [tarifas, setTarifas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editando, setEditando] = useState(null); // id | 'nueva' | null
  const [borrando, setBorrando] = useState(null);
  const ubi = useUbigeo();

  const cargar = useCallback(async () => {
    setError("");
    const { data, error: e } = await supabase
      .from("taxi_tarifas")
      .select("id, categoria_id, nivel_servicio, ubigeo, tarifa_minima, precio_km, actualizado");
    setLoading(false);
    if (e) {
      setError(e.code === "42P01" || /taxi_tarifas/.test(e.message || "") ? "Falta correr la migración del viaje con precio fijo (20270106100000)." : "No se pudieron cargar las tarifas.");
      return;
    }
    setTarifas(data ?? []);
  }, []);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const nombreCat = (id) => (id == null ? "Todas las categorías" : categorias.find((c) => String(c.id) === String(id))?.nombre || "Categoría");
  const nombreNivel = (v) => (v ? NIVELES_SERVICIO.find((n) => n.value === v)?.label || v : "Todos los niveles");
  const nombreLugar = (cod) => (cod ? (ubi ? nombreUbigeo(ubi, cod) : cod) || cod : "Todo el país");

  // De la más general a la más específica (como se aplican).
  const ordenadas = useMemo(
    () =>
      [...tarifas].sort(
        (a, b) =>
          (a.categoria_id != null) - (b.categoria_id != null) ||
          (a.nivel_servicio != null) - (b.nivel_servicio != null) ||
          (a.ubigeo || "").length - (b.ubigeo || "").length ||
          nombreCat(a.categoria_id).localeCompare(nombreCat(b.categoria_id))
      ),
    [tarifas, categorias] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const guardar = async (id, fila) => {
    const q = id ? supabase.from("taxi_tarifas").update({ ...fila, actualizado: new Date().toISOString() }).eq("id", id) : supabase.from("taxi_tarifas").insert(fila);
    const { error: e } = await q;
    if (!e) {
      setEditando(null);
      cargar();
    }
    return { error: e };
  };
  const eliminar = async (id) => {
    const { error: e } = await supabase.from("taxi_tarifas").delete().eq("id", id);
    setBorrando(null);
    if (e) setError("No se pudo eliminar la regla.");
    else cargar();
  };

  return (
    <div className="tz-modal-backdrop">
      <div className="tz-modal tz-tarifas-modal" onClick={(e) => e.stopPropagation()}>
        <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tz-payment-modal">
          <h2>
            <Route size={17} /> Tarifas por km
          </h2>
          <p className="tz-stock-editor-sub">
            El pasajero ve el precio antes de pedir el viaje y el conductor solo lo acepta o lo rechaza. Precio = el mayor
            entre la tarifa mínima y km × precio por km, redondeado a S/ 0,50. A cada conductor le toca la regla más
            específica: su categoría, luego su nivel de servicio y luego su localidad.
          </p>

          {editando === "nueva" ? (
            <TarifaForm categorias={categorias} onGuardar={(f) => guardar(null, f)} onCancelar={() => setEditando(null)} />
          ) : (
            <button type="button" className="tz-camera-cancel tz-scanner-upload-btn" onClick={() => setEditando("nueva")}>
              <Plus size={15} /> Nueva regla
            </button>
          )}

          {error && <p className="tz-error">{error}</p>}
          {loading ? (
            <div className="tz-loading" style={{ minHeight: 100 }}>
              <Loader2 className="tz-spin" size={22} />
            </div>
          ) : ordenadas.length === 0 ? (
            <p className="tz-method-history-empty">Todavía no hay tarifas: sin una regla, nadie puede pedir viajes.</p>
          ) : (
            <ul className="tz-tarifas-lista">
              {ordenadas.map((t) =>
                editando === t.id ? (
                  <li key={t.id} className="tz-tarifa-fila is-editando">
                    <TarifaForm tarifa={t} categorias={categorias} onGuardar={(f) => guardar(t.id, f)} onCancelar={() => setEditando(null)} />
                  </li>
                ) : (
                  <li key={t.id} className="tz-tarifa-fila">
                    <div className="tz-tarifa-quien">
                      <strong>{nombreCat(t.categoria_id)}</strong>
                      <span>
                        {nombreNivel(t.nivel_servicio)} · {nombreLugar(t.ubigeo)}
                      </span>
                    </div>
                    <div className="tz-tarifa-montos">
                      <span>
                        Mín. <b>{soles(t.tarifa_minima)}</b>
                      </span>
                      <span>
                        <b>{soles(t.precio_km)}</b>/km
                      </span>
                      <small>3 km → {soles(precioDe(t, 3))}</small>
                    </div>
                    <div className="tz-tarifa-acciones">
                      {borrando === t.id ? (
                        <>
                          <button type="button" className="tz-tarifa-confirmar" onClick={() => eliminar(t.id)}>
                            Eliminar
                          </button>
                          <button type="button" className="tz-tarifa-mini" onClick={() => setBorrando(null)} aria-label="No eliminar">
                            <X size={14} />
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="tz-tarifa-mini" onClick={() => setEditando(t.id)} aria-label="Editar regla" title="Editar">
                            <Pencil size={14} />
                          </button>
                          <button type="button" className="tz-tarifa-mini is-peligro" onClick={() => setBorrando(t.id)} aria-label="Eliminar regla" title="Eliminar">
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
