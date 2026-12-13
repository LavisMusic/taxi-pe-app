import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

// Fila de etiquetas de la pantalla del conductor: «Clientes frecuentes»
// (Viajes) y «Repartes para» (Delivery). Las dos iguales:
//   * una sola línea que se desliza con el dedo, con los bordes
//     desvanecidos para que las etiquetas no se vean cortadas;
//   * al final, una flechita que suma más etiquetas a la línea (de a
//     POR_TANDA) y la desliza hasta ellas;
//   * se ordenan solas: primero las que tienen algo pendiente (encendidas,
//     con el relleno de su color), después las conectadas; al cambiar el
//     orden cada etiqueta se desliza a su lugar nuevo.
//
// `items`: [{ key, pendiente, conectado, nodo(i) }] — `nodo` dibuja la
// etiqueta (recibe su índice para el retraso de la entrada).

const POR_TANDA = 5;

export default function FilaEtiquetas({ items }) {
  const ordenados = [...items].sort(
    (a, b) => Number(!!b.pendiente) - Number(!!a.pendiente) || Number(!!b.conectado) - Number(!!a.conectado)
  );
  const pendientes = ordenados.filter((x) => x.pendiente).length;
  const [extra, setExtra] = useState(0);
  const visibles = Math.min(ordenados.length, Math.max(POR_TANDA, pendientes) + extra);
  const mostrados = ordenados.slice(0, visibles);
  const faltan = ordenados.length - visibles;

  // Bordes desvanecidos solo del lado donde hay más etiquetas.
  const scrollRef = useRef(null);
  const [bordes, setBordes] = useState({ izq: false, der: false });
  const medirBordes = () => {
    const el = scrollRef.current;
    if (!el) return;
    const izq = el.scrollLeft > 2;
    const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setBordes((b) => (b.izq === izq && b.der === der ? b : { izq, der }));
  };
  useEffect(() => {
    medirBordes();
    window.addEventListener("resize", medirBordes);
    return () => window.removeEventListener("resize", medirBordes);
  });

  // Reordenar deslizando (FLIP): se recuerda dónde estaba cada etiqueta y,
  // tras el cambio, se anima desde ahí con un resorte.
  const posiciones = useRef(new Map());
  const claveOrden = mostrados.map((x) => x.key).join("|");
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const nuevas = new Map();
    el.querySelectorAll("[data-etq]").forEach((n) => {
      nuevas.set(n.dataset.etq, n.offsetLeft);
    });
    nuevas.forEach((x, key) => {
      const antes = posiciones.current.get(key);
      if (antes == null || antes === x) return;
      const n = el.querySelector(`[data-etq="${CSS.escape(key)}"]`);
      n?.animate([{ transform: `translateX(${antes - x}px)` }, { transform: "translateX(0)" }], {
        duration: 520,
        easing: "cubic-bezier(.34,1.56,.64,1)",
      });
    });
    posiciones.current = nuevas;
  }, [claveOrden]);

  const verMas = () => {
    setExtra((n) => n + POR_TANDA);
    // Ya montadas las nuevas: la línea se desliza hasta ellas.
    setTimeout(() => {
      const el = scrollRef.current;
      el?.scrollTo({ left: el.scrollWidth, behavior: "smooth" });
    }, 60);
  };

  return (
    <div className="tz-fila-etq">
      <div
        ref={scrollRef}
        className={`tz-fila-etq-linea${bordes.izq ? " con-izq" : ""}${bordes.der ? " con-der" : ""}`}
        onScroll={medirBordes}
      >
        {mostrados.map((x, i) => (
          <span key={x.key} data-etq={x.key} className="tz-fila-etq-celda">
            {x.nodo(i)}
          </span>
        ))}
      </div>
      {faltan > 0 && (
        <button type="button" className="tz-fila-etq-mas" onClick={verMas} aria-label={`Ver ${Math.min(faltan, POR_TANDA)} más`}>
          <ChevronRight size={16} />
          <b>{faltan}</b>
        </button>
      )}
    </div>
  );
}
