import { useEffect, useRef, useState } from "react";

// Buscador «¿A dónde vas?» del radar con Google Places (API nueva), solo
// cuando el radar está en Google Maps (sus resultados deben verse sobre un
// mapa de Google). Prioriza el lugar del mapa (locationBias), solo Perú.
// Para gastar poco: desde 3 letras, espera 350 ms a que deje de escribir y
// agrupa la búsqueda y la elección en una sesión (sessionToken).
export function useBuscadorGoogle(texto, centro, activo) {
  const [sugerencias, setSugerencias] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const token = useRef(null);
  const lib = useRef(null);
  const centroRef = useRef(centro);
  centroRef.current = centro;

  useEffect(() => {
    const q = String(texto || "").trim();
    if (!activo || q.length < 3) {
      setSugerencias([]);
      setBuscando(false);
      return undefined;
    }
    let vivo = true;
    setBuscando(true);
    const t = setTimeout(async () => {
      try {
        if (!lib.current) lib.current = await window.google.maps.importLibrary("places");
        const { AutocompleteSuggestion, AutocompleteSessionToken } = lib.current;
        if (!token.current) token.current = new AutocompleteSessionToken();
        const c = centroRef.current;
        const pedido = { input: q, sessionToken: token.current, includedRegionCodes: ["pe"], language: "es", region: "pe" };
        if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          pedido.locationBias = { center: { lat: c[0], lng: c[1] }, radius: 20000 };
          // Con origen, Google da la distancia de cada lugar: lo más cerca
          // del mapa va primero (prioriza el distrito sin esconder otros).
          pedido.origin = { lat: c[0], lng: c[1] };
        }
        const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(pedido);
        if (!vivo) return;
        setSugerencias(
          (suggestions || [])
            .map((s) => s.placePrediction)
            .filter(Boolean)
            .map((p, i) => ({ p, i, d: Number.isFinite(p.distanceMeters) ? p.distanceMeters : Infinity }))
            .sort((a, b) => a.d - b.d || a.i - b.i)
            .map(({ p }) => p)
            .slice(0, 6)
            .map((p) => ({
              id: p.placeId,
              principal: p.mainText?.text || p.text?.text || "",
              secundario: p.secondaryText?.text || "",
              prediccion: p,
            }))
        );
      } catch (err) {
        console.error("Buscador de Google:", err);
        if (vivo) setSugerencias([]);
      } finally {
        if (vivo) setBuscando(false);
      }
    }, 350);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [texto, activo]);

  // Elegir una sugerencia: trae solo la ubicación y el nombre (y cierra la
  // sesión). Devuelve { lat, lon, nombre } o null.
  const elegir = async (s) => {
    const place = s.prediccion.toPlace();
    await place.fetchFields({ fields: ["location", "displayName"] });
    token.current = null;
    const loc = place.location;
    if (!loc) return null;
    // «Jirón Tarma, San Ramón» → «San Ramón»: el nombre termina en el distrito.
    const partes = s.secundario ? s.secundario.split(",").map((t) => t.trim()).filter(Boolean) : [];
    const zona = partes.length ? partes[partes.length - 1] : "";
    const nombre = [s.principal || place.displayName || "", zona].filter(Boolean).join(", ");
    return { lat: loc.lat(), lon: loc.lng(), nombre };
  };

  return { sugerencias, buscando, elegir };
}
