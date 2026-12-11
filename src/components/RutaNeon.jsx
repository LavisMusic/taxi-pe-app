import { useEffect, useId, useRef, useState } from "react";
import { Polyline, useMap } from "react-leaflet";
import L from "leaflet";

// Línea de ruta neón (paso 3 del bloque de delivery) — MISMO archivo en
// Taxi-PE (src/components/RutaNeon.jsx) y Caja (src/components/RutaNeon.jsx):
// mantener las dos copias iguales.
//
// Va DENTRO de un <MapContainer> de react-leaflet. Por ahora es una línea
// recta entre dos puntos (sin ruteo; la ruta real llega con Google):
//   - halo: el color del conductor, palpitando;
//   - núcleo: el degradado verde → celeste de GEMAS deslizándose;
//   - pulsos: puntitos de luz que viajan hacia el destino;
//   - previa (opcional): el tramo siguiente, tenue y punteado.
// `dibujoKey` (de useConexionRuta) hace que la línea se dibuje sola.
// Sin excepción por "reducir movimiento": el movimiento es el indicador
// de que el servicio está conectado (pedido explícito).
// className/interactive van como props propias: react-leaflet aplica
// pathOptions con setStyle, que no toca la clase ni lo interactivo.

const NS = "http://www.w3.org/2000/svg";
const DIBUJO_MS = 800;

// Secuencia de "conexión": al asignarse el servicio la línea se dibuja y
// los íconos se encienden uno tras otro (1 = conductor, 2 = su próximo
// punto, 3 = el tercero). `etapa` (p.ej. ya recogió) vuelve a dibujar la
// línea del nuevo tramo sin apagar las luces.
export function useConexionRuta(activo, etapa = 0) {
  const [luces, setLuces] = useState(0);
  const [dibujoKey, setDibujoKey] = useState(0);
  useEffect(() => {
    if (!activo) {
      setLuces(0);
      return undefined;
    }
    setLuces(1);
    const a = setTimeout(() => setLuces(2), DIBUJO_MS);
    const b = setTimeout(() => setLuces(3), DIBUJO_MS + 650);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [activo]);
  useEffect(() => {
    if (activo) setDibujoKey((k) => k + 1);
  }, [activo, etapa]);
  return { luces, dibujoKey };
}

// divIcon con la luz del conductor alrededor: aro que se expande al
// encenderse y un glow que respira. Llamar dentro de useMemo para que
// Leaflet no recree el ícono (y la animación) en cada tick de GPS.
export function divIconLuz({ className = "", html, iconSize, iconAnchor }, color, encendido) {
  return L.divIcon({
    className,
    html: htmlLuz(html, color, encendido),
    iconSize,
    iconAnchor,
  });
}

// El mismo HTML con su luz, para el mapa de Google (MapaGoogle.jsx).
// Un brillo gris no se ve como luz (nivel «económico» = #9ca3af): esos
// grises se encienden en el cian neón de la ruta.
function colorDeLuz(color) {
  const c = String(color || "").trim().toLowerCase();
  if (!c || ["#9ca3af", "#9aa7c7", "#94a3b8", "#a1a1aa", "#6b7280", "gray", "grey"].includes(c)) return "#2be8ff";
  return color;
}
// Todos los pines van un poco más grandes, salvo la bandera del destino y
// el pin de ubicación (ya son grandes).
// iOS ignora user-scalable=0: un pellizco que empezaba sobre el mapa (sobre
// un pin, o con el mapa ya en su zoom máximo) acababa ampliando la página
// entera. Dentro de un mapa el pellizco es solo del mapa (todos los mapas
// importan este archivo; se instala una vez).
// Los escuchas van en fase de CAPTURA: Google Maps corta la propagación de
// sus toques, así que en burbuja el documento nunca los veía (por eso el
// pellizco seguía ampliando la página, también en pantalla completa).
const SELECTOR_MAPA = ".gm-style, .leaflet-container, .tz-gm, .tz-gm-full, .tz-radar-map, .tz-radar-full";
function bloquearZoomPagina() {
  if (typeof document === "undefined" || window.__tzZoomMapa) return;
  window.__tzZoomMapa = true;
  const dentro = (t) => t && typeof t.closest === "function" && t.closest(SELECTOR_MAPA);
  const enMapa = (e) => {
    if (dentro(e.target)) return true;
    const ts = e.touches;
    if (ts) for (let i = 0; i < ts.length; i++) if (dentro(ts[i].target)) return true;
    return false;
  };
  const op = { passive: false, capture: true };
  const no = (e) => {
    if (enMapa(e)) e.preventDefault();
  };
  document.addEventListener("gesturestart", no, op);
  document.addEventListener("gesturechange", no, op);
  document.addEventListener("gestureend", no, op);
  const dosDedos = (e) => {
    if (e.touches && e.touches.length > 1 && enMapa(e)) e.preventDefault();
  };
  document.addEventListener("touchmove", dosDedos, op);
  // Mientras haya un mapa en pantalla completa, ningún pellizco amplía la página.
  document.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches && e.touches.length > 1 && document.querySelector(".tz-gm-full, .tz-radar-full")) e.preventDefault();
    },
    op
  );
}
bloquearZoomPagina();

