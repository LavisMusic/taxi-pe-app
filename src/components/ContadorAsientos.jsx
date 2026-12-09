import { Minus, Plus } from "lucide-react";

// Contador propio de asientos (sin el campo numérico del navegador): − n +,
// del mismo alto que los demás campos. `max`: tope de la categoría del
// vehículo (categorias.asientos_max, migración 20261230110000).
export default function ContadorAsientos({ value, onChange, min = 1, max = 50, id, ariaLabel = "Asientos" }) {
  const n = Math.min(max, Math.max(min, Number(value) || min));
  return (
    <div className="tz-contador-asientos" id={id} role="group" aria-label={ariaLabel}>
      <button type="button" onClick={() => onChange(n - 1)} disabled={n <= min} aria-label="Quitar un asiento">
        <Minus size={15} />
      </button>
      <span key={n} className="tz-contador-asientos-n">
        {n}
        <small>{n === 1 ? "asiento" : "asientos"}</small>
      </span>
      <button type="button" onClick={() => onChange(n + 1)} disabled={n >= max} aria-label="Agregar un asiento">
        <Plus size={15} />
      </button>
    </div>
  );
}
