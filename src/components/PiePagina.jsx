import { forwardRef, useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";

// Pie de página plegable (todos los roles): oculto por defecto, una flecha
// lo despliega con un resorte. Don Peje lo abre solo cuando su guía señala
// un botón de adentro (evento «tz-pie-abrir», ver GuiaDonPeje.jsx).
const PiePagina = forwardRef(function PiePagina({ className = "", children }, ref) {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener("tz-pie-abrir", abrir);
    return () => window.removeEventListener("tz-pie-abrir", abrir);
  }, []);
  // Al abrir, baja hasta el pie para que se vea entero.
  useEffect(() => {
    if (!abierto) return undefined;
    const t = setTimeout(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }), 120);
    return () => clearTimeout(t);
  }, [abierto]);
  return (
    <div className={`tz-pie-plegable${abierto ? " is-abierto" : ""}`}>
      <style>{CSS_PIE_PAGINA}</style>
      <button
        type="button"
        className="tz-pie-flecha"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-label={abierto ? "Ocultar el pie de página" : "Mostrar el pie de página"}
        title={abierto ? "Ocultar" : "Más opciones"}
      >
        <ChevronUp size={18} />
      </button>
      <div className="tz-pie-cuerpo" aria-hidden={!abierto}>
        <div className="tz-pie-cuerpo-in">
          <footer ref={ref} className={`tz-page-footer ${className}`.trim()}>
            {children}
          </footer>
        </div>
      </div>
    </div>
  );
});

export default PiePagina;

export const CSS_PIE_PAGINA = `
.tz-pie-plegable { position: relative; width: 100%; display: flex; flex-direction: column; align-items: center; margin-top: 6px; }
.tz-pie-flecha { display: grid; place-items: center; width: 46px; height: 26px; border-radius: 999px 999px 0 0; cursor: pointer;
  border: 1px solid var(--border-soft, rgba(255,255,255,0.08)); border-bottom: 0; color: var(--cyan, #2be8ff);
  background: rgba(20, 14, 40, 0.85); box-shadow: 0 -4px 14px rgba(43,232,255,0.12);
  transition: box-shadow .3s ease, transform .3s cubic-bezier(.34,1.56,.64,1); }
.tz-pie-flecha:hover { box-shadow: 0 -4px 18px rgba(43,232,255,0.35); }
.tz-pie-flecha:active { transform: scale(.9); }
.tz-pie-flecha svg { transition: transform .5s cubic-bezier(.34,1.56,.64,1); filter: drop-shadow(0 0 4px currentColor); }
.tz-pie-plegable.is-abierto .tz-pie-flecha svg { transform: rotate(180deg); }
.tz-pie-cuerpo { width: 100%; display: grid; grid-template-rows: 0fr; transition: grid-template-rows .55s cubic-bezier(.34,1.25,.64,1); }
.tz-pie-plegable.is-abierto .tz-pie-cuerpo { grid-template-rows: 1fr; }
.tz-pie-cuerpo-in { min-height: 0; overflow: hidden; }
.tz-pie-cuerpo .tz-page-footer { opacity: 0; transform: translateY(14px); transition: opacity .3s ease, transform .5s cubic-bezier(.34,1.56,.64,1); }
.tz-pie-plegable.is-abierto .tz-pie-cuerpo .tz-page-footer { opacity: 1; transform: none; }
.tz-pie-plegable:not(.is-abierto) .tz-pie-cuerpo { visibility: hidden; transition: grid-template-rows .45s ease, visibility 0s .45s; }
`;
