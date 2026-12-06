import { useCallback, useEffect } from "react";

// El carrusel en ruleta de Don Peje (el de las tarjetas de fidelidad) —
// MISMO archivo en Caja y en Taxi-PE (src/components/mascota/RuletaDonPeje.jsx).
// Lo usan las escenas de opciones y de productos de Don Peje, y las
// tarjetas de fidelidad de Caja.

// Escala propia de la pista (CSS 'zoom' en 16:9): el arrastre se pasa a px.
function escalaDe(el) {
  const w = el?.offsetWidth;
  const z = w ? el.getBoundingClientRect().width / w : 1;
  return z > 0.2 && z < 5 ? z : 1;
}

// Cada tarjeta gira y se achica según qué tan lejos está del centro; con el
// mouse también se arrastra. Devuelve centrar(i, suave).
export function useRuleta(pista, items, inicial, cantidad) {
  const centrar = useCallback((i, suave = true) => {
    const el = pista.current;
    const it = items.current[i];
    if (!el || !it) return;
    el.scrollTo({ left: it.offsetLeft + it.offsetWidth / 2 - el.clientWidth / 2, behavior: suave ? "smooth" : "auto" });
  }, [pista, items]);

  // Efecto ruleta: cada tarjeta gira y se achica según qué tan lejos
  // está del centro.
  useEffect(() => {
    const el = pista.current;
    if (!el) return undefined;
    let raf = 0;
    const pintar = () => {
      raf = 0;
      const centro = el.scrollLeft + el.clientWidth / 2;
      items.current.forEach((it) => {
        if (!it) return;
        const d = Math.max(-1.6, Math.min(1.6, (it.offsetLeft + it.offsetWidth / 2 - centro) / it.offsetWidth));
        it.style.setProperty("--d", d.toFixed(3));
        it.style.setProperty("--ad", Math.abs(d).toFixed(3));
      });
    };
    const mover = () => {
      if (!raf) raf = requestAnimationFrame(pintar);
    };
    centrar(inicial, false);
    pintar();
    el.addEventListener("scroll", mover, { passive: true });
    window.addEventListener("resize", mover);

    // Con el mouse también se arrastra (en el celular ya se desliza con el
    // dedo); al soltar, se acomoda suave en la tarjeta más cercana.
    let arrastre = null;
    let movido = false;
    const masCercana = () => {
      const centro = el.scrollLeft + el.clientWidth / 2;
      let mejor = 0;
      let dist = Infinity;
      items.current.forEach((it, k) => {
        if (!it) return;
        const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - centro);
        if (d < dist) {
          dist = d;
          mejor = k;
        }
      });
      return mejor;
    };
    const mueve = (e) => {
      if (!arrastre) return;
      const dx = e.clientX - arrastre.x;
      if (Math.abs(dx) > 4) movido = true;
      el.scrollLeft = arrastre.s - dx / arrastre.z;
    };
    const suelta = () => {
      if (!arrastre) return;
      arrastre = null;
      window.removeEventListener("pointermove", mueve);
      window.removeEventListener("pointerup", suelta);
      el.classList.remove("is-arrastrando");
      centrar(masCercana());
    };
    const abajo = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      // En 16:9 la escena va con zoom: el arrastre se pasa a px de la pista.
      arrastre = { x: e.clientX, s: el.scrollLeft, z: escalaDe(el) };
      movido = false;
      el.classList.add("is-arrastrando");
      window.addEventListener("pointermove", mueve);
      window.addEventListener("pointerup", suelta);
    };
    // Un arrastre no cuenta como "tocar" una tarjeta.
    const clic = (e) => {
      if (!movido) return;
      e.stopPropagation();
      e.preventDefault();
      movido = false;
    };
    el.addEventListener("pointerdown", abajo);
    el.addEventListener("click", clic, true);
    return () => {
      el.removeEventListener("scroll", mover);
      window.removeEventListener("resize", mover);
      el.removeEventListener("pointerdown", abajo);
      el.removeEventListener("click", clic, true);
      window.removeEventListener("pointermove", mueve);
      window.removeEventListener("pointerup", suelta);
      if (raf) cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cantidad]);
  return centrar;
}

