import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Fullscreen, Maximize2, Minus, Plus, X } from "lucide-react";
import { GOOGLE_MAP_ID } from "../lib/googleMapas";
import { esIOS } from "../lib/push";
import { useEstilosRuta } from "./RutaNeon";

// Mapa de Google con la MISMA línea neón y los MISMOS íconos que los mapas
// de Leaflet (RutaNeon.jsx) — MISMO archivo en Taxi-PE y Caja
// (src/components/MapaGoogle.jsx): mantener las dos copias iguales.
//
// Se monta solo con Google ya cargado (useGoogleMapas() === 'ok').
//   - marcadores: [{ key, lat, lng, html, className, tam: [w, h], ancla: [x, y] }]
//     (el mismo `html` que divIconLuz/htmlLuz: la luz se enciende igual).
//   - ruta: [{lat, lng}] por las calles (o null); previa: el tramo siguiente,
//     tenue y punteado; alternativas: [[{lat, lng}]] en gris (botón «Rutas»).
//   - encuadre: 'siempre' (cada cambio), 'primera' (solo la primera vez) o
//     'nuevos' (cuando aparece un punto nuevo); `recentrarTick` lo repite.
// Todo va en UNA capa (OverlayView) con un SVG: así la línea y los íconos
// usan las mismas clases y animaciones de siempre.
//   - ampliable: botón de pantalla completa (arriba a la derecha; con
//     `ampliarCorrido` deja lugar al botón de encuadre del mapa chico).
//   - capas(full): lo que va encima del mapa (llegada, «Rutas»…), en la
//     pantalla completa también.
//   - abrirTick: al cambiar, abre la pantalla completa (p. ej. «Rutas»);
//     onCerrarFull() al cerrarla.
//   - ampliarIcono / ampliarTitulo / onAmpliar: otro ícono y acción para el
//     botón de ampliar (p. ej. «buscar repartidor» en la Caja).
//   - enfocar: { lat, lng, n } — al cambiar `n`, el mapa va a ese punto.
//   - marcadores con onClick: se pueden tocar (los demás dejan pasar el gesto).

const NS = "http://www.w3.org/2000/svg";
const DIBUJO_MS = 800;

