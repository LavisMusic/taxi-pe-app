import { useState } from "react";
import { MapPin, X, Plus, Pencil, Trash2, Check, Loader2, Crosshair } from "lucide-react";
import { COORD_DEFAULT } from "../../hooks/useLocalidades";
import MapaFijarPunto from "../MapaFijarPunto";
import ListaArrastrable from "./ListaArrastrable";

// Formulario de alta/edición — mismo componente para los dos casos
// (`localidad` null = alta nueva): el nombre y el punto, que se fija en un
// mapa en pantalla completa (MapaFijarPunto.jsx: tocar el mapa, arrastrar
// la bandera o pegar "lat, lng"). Las coordenadas nunca se escriben en el
// formulario, así toda localidad guardada tiene un punto real.
function LocalidadForm({ localidad, onGuardar, onCancelar }) {
  const [nombre, setNombre] = useState(localidad?.nombre ?? "");
  const [coords, setCoords] = useState(localidad ? { lat: localidad.lat, lon: localidad.lon } : null);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const guardar = async () => {
    if (!nombre.trim()) {
      setError("Escribe un nombre para la localidad.");
      return;
    }
    if (!coords) {
      setError("Fija el punto en el mapa antes de guardar.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: saveError } = await onGuardar({ nombre: nombre.trim(), lat: coords.lat, lon: coords.lon });
    setSaving(false);
    if (saveError) {
      setError(saveError.message?.includes("duplicate") ? "Ya existe una localidad con ese nombre." : "No se pudo guardar.");
    }
  };

  return (
    <div className="tz-vis-inline-edit-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
      <input
        type="text"
        className="tz-text-input"
        placeholder="Nombre de la localidad (ej. San Ramón)"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        autoFocus
      />

      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="tz-camera-cancel tz-scanner-upload-btn" onClick={() => setMapaAbierto(true)}>
          <Crosshair size={13} /> {coords ? "Cambiar en el mapa" : "Fijar en el mapa"}
        </button>
        <span className="tz-field-hint" style={{ fontStyle: "normal" }}>
          {coords ? `🚩 ${Number(coords.lat).toFixed(5)}, ${Number(coords.lon).toFixed(5)}` : "Sin punto todavía"}
        </span>
      </div>

      {mapaAbierto && (
        <MapaFijarPunto
          titulo={nombre.trim() ? `Ubicación de ${nombre.trim()}` : "Ubicación de la localidad"}
          inicial={coords ? { lat: coords.lat, lng: coords.lon } : null}
          centro={COORD_DEFAULT}
          onGuardar={(p) => {
            setCoords({ lat: p.lat, lon: p.lng });
            setError("");
            return null;
          }}
          onCerrar={() => setMapaAbierto(false)}
        />
      )}

      {error && <p className="tz-error">{error}</p>}

      <div className="tz-vis-form-actions">
        <button type="button" className="tz-scan-btn tz-payment-save" onClick={guardar} disabled={saving} aria-label="Guardar localidad">
          {saving ? <Loader2 size={14} className="tz-spin" /> : <Check size={14} />} Guardar
        </button>
        <button type="button" className="tz-camera-cancel" onClick={onCancelar} disabled={saving} aria-label="Cancelar">
          <X size={14} /> Cancelar
        </button>
      </div>
    </div>
  );
}

function LocalidadRow({ localidad, onActualizar, onEliminar }) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <LocalidadForm
        localidad={localidad}
        onGuardar={async (patch) => {
          const { error } = await onActualizar(localidad.id, patch);
          if (!error) setEditing(false);
          return { error };
        }}
        onCancelar={() => setEditing(false)}
      />
    );
  }

  // Antes esto era la propia <div className="tz-stock-row"> (el
  // ".tz-stock-row" real de Styles.jsx ya trae "display:flex;
  // justify-content:space-between" para separar info/acciones). Ahora
  // ESE wrapper lo pone ListaArrastrable.jsx (con el handle de arrastre
  // como primer hijo) — acá adentro solo queda el contenido, replicando
  // a mano ese mismo flex localmente para no perder el acomodo
  // izquierda/derecha.
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%" }}>
      <div className="tz-stock-row-info">
        <span className="tz-stock-row-name">{localidad.nombre}</span>
        <span className="tz-history-row-amount tz-chat-thread-preview">
          {localidad.lat.toFixed(5)}, {localidad.lon.toFixed(5)}
        </span>
      </div>
      <div className="tz-vis-row-actions">
        <button type="button" className="tz-vis-edit-btn" onClick={() => setEditing(true)} aria-label="Editar localidad" title="Editar">
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="tz-vis-delete-btn"
          onClick={() => {
            if (window.confirm(`¿Eliminar la localidad "${localidad.nombre}"?`)) onEliminar(localidad.id);
          }}
          aria-label="Eliminar localidad"
          title="Eliminar"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

// Panel Admin: CRUD de `localidades` (tabla en Supabase, ver
// useLocalidades.js) — el dropdown de localidad de
// RegistroConductorForm.jsx y el filtro de HomePage.jsx leen esta misma
// lista en vivo.
export default function AdminLocalidadesModal({
  localidades,
  loading,
  crearLocalidad,
  actualizarLocalidad,
  eliminarLocalidad,
  reordenarLocalidades,
  onClose,
}) {
  const [creando, setCreando] = useState(false);

  return (
    <div className="tz-modal-backdrop">
      <div className="tz-modal" onClick={(e) => e.stopPropagation()}>
        <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tz-payment-modal">
          <h2>
            <MapPin size={17} /> Localidades
          </h2>
          <p className="tz-stock-editor-sub">
            Zonas de cobertura de la app: cada una abre su distrito en el registro de conductores y en el filtro del
            pasajero. Escribe el nombre y fija el punto en el mapa. Arrastra del ícono ⠿ para cambiar el orden.
          </p>

          <div className="tz-vis-accordion">
            <div className="tz-vis-create-categoria">
              {creando ? (
                <LocalidadForm
                  onGuardar={async (patch) => {
                    const { error } = await crearLocalidad(patch);
                    if (!error) setCreando(false);
                    return { error };
                  }}
                  onCancelar={() => setCreando(false)}
                />
              ) : (
                <button type="button" className="tz-camera-cancel tz-scanner-upload-btn" onClick={() => setCreando(true)}>
                  <Plus size={15} /> Nueva Localidad
                </button>
              )}
            </div>

            {loading ? (
              <div className="tz-loading" style={{ minHeight: 100 }}>
                <Loader2 className="tz-spin" size={22} />
              </div>
            ) : (
              <ListaArrastrable
                items={localidades ?? []}
                onReordenar={reordenarLocalidades}
                wrapperTag="div"
                wrapperClassName="tz-stock-list"
                itemTag="div"
                itemClassName="tz-stock-row"
                vacio={<p className="tz-method-history-empty">No hay localidades creadas todavía.</p>}
                renderItem={(loc) => (
                  <LocalidadRow localidad={loc} onActualizar={actualizarLocalidad} onEliminar={eliminarLocalidad} />
                )}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
