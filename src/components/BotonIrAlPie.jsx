import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

// Botón flotante «ir al pie de página» — MISMO archivo en Taxi-PE y Caja
// (src/components/BotonIrAlPie.jsx). El mismo que tiene el admin de negocio
// en Caja: aparece al bajar un poco, abre el pie plegable (PiePagina.jsx,
// evento «tz-pie-abrir») y lleva la página hasta el final.
export default function BotonIrAlPie() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const f = () => setVisible(window.scrollY > 260);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const bajar = () => {
    window.dispatchEvent(new Event("tz-pie-abrir"));
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
  };
  return (
    <>
      <style>{CSS_IR_AL_PIE}</style>
      <button
        type="button"
        className={`tz-irpie-fab ${visible ? "is-visible" : ""}`}
        onClick={bajar}
        aria-label="Ir al pie de página"
        title="Ir al pie de página"
        tabIndex={visible ? 0 : -1}
      >
        <ChevronDown size={22} />
      </button>
    </>
  );
}

const CSS_IR_AL_PIE = `
.tz-irpie-fab { position: fixed; right: 18px; bottom: calc(20px + env(safe-area-inset-bottom, 0px)); z-index: 50; width: 48px; height: 48px;
  border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer;
  background: rgba(10, 7, 22, 0.9); border: 1.5px solid var(--cyan, #2be8ff); color: var(--cyan, #2be8ff);
  box-shadow: 0 0 18px rgba(43, 232, 255, 0.55), 0 0 4px rgba(43, 232, 255, 0.8);
  opacity: 0; transform: translateY(140%) scale(.7); pointer-events: none;
  transition: transform .5s cubic-bezier(.34,1.56,.64,1), opacity .3s ease, background .2s ease, box-shadow .3s ease; }
.tz-irpie-fab.is-visible { opacity: 1; transform: none; pointer-events: auto; }
.tz-irpie-fab:hover { background: rgba(43, 232, 255, 0.15); box-shadow: 0 0 26px rgba(43, 232, 255, 0.75), 0 0 4px rgba(43, 232, 255, 0.9); }
.tz-irpie-fab:active { transform: scale(.88); }
.tz-irpie-fab svg { filter: drop-shadow(0 0 4px currentColor); }
`;