function crearCapa(google) {
  class CapaNeon extends google.maps.OverlayView {
    constructor(gradId) {
      super();
      this.gradId = gradId;
      this.datos = { marcadores: [], ruta: null, previa: null, alternativas: [], color: "#00e0ff" };
      this.div = document.createElement("div");
      this.div.className = "tz-gm-capa";
      this.svg = document.createElementNS(NS, "svg");
      this.svg.setAttribute("class", "tz-gm-svg");
      const defs = document.createElementNS(NS, "defs");
      const g = document.createElementNS(NS, "linearGradient");
      g.setAttribute("id", gradId);
      g.setAttribute("gradientUnits", "userSpaceOnUse");
      g.setAttribute("spreadMethod", "reflect");
      [
        ["0", "#39ffb0"],
        ["1", "#2be8ff"],
      ].forEach(([o, c]) => {
        const s = document.createElementNS(NS, "stop");
        s.setAttribute("offset", o);
        s.setAttribute("stop-color", c);
        g.appendChild(s);
      });
      this.anim = document.createElementNS(NS, "animateTransform");
      this.anim.setAttribute("attributeName", "gradientTransform");
      this.anim.setAttribute("type", "translate");
      this.anim.setAttribute("from", "0 0");
      this.anim.setAttribute("dur", "2.4s");
      this.anim.setAttribute("repeatCount", "indefinite");
      g.appendChild(this.anim);
      defs.appendChild(g);
      this.grad = g;
      this.svg.appendChild(defs);
      this.gAlt = document.createElementNS(NS, "g");
      this.svg.appendChild(this.gAlt);
      const linea = (clase, attrs) => {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("class", clase);
        p.setAttribute("fill", "none");
        p.setAttribute("stroke-linecap", "round");
        p.setAttribute("stroke-linejoin", "round");
        Object.entries(attrs).forEach(([k, v]) => p.setAttribute(k, v));
        this.svg.appendChild(p);
        return p;
      };
      this.pPrevia = linea("tz-ruta-previa", { stroke: "#2be8ff", "stroke-width": 3.5, "stroke-opacity": 0.6, "stroke-dasharray": "2 9" });
      this.pHalo = linea("tz-ruta-halo", { "stroke-width": 14, "stroke-opacity": 0.4 });
      this.pNucleo = linea("tz-ruta-nucleo", { stroke: `url(#${gradId})`, "stroke-width": 5.5 });
      this.pPulsos = linea("tz-ruta-pulsos", { stroke: "#ffffff", "stroke-width": 7, "stroke-dasharray": "1 26" });
      this.div.appendChild(this.svg);
      this.marcas = new Map();
    }

    onAdd() {
      // En la capa que recibe toques: los íconos con onClick se pueden tocar.
      this.getPanes().overlayMouseTarget.appendChild(this.div);
    }

    onRemove() {
      this.div.remove();
    }

    actualizar(datos) {
      this.datos = datos;
      this.draw();
    }

    draw() {
      const proj = this.getProjection();
      if (!proj) return;
      const px = (p) => {
        const v = proj.fromLatLngToDivPixel(new google.maps.LatLng(p.lat, p.lng));
        return { x: v.x, y: v.y };
      };
      const { marcadores, ruta, previa, alternativas, color } = this.datos;

      // Línea(s): un SVG que cubre solo lo necesario.
      const rP = ruta && ruta.length >= 2 ? ruta.map(px) : null;
      const pP = previa && previa.length >= 2 ? previa.map(px) : null;
      const aP = (alternativas || []).filter((a) => a && a.length >= 2).map((a) => a.map(px));
      const todos = [...(rP || []), ...(pP || []), ...aP.flat()];
      if (todos.length) {
        const pad = 30;
        const minX = Math.min(...todos.map((p) => p.x)) - pad;
        const minY = Math.min(...todos.map((p) => p.y)) - pad;
        const maxX = Math.max(...todos.map((p) => p.x)) + pad;
        const maxY = Math.max(...todos.map((p) => p.y)) + pad;
        Object.assign(this.svg.style, {
          display: "block",
          left: `${minX}px`,
          top: `${minY}px`,
          width: `${maxX - minX}px`,
          height: `${maxY - minY}px`,
        });
        const d = (lista) =>
          lista.map((p, i) => `${i ? "L" : "M"}${(p.x - minX).toFixed(1)} ${(p.y - minY).toFixed(1)}`).join("");
        if (rP) {
          const dd = d(rP);
          [this.pHalo, this.pNucleo, this.pPulsos].forEach((p) => p.setAttribute("d", dd));
          this.pHalo.setAttribute("stroke", color);
          // Degradado del inicio a la mitad de la línea, viajando hacia el destino.
          const a = rP[0];
          const b = rP[rP.length - 1];
          let dx = (b.x - a.x) / 2;
          let dy = (b.y - a.y) / 2;
          if (Math.abs(dx) + Math.abs(dy) < 1) dx = 20;
          this.grad.setAttribute("x1", a.x - minX);
          this.grad.setAttribute("y1", a.y - minY);
          this.grad.setAttribute("x2", a.x - minX + dx);
          this.grad.setAttribute("y2", a.y - minY + dy);
          this.anim.setAttribute("to", `${2 * dx} ${2 * dy}`);
        }
        [this.pHalo, this.pNucleo, this.pPulsos].forEach((p) => (p.style.display = rP ? "" : "none"));
        this.pPrevia.style.display = pP ? "" : "none";
        if (pP) this.pPrevia.setAttribute("d", d(pP));
        while (this.gAlt.childNodes.length > aP.length) this.gAlt.lastChild.remove();
        aP.forEach((lista, i) => {
          let p = this.gAlt.childNodes[i];
          if (!p) {
            p = document.createElementNS(NS, "path");
            p.setAttribute("class", "tz-gm-alt");
            p.setAttribute("fill", "none");
            p.setAttribute("stroke-linecap", "round");
            p.setAttribute("stroke-linejoin", "round");
            this.gAlt.appendChild(p);
          }
          p.setAttribute("d", d(lista));
        });
      } else {
        this.svg.style.display = "none";
      }

      // Íconos: solo se reescribe el HTML si cambió (no reinicia su animación).
      const vistos = new Set();
      (marcadores || []).forEach((m) => {
        vistos.add(m.key);
        let el = this.marcas.get(m.key);
        if (!el) {
          el = document.createElement("div");
          el.style.position = "absolute";
          this.div.appendChild(el);
          this.marcas.set(m.key, el);
        }
        if (el.dataset.html !== m.html) {
          el.innerHTML = m.html;
          el.dataset.html = m.html;
        }
        el.className = `tz-gm-marca ${m.className || ""}${m.onClick ? " is-tocable" : ""}`;
        el.onclick = m.onClick
          ? (ev) => {
              ev.stopPropagation();
              m.onClick();
            }
          : null;
        if (m.onClick && !el.dataset.sinGestos) {
          el.dataset.sinGestos = "1";
          google.maps.OverlayView.preventMapHitsAndGesturesFrom(el);
        }
        const [w, h] = m.tam || [26, 26];
        const [ax, ay] = m.ancla || [w / 2, h / 2];
        const p = px(m);
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        el.style.left = `${p.x - ax}px`;
        el.style.top = `${p.y - ay}px`;
        el.style.zIndex = String(m.z || 1);
      });
      for (const [k, el] of this.marcas) {
        if (!vistos.has(k)) {
          el.remove();
          this.marcas.delete(k);
        }
      }
    }

    // La línea se dibuja sola; pulsos y previa aparecen cuando terminó.
    dibujar() {
      const trazos = [this.pHalo, this.pNucleo];
      const extras = [this.pPulsos, this.pPrevia];
      extras.forEach((e) => e.classList.add("tz-ruta-espera"));
      trazos.forEach((p) => {
        const l = p.getTotalLength ? p.getTotalLength() : 0;
        if (!l) return;
        p.style.transition = "none";
        p.style.strokeDasharray = `${l} ${l}`;
        p.style.strokeDashoffset = `${l}`;
        p.getBoundingClientRect();
        p.style.transition = `stroke-dashoffset ${DIBUJO_MS}ms cubic-bezier(.3,.7,.3,1)`;
        p.style.strokeDashoffset = "0";
      });
      clearTimeout(this.tDibujo);
      this.tDibujo = setTimeout(() => {
        trazos.forEach((p) => {
          p.style.transition = "";
          p.style.strokeDasharray = "";
          p.style.strokeDashoffset = "";
        });
        extras.forEach((e) => e.classList.remove("tz-ruta-espera"));
      }, DIBUJO_MS + 60);
    }
  }
  return CapaNeon;
}