export function htmlLuz(html, color, encendido) {
  ponerEstilosRuta();
  const grande = !/🚩|📍/.test(String(html || ""));
  return `<div class="tz-luz${encendido ? " is-on" : ""}${grande ? " is-grande" : ""}" style="--tz-luz:${colorDeLuz(color)}">${html}</div>`;
}

// Spec de ícono (className/html/iconSize/iconAnchor) → marcador de MapaGoogle.
export function marcadorGoogle(key, punto, spec, color, encendido, z = 1) {
  return {
    key,
    lat: punto.lat,
    lng: punto.lng,
    html: htmlLuz(spec.html, color, encendido),
    className: spec.className,
    tam: spec.iconSize,
    ancla: spec.iconAnchor,
    z,
  };
}

function aPar(p) {
  return [p.lat, p.lng];
}

export default function RutaNeon({ desde, hasta, previa = null, color = "#00e0ff", dibujoKey = 0 }) {
  const map = useMap();
  const gradId = `tz-ruta-grad-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const haloRef = useRef(null);
  const nucleoRef = useRef(null);
  const pulsosRef = useRef(null);
  const previaRef = useRef(null);
  const hay = !!(desde && hasta);
  const hayPrevia = !!(previa && previa[0] && previa[1]);
  useEstilosRuta();

  // Degradado animado: un <linearGradient> en coordenadas del mapa que va
  // del inicio a la mitad de la línea (reflect = verde→celeste→verde) y
  // se traslada un período completo en loop. Se recalcula al hacer zoom
  // (los puntos de capa cambian) y cuando se mueven los extremos.
  useEffect(() => {
    if (!hay) return undefined;
    const path = nucleoRef.current?.getElement?.();
    const svg = path?.ownerSVGElement;
    if (!svg) return undefined;
    let defs = svg.querySelector("defs");
    if (!defs) {
      defs = document.createElementNS(NS, "defs");
      svg.insertBefore(defs, svg.firstChild);
    }
    let g = defs.querySelector(`#${gradId}`);
    if (!g) {
      g = document.createElementNS(NS, "linearGradient");
      g.setAttribute("id", gradId);
      g.setAttribute("gradientUnits", "userSpaceOnUse");
      g.setAttribute("spreadMethod", "reflect");
      [
        ["0", "#39ffb0"],
        ["1", "#2be8ff"],
      ].forEach(([offset, c]) => {
        const s = document.createElementNS(NS, "stop");
        s.setAttribute("offset", offset);
        s.setAttribute("stop-color", c);
        g.appendChild(s);
      });
      const anim = document.createElementNS(NS, "animateTransform");
      anim.setAttribute("attributeName", "gradientTransform");
      anim.setAttribute("type", "translate");
      anim.setAttribute("from", "0 0");
      anim.setAttribute("dur", "2.4s");
      anim.setAttribute("repeatCount", "indefinite");
      g.appendChild(anim);
      defs.appendChild(g);
    }
    const anim = g.querySelector("animateTransform");
    const actualizar = () => {
      const p1 = map.latLngToLayerPoint(aPar(desde));
      const p2 = map.latLngToLayerPoint(aPar(hasta));
      let dx = (p2.x - p1.x) / 2;
      let dy = (p2.y - p1.y) / 2;
      if (Math.abs(dx) + Math.abs(dy) < 1) dx = 20;
      g.setAttribute("x1", p1.x);
      g.setAttribute("y1", p1.y);
      g.setAttribute("x2", p1.x + dx);
      g.setAttribute("y2", p1.y + dy);
      // Hacia el destino: el brillo "viaja" en el mismo sentido que el conductor.
      anim.setAttribute("to", `${2 * dx} ${2 * dy}`);
    };
    actualizar();
    map.on("zoomend viewreset", actualizar);
    return () => {
      map.off("zoomend viewreset", actualizar);
    };
  }, [map, hay, gradId, desde?.lat, desde?.lng, hasta?.lat, hasta?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al desmontar se va también su degradado.
  useEffect(
    () => () => {
      document.getElementById(gradId)?.remove();
    },
    [gradId]
  );

  // La línea se dibuja sola (stroke-dashoffset del largo real del trazo);
  // pulsos y previa aparecen recién cuando terminó.
  useEffect(() => {
    if (!hay) return undefined;
    const trazos = [haloRef.current, nucleoRef.current].map((c) => c?.getElement?.()).filter(Boolean);
    const extras = [pulsosRef.current, previaRef.current].map((c) => c?.getElement?.()).filter(Boolean);
    const limpiar = () => {
      trazos.forEach((p) => {
        p.style.transition = "";
        p.style.strokeDasharray = "";
        p.style.strokeDashoffset = "";
      });
      extras.forEach((e) => e.classList.remove("tz-ruta-espera"));
    };
    extras.forEach((e) => e.classList.add("tz-ruta-espera"));
    trazos.forEach((p) => {
      const largo = p.getTotalLength ? p.getTotalLength() : 0;
      if (!largo) return;
      p.style.transition = "none";
      p.style.strokeDasharray = `${largo} ${largo}`;
      p.style.strokeDashoffset = `${largo}`;
      p.getBoundingClientRect();
      p.style.transition = `stroke-dashoffset ${DIBUJO_MS}ms cubic-bezier(.3,.7,.3,1)`;
      p.style.strokeDashoffset = "0";
    });
    const t = setTimeout(limpiar, DIBUJO_MS + 60);
    return () => {
      clearTimeout(t);
      limpiar();
    };
  }, [dibujoKey, hay]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!hay) return null;
  const linea = [aPar(desde), aPar(hasta)];
  return (
    <>
      {hayPrevia && (
        <Polyline
          ref={previaRef}
          positions={[aPar(previa[0]), aPar(previa[1])]}
            className="tz-ruta-previa"
          interactive={false}
          pathOptions={{ color: "#2be8ff", weight: 3.5, opacity: 0.6, dashArray: "2 9" }}
        />
      )}
      <Polyline
        ref={haloRef}
        positions={linea}
        className="tz-ruta-halo"
        interactive={false}
        pathOptions={{ color, weight: 14, opacity: 0.4 }}
      />
      <Polyline
        ref={nucleoRef}
        positions={linea}
        className="tz-ruta-nucleo"
        interactive={false}
        pathOptions={{ color: `url(#${gradId})`, weight: 5.5, opacity: 1 }}
      />
      <Polyline
        ref={pulsosRef}
        positions={linea}
        className="tz-ruta-pulsos"
        interactive={false}
        pathOptions={{ color: "#ffffff", weight: 7, opacity: 1, dashArray: "1 26" }}
      />
    </>
  );
}

