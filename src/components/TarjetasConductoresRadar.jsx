import { Car, Send } from "lucide-react";
import TarjetaConductor from "./TarjetaConductor";
import { useEstilosTarjetasMapa } from "./RutasConductor";
import { ESTADO_CONDUCTOR_ACTIVO } from "../lib/taxiEnums";
import { MAPA_NIVEL_COLOR } from "../lib/nivelServicio";
import { metros } from "../lib/googleMapas";

// Tarjetas de los conductores disponibles en el Radar del pasajero, con la
// misma estructura y mecánica que las de los repartidores en el mapa de la
// Caja: foto, nombre (abre su ficha) con su reputación («Aún sin
// reputación» si no tiene), placa y distancia, las etiquetas centradas y
// «Pedir viaje». Tocar la tarjeta lo enfoca en el mapa (las demás se
// pliegan; tocarla otra vez las trae de vuelta).
const NOMBRE_NIVEL = { economico: "Económico", ejecutivo: "Ejecutivo", premium: "Premium", vip: "VIP" };

const colorDe = (c) => {
  const col = MAPA_NIVEL_COLOR[c.nivel_servicio] || MAPA_NIVEL_COLOR.economico;
  return col === MAPA_NIVEL_COLOR.economico ? "#2be8ff" : col;
};

export default function TarjetasConductoresRadar({ conductores, posiciones, categorias = [], miPos, visto, onVer, onPedir }) {
  useEstilosTarjetasMapa();
  if (!conductores.length) {
    return (
      <div className="tz-rutas-card is-aviso" style={{ "--c": "#9fb3c8" }}>
        <p className="tz-rutas-vacio">No hay conductores disponibles cerca de ti ahora. La lista se actualiza sola.</p>
      </div>
    );
  }
  return conductores.map((c, i) => {
    const pos = posiciones[c.id];
    const km = miPos && pos ? metros(miPos, pos) / 1000 : null;
    const libres = Math.max(0, (c.asientos_totales ?? 4) - (c.asientos_ocupados ?? 0));
    const libre = c.estado === ESTADO_CONDUCTOR_ACTIVO;
    const categoria = categorias.find((cat) => cat.id === c.categoria_id)?.nombre;
    const esVisto = visto === c.id;
    const escondida = !!visto && !esVisto;
    return (
      <div key={c.id} role="listitem" className={`tz-rep-slot ${escondida ? "is-escondida" : ""}`} aria-hidden={escondida || undefined}>
        <div
          className={`tz-rutas-card tz-rep-card ${esVisto ? "is-visto" : ""}`}
          style={{ "--c": colorDe(c), animationDelay: `${i * 70}ms` }}
          onClick={() => onVer(esVisto ? null : c)}
          title={esVisto ? "Ver a los demás" : "Ver dónde está"}
        >
          <div className="tz-rep-card-cab">
            <span className="tz-dlv-rep-foto">{c.foto_url ? <img src={c.foto_url} alt="" /> : <Car size={18} />}</span>
            <span className="tz-rep-card-info">
              {/* El nombre y las estrellas abren su ficha (sin salir del radar). */}
              <span onClick={(e) => e.stopPropagation()}>
                <TarjetaConductor conductorId={c.id} nombre={c.nombre || "Conductor"} />
              </span>
              <small>
                {c.placa ? `Placa ${c.placa}` : "Sin placa"}
                {km != null ? ` · a ${km.toFixed(1).replace(".", ",")} km` : ""}
              </small>
            </span>
          </div>
          <div className="tz-radar-card-chips">
            <span className="tz-radar-card-chip">
              {NOMBRE_NIVEL[c.nivel_servicio] || "Económico"}
              {categoria ? ` · ${categoria}` : ""}
            </span>
            <span className={`tz-radar-card-chip ${libre ? "is-libre" : "is-carrera"}`}>
              {libre ? "Libre" : "En carrera"} · {libres} asiento{libres === 1 ? "" : "s"}
            </span>
          </div>
          <div className="tz-rep-card-acc" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="tz-btn-mini" onClick={() => onPedir(c)}>
              <Send size={13} /> Pedir viaje
            </button>
          </div>
        </div>
      </div>
    );
  });
}