function encuadrar(google, mapa, puntos) {
  const v = puntos.filter(Boolean);
  if (v.length >= 2) {
    const b = new google.maps.LatLngBounds();
    v.forEach((p) => b.extend(p));
    mapa.fitBounds(b, 40);
    google.maps.event.addListenerOnce(mapa, "idle", () => {
      if (mapa.getZoom() > 16) mapa.setZoom(16);
    });
  } else if (v.length === 1) {
    mapa.panTo(v[0]);
    mapa.setZoom(15);
  }
}

// Mapas reutilizados. Google no libera nunca un mapa (cada uno guarda su
// contexto WebGL): abrir y cerrar pedidos, entregas o el radar creaba uno
// nuevo cada vez y en el iPhone se acababa la memoria de gráficos — la
// pantalla quedaba negra salvo el mapa, o Safari recargaba la pestaña
// («ocurrió un problema»). Ahora el mapa que se deja de usar queda
// guardado (con su <div>) y el próximo que se abre lo toma.
const DEPOSITO_MAX = 4;
// En iPhone/iPad el mapa se dibuja por imágenes (raster), sin WebGL: cada
// mapa vectorial reserva su propia memoria de gráficos y, sumados al robot
// y a la cámara, Safari se quedaba sin ella. Se ve igual (mismo estilo
// oscuro, marcadores y rutas); solo el zoom con dos dedos va por saltos en
// vez de continuo. Para probarlo en la compu: localStorage
// "tz-mapa-raster" = "1".
const MAPA_RASTER = (() => {
  try {
    return esIOS() || window.localStorage.getItem("tz-mapa-raster") === "1";
  } catch {
    return esIOS();
  }
})();
const deposito = [];
function tomarMapa(google, opciones) {
  const libre = deposito.pop();
  if (libre) {
    libre.mapa.setOptions(opciones);
    return libre;
  }
  const div = document.createElement("div");
  div.className = "tz-gm-lienzo";
  return { div, mapa: new google.maps.Map(div, opciones) };
}
function devolverMapa(google, e) {
  // Los oyentes de quien lo usó (clics, centro) no pasan al próximo.
  google.maps.event.clearInstanceListeners(e.mapa);
  e.div.remove();
  // Raster (iPhone): NO se reutiliza — Google falla al volver a montar un
  // mapa raster ya usado («Script error», se caía la página: el checkout al
  // volver a Delivery, el chat tras el radar). Raster no usa memoria de
  // gráficos, así que no hace falta guardarlo.
  if (MAPA_RASTER) return;
  if (deposito.length < DEPOSITO_MAX) deposito.push(e);
}

