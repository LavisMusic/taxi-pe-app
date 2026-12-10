import { useEffect, useState } from "react";
import { MapPinned, X, Check, Loader2, Star, Rocket } from "lucide-react";
import { supabase } from "../../supabaseClient";
import SelectorUbigeo from "../SelectorUbigeo";
import { useUbigeosConCuentas } from "../../hooks/useUbigeosConCuentas";
import { useLocalidades, localidadDeUbigeo } from "../../hooks/useLocalidades";
import { etiquetaUbigeo, nombreUbigeo, useUbigeo } from "../../lib/ubigeo";

// «Zonas de trabajo» (Configuración del conductor, migración
// 20270102100000). Su membresía dice cuántos distritos puede guardar y si
// puede salir en varios a la vez; si no, sale solo en la zona activa.
// Solo se ofrecen distritos con cuentas (o localidades del admin).
// `onMejorar(max)`: abre «Mejorar membresía» (ConductorPage) con una que
// dé más zonas.
export default function SeccionZonasTrabajo({ onMejorar = null }) {
  const ind = useUbigeo();
  const { localidades } = useLocalidades();
  const ubigeosConCuentas = useUbigeosConCuentas();
  const [plan, setPlan] = useState(null); // { max, permiteVarias }
  const [zonas, setZonas] = useState([]);
  const [activa, setActiva] = useState(null);
  const [varias, setVarias] = useState(false);
  const [guardado, setGuardado] = useState(null); // lo que hay en la base
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null); // { tipo: "ok" | "error", texto }

  const aplicar = (d) => {
    const lista = Array.isArray(d?.zonas) && d.zonas.length ? d.zonas : d?.activa ? [d.activa] : [];
    setZonas(lista);
    setActiva(d?.activa || lista[0] || null);
    setVarias(!!d?.varias);
    setPlan({ max: d?.max ?? 2, permiteVarias: !!d?.permite_varias });
    setGuardado(JSON.stringify({ lista, activa: d?.activa || lista[0] || null, varias: !!d?.varias }));
  };

  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_mis_zonas").then(({ data, error }) => {
      if (!vivo) return;
      if (error) setAviso({ tipo: "error", texto: "No se pudieron leer tus zonas." });
      else aplicar(data);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (!plan) {
    return (
      <section className="tz-config-seccion">
        <h3>
          <MapPinned size={15} /> Zonas de trabajo
        </h3>
        {aviso ? <p className="tz-error">{aviso.texto}</p> : <Loader2 size={16} className="tz-spin" />}
      </section>
    );
  }

  const cambiado = guardado !== JSON.stringify({ lista: zonas, activa, varias });
  const lleno = zonas.length >= plan.max;

  const agregar = (cod) => {
    if (!cod || zonas.includes(cod) || lleno) return;
    setZonas((z) => [...z, cod]);
    if (!activa) setActiva(cod);
    setAviso(null);
  };
  const quitar = (cod) => {
    const resto = zonas.filter((z) => z !== cod);
    setZonas(resto);
    if (activa === cod) setActiva(resto[0] || null);
    setAviso(null);
  };

  const guardar = async () => {
    if (!zonas.length || !activa) {
      setAviso({ tipo: "error", texto: "Agrega al menos una zona." });
      return;
    }
    setGuardando(true);
    setAviso(null);
    const { data, error } = await supabase.rpc("taxi_fijar_mis_zonas", {
      p_zonas: zonas,
      p_activa: activa,
      p_varias: varias && plan.permiteVarias,
      p_localidad: localidadDeUbigeo(localidades, activa, nombreUbigeo(ind, activa)),
    });
    setGuardando(false);
    if (error) {
      setAviso({ tipo: "error", texto: error.message || "No se pudieron guardar tus zonas." });
      return;
    }
    aplicar(data);
    setAviso({ tipo: "ok", texto: "Zonas guardadas." });
  };

  const unaALaVez = !(varias && plan.permiteVarias);

  return (
    <section className="tz-config-seccion tz-zonas">
      <h3>
        <MapPinned size={15} /> Zonas de trabajo
      </h3>
      <p className="tz-config-nota">
        Tu membresía permite {plan.max} {plan.max === 1 ? "zona" : "zonas"}
        {plan.permiteVarias ? " y aparecer en varias a la vez." : "; apareces en una a la vez."}
        {unaALaVez && zonas.length > 1 ? " Toca ★ para elegir dónde apareces." : ""}
      </p>

      <ul className="tz-zonas-lista">
        {zonas.map((cod, i) => {
          const esActiva = cod === activa;
          const visible = !unaALaVez || esActiva;
          return (
            <li key={cod} className={`tz-zona ${visible ? "is-visible" : ""}`} style={{ "--i": i }}>
              <button
                type="button"
                className={`tz-zona-estrella ${esActiva ? "is-activa" : ""}`}
                onClick={() => setActiva(cod)}
                aria-pressed={esActiva}
                aria-label={esActiva ? "Zona activa" : "Usar como zona activa"}
                title={esActiva ? "Zona activa" : "Usar como zona activa"}
              >
                <Star size={14} />
              </button>
              <span className="tz-zona-nombre">
                {etiquetaUbigeo(ind, cod, { corta: true }) || cod}
                <small>{visible ? "Apareces aquí" : "Guardada"}</small>
              </span>
              <button type="button" className="tz-zona-quitar" onClick={() => quitar(cod)} aria-label="Quitar zona" title="Quitar zona">
                <X size={14} />
              </button>
            </li>
          );
        })}
      </ul>

      {lleno ? (
        <div className="tz-zonas-tope">
          <p className="tz-config-nota">Llegaste al tope de tu membresía.</p>
          {onMejorar && (
            <button type="button" className="tz-zonas-mejorar" onClick={() => onMejorar(plan.max)}>
              <Rocket size={14} /> Mejorar
            </button>
          )}
        </div>
      ) : (
        <SelectorUbigeo
          valor=""
          onCambiar={agregar}
          exigirDistrito
          disponibles={(ubigeosConCuentas ?? []).filter((u) => !zonas.includes(u))}
          client={supabase}
          placeholder="+ Agregar zona"
          ariaLabel="Agregar zona de trabajo"
        />
      )}

      <div className={`tz-zonas-switch ${plan.permiteVarias ? "" : "is-bloqueado"}`}>
        <span>
          Aparecer en varias zonas a la vez
          {!plan.permiteVarias && <small>Disponible con una membresía mayor.</small>}
        </span>
        <label className="tz-toggle">
          <input
            type="checkbox"
            checked={varias && plan.permiteVarias}
            disabled={!plan.permiteVarias}
            onChange={(e) => setVarias(e.target.checked)}
            aria-label="Aparecer en varias zonas a la vez"
          />
          <span className="tz-toggle-slider" />
        </label>
      </div>

      {aviso && <p className={aviso.tipo === "ok" ? "tz-zonas-ok" : "tz-error"}>{aviso.texto}</p>}

      {cambiado && (
        <button type="button" className="tz-scan-btn tz-payment-save tz-zonas-guardar" onClick={guardar} disabled={guardando}>
          {guardando ? <Loader2 size={14} className="tz-spin" /> : <Check size={14} />} Guardar zonas
        </button>
      )}
    </section>
  );
}
