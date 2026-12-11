import { useEffect, useRef, useState } from "react";

/* ---- Navegación lateral (minimapa), la misma de Caja Tonazo: puntos
   luminosos discretos; al pasar el mouse por la barra cada punto
   muestra el nombre de su sección. IntersectionObserver decide cuál
   sección está en pantalla; un toque hace scroll suave hacia ella.

   'items': [{ id, label, color? }] — en la Home, los niveles de
   servicio con conductores (VIP, Premium…), cada punto de su color.
   'getSectionEl(id)': devuelve el nodo DOM de esa sección.
   'onIr(id)': opcional, se llama al tocar un punto (la Home lo usa para
   abrir el acordeón de ese nivel si estaba cerrado). */
export default function ScrollSpySidebar({ items, getSectionEl, onIr, side = "right", ariaLabel = "Navegación de secciones" }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? null);
  const [hovering, setHovering] = useState(false);
  const observerRef = useRef(null);
  const itemsKey = items.map((it) => it.id).join("|");

  useEffect(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
    if (items.length === 0) return undefined;
    setActiveId((prev) => (items.some((it) => it.id === prev) ? prev : items[0].id));

    // dataset siempre es string: se vuelve al id original antes de guardarlo.
    const idByString = new Map(items.map((it) => [String(it.id), it.id]));
    const ratios = new Map();
    const updateActive = () => {
      let bestId = null;
      let bestRatio = 0;
      ratios.forEach((ratio, id) => {
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestId = id;
        }
      });
      if (bestId != null) setActiveId(idByString.get(bestId) ?? bestId);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          ratios.set(entry.target.dataset.scrollspyId, entry.isIntersecting ? entry.intersectionRatio : 0);
        });
        updateActive();
      },
      { rootMargin: "-15% 0px -70% 0px", threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    items.forEach((it) => {
      const el = getSectionEl(it.id);
      if (!el) return;
      el.dataset.scrollspyId = String(it.id);
      observer.observe(el);
    });

    observerRef.current = observer;
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  if (items.length < 2) return null; // con una sola sección no hay a dónde saltar

  const handleClick = (id) => {
    onIr?.(id);
    const el = getSectionEl(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveId(id);
  };

  return (
    <nav
      className={`tz-scrollspy tz-scrollspy-${side} ${hovering ? "tz-scrollspy-expanded" : ""}`}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      aria-label={ariaLabel}
    >
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`tz-scrollspy-item ${activeId === it.id ? "tz-scrollspy-item-active" : ""}`}
          style={it.color ? { "--tz-spy-color": it.color } : undefined}
          onClick={() => handleClick(it.id)}
        >
          <span className="tz-scrollspy-dot" />
          <span className="tz-scrollspy-label notranslate" translate="no">
            {it.label}
          </span>
        </button>
      ))}
    </nav>
  );
}
