import { useEffect, useState } from "react";
import { Check, Loader2, LocateFixed, MapPin } from "lucide-react";
import { supabase } from "../../supabaseClient";
import MapaFijarPunto from "../MapaFijarPunto";

// Punto de recarga del recolector (20270118100000): dónde atiende. Los
// conductores lo ven en Soporte → «Puntos de recarga». Sin punto fijado se
// le pide de entrada (con su ubicación); con punto, una fila para cambiarlo.
export default function MiPuntoRecarga() {
  const [punto, setPunto] = useState(undefined); // undefined = cargando
  const [fijando, setFijando] = useState(null); // { inicial } | null
  const [buscando, setBuscando] = useState(false);
  const [referencia, setReferencia] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_mi_punto_recarga").then(({ data, error }) => {
      if (!vivo) return;
      setPunto(error ? null : data || null);
      setReferencia(data?.referencia || "");
    });
    return () => {
      vivo = false;
    };
  }, []);

  // Pide la ubicación del celular y abre el mapa para ajustar el punto.
  const abrir = () => {
    setAviso("");
    if (punto) return setFijando({ inicial: { lat: punto.lat, lng: punto.lng } });
    if (!navigator.geolocation) return setFijando({ inicial: null });
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBuscando(false);
        setFijando({ inicial: { lat: p.coords.latitude, lng: p.coords.longitude } });
      },
      () => {
        setBuscando(false);
        setAviso("No pudimos leer tu ubicación: fija el punto tocando el mapa.");
        setFijando({ inicial: null });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const guardar = async ({ lat, lng }) => {
    const { data, error } = await supabase.rpc("taxi_fijar_mi_punto_recarga", { p_lat: lat, p_lng: lng, p_referencia: referencia });
    if (error || data?.status !== "ok") return data?.status === "punto_invalido" ? "Ese punto está fuera del Perú." : "No se pudo guardar. Intenta de nuevo.";
    setPunto({ lat, lng, referencia: referencia.trim() || null });
    setFijando(null);
    return null;
  };

  if (punto === undefined) return null;

  return (
    <>
      <section className={`tz-mi-punto ${punto ? "" : "is-falta"}`}>
        <p className="tz-mi-punto-titulo">
          <MapPin size={15} /> {punto ? "Tu punto de recarga" : "Fija tu punto de recarga"}
        </p>
        <p className="tz-config-nota">
          {punto
            ? "Los conductores te encuentran en el mapa de «Puntos de recarga»."
            : "Los conductores verán en un mapa dónde atiendes para venir a recargar. Usa tu ubicación y ajústala si hace falta."}
        </p>
        <input
          className="tz-text-input"
          maxLength={120}
          placeholder="Referencia (ej. Bodega Rosita, frente al parque)"
          value={referencia}
          onChange={(e) => setReferencia(e.target.value)}
        />
        <button type="button" className="tz-scan-btn tz-payment-save tz-mi-punto-btn" onClick={abrir} disabled={buscando}>
          {buscando ? <Loader2 size={15} className="tz-spin" /> : punto ? <Check size={15} /> : <LocateFixed size={15} />}{" "}
          {punto ? "Cambiar mi punto" : "Usar mi ubicación"}
        </button>
        {aviso && <p className="tz-error">{aviso}</p>}
      </section>
      {fijando && (
        <MapaFijarPunto
          titulo="Tu punto de recarga"
          inicial={fijando.inicial}
          centro={fijando.inicial ? [fijando.inicial.lat, fijando.inicial.lng] : undefined}
          onGuardar={guardar}
          onCerrar={() => setFijando(null)}
        />
      )}
    </>
  );
}
