import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Star } from "lucide-react";
import { NIVEL_COLOR } from "../lib/nivelServicio";

// Grupo desplegable por nivel_servicio: encabezado con puntito de
// color + nombre + cantidad + flecha, contenido oculto hasta que se
// expande. Genérico a propósito (recibe `children`, no arma las
// tarjetas él mismo) — lo usan tanto el Directorio del Admin
// (tarjetas editables) como la Home pública (tarjetas de solo
// lectura), mismo look, distinto contenido.
// `estrella`: grupo "Destacados" del panel del admin (estrella amarilla en
// vez del puntito).
// `seccionRef`: nodo del grupo (barra lateral de niveles de la Home).
// `abrir`: contador; cada vez que sube, el grupo se abre (la barra lateral
// lo usa al saltar a un nivel que estaba cerrado).
export default function NivelAccordionGroup({ nivel, label, count, defaultOpen = false, estrella = false, seccionRef, abrir = 0, children }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (abrir) setOpen(true);
  }, [abrir]);

  return (
    <div className="tz-vis-category" ref={seccionRef}>
      <div className="tz-vis-header-row">
        <button type="button" className="tz-vis-category-header" onClick={() => setOpen((prev) => !prev)}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {estrella ? (
              <Star size={15} className="tz-destacados-estrella" fill="currentColor" />
            ) : (
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: NIVEL_COLOR[nivel] ?? "var(--text-dim)",
                flexShrink: 0,
              }}
            />
            )}
            {/* Bug de Traducción Automática (Chrome): sin esto, el
               traductor de Chrome confunde "VIP"/"PREMIUM" con palabras
               comunes en inglés y las reemplaza ("Personaje", "De
               primera calidad") — translate="no" + notranslate son las
               dos señales que Chrome respeta para dejar un fragmento
               puntual afuera de la traducción automática. */}
            <span translate="no" className="notranslate">
              {label}
            </span>
          </span>
          <span className="tz-vis-category-meta">
            {count} {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </button>
      </div>

      {open && <div className="tz-vis-accordion-inner">{children}</div>}
    </div>
  );
}
