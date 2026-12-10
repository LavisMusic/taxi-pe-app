import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, Crosshair, Loader2, MapPin, Search, X } from "lucide-react";
import { etiquetaUbigeo, lugarDe, normalizarNombre, ubigeoDePunto, useUbigeo } from "../lib/ubigeo";

// Departamento › Provincia › Distrito (ubigeos del INEI) — MISMO archivo en
// Taxi-PE y Caja (src/components/SelectorUbigeo.jsx).
//
//   valor / onCambiar(cod): "" (todo el Perú), "12", "1203" o "120305".
//   disponibles: códigos de distrito con cuentas (filtro de búsqueda: solo
//     se ven esos lugares). null = la lista oficial completa (registro).
//   exigirDistrito: hay que llegar hasta el distrito (formularios).
//   client: con él aparece «Usar mi ubicación» (GPS → distrito).
// El botón se ve como los desplegables de la app (.tz-dropdown-trigger);
// al tocarlo se abre un panel con los tres pasos y un buscador.

const ESTILO_ID = "tz-ubi-estilos";
const ESTILO = `
.tz-ubi-trigger .tz-dropdown-valor { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tz-ubi-fondo {
  position: fixed; inset: 0; z-index: 2147482000; display: flex; align-items: center; justify-content: center;
  padding: max(12px, env(safe-area-inset-top, 0px)) 12px max(12px, env(safe-area-inset-bottom, 0px));
  background: rgba(4, 3, 12, 0.62); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
  animation: tz-ubi-fondo-in .25s ease both;
}
.tz-ubi-fondo.is-cerrando { animation: tz-ubi-fondo-out .22s ease both; }
@keyframes tz-ubi-fondo-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes tz-ubi-fondo-out { to { opacity: 0; } }
.tz-ubi-fondo, .tz-ubi-fondo * { box-sizing: border-box; }
.tz-ubi-panel {
  width: min(440px, 100%); max-height: min(640px, 82vh); display: flex; flex-direction: column; gap: 10px;
  padding: 14px; border-radius: 20px; box-sizing: border-box; color: #eaf6ff;
  background: linear-gradient(160deg, rgba(43,232,255,0.07), rgba(255,47,158,0.05)), rgba(13,10,28,0.97);
  border: 1px solid rgba(43,232,255,0.35);
  box-shadow: 0 0 0 1px rgba(43,232,255,0.08), 0 0 34px rgba(43,232,255,0.22), 0 20px 50px rgba(0,0,0,0.55);
  animation: tz-ubi-panel-in .5s cubic-bezier(.34,1.56,.64,1) both;
  font-family: 'Rajdhani', system-ui, sans-serif; font-weight: 600;
}
.tz-ubi-fondo.is-cerrando .tz-ubi-panel { animation: tz-ubi-panel-out .22s ease both; }
@keyframes tz-ubi-panel-in { from { opacity: 0; transform: translateY(28px) scale(.94); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes tz-ubi-panel-out { to { opacity: 0; transform: translateY(18px) scale(.96); filter: blur(3px); } }
@media (max-width: 600px) {
  .tz-ubi-fondo { align-items: flex-end; padding-left: 0; padding-right: 0; padding-bottom: 0; }
  .tz-ubi-panel { width: 100%; max-height: 84vh; border-radius: 22px 22px 0 0; padding-bottom: max(16px, env(safe-area-inset-bottom, 0px)); }
}
.tz-ubi-cabeza { display: flex; align-items: center; gap: 8px; }
.tz-ubi-migas { flex: 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 2px; font-size: 13px; font-weight: 700; }
.tz-ubi-miga { border: 0; background: none; color: #8fe9ff; font: inherit; padding: 3px 6px; border-radius: 8px; cursor: pointer; }
.tz-ubi-miga:hover { background: rgba(43,232,255,0.12); }
.tz-ubi-miga.is-ultima { color: #fff; cursor: default; background: none; text-shadow: 0 0 10px rgba(43,232,255,0.6); }
.tz-ubi-miga-sep { color: rgba(234,246,255,0.35); }
.tz-ubi-x { flex-shrink: 0; width: 34px; height: 34px; border-radius: 999px; border: 1px solid rgba(43,232,255,0.35); background: rgba(43,232,255,0.08); color: #8fe9ff; display: flex; align-items: center; justify-content: center; cursor: pointer; }
.tz-ubi-buscar { display: flex; align-items: center; gap: 8px; padding: 0 12px; border-radius: 12px; border: 1px solid rgba(43,232,255,0.28); background: rgba(255,255,255,0.04); color: #8fe9ff; }
.tz-ubi-buscar:focus-within { border-color: #2be8ff; box-shadow: 0 0 14px rgba(43,232,255,0.3); }
.tz-ubi-buscar input { flex: 1; min-width: 0; border: 0; outline: none; background: none; color: #fff; font: inherit; font-size: 16px; padding: 10px 0; }
.tz-ubi-buscar input::placeholder { color: rgba(234,246,255,0.45); }
.tz-ubi-gps { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 12px; border-radius: 12px; cursor: pointer; font: inherit; font-weight: 700; font-size: 13.5px;
  color: #04131a; background: linear-gradient(90deg, #2be8ff, #8fd8ff); border: 0; box-shadow: 0 0 18px rgba(43,232,255,0.35); transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
.tz-ubi-gps:active { transform: scale(.96); }
.tz-ubi-gps:disabled { opacity: .7; cursor: default; }
.tz-ubi-aviso { margin: 0; font-size: 12.5px; color: #ffd27a; text-align: center; animation: tz-ubi-item-in .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-ubi-lista { list-style: none; margin: 0; padding: 2px; overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 5px; }
.tz-ubi-lista.is-adelante { animation: tz-ubi-adelante .42s cubic-bezier(.34,1.3,.64,1) both; }
.tz-ubi-lista.is-atras { animation: tz-ubi-atras .42s cubic-bezier(.34,1.3,.64,1) both; }
@keyframes tz-ubi-adelante { from { opacity: 0; transform: translateX(26px); } to { opacity: 1; transform: none; } }
@keyframes tz-ubi-atras { from { opacity: 0; transform: translateX(-26px); } to { opacity: 1; transform: none; } }
.tz-ubi-item { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 11px 12px; border-radius: 12px; cursor: pointer; font: inherit; font-size: 14.5px;
  color: #eaf6ff; background: rgba(255,255,255,0.035); border: 1px solid rgba(43,232,255,0.14);
  transition: background .2s, border-color .2s, transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s;
  animation: tz-ubi-item-in .4s cubic-bezier(.34,1.56,.64,1) both; animation-delay: calc(var(--i, 0) * 16ms); }
.tz-ubi-item:hover { background: rgba(43,232,255,0.1); border-color: rgba(43,232,255,0.4); }
.tz-ubi-item:active { transform: scale(.97); }
.tz-ubi-item.is-todo { color: #8fe9ff; font-weight: 700; border-style: dashed; }
.tz-ubi-item.is-actual { border-color: #2be8ff; background: rgba(43,232,255,0.14); box-shadow: 0 0 16px rgba(43,232,255,0.28); }
.tz-ubi-item-nombre { flex: 1; min-width: 0; }
.tz-ubi-item-sub { display: block; font-size: 11.5px; color: rgba(234,246,255,0.55); margin-top: 1px; }
.tz-ubi-item svg { flex-shrink: 0; color: #8fe9ff; }
.tz-ubi-vacio { padding: 18px 8px; text-align: center; font-size: 13px; color: rgba(234,246,255,0.55); }
@keyframes tz-ubi-item-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
`;