function MapaBase({
  className = "",
  centro,
  zoom = 15,
  marcadores = [],
  ruta = null,
  previa = null,
  alternativas = null,
  color = "#00e0ff",
  dibujoKey = 0,
  encuadre = [],
  modoEncuadre = "siempre",
  recentrarTick = 0,
  gestos = "greedy",
  enfocar = null,
  onMapa = null,
}) {
  const caja = useRef(null);
  const mapa = useRef(null);
  const capa = useRef(null);
  const gradId = `tz-gm-grad-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const vistos = useRef(0);
  useEstilosRuta();
  useEstilosMapa();

  // El mapa (una vez).
  useEffect(() => {
    const google = window.google;
    if (!google?.maps?.Map || !caja.current) return undefined;
    const usado = tomarMapa(google, {
      center: centro,
      zoom,
      mapId: GOOGLE_MAP_ID,
      ...(MAPA_RASTER ? { renderingType: google.maps.RenderingType?.RASTER ?? "RASTER" } : {}),
      colorScheme: google.maps.ColorScheme?.DARK ?? "DARK",
      disableDefaultUI: true,
      clickableIcons: false,
      gestureHandling: gestos,
      backgroundColor: "#10141c",
      keyboardShortcuts: false,
    });
    caja.current.appendChild(usado.div);
    const m = usado.mapa;
    const Capa = crearCapa(google);
    const c = new Capa(gradId);
    c.setMap(m);
    mapa.current = m;
    vistos.current = 0; // mapa nuevo: se vuelve a encuadrar
    capa.current = c;
    onMapa?.(m);
    return () => {
      onMapa?.(null);
      c.setMap(null);
      clearTimeout(c.tDibujo);
      mapa.current = null;
      capa.current = null;
      devolverMapa(google, usado);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Datos de la capa en cada cambio.
  useEffect(() => {
    capa.current?.actualizar({ marcadores, ruta, previa, alternativas, color });
  });

  useEffect(() => {
    if (!dibujoKey || !capa.current) return undefined;
    // Un cuadro después: la línea ya tiene su trazo.
    const t = setTimeout(() => capa.current?.dibujar(), 30);
    return () => clearTimeout(t);
  }, [dibujoKey, !!ruta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Encuadre.
  const clave = JSON.stringify(encuadre.filter(Boolean).map((p) => [p.lat.toFixed(5), p.lng.toFixed(5)]));
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    const n = encuadre.filter(Boolean).length;
    if (!n) return;
    if (modoEncuadre === "primera" && vistos.current) return;
    if (modoEncuadre === "nuevos" && n <= vistos.current) return;
    encuadrar(window.google, m, encuadre);
    vistos.current = n;
  }, [clave, modoEncuadre]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (recentrarTick && mapa.current) encuadrar(window.google, mapa.current, encuadre);
  }, [recentrarTick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ir a un punto (tocar una tarjeta: el mapa va al repartidor).
  useEffect(() => {
    const m = mapa.current;
    if (!m || !enfocar || typeof enfocar.lat !== "number") return;
    m.panTo({ lat: enfocar.lat, lng: enfocar.lng });
    if ((m.getZoom() || 0) < 16) m.setZoom(16);
  }, [enfocar?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={caja} className={`tz-gm ${className}`} />;
}

const CIERRE_MS = 280;

export default function MapaGoogle({
  ampliable = true,
  ampliarCorrido = false,
  capas = null,
  abrirTick = 0,
  onCerrarFull = null,
  ampliarIcono: IconoAmpliar = Fullscreen,
  ampliarTitulo = "Pantalla completa",
  onAmpliar = null,
  ...props
}) {
  const [full, setFull] = useState(false); // false | 'abierto' | 'cerrando'
  const [tick, setTick] = useState(0);
  // Barra de zoom (pantalla completa): + / − sin pellizcar.
  const mapaFull = useRef(null);
  const zoomar = (d) => {
    const m = mapaFull.current;
    if (!m) return;
    m.setZoom(Math.max(3, Math.min(21, Math.round(m.getZoom() || 15) + d)));
  };
  useEstilosMapa();

  // Abrir desde afuera (p. ej. «Rutas» en el mapa chico).
  useEffect(() => {
    if (abrirTick) setFull("abierto");
  }, [abrirTick]);

  // Mientras está ampliado, la página de atrás no se desplaza.
  useEffect(() => {
    if (!full) return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, [!!full]); // eslint-disable-line react-hooks/exhaustive-deps

  const cerrar = () => {
    setFull("cerrando");
    onCerrarFull?.();
    setTimeout(() => setFull(false), CIERRE_MS);
  };

  return (
    <>
      <MapaBase {...props} />
      {ampliable && (
        <button
          type="button"
          className={`tz-gm-ampliar ${ampliarCorrido ? "is-corrido" : ""}`}
          onClick={() => {
            onAmpliar?.();
            setFull("abierto");
          }}
          aria-label={ampliarTitulo}
          title={ampliarTitulo}
        >
          <IconoAmpliar size={15} />
        </button>
      )}
      {full &&
        createPortal(
          <div className={`tz-gm-full ${full === "cerrando" ? "is-cerrando" : ""}`} role="dialog" aria-label="Mapa">
            <MapaBase
              {...props}
              className="tz-gm-full-mapa"
              gestos="greedy"
              onMapa={(m) => {
                mapaFull.current = m;
              }}
              modoEncuadre="primera"
              recentrarTick={tick}
              dibujoKey={(props.dibujoKey || 0) + 1}
            />
            {capas?.(true)}
            <div className="tz-gm-full-botones">
              <button type="button" className="tz-gm-full-btn" onClick={() => setTick((n) => n + 1)} aria-label="Volver a vista amplia" title="Volver a vista amplia">
                <Maximize2 size={17} />
              </button>
              <button type="button" className="tz-gm-full-btn is-cerrar" onClick={cerrar} aria-label="Cerrar el mapa" title="Cerrar">
                <X size={19} />
              </button>
            </div>
            <div className="tz-gm-full-zoom">
              <button type="button" className="tz-gm-full-zoom-btn" onClick={() => zoomar(1)} aria-label="Acercar" title="Acercar">
                <Plus size={18} />
              </button>
              <span className="tz-gm-full-zoom-sep" />
              <button type="button" className="tz-gm-full-zoom-btn" onClick={() => zoomar(-1)} aria-label="Alejar" title="Alejar">
                <Minus size={18} />
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

let estilosPuestos = false;
function useEstilosMapa() {
  useEffect(() => {
    if (estilosPuestos) return;
    estilosPuestos = true;
    const s = document.createElement("style");
    s.setAttribute("data-tz", "mapa-google");
    s.textContent = `
      .tz-gm { background: #10141c; }
      .tz-gm > .tz-gm-lienzo { width: 100%; height: 100%; }
      .tz-gm-capa { position: absolute; left: 0; top: 0; pointer-events: none; }
      .tz-gm-svg { position: absolute; overflow: visible; pointer-events: none; }
      .tz-gm-marca { pointer-events: none; display: flex; align-items: center; justify-content: center; }
      .tz-gm-marca.is-tocable { pointer-events: auto; cursor: pointer; }
      .tz-gm-marca.is-tocable > * { will-change: transform; transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
      .tz-gm-marca.is-tocable:hover > * { transform: scale(1.15); }
      .tz-gm-marca.is-tocable:hover > .tz-luz.is-grande { transform: scale(1.5); }
      .tz-gm-marca.is-tocable:active > * { transform: scale(.9); }
      .tz-gm-marca.is-tocable:active > .tz-luz.is-grande { transform: scale(1.17); }
      .tz-gm-ampliar { position: absolute; z-index: 501; top: 8px; right: 8px; display: flex; align-items: center; justify-content: center;
        width: 30px; height: 30px; border-radius: 999px; cursor: pointer; color: #00e0ff;
        background: rgba(0, 0, 0, 0.6); border: 1px solid rgba(255, 255, 255, 0.15);
        transition: transform .35s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
      .tz-gm-ampliar.is-corrido { right: 44px; }
      .tz-gm-ampliar:hover { box-shadow: 0 0 12px rgba(0, 224, 255, 0.45); }
      .tz-gm-ampliar:active { transform: scale(.88); }
      .tz-gm-full { position: fixed; inset: 0; z-index: 100000; background: #05080f;
        animation: tz-gm-full-in .45s cubic-bezier(.34,1.3,.64,1) both; transform-origin: center; }
      .tz-gm-full.is-cerrando { animation: tz-gm-full-out ${CIERRE_MS}ms ease-in both; }
      @keyframes tz-gm-full-in { from { opacity: 0; transform: scale(.9); border-radius: 24px; } to { opacity: 1; transform: none; border-radius: 0; } }
      @keyframes tz-gm-full-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: scale(.92); } }
      .tz-gm-full-mapa { position: absolute; inset: 0; }
      .tz-gm-full .tz-rutas-btn { top: calc(14px + env(safe-area-inset-top, 0px)); left: 12px; padding: 8px 14px; font-size: 13px; }
      .tz-gm-full .tz-gm-eta { left: 12px; bottom: calc(34px + env(safe-area-inset-bottom, 0px)); font-size: 13px; padding: 7px 13px; }
      .tz-gm-full-botones { position: absolute; z-index: 7; top: calc(14px + env(safe-area-inset-top, 0px)); right: 12px; display: flex; gap: 8px; }
      /* Navegación por voz (NavegacionVoz.jsx): cartel arriba con el aura del micrófono mientras habla. */
      .tz-nav-voz { position: absolute; z-index: 6; top: calc(62px + env(safe-area-inset-top, 0px)); left: 12px; right: 12px; margin: 0 auto; max-width: 460px;
        display: flex; align-items: center; gap: 10px; padding: 8px 14px 8px 8px; border-radius: 18px; color: #eaf6ff;
        background: rgba(6,14,24,0.88); border: 1px solid rgba(43,232,255,0.35); box-shadow: 0 8px 24px rgba(0,0,0,0.4);
        animation: tz-gm-eta-in .55s cubic-bezier(.34,1.56,.64,1) both; transition: opacity .35s, transform .45s cubic-bezier(.34,1.56,.64,1), border-color .4s, box-shadow .4s; }
      .tz-nav-voz.is-oculta { opacity: 0; transform: translateY(-14px) scale(.92); pointer-events: none; }
      .tz-nav-voz.is-hablando { border-color: #2be8ff; box-shadow: 0 8px 24px rgba(0,0,0,0.4), 0 0 18px rgba(43,232,255,0.45); }
      .tz-nav-voz-btn { position: relative; flex: none; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
        color: #2be8ff; background: rgba(43,232,255,0.12); border: 1px solid rgba(43,232,255,0.45); transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
      .tz-nav-voz-btn:active { transform: scale(.88); }
      .tz-nav-voz.is-mudo .tz-nav-voz-btn { color: #9fb3c8; border-color: rgba(159,179,200,0.4); background: rgba(159,179,200,0.08); }
      .tz-nav-voz-btn svg { position: relative; z-index: 1; }
      .tz-nav-voz-aura { position: absolute; inset: -4px; border-radius: 50%; opacity: 0; pointer-events: none;
        background: radial-gradient(circle, rgba(43,232,255,0.55) 0%, rgba(155,92,255,0.35) 45%, transparent 70%); transition: opacity .3s; }
      .tz-nav-voz.is-hablando .tz-nav-voz-aura { opacity: 1; animation: tz-nav-voz-aura 1.1s ease-in-out infinite; }
      @keyframes tz-nav-voz-aura { 0%,100% { transform: scale(1); } 50% { transform: scale(1.35); } }
      .tz-nav-voz-texto { flex: 1; min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.25;
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        animation: tz-copiar-abre .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-gm-full-btn { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 999px; cursor: pointer;
        color: #00e0ff; background: rgba(5, 8, 16, 0.8); border: 1px solid rgba(0, 224, 255, 0.4); box-shadow: 0 0 14px rgba(0, 224, 255, 0.25);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        animation: tz-gm-eta-in .5s cubic-bezier(.34,1.56,.64,1) .1s both;
        transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
      .tz-gm-full-btn.is-cerrar { color: #fff; border-color: rgba(255, 255, 255, 0.3); }
      .tz-gm-full-btn:active { transform: scale(.88); }
      /* Barra de zoom vertical, justo debajo de la X. */
      .tz-gm-full-zoom { position: absolute; z-index: 7; top: calc(64px + env(safe-area-inset-top, 0px)); right: 12px; width: 40px;
        display: flex; flex-direction: column; align-items: center; border-radius: 999px; overflow: hidden;
        background: rgba(5, 8, 16, 0.8); border: 1px solid rgba(0, 224, 255, 0.4); box-shadow: 0 0 14px rgba(0, 224, 255, 0.25);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        animation: tz-gm-eta-in .5s cubic-bezier(.34,1.56,.64,1) .18s both; }
      .tz-gm-full-zoom-btn { display: flex; align-items: center; justify-content: center; width: 40px; height: 42px; padding: 0; cursor: pointer;
        color: #00e0ff; background: none; border: 0; -webkit-tap-highlight-color: transparent;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), background .2s ease; }
      .tz-gm-full-zoom-btn:active { transform: scale(.82); background: rgba(0, 224, 255, 0.14); }
      .tz-gm-full-zoom-sep { width: 22px; height: 1px; background: rgba(0, 224, 255, 0.3); }
      .tz-gm-alt { stroke: #9aa7c7; stroke-width: 5px; stroke-opacity: 0.55; stroke-dasharray: 1 0; }
      /* Sin el logo ni los créditos tapando los botones del mapa chico. */
      .tz-gm .gm-style-cc { opacity: 0.55; transform: scale(0.85); transform-origin: right bottom; }

      /* Llegada estimada sobre el mapa (Taxi y Caja), por encima del logo de Google (debe verse). */
      .tz-gm-eta { position: absolute; z-index: 500; left: 8px; bottom: 32px; display: inline-flex; align-items: center; gap: 6px;
        padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 800; color: #eafcff;
        background: rgba(5, 8, 16, 0.78); border: 1px solid rgba(43, 232, 255, 0.45); box-shadow: 0 0 14px rgba(43, 232, 255, 0.28);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); pointer-events: none;
        animation: tz-gm-eta-in 0.55s cubic-bezier(.34, 1.56, .64, 1) both; }
      .tz-gm-eta b { color: #39ffb0; }
      .tz-gm-trazando { color: #9fe9ff; font-weight: 700; }
      .tz-gm-eta small { font-weight: 700; color: #9fb3c8; }
      @keyframes tz-gm-eta-in { from { opacity: 0; transform: translateY(10px) scale(0.85); } to { opacity: 1; transform: none; } }
    `;
    document.head.appendChild(s);
  }, []);
}
