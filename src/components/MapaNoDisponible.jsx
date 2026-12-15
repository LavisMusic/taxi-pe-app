import { MapPinOff } from "lucide-react";
import { motivoSinGoogle } from "../lib/googleMapas";

// Los mapas de los viajes son solo Google: si no carga, se dice por qué en
// vez de dejar el recuadro vacío.
export default function MapaNoDisponible({ className = "" }) {
  const motivo = motivoSinGoogle();
  const texto =
    motivo === "rechazada"
      ? `Google Maps no acepta esta dirección (${window.location.host}).`
      : motivo === "sin_clave"
        ? "Falta configurar la clave de Google Maps."
        : "El mapa no está disponible ahora.";
  return (
    <div className={`tz-mapa-no-disponible ${className}`}>
      <MapPinOff size={16} />
      <span>{texto}</span>
    </div>
  );
}