// Estilos de la escena (fondo, carrusel, X) y de la ruleta.
export function EstilosRuleta() {
  return (
    <style>{`
.tz-fid-escena-fondo { position: fixed; inset: 0; z-index: 2147482400; display: flex; align-items: center; justify-content: center;
  padding: max(16px, env(safe-area-inset-top, 0px)) 16px max(16px, env(safe-area-inset-bottom, 0px));
  background: rgba(4, 3, 10, 0.62); backdrop-filter: blur(10px) saturate(1.2); -webkit-backdrop-filter: blur(10px) saturate(1.2);
  animation: tz-fid-fondo-in .35s ease both; overflow-y: auto; overflow-x: hidden; scrollbar-width: none; }
.tz-fid-escena-fondo::-webkit-scrollbar { display: none; }
.tz-fid-escena-fondo.is-cerrando { animation: tz-fid-fondo-out .5s ease .1s both; }
@keyframes tz-fid-fondo-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes tz-fid-fondo-out { from { opacity: 1; } to { opacity: 0; } }
.tz-fid-escena, .tz-fid-carrusel { position: relative; width: min(400px, 100%); overflow: visible; margin: auto 0;
  display: flex; flex-direction: column; gap: 12px; padding: 14px 4px 6px; color: #fff; }
.tz-fid-carrusel { width: min(620px, 100%); overflow: visible; padding-top: 6px; }
.tz-fid-carrusel > .tz-fid-cerrar { top: -40px; }
/* 16:9 (pantallas horizontales amplias): la tarjeta y el carrusel se ven
   1.5 veces más grandes; en 9:16 quedan igual. */
@media (orientation: landscape) and (min-width: 1000px) and (min-height: 600px) {
  .tz-fid-escena, .tz-fid-carrusel { zoom: 1.5; }
}
.tz-fid-cerrar { position: absolute; top: 4px; right: 4px; z-index: 2; width: 36px; height: 36px; border-radius: 999px; border: 1px solid rgba(255,255,255,.35);
  background: rgba(0,0,0,.45); color: #fff; display: grid; place-items: center; cursor: pointer; transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
.tz-fid-cerrar:active { transform: scale(.88); }
/* Ruleta */
.tz-fidk-pista { --ancho: min(290px, 72vw); position: relative; box-sizing: border-box; width: 100%; min-width: 0; display: flex; gap: 14px;
  overflow-x: auto; scroll-snap-type: x mandatory; padding: 34px calc(50% - var(--ancho) / 2) 52px; margin: -24px 0 -34px;
  scrollbar-width: none; perspective: 1100px; cursor: grab;
  -webkit-mask: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent); mask: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent); }
.tz-fidk-pista::-webkit-scrollbar { display: none; }
.tz-fidk-pista.is-arrastrando { scroll-snap-type: none; cursor: grabbing; user-select: none; }
.tz-fidk-pista.is-unica { justify-content: center; -webkit-mask: none; mask: none; cursor: default; }
.tz-fidk-item { --d: 0; --ad: 0; flex: none; width: var(--ancho); scroll-snap-align: center; display: flex; flex-direction: column; cursor: pointer;
  transform: rotateY(calc(var(--d) * -24deg)) translateZ(calc(var(--ad) * -50px)) scale(calc(1 - var(--ad) * .12));
  opacity: calc(1 - var(--ad) * .4); transition: transform .5s cubic-bezier(.22,1,.36,1), opacity .5s ease; will-change: transform; }
.tz-fidk-item.is-completa { cursor: default; }
.tz-fidk-pista.is-arrastrando .tz-fidk-item { transition: none; }
.tz-fidk-item .tz-fidc { transition: box-shadow .3s ease; }
.tz-fidk-item:not(.is-completa):hover .tz-fidc { box-shadow: 0 18px 40px rgba(0,0,0,.45), 0 0 0 1px rgba(var(--cyan-rgb, 43,232,255), .7), 0 0 34px rgba(var(--cyan-rgb, 43,232,255), .45); }
`}</style>
  );
}