let estilosPuestos = false;
export function useEstilosRuta() {
  useEffect(ponerEstilosRuta, []);
}
// También desde htmlLuz: los mapas de Leaflet sin ruta (radar, vista
// previa, ubicación) necesitan los estilos de la luz igual.
function ponerEstilosRuta() {
  {
    if (estilosPuestos || typeof document === "undefined") return;
    estilosPuestos = true;
    const s = document.createElement("style");
    s.setAttribute("data-tz", "ruta-neon");
    s.textContent = `
      .tz-ruta-halo { animation: tz-ruta-halo 1.6s ease-in-out infinite; }
      @keyframes tz-ruta-halo {
        0%, 100% { stroke-width: 9px; stroke-opacity: 0.2; }
        50% { stroke-width: 22px; stroke-opacity: 0.6; }
      }
      .tz-ruta-nucleo { animation: tz-ruta-nucleo 1.6s ease-in-out infinite; }
      @keyframes tz-ruta-nucleo {
        0%, 100% { filter: drop-shadow(0 0 3px rgba(43, 232, 255, 0.8)); }
        50% { filter: drop-shadow(0 0 9px rgba(57, 255, 176, 1)); }
      }
      .tz-ruta-pulsos { animation: tz-ruta-pulsos 0.9s linear infinite; filter: drop-shadow(0 0 5px #ffffff) drop-shadow(0 0 9px rgba(43, 232, 255, 0.9)); }
      @keyframes tz-ruta-pulsos { to { stroke-dashoffset: -27; } }
      .tz-ruta-previa { animation: tz-ruta-previa 2.4s linear infinite; }
      @keyframes tz-ruta-previa { to { stroke-dashoffset: -22; } }
      .tz-ruta-pulsos, .tz-ruta-previa { transition: opacity 0.5s ease; }
      .tz-ruta-espera { opacity: 0 !important; }

      /* Íconos de la ruta SIN círculo (2026-12-09): solo el ícono (vehículo,
         logo de la tienda, bandera, cliente) con su luz detrás. La luz tiene
         un centro más denso, así el inicio y el fin del trazo quedan debajo
         del ícono sin verse el corte. Sin drop-shadow en el ícono: en iPhone
         dibujaba un cuadro alrededor dentro del mapa chico. */
      .tz-luz { position: relative; isolation: isolate; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }
      .tz-luz.is-grande { transform: scale(1.3); }
      .tz-luz::before, .tz-luz::after { content: ""; position: absolute; border-radius: 50%; pointer-events: none; opacity: 0; }
      .tz-luz::before { inset: -11px; z-index: -1; opacity: .8;
        background: radial-gradient(circle closest-side, color-mix(in srgb, var(--tz-luz) 62%, #05030c) 0%, color-mix(in srgb, var(--tz-luz) 62%, #05030c) 34%,
          color-mix(in srgb, var(--tz-luz) 38%, transparent) 58%, transparent 100%); }
      .tz-luz::after { inset: -2px; border: 2px solid var(--tz-luz); box-shadow: 0 0 10px var(--tz-luz); }
      .tz-luz.is-on::before { animation: tz-luz-respira 2.2s ease-in-out infinite; }
      .tz-luz.is-on::after { animation: tz-luz-aro 0.9s cubic-bezier(.2,.8,.3,1) 1; }
      @keyframes tz-luz-aro {
        0% { transform: scale(0.6); opacity: 1; }
        100% { transform: scale(2.8); opacity: 0; }
      }
      @keyframes tz-luz-respira {
        0%, 100% { transform: scale(0.92); opacity: 0.8; }
        50% { transform: scale(1.18); opacity: 1; }
      }
      .tz-luz .tz-radar-marker, .tz-luz .tz-radar-marker-mini-img, .tz-luz .tz-dlv-destino, .tz-luz .tz-dlv-veh,
      .tz-luz .tz-dlv-veh-img, .tz-luz .tz-mt-cara {
        background: none !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; overflow: visible !important; }
      .tz-luz .tz-radar-marker, .tz-luz .tz-dlv-destino, .tz-luz .tz-dlv-veh {
        width: auto; height: auto; font-size: 25px !important; line-height: 1; animation: none; }
      .tz-luz .tz-radar-marker-mini-img, .tz-luz .tz-dlv-veh-img {
        flex-shrink: 0; width: 30px !important; height: 30px !important; object-fit: contain !important; }
      .tz-luz .tz-mt { width: calc(var(--tam) + 5px); height: calc(var(--tam) + 5px); }
      /* Bandera de meta animada (lib/banderaMeta.js): 3 px más chica que la 🏁 de 25 px (pedido: -7 y luego +4). */
      .tz-luz .tz-meta-bandera-svg { width: 28px; height: 28px; filter: drop-shadow(0 0 3px rgba(178,107,255,.95)); }
      .tz-luz .tz-mt-cara img { object-fit: contain; border-radius: 7px; }
      /* Fotos del vehículo con fondo propio (p. ej. negro): sin el círculo
         se veía un cuadrado; se funden suave en la luz, sin bordes duros. */
      .tz-luz .tz-radar-marker-vehiculo, .tz-luz .tz-radar-marker-vehiculo-img {
        background: none !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; }
      .tz-luz .tz-radar-marker-vehiculo, .tz-luz .tz-dlv-veh { font-size: 22px !important; }
      .tz-luz .tz-radar-marker-vehiculo-img { width: 30px !important; height: 30px !important; object-fit: contain !important; }
      /* Íconos de vehículo: la imagen tal cual la subió el admin (PNG con
         transparencia), con la luz detrás. */
      .tz-luz .tz-mt-emoji { font-size: calc(var(--tam) * .78); }
      .tz-luz .tz-mp-pin { filter: none; font-size: 30px; line-height: 1; }
    `;
    document.head.appendChild(s);
  }
}