function useEstilos() {
  useEffect(() => {
    if (document.getElementById(ESTILO_ID)) return;
    const s = document.createElement("style");
    s.id = ESTILO_ID;
    s.textContent = ESTILO;
    document.head.appendChild(s);
  }, []);
}

const CIERRE_MS = 220;

export default function SelectorUbigeo({
  valor = "",
  onCambiar,
  disponibles = null,
  exigirDistrito = false,
  client = null,
  etiquetaTodo = "Todo el Perú",
  placeholder = "Elige tu distrito",
  ariaLabel = "Ubicación",
  className = "",
  disabled = false,
}) {
  useEstilos();
  const ind = useUbigeo();
  const [abierto, setAbierto] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [ruta, setRuta] = useState("");
  const [sentido, setSentido] = useState("adelante");
  const [busqueda, setBusqueda] = useState("");
  const [localizando, setLocalizando] = useState(false);
  const [aviso, setAviso] = useState("");
  const lista = useRef(null);

  // Lugares que se pueden elegir (con cuentas, o todos).
  const hay = useMemo(() => {
    if (!disponibles) return null;
    const s = new Set();
    for (const c of disponibles) {
      const k = String(c || "");
      if (k.length !== 6) continue;
      s.add(k);
      s.add(k.slice(0, 4));
      s.add(k.slice(0, 2));
    }
    return s;
  }, [disponibles]);
  const visible = (cod) => !hay || hay.has(cod);

  const abrir = () => {
    if (disabled) return;
    const v = String(valor || "");
    setRuta(v.length >= 4 ? v.slice(0, 4) : v.length === 2 ? v : "");
    setSentido("adelante");
    setBusqueda("");
    setAviso("");
    setCerrando(false);
    setAbierto(true);
  };
  const cerrar = () => {
    setCerrando(true);
    setTimeout(() => {
      setAbierto(false);
      setCerrando(false);
    }, CIERRE_MS);
  };
  const elegir = (cod) => {
    onCambiar?.(cod);
    cerrar();
  };
  const ir = (cod) => {
    setSentido(cod.length > ruta.length ? "adelante" : "atras");
    setRuta(cod);
    setBusqueda("");
    if (lista.current) lista.current.scrollTop = 0;
  };

  // Mientras está abierto: la página no se desplaza y Escape cierra.
  useEffect(() => {
    if (!abierto) return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const tecla = (e) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", tecla);
    };
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const usarGps = () => {
    if (!navigator.geolocation || !client) return;
    setLocalizando(true);
    setAviso("");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const cod = await ubigeoDePunto(client, p.coords.latitude, p.coords.longitude);
        setLocalizando(false);
        if (!cod) {
          setAviso("No pudimos ubicarte. Elige tu lugar de la lista.");
          return;
        }
        if (!hay || hay.has(cod)) return elegir(cod);
        const nombre = ind?.porCod.get(cod)?.nombre || "tu distrito";
        if (!exigirDistrito && hay.has(cod.slice(0, 4))) {
          setAviso(`Todavía no hay cuentas en ${nombre}; te mostramos su provincia.`);
          setTimeout(() => elegir(cod.slice(0, 4)), 1200);
        } else if (!exigirDistrito && hay.has(cod.slice(0, 2))) {
          setAviso(`Todavía no hay cuentas en ${nombre}; te mostramos su departamento.`);
          setTimeout(() => elegir(cod.slice(0, 2)), 1200);
        } else {
          setAviso(`Todavía no hay cuentas en ${nombre}.`);
        }
      },
      () => {
        setLocalizando(false);
        setAviso("No pudimos usar tu ubicación. Elige tu lugar de la lista.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  // Lo que se ve en la lista según el paso (o la búsqueda).
  const q = normalizarNombre(busqueda);
  const items = useMemo(() => {
    if (!ind) return [];
    if (q.length >= 2) {
      return ind.distritos
        .filter((d) => visible(d.cod) && d.clave.includes(q))
        .sort((a, b) => (a.clave.startsWith(q) ? 0 : 1) - (b.clave.startsWith(q) ? 0 : 1) || a.nombre.localeCompare(b.nombre))
        .slice(0, 60)
        .map((d) => ({ cod: d.cod, nombre: d.nombre, sub: `${d.prov.nombre}, ${d.dep.nombre}`, elegir: true }));
    }
    const nodo = ruta ? ind.porCod.get(ruta) : null;
    const hijos = !nodo ? ind.deps : nodo.nivel === "dep" ? nodo.provs : nodo.dists;
    const out = [];
    if (!exigirDistrito) {
      out.push({ cod: ruta, nombre: nodo ? `Todo ${nodo.nombre}` : etiquetaTodo, todo: true, elegir: true });
    }
    for (const h of hijos) {
      if (!visible(h.cod)) continue;
      out.push({ cod: h.cod, nombre: h.nombre, elegir: h.nivel === "dist" });
    }
    return out;
  }, [ind, q, ruta, hay, exigirDistrito, etiquetaTodo]); // eslint-disable-line react-hooks/exhaustive-deps

  const { dep: depRuta, prov: provRuta } = lugarDe(ind, ruta);
  const migas = [{ cod: "", nombre: "Perú" }, depRuta && { cod: depRuta.cod, nombre: depRuta.nombre }, provRuta && { cod: provRuta.cod, nombre: provRuta.nombre }].filter(Boolean);
  const v = String(valor || "");
  const texto = v ? etiquetaUbigeo(ind, v, { corta: true }) : exigirDistrito ? placeholder : etiquetaTodo;
  const completo = v ? etiquetaUbigeo(ind, v) : texto;

  return (
    <div className={`tz-dropdown ${className}`}>
      <button
        type="button"
        className="tz-dropdown-trigger tz-ubi-trigger"
        onClick={abrir}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        title={completo}
      >
        <span className={v || !exigirDistrito ? "tz-dropdown-valor" : "tz-dropdown-placeholder"}>{ind || !v ? texto : "…"}</span>
        <ChevronDown size={16} className={`tz-dropdown-chevron ${abierto ? "tz-dropdown-chevron-open" : ""}`} />
      </button>
      {abierto &&
        createPortal(
          <div className={`tz-ubi-fondo ${cerrando ? "is-cerrando" : ""}`} onClick={cerrar}>
            <div className="tz-ubi-panel" role="dialog" aria-label={ariaLabel} onClick={(e) => e.stopPropagation()}>
              <div className="tz-ubi-cabeza">
                <nav className="tz-ubi-migas">
                  {migas.map((m, i) => (
                    <span key={m.cod || "pe"} style={{ display: "contents" }}>
                      {i > 0 && <span className="tz-ubi-miga-sep">›</span>}
                      <button
                        type="button"
                        className={`tz-ubi-miga ${i === migas.length - 1 && !q ? "is-ultima" : ""}`}
                        onClick={() => ir(m.cod)}
                      >
                        {m.nombre}
                      </button>
                    </span>
                  ))}
                </nav>
                <button type="button" className="tz-ubi-x" onClick={cerrar} aria-label="Cerrar">
                  <X size={17} />
                </button>
              </div>
              <label className="tz-ubi-buscar">
                <Search size={16} />
                <input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar distrito…"
                  aria-label="Buscar distrito"
                  autoComplete="off"
                />
                {busqueda && (
                  <button type="button" className="tz-ubi-miga" onClick={() => setBusqueda("")} aria-label="Borrar búsqueda">
                    <X size={14} />
                  </button>
                )}
              </label>
              {client && (
                <button type="button" className="tz-ubi-gps" onClick={usarGps} disabled={localizando}>
                  {localizando ? <Loader2 size={16} className="tz-spin" /> : <Crosshair size={16} />}
                  {localizando ? "Buscando dónde estás…" : "Usar mi ubicación"}
                </button>
              )}
              {aviso && <p className="tz-ubi-aviso">{aviso}</p>}
              <ul ref={lista} className={`tz-ubi-lista is-${sentido}`} key={q ? `q-${q}` : `r-${ruta}`}>
                {!ind ? (
                  <li className="tz-ubi-vacio">
                    <Loader2 size={16} className="tz-spin" /> Cargando lugares…
                  </li>
                ) : !items.length ? (
                  <li className="tz-ubi-vacio">{q ? "No encontramos ese distrito." : "Todavía no hay lugares con cuentas."}</li>
                ) : (
                  items.map((it, i) => {
                    const actual = it.todo ? v === it.cod : v === it.cod || (it.cod && v.startsWith(it.cod));
                    return (
                      <li key={`${it.todo ? "todo-" : ""}${it.cod}`}>
                        <button
                          type="button"
                          className={`tz-ubi-item ${it.todo ? "is-todo" : ""} ${actual ? "is-actual" : ""}`}
                          style={{ "--i": Math.min(i, 14) }}
                          onClick={() => (it.elegir ? elegir(it.cod) : ir(it.cod))}
                        >
                          {it.todo ? <MapPin size={15} /> : null}
                          <span className="tz-ubi-item-nombre">
                            {it.nombre}
                            {it.sub && <small className="tz-ubi-item-sub">{it.sub}</small>}
                          </span>
                          {!it.elegir && <ChevronRight size={16} />}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
