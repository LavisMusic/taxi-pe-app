import { useEffect } from "react";

// Ancho de la barra de desplazamiento de la página (--tz-barra): al abrir un
// pantallazo la barra se quita y ese hueco se reserva, así nada de atrás se
// corre de lugar (p. ej. el logo que sale volando en la fidelidad).
function medirBarra() {
  const html = document.documentElement;
  if (getComputedStyle(html).overflow === "hidden") return;
  html.style.setProperty("--tz-barra", `${Math.max(0, window.innerWidth - html.clientWidth)}px`);
}

export default function Styles() {
  useEffect(() => {
    medirBarra();
    window.addEventListener("resize", medirBarra);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medirBarra) : null;
    ro?.observe(document.body);
    return () => {
      window.removeEventListener("resize", medirBarra);
      ro?.disconnect();
    };
  }, []);
  return (
    <style>{`

      /* Variables de color también en :root (además de .tz-root, abajo,
         que las traía originalmente): GestionImagenModal usa
         createPortal para montarse directo en <body> (arregla el bug
         del glow/containing-block de las tarjetas con hover) — pero
         eso lo saca del DOM de .tz-root, y las custom properties de
         CSS solo se heredan de ancestros reales en el DOM. Sin este
         bloque, cualquier var(--pink)/var(--green)/etc. usada DENTRO
         de un modal portado no resuelve a nada (transparent/none) —
         era la causa real de "Mejorar con IA sin fucsia" y los
         botones "sin relleno". Un solo :root global evita tener que
         acordarse de esto cada vez que algo nuevo se portee. */
      :root {
        --bg-1: #0a0716;
        --bg-2: #170e2e;
        --panel: rgba(26, 19, 48, 0.55);
        --panel-solid: #140d28;
        --border-soft: rgba(255,255,255,0.08);
        --cyan: #2be8ff;
        --pink: #ff2f9e;
        --yellow: #d7ff3b;
        --text: #f4f2ff;
        --text-dim: #9c93c2;
        --danger: #ff5470;
        --green: #39ffb0;
        --green-bg: rgba(57,255,176,0.12);
        --orange: #ff9500;
        --orange-glow: rgba(255,149,0,0.5);
        --yape: #b621ff;
        --plin: #00e0c6;
        --gris: #9ca3af;
        --tz-footer-h: 84px;
      }
      .tz-root {
        --bg-1: #0a0716;
        --bg-2: #170e2e;
        --panel: rgba(26, 19, 48, 0.55);
        --panel-solid: #140d28;
        --border-soft: rgba(255,255,255,0.08);
        --cyan: #2be8ff;
        --pink: #ff2f9e;
        --yellow: #d7ff3b;
        --text: #f4f2ff;
        --text-dim: #9c93c2;
        --danger: #ff5470;
        --green: #39ffb0;
        --green-bg: rgba(57,255,176,0.12);
        --orange: #ff9500;
        --orange-glow: rgba(255,149,0,0.5);
        --yape: #b621ff;
        --plin: #00e0c6;
        --gris: #9ca3af;

        --tz-footer-h: 84px;

        min-height: 100vh;
        min-height: 100dvh; /* alto visible real (en el celular 100vh incluye las barras del navegador) */
        width: 100%;
        background:
          radial-gradient(ellipse 900px 500px at 20% -10%, rgba(43,232,255,0.10), transparent 60%),
          radial-gradient(ellipse 900px 500px at 90% 10%, rgba(255,47,158,0.10), transparent 60%),
          linear-gradient(160deg, var(--bg-1), var(--bg-2) 55%, var(--bg-1));
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        box-sizing: border-box;
        /* Corta de raíz cualquier "franja oscura al costado" (bug
           reportado en el panel del Admin) — .tz-main ya tiene su
           propio overflow-x:hidden, pero .tz-header y <footer> son
           HERMANOS de .tz-main, no hijos, así que ese overflow-x no los
           cubre: si cualquiera de los dos se pasa por 1px del ancho del
           viewport (un grid/flex al límite justo), TODA la página se
           volvía scrolleable horizontalmente, dejando ver el fondo de
           index.css (#root, plantilla vieja de Vite sin limpiar) en vez
           del degradado de acá. Esto lo previene sin importar cuál de
           los hijos sea el que se pasa de ancho.
        */
        overflow-x: hidden;
      }
      .tz-root *, .tz-root *::before, .tz-root *::after { box-sizing: border-box; }
      /* touch-action:manipulation en TODO control interactivo — saca el
         delay de ~300ms que los navegadores móviles meten esperando a
         ver si un tap es el primero de un doble-tap-para-zoom, y evita
         el highlight azul feo de "tap" en iOS/Android. Selector amplio
         (elemento, no una clase) para no depender de acordarse de
         agregarlo botón por botón — la app tiene decenas de clases de
         botón distintas. */
      .tz-root button,
      .tz-root input,
      .tz-root select,
      .tz-root textarea,
      .tz-root a {
        touch-action: manipulation;
      }
      /* index.css (plantilla base de Vite) trae "h1, h2 { color:
         var(--text-h) }" — negro cuando el SO está en modo claro. Esa
         regla apunta directo al h1/h2, así que gana por sobre el
         color:var(--text) heredado de .tz-root (la herencia solo
         aplica si NINGUNA regla matchea el elemento directamente).
         Sin este reset, todo título de modal ("¿Qué variante?",
         "Descuento", "Usuarios", etc.) y cada encabezado de subgrupo
         del catálogo se renderiza en negro sobre el fondo oscuro. */
      .tz-root h1, .tz-root h2 { color: var(--text); }

      .tz-loading {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 14px;
        min-height: 100vh;
        min-height: 100dvh; /* alto visible real (en el celular 100vh incluye las barras del navegador) */
        color: var(--text-dim);
        font-family: 'Rajdhani', sans-serif;
        font-size: 18px;
      }
      .tz-spin { animation: tz-spin 1s linear infinite; color: var(--cyan); }
      @keyframes tz-spin { to { transform: rotate(360deg); } }

      /* ---------- FASE 1: BLOQUEO DE CAJA (cajero) ---------- */
      .tz-caja-blocked {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        min-height: 100vh;
        min-height: 100dvh; /* alto visible real (en el celular 100vh incluye las barras del navegador) */
        padding: max(24px, env(safe-area-inset-top, 0px)) 24px max(24px, env(safe-area-inset-bottom, 0px));
        box-sizing: border-box;
        text-align: center;
        color: var(--danger);
      }
      .tz-caja-blocked-logo { width: 90px; height: auto; margin-bottom: 8px; opacity: 0.9; }
      .tz-caja-blocked h1 {
        margin: 4px 0 0;
        font-family: 'Orbitron', sans-serif;
        font-size: 24px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .tz-caja-blocked p {
        margin: 0;
        color: var(--text-dim);
        font-family: 'Rajdhani', sans-serif;
        font-size: 15px;
        font-weight: 600;
      }
      .tz-caja-fondo-readonly {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        margin: 10px 0;
        padding: 14px 24px;
        background: var(--panel-solid);
        border: 1px solid var(--border-soft);
        border-radius: 14px;
      }
      .tz-caja-fondo-readonly span {
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-dim);
        font-weight: 700;
      }
      .tz-caja-fondo-readonly strong {
        font-family: 'Orbitron', sans-serif;
        font-size: 28px;
        color: var(--green);
        text-shadow: 0 0 16px rgba(57,255,176,0.5);
      }
      .tz-caja-blocked-logout { margin-top: 14px; }
      .tz-caja-apertura-backdrop { cursor: default; }
      .tz-caja-blocked .tz-submit-btn { width: auto; min-width: 240px; }

      /* ---------- HEADER ---------- */
      /* El logo y el texto ya NO son una barra fija/flotante: viven en el
         flujo normal del documento, al principio de la página, como
         cualquier otro contenido. Así es estructuralmente imposible que
         tapen a los medidores de más abajo (se desplazan con el scroll
         igual que todo lo demás).
         overflow: visible + padding generoso evitan que el resplandor
         (drop-shadow) del logo se vea recortado en un "cuadrado". */
      .tz-header {
        position: static;
        width: 100%;
        box-sizing: border-box;
        overflow: visible;
        padding: 20px 14px 22px;
        /* Borde inferior tipo láser (igual que Caja Tonazo): 1.5 px,
           brillante al centro y que se desvanece en punta hacia los
           costados. */
        background:
          linear-gradient(90deg, transparent 0%, rgba(43,232,255,0.22) 14%, rgba(43,232,255,0.75) 50%, rgba(43,232,255,0.22) 86%, transparent 100%) center bottom / 100% 1.5px no-repeat,
          rgba(10, 7, 22, 0.85);
        border-bottom: none;
      }
      /* Cabecera INAMOVIBLE: las 3 zonas son 'position:absolute' contra
         '.tz-header-row', que a su vez tiene una altura FIJA
         (min-height) en vez de una calculada por contenido — así,
         sea cual sea la cantidad de botones que un rol renderice a
         cada lado, ni el alto del header ni la posición del logo se
         mueven un píxel. Cada zona se centra verticalmente sola vía
         'top:50%; transform:translateY(...)', sin depender de que las
         3 midan lo mismo ni de ningún cálculo de flujo normal. */
      .tz-header-row {
        position: relative;
        width: 100%;
        max-width: 100%;
        margin: 0 auto;
        box-sizing: border-box;
        /* Calculado con margen de sobra sobre el tamaño real del logo
           (src/assets/logo.webp, ratio ~1.5:1 — más ancho que alto que
           el logo viejo, así que sobra todavía más margen) + subtítulo +
           gap, para esta base ('.tz-logo{max-width:130px}' acá abajo).
           Se pisa en los @media de tablet/desktop porque el logo
           también crece ahí (170px/190px) — un 'min-height' único para
           todos los tamaños se hubiera quedado corto en desktop y el
           logo se habría salido del fondo oscuro del header. */
        min-height: 116px;
        overflow: visible;
      }
      .tz-header-side {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .tz-header-side-left { left: 1rem; align-items: flex-start; }
      .tz-header-side-right { right: 1rem; align-items: flex-end; }
      .tz-header-center {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        min-width: 0;
        width: max-content;
        /* Tope solo como red de seguridad para subtítulos absurdamente
           largos en pantallas muy angostas. */
        max-width: min(88%, 340px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        overflow: visible;
        /* El bloque en sí no capta clicks (para que un solape visual
           contra un botón lateral en pantallas angostas nunca le robe
           el click a ese botón) — pero sus hijos SÍ los recuperan,
           porque LogoEasterEgg.jsx cuelga un onClick del logo. */
        pointer-events: none;
      }
      .tz-header-center * { pointer-events: auto; }
      /* Brillo de siempre (contorno del logo). translateZ(0): lo pinta en
         su propia capa — evita que Safari del iPhone dibuje la zona del
         filtro como un recuadro oscuro al cargar (no cambia cómo se ve). */
      .tz-logo {
        max-width: 138px;
        width: 100%;
        height: auto;
        overflow: visible;
        transform: translateZ(0);
        filter:
          drop-shadow(0 0 18px rgba(43,232,255,0.55))
          drop-shadow(0 0 34px rgba(255,47,158,0.35));
      }
      .tz-subtitle {
        margin: 0;
        font-family: 'Orbitron', sans-serif;
        font-size: 11px;
        /* Antes 0.3em: con un subtítulo dinámico largo ("Recolector ·
           Nombre Apellido"), 0.3em de letter-spacing por carácter
           sumaba tanto ancho que el texto SIEMPRE terminaba
           partiéndose en 2 líneas — esa era la causa real, no solo
           falta de 'nowrap'. 0.12em conserva el look espaciado pero
           deja que 'white-space:nowrap' realmente funcione. */
        letter-spacing: 0.12em;
        text-transform: uppercase;
        /* Pedido: limón neón (con su glow, no solo el color plano) —
           reusa --yellow (#d7ff3b), ya definido en :root/.tz-root, en
           vez de inventar un tono nuevo. Cubre las 4 pantallas que
           comparten esta MISMA clase: Conductor y Recolector (nombre
           del usuario), Pasajero (Home, "Tu taxi, al toque") y el
           Admin (AdminDashboardPage.jsx, "Panel de Administración"). */
        color: var(--yellow);
        text-align: center;
        white-space: nowrap;
        /* Brillo sutil de las letras, de su mismo color (antes un aura
           neón de hasta 18 px que, recortada por el límite de 2 líneas,
           se veía como un recuadro). */
        text-shadow: 0 0 6px rgba(215,255,59,0.8), 0 0 12px rgba(215,255,59,0.45);
      }
      /* Pasajero y conductor: el texto va justo debajo del logo, como en
         Caja Tonazo (--tz-sub-ajuste; negativo = más arriba). Solo se
         mueve el texto ("translate"), nada más cambia de lugar. */
      .tz-subtitle-usuario { --tz-sub-ajuste: 7px; translate: 0 var(--tz-sub-ajuste); }
      /* Texto que se escribe solo (TextoMaquina, igual que en la tienda
         de Caja): la frase de siempre y después las descripciones del
         Admin. Flota centrado sobre un espacio de alto fijo (una línea):
         si un mensaje pasa a 2 líneas, crece sobre ese punto y el borde
         de la cabecera no se mueve. Ancho propio (no el del logo): hasta
         230 px o el 60% de la pantalla, el espacio libre entre las
         columnas de botones. */
      .tz-subtitle-maquina { min-height: 1.6em; white-space: pre; }
      .tz-subtitle-cursor {
        display: inline-block;
        width: 2px;
        height: 1em;
        margin-left: 2px;
        vertical-align: -0.12em;
        background: currentColor;
        animation: tz-subtitle-parpadeo 0.9s steps(1) infinite;
      }
      @keyframes tz-subtitle-parpadeo { 50% { opacity: 0; } }
      .tz-subtitle-slot { position: relative; width: 100%; height: 24px; flex: 0 0 auto; }
      .tz-subtitle-slot > .tz-subtitle-maquina {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: max-content;
        /* +24 px de aire interno: el brillo de las letras cabe dentro
           de la caja (que recorta para limitar a 2 líneas) y no se ve
           como un recuadro. */
        max-width: calc(min(230px, 60vw) + 24px);
        padding: 8px 12px;
        margin: 0;
        box-sizing: border-box;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        line-height: 1.4;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      @media (max-width: 767px) {
        .tz-subtitle-slot > .tz-subtitle-maquina { font-size: 10px; letter-spacing: 0.05em; }
      }

      /* Botones del header (Fiados / Métodos de pago). En móvil (base,
         mobile-first) solo se ve el ícono, para ahorrar espacio.
         Naranja neón en el ícono/texto y el borde. */
      .tz-header-btn {
        flex: 0 0 auto;
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 0;
        position: relative;
        /* Celular: mantener presionado + deslizar (lib/despliegueBotones)
           sin que la página se desplace ni salga el menú del navegador. */
        touch-action: none;
        -webkit-touch-callout: none;
        -webkit-user-select: none;
        user-select: none;
        background: rgba(255,149,0,0.06);
        border: 1px solid rgba(255,149,0,0.45);
        color: var(--orange);
        border-radius: 12px;
        padding: 9px;
        cursor: pointer;
        box-shadow: 0 0 10px rgba(255,149,0,0.15);
        transition: color 0.15s ease, border-color 0.15s ease, background 0.15s ease,
          box-shadow 0.15s ease;
      }
      .tz-header-btn svg {
        filter: drop-shadow(0 0 4px var(--orange-glow));
      }
      /* Contador de no leídos de la cabecera: por FUERA de la esquina
         superior derecha del botón (mismo diseño que Caja Tonazo). */
      .tz-header-btn { overflow: visible !important; }
      .tz-header-btn .tz-header-btn-badge {
        position: absolute !important;
        top: -10px !important;
        right: -10px !important;
        left: auto !important;
        bottom: auto !important;
        transform: none !important;
        z-index: 6;
        min-width: 20px;
        height: 20px;
        padding: 0 5px;
        border-radius: 999px !important;
        background: #ff2d55 !important;
        color: #ffffff !important;
        border: 2px solid var(--bg-1, #0b0e14) !important;
        font-size: 10.5px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: 0;
        text-shadow: none !important;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 8px rgba(255,45,85,0.65) !important;
        pointer-events: none;
      }
      /* Sin no leídos pero con un reparto en curso: solo el punto. */
      .tz-header-btn .tz-header-btn-badge.is-punto {
        top: -6px !important;
        right: -6px !important;
        min-width: 0;
        width: 13px;
        height: 13px;
        padding: 0;
      }
      .tz-header-btn:hover {
        color: var(--orange);
        border-color: var(--orange);
        background: rgba(255,149,0,0.16);
        box-shadow: 0 0 16px rgba(255,149,0,0.4);
      }
      /* Botones de la cabecera: solo el ícono; el nombre se DESPLIEGA
         (el botón se estira con animación). PC: al pasar el cursor.
         Celular: manteniendo presionado (y deslizando por los demás) —
         clase .tz-hbtn-abierto, ver lib/despliegueBotones.js. Los de la
         izquierda se abren a la derecha y los de la derecha a la
         izquierda, por encima del logo. */
      .tz-header-btn-label {
        display: inline-block;
        max-width: 0;
        opacity: 0;
        overflow: hidden;
        margin-left: 0;
        vertical-align: middle;
        font-size: 10px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        font-weight: 700;
        white-space: nowrap;
        transition: max-width 0.28s ease, opacity 0.2s ease, margin-left 0.28s ease;
      }
      .tz-header-btn.tz-hbtn-abierto,
      .tz-header-btn:focus-visible { z-index: 30; }
      .tz-header-btn.tz-hbtn-abierto .tz-header-btn-label,
      .tz-header-btn:focus-visible .tz-header-btn-label { max-width: 220px; opacity: 1; margin-left: 7px; }
      @media (hover: hover) and (pointer: fine) {
        .tz-header-btn:hover { z-index: 30; }
        .tz-header-btn:hover .tz-header-btn-label { max-width: 220px; opacity: 1; margin-left: 7px; }
      }

      .tz-header-payment-wrap { position: relative; flex: 0 0 auto; }

      .tz-payment-menu {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        z-index: 60;
        background: var(--panel-solid);
        border: 1px solid var(--border-soft);
        border-radius: 12px;
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 170px;
        max-width: calc(100vw - 28px);
        box-sizing: border-box;
        box-shadow: 0 8px 30px rgba(0,0,0,0.5);
      }
      .tz-payment-menu-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        box-sizing: border-box;
        background: transparent;
        border: none;
        border-radius: 8px;
        padding: 10px 10px;
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
        text-align: left;
      }
      .tz-payment-menu-item:hover { background: rgba(43,232,255,0.1); }
      .tz-payment-menu-amount {
        margin-left: auto;
        color: var(--green);
        font-size: 11.5px;
        font-weight: 800;
      }

      /* ---- autocompletado de Razón Social (Gastos) ---- */
      .tz-suggest-wrap { position: relative; }
      .tz-suggest-list {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        right: 0;
        z-index: 60;
        background: var(--panel-solid);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 4px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 200px;
        overflow-y: auto;
        box-shadow: 0 8px 30px rgba(0,0,0,0.5);
      }
      .tz-suggest-item {
        display: flex;
        flex-direction: column;
        gap: 1px;
        width: 100%;
        box-sizing: border-box;
        background: transparent;
        border: none;
        border-radius: 7px;
        padding: 8px 10px;
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        text-align: left;
        cursor: pointer;
      }
      .tz-suggest-item:hover { background: rgba(43,232,255,0.1); }
      .tz-suggest-item-name { font-weight: 700; font-size: 13px; }
      .tz-suggest-item-ruc { font-size: 11px; color: var(--text-dim); }

      /* ---------- CONTENEDOR PRINCIPAL (mobile-first) ---------- */
      /* 100% del ancho + box-sizing: border-box para que ningún hijo
         (medidores, tarjetas, textos) se corte por los bordes.
         El header ya NO es fixed (ver arriba), así que solo hace falta
         un padding-top chico de respiro, no uno gigante para "esquivar"
         nada. El padding-bottom sí usa la altura real del footer
         (--tz-footer-h), porque esa barra sí es fixed y cambia de
         tamaño según cuántos productos hay seleccionados (o
         desaparece del todo). */
      .tz-main {
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
        margin: 0;
        padding-left: 12px;
        padding-right: 12px;
        padding-top: 20px;
        padding-bottom: calc(var(--tz-footer-h, 0px) + 24px);
        overflow-x: hidden;
      }
      /* Con el pie de página en el flujo (conductor, recolector): sin el
         hueco reservado para una barra fija que acá no existe. */
      .tz-root:has(.tz-page-footer) .tz-main { padding-bottom: 12px !important; }

      /* ---------- STATS ---------- */
      /* 6 medidores en 2 filas x 3 columnas, en todo tamaño de pantalla.
         Usamos fracciones (1fr) en vez de minmax(): las columnas siempre
         suman exactamente el ancho disponible, así que nunca desbordan
         (a diferencia de minmax(160px,1fr), que sí podía forzar overflow
         en pantallas angostas). El texto largo solo se envuelve más,
         nunca corta el layout. */
      .tz-stats {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin-bottom: 20px;
      }
      .tz-stat-chip {
        min-width: 0;
        box-sizing: border-box;
        background: var(--panel);
        border: 1px solid var(--border-soft);
        border-radius: 12px;
        padding: 9px 8px;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .tz-stat-label {
        font-size: 9.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-dim);
        font-weight: 600;
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px;
        line-height: 1.2;
      }
      .tz-stat-value {
        font-family: 'Orbitron', sans-serif;
        font-size: 15px;
        font-weight: 700;
        overflow-wrap: anywhere;
        line-height: 1.15;
      }
      .tz-stat-sub {
        font-size: 9px;
        color: var(--text-dim);
        font-weight: 600;
        overflow-wrap: anywhere;
        line-height: 1.2;
      }
      .tz-cyan { color: var(--cyan); text-shadow: 0 0 14px rgba(43,232,255,0.5); }
      .tz-pink { color: var(--pink); text-shadow: 0 0 14px rgba(255,47,158,0.5); }
      .tz-yellow { color: var(--yellow); text-shadow: 0 0 14px rgba(215,255,59,0.5); }
      .tz-green { color: var(--green); text-shadow: 0 0 14px rgba(57,255,176,0.5); }

      .tz-stat-chip-green {
        border-color: rgba(57,255,176,0.35);
        background: linear-gradient(180deg, var(--green-bg), var(--panel));
      }
      .tz-stat-chip-star {
        /* El doble de ancho que un .tz-stat-chip normal — StatsSection
           pone 4 chips sobre una grilla de 3 columnas, así que este
           (el 5°) le tocaba 1 sola columna con un hueco vacío al lado;
           span 2 se come ese hueco y de paso da lugar real para que
           los 3 botones de rol entren en una sola fila y el carrusel
           Top 5 respire. */
        /* Pegado al lado derecho (columnas 2 y 3). */
        grid-column: 2 / span 2;
        border-color: rgba(215,255,59,0.4);
        background: linear-gradient(180deg, rgba(215,255,59,0.10), var(--panel));
      }
      .tz-star-text {
        font-family: 'Orbitron', sans-serif;
        font-size: 15px;
        font-weight: 700;
        color: var(--yellow);
        text-shadow: 0 0 12px rgba(215,255,59,0.45);
        line-height: 1.25;
      }
      /* Fila de rol SIEMPRE horizontal, nunca se envuelve — antes con
         'flex-wrap:wrap' y el chip angosto (1 sola columna) los 3
         botones se apretaban tanto que terminaban en varias líneas,
         pareciendo apilados verticalmente. */
      .tz-star-roles { flex-wrap: nowrap; justify-content: space-around; }
      /* Carrusel Top 5 — una tarjeta = 100% del ancho visible,
         scroll-snap para que quede prolijamente encuadrada al soltar
         el swipe (dedo en mobile, rueda/drag del mouse en desktop).
         Scrollbar oculta a propósito (nativa fea, la navegación es por
         swipe/snap, no por arrastrar una barra). */
      .tz-star-carousel {
        display: flex;
        overflow-x: auto;
        scroll-snap-type: x mandatory;
        gap: 4px;
        margin-top: 2px;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .tz-star-carousel::-webkit-scrollbar { display: none; }
      .tz-star-carousel-item {
        flex: 0 0 100%;
        min-width: 100%;
        scroll-snap-align: center;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 2px 1px;
      }
      .tz-star-carousel-rank {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 22px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 12px;
        color: var(--yellow);
      }
      .tz-star-carousel-info {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1 1 auto;
      }
      .tz-star-carousel-name {
        font-size: 14px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      /* ---------- BUSCADOR GLOBAL + ESCÁNER RÁPIDO (pantalla principal) ---------- */
      .tz-global-search {
        margin-bottom: 16px;
      }
      .tz-global-search-wrap {
        position: relative;
        flex: 1 1 auto;
        min-width: 0;
      }
      .tz-global-search-wrap .tz-text-input {
        width: 100%;
        margin: 0;
      }
      .tz-dropdown-backdrop {
        position: fixed;
        inset: 0;
        z-index: 55;
        background: transparent;
      }
      .tz-global-search-dropdown {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        min-width: 160px;
        z-index: 60;
        /* Fondo SÓLIDO (no 'var(--panel)', que es semitransparente —
           rgba con alpha 0.55 — y se mezclaba con las pestañas de
           categoría detrás del dropdown). 'var(--panel-solid)' es la
           misma variable que ya usan .tz-modal y .tz-payment-menu para
           flotar opaco sobre el resto de la interfaz. */
        background: var(--panel-solid);
        border: 1px solid var(--border-soft);
        border-radius: 12px;
        overflow: hidden;
        box-shadow: 0 8px 30px rgba(0,0,0,0.5);
        max-height: 320px;
        overflow-y: auto;
      }
      .tz-global-search-item {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 2px;
        text-align: left;
        background: transparent;
        border: none;
        border-bottom: 1px solid var(--border-soft);
        color: var(--text);
        padding: 10px 14px;
        cursor: pointer;
        font-family: 'Rajdhani', sans-serif;
      }
      .tz-global-search-item:last-child { border-bottom: none; }
      .tz-global-search-item:hover,
      .tz-global-search-item:focus-visible {
        background: rgba(43,232,255,0.08);
      }
      .tz-global-search-item-name {
        font-weight: 700;
        font-size: 14px;
      }
      .tz-global-search-item-meta {
        font-size: 11.5px;
        color: var(--text-dim);
      }

      /* ---------- Buscador + Radar (HomePage — Fase 1 "Rutas Dinámicas") ----------
         Filtro de localidad + botón de Radar, siempre en columna y
         centrados (ver HomePage.jsx) — ya NO se parte en fila a partir
         de 480px como antes: ese layout horizontal era para el input de
         búsqueda + botón lado a lado, que se mudó adentro de
         RadarGlobal.jsx; acá lo que queda pide estar apilado y
         centrado sin importar el ancho de pantalla. */
      .tz-radar-bar {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        margin-bottom: 20px;
      }
      .tz-localidad-filtro-wrap { width: 100%; max-width: 320px; }
      /* Banda con brillo bajo la cabecera (como la barra de filtros de Caja
         Tonazo): degradado cian que se desvanece hacia abajo, detrás del
         filtro de localidad. Alto 0 en el flujo: no mueve nada. */
      .tz-banda-filtros { position: relative; height: 0; }
      .tz-banda-filtros::before {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        top: 0;
        height: 130px;
        background: linear-gradient(180deg, rgba(43,232,255,0.06), rgba(10,7,22,0.4));
        box-shadow: 0 4px 24px rgba(43,232,255,0.08) inset;
        -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 40px), transparent);
        mask-image: linear-gradient(to bottom, #000 calc(100% - 40px), transparent);
        pointer-events: none;
      }
      /* position sin z-index: queda encima de la banda por orden, sin crear
         un contexto que deje los modales del contenido bajo el pie. */
      .tz-banda-filtros + .tz-main { position: relative; }
      /* El filtro de localidad con el mismo borde y brillo que en Caja. */
      .tz-localidad-filtro-wrap .tz-dropdown-trigger {
        background: #140d28;
        border-color: rgba(43,232,255,0.45);
        box-shadow: 0 0 14px rgba(43,232,255,0.18);
      }
      .tz-localidad-filtro-wrap .tz-dropdown-trigger:hover {
        border-color: var(--cyan);
        box-shadow: 0 0 20px rgba(43,232,255,0.4);
      }
      /* Envuelve el input para poder anclar el dropdown de sugerencias
         justo debajo (position:relative acá, absolute en el dropdown). */
      .tz-buscador-wrap {
        position: relative;
        width: 100%;
      }
      .tz-radar-input {
        width: 100%;
        box-sizing: border-box;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid rgba(43,232,255,0.35);
        /* Sólido (no el rgba(255,255,255,0.04) de antes) — este input
           vive SUPERPUESTO al mapa (RadarGlobal.jsx), no sobre el fondo
           oscuro parejo del resto de la app; casi transparente ahí
           volvía el texto ilegible contra las calles/tiles debajo. */
        background: var(--panel-solid);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-size: 15px;
      }
      /* Pill del destino ya elegido (HomePage.jsx) — reemplaza al input
         de búsqueda que vivía acá antes de mudarse adentro de
         <RadarGlobal/>; ahora solo muestra el resultado. */
      .tz-destino-actual-pill {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1 1 auto;
        min-width: 0;
        padding: 12px 16px;
        border-radius: 14px;
        border: 1px solid rgba(43,232,255,0.35);
        background: rgba(255,255,255,0.04);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-size: 13.5px;
      }
      .tz-destino-actual-pill svg { flex-shrink: 0; color: var(--cyan); }
      /* Destino elegido: 5 px más cerca del filtro de localidad (antes 10). */
      .tz-fila-saldo-localidad + .tz-destino-actual-pill,
      .tz-fila-localidad + .tz-destino-actual-pill { margin-top: -5px; }
      .tz-destino-actual-pill span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-destino-borrar {
        flex-shrink: 0;
        margin-left: auto;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        border: 1px solid rgba(255,84,112,0.45);
        background: rgba(255,84,112,0.1);
        color: var(--danger);
        cursor: pointer;
        padding: 0;
      }
      .tz-destino-borrar svg { color: var(--danger); }
      .tz-destino-borrar:hover { background: rgba(255,84,112,0.22); }
      .tz-radar-input::placeholder { color: var(--text-dim); }
      .tz-radar-input:focus {
        outline: none;
        border-color: var(--cyan);
        box-shadow: 0 0 0 1.5px var(--cyan), 0 0 20px rgba(43,232,255,0.3);
      }
      .tz-radar-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        padding: 15px;
        border-radius: 14px;
        border: none;
        background: linear-gradient(135deg, var(--cyan), var(--pink));
        color: #05030c;
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 14px;
        letter-spacing: 0.5px;
        cursor: pointer;
        box-shadow: 0 0 24px rgba(43,232,255,0.35), 0 0 24px rgba(255,47,158,0.25);
        transition: transform 0.15s, box-shadow 0.15s;
      }
      .tz-radar-btn:hover { transform: translateY(-1px); box-shadow: 0 0 30px rgba(43,232,255,0.5), 0 0 30px rgba(255,47,158,0.35); }
      .tz-radar-btn:active { transform: translateY(0); }
      @media (min-width: 480px) {
        .tz-radar-btn { width: auto; padding: 14px 22px; white-space: nowrap; }
      }
      /* Botón RADAR: texto blanco con glitch; en bucle, transición súper
         rápida de zoom: el texto se aleja (zoom out) y en su lugar se acerca
         (zoom in) un radar pequeño en CSS puro que da vueltas; después, al
         revés: el radar se aleja y vuelve el texto. */
      .tz-radar-btn {
        background: linear-gradient(135deg, #0a9fc0, #c2187e);
        color: #fff;
        overflow: hidden;
        /* Del ancho justo del contenido (texto + radar que sale), no de
           toda la fila. */
        width: auto;
        padding: 12px 22px;
      }
      .tz-radar-btn-anim { position: relative; display: inline-flex; align-items: center; justify-content: center; height: 22px; }
      .tz-radar-btn-texto {
        position: relative; z-index: 2; display: inline-block;
        color: #fff; font-family: 'Orbitron', sans-serif; font-weight: 800; font-size: 16px; letter-spacing: 3px;
        text-shadow: 0 0 10px rgba(255,255,255,0.55);
        animation: tz-radar-texto-zoom 6s linear infinite;
      }
      .tz-radar-btn-texto::before, .tz-radar-btn-texto::after {
        content: attr(data-texto); position: absolute; inset: 0; pointer-events: none; text-shadow: none;
      }
      .tz-radar-btn-texto::before { color: #2bf6ff; animation: tz-radar-glitch-a 3.2s steps(1) infinite; }
      .tz-radar-btn-texto::after { color: #ff3d9a; animation: tz-radar-glitch-b 3.2s steps(1) infinite; }
      @keyframes tz-radar-glitch-a {
        0%, 100% { transform: none; clip-path: inset(0 0 100% 0); }
        8% { transform: translate(-2px, -1px); clip-path: inset(10% 0 60% 0); }
        10% { transform: translate(2px, 1px); clip-path: inset(55% 0 15% 0); }
        12% { transform: none; clip-path: inset(0 0 100% 0); }
        57% { transform: translate(-3px, 0); clip-path: inset(30% 0 40% 0); }
        59% { transform: none; clip-path: inset(0 0 100% 0); }
      }
      @keyframes tz-radar-glitch-b {
        0%, 100% { transform: none; clip-path: inset(0 0 100% 0); }
        9% { transform: translate(2px, 1px); clip-path: inset(65% 0 5% 0); }
        11% { transform: translate(-2px, -1px); clip-path: inset(5% 0 70% 0); }
        13% { transform: none; clip-path: inset(0 0 100% 0); }
        58% { transform: translate(3px, 0); clip-path: inset(45% 0 25% 0); }
        60% { transform: none; clip-path: inset(0 0 100% 0); }
      }
      @keyframes tz-radar-texto-zoom {
        0%, 36% { opacity: 1; transform: scale(1); }
        38%, 74% { opacity: 0; transform: scale(0.1); }
        76% { opacity: 1; transform: scale(1.18); }
        78%, 100% { opacity: 1; transform: scale(1); }
      }
      .tz-radar-mini {
        position: absolute; z-index: 1; left: 50%; top: 50%; width: 26px; height: 26px; margin: -13px 0 0 -13px;
        border-radius: 50%; overflow: hidden;
        border: 1.5px solid rgba(255,255,255,0.9);
        background:
          radial-gradient(circle, transparent 0 31%, rgba(255,255,255,0.4) 32% 35%, transparent 36% 64%, rgba(255,255,255,0.4) 65% 68%, transparent 69%),
          linear-gradient(rgba(255,255,255,0.3), rgba(255,255,255,0.3)) center / 1px 100% no-repeat,
          linear-gradient(rgba(255,255,255,0.3), rgba(255,255,255,0.3)) center / 100% 1px no-repeat,
          rgba(5,3,12,0.55);
        box-shadow: 0 0 10px rgba(43,246,255,0.75);
        opacity: 0; transform: scale(0.1);
        animation: tz-radar-mini-zoom 6s linear infinite;
      }
      .tz-radar-mini-barrido {
        position: absolute; inset: 0; border-radius: 50%;
        background: conic-gradient(from 0deg, rgba(43,246,255,0.95), rgba(43,246,255,0.35) 18%, transparent 30%);
        animation: tz-radar-mini-gira 1s linear infinite;
      }
      .tz-radar-mini-punto {
        position: absolute; width: 4px; height: 4px; border-radius: 50%; top: 28%; left: 64%;
        background: #fff; box-shadow: 0 0 6px #2bf6ff;
        animation: tz-radar-mini-blip 1s ease-out infinite;
      }
      @keyframes tz-radar-mini-zoom {
        0%, 38% { opacity: 0; transform: scale(0.1); }
        40% { opacity: 1; transform: scale(1.25); }
        42%, 72% { opacity: 1; transform: scale(1); }
        74%, 100% { opacity: 0; transform: scale(0.1); }
      }
      @keyframes tz-radar-mini-gira { to { transform: rotate(360deg); } }
      @keyframes tz-radar-mini-blip {
        0%, 20% { opacity: 1; transform: scale(1); }
        70%, 100% { opacity: 0; transform: scale(0.4); }
      }
      /* Dropdown de sugerencias del Buscador Inteligente (Nominatim,
         ver useBuscadorDireccion.js) — flota debajo del input, no
         empuja el resto del layout. */
      .tz-buscador-dropdown {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        z-index: 30;
        max-height: 260px;
        overflow-y: auto;
        border-radius: 14px;
        background: var(--panel-solid);
        border: 1px solid rgba(43,232,255,0.35);
        box-shadow: 0 10px 30px rgba(0,0,0,0.4);
      }
      .tz-buscador-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 11px 14px;
        border: none;
        border-bottom: 1px solid var(--border-soft);
        background: transparent;
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-size: 13.5px;
        text-align: left;
        cursor: pointer;
      }
      .tz-buscador-item:last-child { border-bottom: none; }
      .tz-buscador-item:hover { background: rgba(43,232,255,0.1); }
      .tz-buscador-item svg { flex-shrink: 0; color: var(--cyan); }
      .tz-buscador-item span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      /* Dropdown personalizado (Dropdown.jsx) — reemplaza <select>
         nativos, misma estética que el input/dropdown del Buscador
         Inteligente de arriba. */
      .tz-dropdown { position: relative; width: 100%; }
      .tz-dropdown-trigger {
        width: 100%;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 14px 16px;
        border-radius: 14px;
        border: 1px solid rgba(43,232,255,0.35);
        background: rgba(255,255,255,0.04);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-size: 15px;
        text-align: left;
        cursor: pointer;
      }
      .tz-dropdown-trigger:focus {
        outline: none;
        border-color: var(--cyan);
        box-shadow: 0 0 0 1.5px var(--cyan), 0 0 20px rgba(43,232,255,0.3);
      }
      .tz-dropdown-trigger:disabled { opacity: 0.55; cursor: not-allowed; }
      .tz-dropdown-valor { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-dropdown-placeholder { color: var(--text-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-dropdown-chevron { flex-shrink: 0; color: var(--text-dim); transition: transform 0.15s ease; }
      .tz-dropdown-chevron-open { transform: rotate(180deg); }
      .tz-dropdown-list {
        position: absolute;
        top: calc(100% + 6px);
        left: 0;
        right: 0;
        z-index: 30;
        max-height: 260px;
        overflow-y: auto;
        margin: 0;
        padding: 0;
        list-style: none;
        border-radius: 14px;
        background: var(--panel-solid);
        border: 1px solid rgba(43,232,255,0.35);
        box-shadow: 0 10px 30px rgba(0,0,0,0.4);
      }
      .tz-dropdown-item { border-bottom: 1px solid var(--border-soft); }
      .tz-dropdown-item.tz-dropdown-item-activo { background: rgba(43,232,255,0.12); color: var(--cyan); }

      /* Desplegable propio en lugar de un <select> (Select.jsx): el botón
         toma la clase del select que reemplaza; acá solo el acomodo y la
         flecha. :where() = sin especificidad, la clase del select manda. */
      :where(.tz-dropdown-nativo) {
        font: inherit;
        color: inherit;
        background: transparent;
        border: 1px solid transparent;
      }
      .tz-dropdown-nativo {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        box-sizing: border-box;
        text-align: left;
        cursor: pointer;
        background-image: none !important;
        min-width: 0;
      }
      .tz-dropdown .tz-dropdown-nativo { padding-right: 10px; }
      .tz-dropdown-nativo:disabled { opacity: 0.55; cursor: not-allowed; }
      .tz-dropdown-nativo .tz-dropdown-chevron { color: currentColor; opacity: 0.75; }
      .tz-dropdown-nativo .tz-dropdown-valor,
      .tz-dropdown-nativo .tz-dropdown-placeholder { min-width: 0; }
      /* La lista flota sobre todo (portal con posición fija): no la recorta
         el scroll de un modal ni de una tabla. */
      .tz-dropdown-list.tz-dropdown-flotante {
        position: fixed;
        top: auto;
        right: auto;
        z-index: 10050;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
      }
      .tz-dropdown-item:disabled { opacity: 0.45; cursor: not-allowed; }
      .tz-buscador-empty {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        padding: 12px 14px;
        color: var(--text-dim);
        font-size: 13px;
      }
      /* Pin del destino elegido — mismo badge circular que los
         vehículos (.tz-radar-marker), pero dorado y más grande, para
         que se distinga de cualquier color de nivel_servicio. */
      .tz-radar-marker-destino {
        --tz-marker-color: #ffd700;
        font-size: 16px;
        background: rgba(20,13,40,0.9);
      }
      /* Bandera de meta animada (lib/banderaMeta.js): violeta eléctrico. */
      .tz-radar-marker-destino.tz-meta-bandera { --tz-marker-color: #c77dff; padding: 0; border-width: 1.5px;
        box-shadow: 0 0 10px #c77dff, 0 0 18px rgba(199,125,255,.55); animation: tz-meta-brillo 2.2s ease-in-out infinite; }
      .tz-meta-bandera-svg { width: 20px; height: 20px; display: block; overflow: visible; filter: drop-shadow(0 0 2px rgba(199,125,255,.9)); }
      @keyframes tz-meta-brillo { 0%, 100% { box-shadow: 0 0 8px #c77dff, 0 0 14px rgba(199,125,255,.45); } 50% { box-shadow: 0 0 14px #d9a6ff, 0 0 26px rgba(199,125,255,.8); } }
      /* El cliente compartiendo su ubicación en vivo (en vez de la banderita). */
      .tz-radar-marker-destino.tz-entrega-cliente-vivo {
        --tz-marker-color: #39ffac;
        animation: tz-entrega-cliente-pulso 1.8s ease-out infinite;
      }
      @keyframes tz-entrega-cliente-pulso {
        0% { box-shadow: 0 0 0 0 rgba(57,255,172,0.6); }
        100% { box-shadow: 0 0 0 14px rgba(57,255,172,0); }
      }

      /* ---------- TABS ---------- */
      .tz-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 22px;
      }
      .tz-tab {
        flex: 1 1 calc(50% - 5px);
        min-width: 0;
        box-sizing: border-box;
        padding: 13px 10px;
        border-radius: 12px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.02);
        color: var(--text-dim);
        font-family: 'Orbitron', sans-serif;
        font-size: 11.5px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .tz-tab:hover { border-color: rgba(43,232,255,0.4); color: var(--text); }
      .tz-tab-active {
        background: var(--cyan);
        color: #06131a;
        border-color: var(--cyan);
        box-shadow: 0 0 22px rgba(43,232,255,0.45);
      }

      /* ---- Tab "COMBOS": tratamiento neón exclusivo (fondo amarillo +
         pulsación + shimmer que recorre el borde) para invitar al
         click — matchea por nombre de categoría en CatalogPage/App.jsx,
         no por posición, así que sigue funcionando aunque se reordenen
         las categorías (punto 3 del pedido). */
      .tz-tab-combos {
        position: relative;
        overflow: hidden;
        color: #241b00;
        background: linear-gradient(135deg, #fff35c, #ffd60a);
        border-color: #ffe066;
        animation: tz-tab-combos-pulse 1.8s ease-in-out infinite;
      }
      .tz-tab-combos:hover { color: #241b00; border-color: #ffe066; }
      .tz-tab-combos::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.7) 50%, transparent 70%);
        transform: translateX(-120%);
        animation: tz-tab-combos-shimmer 2.6s ease-in-out infinite;
      }
      .tz-tab-combos.tz-tab-active {
        background: linear-gradient(135deg, #ffe066, #ffb400);
        border-color: #fff35c;
        box-shadow: 0 0 26px rgba(255,214,10,0.75);
      }
      @keyframes tz-tab-combos-pulse {
        0%, 100% { box-shadow: 0 0 10px rgba(255,214,10,0.5); }
        50% { box-shadow: 0 0 22px rgba(255,214,10,0.95); }
      }
      @keyframes tz-tab-combos-shimmer {
        0% { transform: translateX(-120%); }
        55%, 100% { transform: translateX(120%); }
      }

      /* ---------- GROUPS / PRODUCTS ---------- */
      .tz-group { margin-bottom: 26px; }
      .tz-group-heading {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 14px;
      }
      .tz-badge {
        background: var(--yellow);
        color: #16190a;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 13px;
        padding: 6px 10px;
        border-radius: 8px;
        box-shadow: 0 0 16px rgba(215,255,59,0.4);
      }
      .tz-group-heading h2 {
        margin: 0;
        font-family: 'Orbitron', sans-serif;
        font-size: 15px;
        letter-spacing: 0.03em;
        text-transform: uppercase;
      }

      .tz-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }

      /* ---- TaxiP: Directorio de Conductores (admin) — grilla propia,
         separada de .tz-grid (que comparten el catálogo público y la
         Home del pasajero). .tz-grid usa auto-fit/minmax en escritorio,
         que en monitores anchos cae en 4 columnas y aplasta la tarjeta
         cuando se abre el panel de editar/ajustar saldo — acá se fija
         en 3 columnas siempre a partir de 1024px, sin autofit. ---- */
      .tz-directorio-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }
      @media (min-width: 768px) {
        .tz-directorio-grid { grid-template-columns: repeat(2, 1fr); gap: 16px; }
      }
      @media (min-width: 1024px) {
        .tz-directorio-grid { grid-template-columns: repeat(3, 1fr); gap: 18px; }
      }

      .tz-card {
        position: relative;
        cursor: pointer;
        border-radius: 16px;
        min-width: 0;
        box-sizing: border-box;
        padding: 18px;
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, rgba(43,232,255,0.55), rgba(255,47,158,0.5)) border-box;
        border: 1px solid transparent;
        transition: transform 0.12s ease, box-shadow 0.15s ease;
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-height: 148px;
        /* #root (index.css, plantilla de Vite) hereda text-align:center a
           todo el árbol; sin este reset, texto corto como la descripción
           de variante ("600ml") queda centrado dentro de la tarjeta en
           vez de pegado a la izquierda debajo del nombre. */
        text-align: left;
      }
      .tz-card:hover { transform: translateY(-2px); }

      /* ---- Módulo de Imágenes: CUADRADO perfecto de tamaño FIJO al
         costado izquierdo de la tarjeta (ver .tz-card-row, que ahora
         centra verticalmente con align-items:center) — nunca un
         rectángulo ni 'width:100%' arriba (eso deformaba/achicaba mal).
         Base oscura pero NO negro puro (a pedido: "mezcla los colores
         sobre una base ligeramente más clara") para que el glow de la
         capa Aurora de abajo tenga contra qué contrastar sin quemar la
         vista. 'position:relative' es obligatorio acá (no solo en el
         modificador -editable): es el ancla de las 2 capas absolutas
         de abajo. */
      .tz-product-image {
        position: relative;
        width: 144px;
        height: 144px;
        flex-shrink: 0;
        border-radius: 14px;
        overflow: hidden;
        background: #14101f;
        border: 1px solid var(--border-soft);
        --mouse-x: 50%;
        --mouse-y: 50%;
      }
      /* Capa trasera (z-index 0): "Mesh Gradient" tipo Aurora — 3
         manchas radiales (cyan/fucsia/amarillo) con bordes MUY
         difuminados (varios stops de color hasta transparent, en vez
         de un filter:blur real) que se desplazan rápido y en bucle.
         Evité 'filter: blur()' a propósito: con muchas tarjetas
         visibles a la vez en la grilla, un blur por tarjeta es
         bastante más pesado para el navegador que gradientes con
         degradé suave — el resultado visual es prácticamente el mismo.
         Solo se anima 'background-position' (ease-in-out), así el
         movimiento se siente fluido y nunca parpadea. */
      .tz-product-image-particles {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        background-image:
          radial-gradient(circle at 20% 25%, rgba(43,232,255,0.65) 0%, rgba(43,232,255,0.22) 32%, transparent 62%),
          radial-gradient(circle at 80% 30%, rgba(255,47,158,0.6) 0%, rgba(255,47,158,0.2) 34%, transparent 64%),
          radial-gradient(circle at 50% 85%, rgba(215,255,59,0.5) 0%, rgba(215,255,59,0.16) 34%, transparent 64%);
        background-size: 200% 200%;
        animation: tz-aurora-drift 5s ease-in-out infinite alternate;
      }
      /* ---- TaxiP: Home del pasajero — mismo Aurora/Mesh Gradient de
         arriba (misma forma, mismo tz-aurora-drift), pero con la
         paleta condicionada al estado del conductor en vez de fija:
         verde/cyan si 'activo' (libre), naranja/rojo/fucsia si
         'ocupado' (en carrera) — pedido explícito del enunciado. Capa
         separada (ConductorImage.jsx) en vez de reusar
         .tz-product-image-particles con un color fijo por props: acá
         el color depende de datos (estado), no de una prop estática. */
      .tz-driver-image-particles {
        position: absolute;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        background-size: 200% 200%;
        animation: tz-aurora-drift 5s ease-in-out infinite alternate;
      }
      .tz-driver-image-particles[data-estado="activo"] {
        background-image:
          radial-gradient(circle at 20% 25%, rgba(57,255,176,0.65) 0%, rgba(57,255,176,0.22) 32%, transparent 62%),
          radial-gradient(circle at 80% 30%, rgba(43,232,255,0.6) 0%, rgba(43,232,255,0.2) 34%, transparent 64%),
          radial-gradient(circle at 50% 85%, rgba(43,232,255,0.4) 0%, rgba(43,232,255,0.14) 34%, transparent 64%);
      }
      .tz-driver-image-particles[data-estado="ocupado"] {
        background-image:
          radial-gradient(circle at 20% 25%, rgba(255,149,0,0.65) 0%, rgba(255,149,0,0.22) 32%, transparent 62%),
          radial-gradient(circle at 80% 30%, rgba(255,84,112,0.6) 0%, rgba(255,84,112,0.2) 34%, transparent 64%),
          radial-gradient(circle at 50% 85%, rgba(255,47,158,0.5) 0%, rgba(255,47,158,0.16) 34%, transparent 64%);
      }
      @keyframes tz-aurora-drift {
        0% { background-position: 10% 15%; }
        50% { background-position: 70% 55%; }
        100% { background-position: 30% 80%; }
      }
      /* Capa intermedia (z-index 1): sigue al cursor vía --mouse-x/
         --mouse-y (seteadas en JS por ProductImage.jsx en onMouseMove,
         mutación directa del DOM — ver el componente). En reposo es
         invisible (opacity 0); al pasar el mouse aparece un glow
         blanco/cyan centrado en el cursor con mix-blend-mode:
         color-dodge, que "quema"/empuja los colores del Aurora de
         abajo como si el cursor agitara un líquido luminoso. Sin
         'pointer-events' propios: no debe robarle el hover al padre.

         CRÍTICO: la 'transition' de acá NUNCA debe tocar --mouse-x/
         --mouse-y (ni top/left/transform si el día de mañana se migra
         a esa técnica) — eso fue justo lo que causaba el retraso
         perceptible al mover el mouse: cada frame el navegador
         animaba HACIA la nueva posición en vez de pintarla al
         instante. Solo 'opacity' anima (entrada/salida del hover); la
         posición responde 1:1 con el cursor, cero latencia. */
      .tz-product-image-liquid {
        position: absolute;
        inset: 0;
        z-index: 1;
        pointer-events: none;
        background-image: radial-gradient(
          circle at var(--mouse-x) var(--mouse-y),
          rgba(255,255,255,0.95) 0%,
          rgba(43,232,255,0.65) 22%,
          transparent 55%
        );
        mix-blend-mode: color-dodge;
        opacity: 0;
        transition: opacity 0.4s ease;
      }
      .tz-product-image:hover .tz-product-image-liquid { opacity: 1; }
      /* Capa delantera (z-index 10): la foto del producto (PNG con
         fondo removido por la IA, o cualquier foto normal) SIEMPRE en
         object-contain — nunca cover, se vería recortada/estirada — con
         un poco de padding para que no choque contra los bordes del
         cuadro. Drop-shadow natural (ya no un halo negro pesado: el
         fondo ahora es luz suave, no una fiesta de láseres) — solo
         separa el producto del glow de atrás con un toque 3D. */
      .tz-product-image-cutout {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        padding: 8px;
        z-index: 10;
        filter: drop-shadow(0 8px 10px rgba(0,0,0,0.5));
      }
      .tz-product-image-placeholder {
        position: relative;
        z-index: 10;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-dim);
        opacity: 0.6;
      }
      .tz-product-image-editable {
        cursor: pointer;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      .tz-product-image-editable:hover {
        border-color: var(--cyan);
        box-shadow: 0 0 14px rgba(43,232,255,0.3);
      }
      .tz-product-image-edit-badge {
        position: absolute;
        bottom: 6px;
        right: 6px;
        z-index: 20;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background: rgba(10,7,20,0.75);
        border: 1px solid var(--cyan);
        color: var(--cyan);
      }
      /* Versión compacta: mini imagen por variante dentro del modal
         "¿Qué variante?" (tz-variant-card). Tamaño fijo pequeño +
         flex-shrink:0 para que, sumada a tz-variant-card-info
         (min-width:0; flex:1 1 0%) y tz-variant-card-actions
         (flex-shrink:0), los 3 bloques (imagen | info | %,lápiz,+)
         siempre quepan en una fila incluso en celulares angostos —
         mismo criterio ya usado para no empujar botones fuera de la
         tarjeta principal. */
      .tz-product-image-sm {
        width: 48px;
        height: 48px;
        border-radius: 10px;
      }
      .tz-product-image-edit-badge-sm {
        width: 16px;
        height: 16px;
        bottom: 2px;
        right: 2px;
      }
      /* Mostrador público (CatalogPage): mismas tarjetas que el Admin,
         pero sin gesto de clic — nada de mano/pointer ni levante al
         pasar el mouse, para no insinuar una interacción que no existe. */
      .tz-card-readonly { cursor: default; }
      .tz-card-readonly:hover { transform: none; }
      .tz-card-checked {
        box-shadow: 0 0 0 1.5px var(--cyan), 0 0 26px rgba(43,232,255,0.35);
      }
      .tz-card-disabled {
        cursor: not-allowed;
        opacity: 0.45;
        filter: grayscale(0.4);
      }
      .tz-card-disabled:hover { transform: none; }

      .tz-card-star {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, rgba(215,255,59,0.9), rgba(215,255,59,0.35)) border-box;
        box-shadow: 0 0 0 1.5px var(--yellow), 0 0 30px rgba(215,255,59,0.4);
      }
      .tz-card-star.tz-card-checked {
        box-shadow: 0 0 0 1.5px var(--yellow), 0 0 8px var(--cyan) inset, 0 0 30px rgba(215,255,59,0.45);
      }

      /* ---- TaxiP: glow de tarjeta por conductores.nivel_servicio —
         mismo truco de borde-gradiente que .tz-card-star de arriba
         (fondo + borde en dos capas via background-clip: padding-box/
         border-box), estático (sin pulsar, a diferencia de los combos)
         porque acá no es una oferta puntual sino una clasificación
         permanente del conductor. "economico" no tiene regla propia:
         se queda con el borde gris default de .tz-card. ---- */
      .tz-card[data-nivel="vip"] {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, #ffd700, #ff9f00) border-box;
        border-color: transparent;
        box-shadow: 0 0 0 1.5px #ffd700, 0 0 26px rgba(255,215,0,0.35);
      }
      .tz-card[data-nivel="premium"] {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, var(--pink), #ff85cf) border-box;
        border-color: transparent;
        box-shadow: 0 0 0 1.5px var(--pink), 0 0 26px rgba(255,47,158,0.35);
      }
      .tz-card[data-nivel="ejecutivo"] {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, var(--cyan), #8fe9ff) border-box;
        border-color: transparent;
        box-shadow: 0 0 0 1.5px var(--cyan), 0 0 24px rgba(43,232,255,0.32);
      }

      /* ---- Combos: glow amarillo "sensacionalista" para que resalten
         como ofertas en la grilla, con una pulsación sutil (no un
         parpadeo agresivo) que invite a mirarlos dos veces. Va DESPUÉS
         de tz-card-star para ganarle el box-shadow/background si un
         combo también fuera "Estrella" — dos glows a la vez ilegibles
         no suman nada, se prioriza el del combo. ---- */
      .tz-card-combo {
        border-color: transparent;
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, rgba(255,225,0,0.95), rgba(255,153,0,0.55)) border-box;
        animation: tz-card-combo-glow 2.4s ease-in-out infinite;
      }
      @keyframes tz-card-combo-glow {
        0%, 100% { box-shadow: 0 0 14px rgba(255,225,0,0.45), 0 0 28px rgba(255,225,0,0.18); }
        50% { box-shadow: 0 0 24px rgba(255,225,0,0.8), 0 0 42px rgba(255,225,0,0.35); }
      }

      /* ---- TaxiP: /conductor — botón gigante de estado (activo/
         ocupado), el único control que le importa a esta pantalla.
         Mismo lenguaje de glow pulsante que .tz-card-combo de arriba,
         solo que el color depende del estado en vez de ser siempre
         amarillo: verde+cyan si activo (libre), naranja+rojo si
         ocupado (en carrera) — pedido explícito del enunciado. ---- */
      .tz-estado-toggle {
        /* Antes 78vw/300px con un blur de hasta 84px: en mobile no
           quedaba margen dentro del padding de .tz-main (que además
           tiene overflow-x:hidden), así que el glow se recortaba en
           una línea recta — "marco cuadrado" sobre un botón redondo.
           Botón más chico + blur tope más bajo = el resplandor entero
           cabe dentro del padding incluso en un viewport angosto. */
        width: min(58vw, 230px);
        aspect-ratio: 1 / 1;
        border-radius: 50%;
        margin: 28px auto 8px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        border: 3px solid var(--border-soft);
        cursor: pointer;
        background: var(--panel-solid);
        transition: transform 0.12s ease;
      }
      .tz-estado-toggle:active { transform: scale(0.96); }
      .tz-estado-toggle:disabled { opacity: 0.6; cursor: wait; }
      .tz-estado-toggle[data-estado="activo"] {
        border-color: var(--green);
        animation: tz-estado-glow-activo 2.2s ease-in-out infinite;
      }
      .tz-estado-toggle[data-estado="ocupado"] {
        border-color: var(--orange);
        animation: tz-estado-glow-ocupado 2.2s ease-in-out infinite;
      }
      @keyframes tz-estado-glow-activo {
        0%, 100% { box-shadow: 0 0 12px rgba(57,255,176,0.45), 0 0 20px rgba(43,232,255,0.22); }
        50% { box-shadow: 0 0 20px rgba(57,255,176,0.8), 0 0 32px rgba(43,232,255,0.4); }
      }
      @keyframes tz-estado-glow-ocupado {
        0%, 100% { box-shadow: 0 0 12px rgba(255,149,0,0.45), 0 0 20px rgba(255,84,112,0.22); }
        50% { box-shadow: 0 0 20px rgba(255,149,0,0.8), 0 0 32px rgba(255,84,112,0.4); }
      }
      .tz-estado-toggle-label {
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 24px;
        letter-spacing: 0.04em;
      }
      .tz-estado-toggle[data-estado="activo"] .tz-estado-toggle-label { color: var(--green); }
      .tz-estado-toggle[data-estado="ocupado"] .tz-estado-toggle-label { color: var(--orange); }
      /* Paywall del Conductor — pisa el glow verde/naranja de arriba
         sin importar data-estado: selectores combinados (misma
         especificidad que esos, pero calzan los dos) + !important solo
         en el color del label, que es lo único que de verdad lo
         necesita para ganarle a las reglas por data-estado. */
      .tz-estado-toggle.tz-estado-toggle-bloqueado,
      .tz-estado-toggle.tz-estado-toggle-bloqueado[data-estado="activo"],
      .tz-estado-toggle.tz-estado-toggle-bloqueado[data-estado="ocupado"] {
        border-color: var(--danger);
        background: rgba(255,84,112,0.12);
        animation: none;
        box-shadow: 0 0 16px rgba(255,84,112,0.5);
        cursor: not-allowed;
        opacity: 0.85;
      }
      .tz-estado-toggle-bloqueado .tz-estado-toggle-label { color: var(--danger) !important; }
      .tz-estado-toggle-hint {
        font-family: 'Rajdhani', sans-serif;
        font-weight: 600;
        font-size: 12.5px;
        color: var(--text-dim);
        /* Siempre dentro del círculo: en dos líneas, parejas. */
        max-width: 68%;
        line-height: 1.25;
        text-align: center;
        text-wrap: balance;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      /* Cabecera del chat: nombre | estrellas, y abajo estado | etiqueta
         (la etiqueta centrada debajo de las estrellas). */
      .tz-chat-cab-datos { display: grid; grid-template-columns: auto auto; justify-content: start; align-items: center;
        column-gap: 8px; row-gap: 3px; min-width: 0; }
      .tz-chat-cab-datos > strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-chat-cab-estrellas, .tz-chat-cab-etiqueta { display: flex; justify-content: center; line-height: 1; }
      .tz-chat-cab-datos > small { display: block; font-size: 11px; color: var(--text-dim); }
      /* Tarifas: una sola encuesta a la vez. */
      .tz-chat-oferta-espera {
        margin: 2px 0 0; text-align: center; font-size: 12px; font-weight: 700; color: var(--yellow);
        animation: tz-oferta-espera 1.6s ease-in-out infinite;
      }
      @keyframes tz-oferta-espera { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
      /* Lista vertical (una fila por ingrediente) — mismo tamaño/peso
         que .tz-card-detail (la descripción de cualquier producto
         normal), no un tamaño reducido aparte, para que un combo no
         se vea "más chico" que el resto de las tarjetas. */
      .tz-combo-ingredients-list {
        list-style: none;
        margin: 4px 0 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .tz-combo-ingredient-row {
        font-size: 13px;
        font-weight: 600;
        color: var(--text-dim);
        overflow-wrap: anywhere;
      }

      /* Lápiz de precio: solo admin, vive EN EL FLUJO normal junto al
         checkbox de selección (mismo wrapper .tz-card-top-actions),
         no flotando encima — position:absolute lo hacía superponerse
         con el checkbox porque los dos "querían" la misma esquina. */
      .tz-card-top-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .tz-card-edit-price-btn {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.08);
        color: var(--cyan);
        cursor: pointer;
      }
      .tz-card-edit-price-btn:hover { background: rgba(43,232,255,0.2); }
      /* Botón de Descuento: mismo tamaño/posición que el lápiz de
         precio (vive justo a su izquierda), en rosa neón para
         distinguirlo a simple vista. Estado "activo" (ya tiene un
         descuento aplicado) queda relleno en vez de solo el borde. */
      .tz-card-discount-btn {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.08);
        color: var(--pink);
        cursor: pointer;
      }
      .tz-card-discount-btn:hover { background: rgba(255,47,158,0.2); }
      .tz-card-discount-btn-active {
        background: rgba(255,47,158,0.28);
        border-color: var(--pink);
        box-shadow: 0 0 10px rgba(255,47,158,0.4);
      }
      .tz-star-ribbon {
        position: absolute;
        top: -13px;
        left: 18px;
        display: flex;
        align-items: center;
        gap: 5px;
        background: var(--yellow);
        color: #16190a;
        font-family: 'Orbitron', sans-serif;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.08em;
        padding: 5px 10px 4px;
        border-radius: 7px 7px 0 0;
        box-shadow: 0 0 16px rgba(215,255,59,0.55);
      }

      /* Fila horizontal: imagen (cuadrado fijo, .tz-product-image) a la
         izquierda + el resto del contenido de la tarjeta (título,
         descripción, ingredientes, stock, precio, botones) en
         .tz-card-main a la derecha — reemplaza el layout anterior
         donde la imagen iba arriba ocupando todo el ancho. Todo lo que
         antes vivía directo dentro de .tz-card (tz-card-top +
         tz-card-bottom) ahora vive dentro de tz-card-main SIN tocar su
         propia alineación interna (precio/acciones siguen a la
         derecha exactamente igual que antes). */
      .tz-card-row { display: flex; align-items: center; gap: 16px; }
      .tz-card-main {
        flex: 1 1 0%;
        min-width: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 14px;
      }
      .tz-card-top { display: flex; justify-content: space-between; gap: 10px; }
      /* flex-basis 0 (no 'auto'): el bloque de nombre+detalle arranca
         en 0 y crece solo hasta el espacio que sobra, en vez de pedir
         su ancho de contenido completo antes de repartir — así nunca
         empuja a tz-card-top-actions (%, lápiz, checkbox) fuera del
         ancho de la tarjeta en pantallas angostas. min-width:0 permite
         que el texto se achique por debajo del "ancho de contenido"
         normal y haga wrap en vez de forzar overflow. */
      .tz-card-info { min-width: 0; flex: 1 1 0%; }
      .tz-combo {
        display: block;
        font-family: 'Orbitron', sans-serif;
        font-size: 10.5px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--cyan);
        margin-bottom: 6px;
      }
      .tz-card-name {
        margin: 0;
        font-size: 18px;
        font-weight: 700;
        line-height: 1.25;
        overflow-wrap: anywhere;
      }
      .tz-name-plus {
        color: var(--green);
        text-shadow: 0 0 8px rgba(57,255,176,0.6);
        font-weight: 700;
      }
      .tz-card-detail {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--text-dim);
        font-weight: 600;
      }

      .tz-checkbox {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        border-radius: 8px;
        border: 1.5px solid rgba(255,255,255,0.25);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #06131a;
      }
      .tz-checkbox-on {
        background: var(--cyan);
        border-color: var(--cyan);
        box-shadow: 0 0 14px rgba(43,232,255,0.6);
      }

      .tz-card-bottom {
        /* Antes 'margin-top: auto' empujaba este bloque hasta el
           fondo de la tarjeta (para alinear precios entre tarjetas de
           distinta altura), pero dejaba un hueco vacío enorme cuando
           el bloque de arriba (nombre + detalle) era corto — ej. las
           tarjetas maestras agrupadas ("Hey FIT" + "X variantes").
           Sin 'auto', queda pegado justo debajo, usando el mismo gap
           que ya separa al resto de los hijos de .tz-card. */
        display: flex;
        flex-direction: column;
        gap: 10px;
        border-top: 1px dashed rgba(255,255,255,0.12);
        padding-top: 12px;
      }
      .tz-card-stockrow { display: flex; }
      .tz-tag {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        padding: 4px 9px;
        border-radius: 999px;
        text-transform: uppercase;
      }
      .tz-tag-ok { color: var(--cyan); background: rgba(43,232,255,0.12); }
      .tz-tag-warn { color: var(--yellow); background: rgba(215,255,59,0.12); }
      .tz-tag-danger { color: var(--danger); background: rgba(255,84,112,0.14); }

      /* ---- Fase 2 "Inventario Inteligente": tarjeta maestra agrupada
         + modal de selección de variante ---- */
      .tz-card-group { border-style: dashed; }
      .tz-variant-modal { max-width: 420px; text-align: center; }
      .tz-variant-modal h2 { margin: 0 0 2px; }
      .tz-variant-modal-subtitle {
        color: var(--text-dim);
        font-size: 13px;
        margin: 0 0 16px;
      }
      .tz-variant-grid {
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-height: 60vh;
        overflow-y: auto;
        padding-right: 2px;
      }
      /* Cada variante ahora es un contenedor NO clicable (antes era un
         <button> entero que agregaba y cerraba el modal de una): a la
         izquierda la info, a la derecha una columna vertical de 3
         botones (Descuento / Editar precio / Agregar) — así el cajero
         puede seleccionar varias variantes distintas sin que el modal
         se cierre en cada click. */
      .tz-variant-card {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 14px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.04);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        text-align: left;
        transition: border-color 0.15s, background 0.15s;
      }
      .tz-variant-card-selected {
        border-color: var(--cyan);
        background: rgba(43,232,255,0.08);
        box-shadow: 0 0 0 1.5px var(--cyan);
      }
      .tz-variant-btn-disabled {
        cursor: not-allowed;
        opacity: 0.45;
        filter: grayscale(0.4);
      }
      .tz-variant-card-info {
        flex: 1 1 0%;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .tz-variant-btn-label {
        font-size: 15px;
        font-weight: 700;
        overflow-wrap: anywhere;
      }
      .tz-variant-btn-price {
        font-size: 13px;
        color: var(--text-dim);
      }
      .tz-variant-card-actions {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tz-variant-add-btn {
        position: relative;
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid var(--cyan);
        background: rgba(43,232,255,0.12);
        color: var(--cyan);
        cursor: pointer;
      }
      .tz-variant-add-btn:hover:not(:disabled) { background: rgba(43,232,255,0.28); }
      .tz-variant-add-btn:disabled { cursor: not-allowed; opacity: 0.4; }
      .tz-variant-add-qty {
        position: absolute;
        top: -6px;
        right: -6px;
        min-width: 15px;
        height: 15px;
        padding: 0 3px;
        border-radius: 999px;
        background: var(--pink);
        color: #16041a;
        font-family: 'Orbitron', sans-serif;
        font-size: 9px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      /* ---- Refactor de variantes v2: dots de color, chips de
         variedad y el selector de color reutilizable (ColorPicker) ---- */
      .tz-variant-dots {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .tz-variant-dot {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        border: 1px solid rgba(255,255,255,0.35);
        display: inline-block;
        flex-shrink: 0;
      }
      /* Variante puntual en 0 dentro de una tarjeta maestra: borde rojo
         + parpadeo — visible aun si el color de la variante es
         parecido al del resto (ej. dos verdes distintos). */
      .tz-variant-dot-soldout {
        border: 2px solid var(--danger);
        animation: tz-dot-pulse 1.4s ease-in-out infinite;
      }
      @keyframes tz-dot-pulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(255,84,112,0.55); }
        50% { box-shadow: 0 0 0 4px rgba(255,84,112,0); }
      }
      .tz-variant-dot-inline {
        width: 9px;
        height: 9px;
        margin-right: 6px;
        vertical-align: middle;
      }

      .tz-variedades-quickadd {
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px dashed var(--border-soft);
      }
      .tz-variant-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 8px 0 12px;
      }
      .tz-variant-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.04);
        color: var(--text);
        font-size: 12.5px;
        font-family: 'Rajdhani', sans-serif;
        cursor: pointer;
      }
      .tz-variant-chip:hover { background: rgba(255,255,255,0.09); }

      .tz-color-picker { margin: 8px 0; }
      .tz-color-swatches {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 6px;
      }
      .tz-color-swatch {
        width: 26px;
        height: 26px;
        border-radius: 50%;
        border: 2px solid transparent;
        cursor: pointer;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.1s, border-color 0.15s;
      }
      .tz-color-swatch:hover { transform: scale(1.1); }
      .tz-color-swatch-active {
        border-color: var(--text);
        box-shadow: 0 0 0 2px rgba(255,255,255,0.15);
      }
      .tz-color-swatch-custom {
        position: relative;
        overflow: hidden;
        background: rgba(255,255,255,0.06);
        border: 2px dashed var(--border-soft);
        color: var(--text-dim);
      }
      .tz-color-swatch-custom input[type="color"] {
        position: absolute;
        inset: -6px;
        width: calc(100% + 12px);
        height: calc(100% + 12px);
        opacity: 0;
        cursor: pointer;
        border: none;
        padding: 0;
      }

      .tz-card-priceqty {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .tz-price-block { display: flex; flex-direction: column; align-items: flex-end; margin-left: auto; }
      .tz-price-label {
        font-size: 10px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--text-dim);
      }
      .tz-price {
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 21px;
        color: var(--pink);
        text-shadow: 0 0 16px rgba(255,47,158,0.5);
      }

      /* ---- Motor de descuentos: precio tachado + precio final +
         badge -X%, tanto en la tarjeta de producto como en el carrito
         (CartRow reusa .tz-discount-badge con un modificador inline). */
      .tz-price-original {
        font-family: 'Rajdhani', sans-serif;
        font-size: 12px;
        font-weight: 700;
        color: var(--text-dim);
        text-decoration: line-through;
      }
      .tz-price-discounted { color: var(--green); text-shadow: 0 0 16px rgba(57,255,176,0.5); }
      .tz-discount-badge {
        font-family: 'Orbitron', sans-serif;
        font-size: 10px;
        font-weight: 800;
        color: #16190a;
        background: var(--green);
        padding: 2px 6px;
        border-radius: 6px;
        box-shadow: 0 0 10px rgba(57,255,176,0.5);
      }
      .tz-discount-badge-inline { margin-left: 6px; vertical-align: middle; }

      .tz-qty-stepper {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(255,255,255,0.04);
        border: 1px solid var(--border-soft);
        border-radius: 999px;
        padding: 4px 10px;
      }
      .tz-qty-stepper button {
        width: 22px;
        height: 22px;
        border-radius: 50%;
        border: none;
        background: rgba(255,255,255,0.08);
        color: var(--text);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .tz-qty-stepper button:disabled { opacity: 0.3; cursor: not-allowed; }
      .tz-qty-stepper span {
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        min-width: 16px;
        text-align: center;
      }

      @keyframes tz-drop-in {
        from { opacity: 0; transform: translateY(-6px); }
        to { opacity: 1; transform: translateY(0); }
      }

      /* ---------- MODAL DE DESCUENTO ---------- */
      .tz-discount-type-toggle {
        display: flex;
        gap: 8px;
        margin-bottom: 14px;
      }
      .tz-discount-type-toggle .tz-tab { flex: 1 1 50%; }
      .tz-discount-preview {
        margin: 10px 0 0;
        font-size: 13px;
        color: var(--text-dim);
      }
      .tz-discount-preview strong { color: var(--green); font-size: 16px; }

      /* ---------- MODAL GLOBAL DE MÉTODOS DE PAGO ---------- */
      .tz-method-totals {
        display: flex;
        gap: 10px;
      }
      .tz-method-total {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        background: rgba(255,255,255,0.04);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 10px 8px;
      }
      .tz-method-total span {
        font-size: 10.5px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-dim);
        font-weight: 700;
      }
      .tz-method-total strong {
        font-family: 'Orbitron', sans-serif;
        font-size: 16px;
        font-weight: 800;
      }

      .tz-add-entry-toggle { justify-content: center; }
      .tz-add-entry {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
        border: 1px dashed var(--border-soft);
        border-radius: 12px;
        animation: tz-drop-in 0.15s ease;
      }
      .tz-add-entry-actions {
        display: flex;
        gap: 8px;
      }
      .tz-add-entry-actions .tz-camera-cancel { flex: 1; }
      .tz-add-entry-actions .tz-payment-save { flex: 2; margin-top: 0; }

      /* Tarjeta de oferta de reparto: relative para que la barra de
         los 30s (abajo, absolute) se apoye en su propio borde. */
      .tz-oferta-card { position: relative; overflow: hidden; padding-bottom: 16px; }
      /* Solicitudes del conductor (SolicitudesFlotantes.jsx): botón abajo a
         la derecha; abierto, difumina la pantalla y muestra la lista. */
      .tz-solflot-btn { position: fixed; z-index: 3200; right: 16px; bottom: calc(18px + env(safe-area-inset-bottom, 0px));
        width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
        color: #05080f; background: #39ffb0; border: 0; box-shadow: 0 0 22px rgba(57,255,176,0.7), 0 8px 22px rgba(0,0,0,0.5);
        animation: tz-solflot-in .55s cubic-bezier(.34,1.56,.64,1) both, tz-solflot-late 2.4s 1s ease-in-out infinite;
        transition: transform .35s cubic-bezier(.34,1.56,.64,1), background .3s ease, color .3s ease; }
      .tz-solflot-btn:active { transform: scale(.88); }
      .tz-solflot-btn.is-nueva { animation: tz-solflot-in .55s cubic-bezier(.34,1.56,.64,1) both, tz-solflot-tiembla .6s .2s ease-in-out 2, tz-solflot-late 2.4s 1.6s ease-in-out infinite; }
      .tz-solflot-btn.is-abierto { color: #39ffb0; background: rgba(12,9,24,0.95); box-shadow: 0 0 0 1.5px #39ffb0, 0 0 22px rgba(57,255,176,0.5); animation: none; transform: rotate(90deg); }
      @keyframes tz-solflot-in { from { opacity: 0; transform: scale(.3) rotate(-30deg); } to { opacity: 1; transform: none; } }
      @keyframes tz-solflot-late { 50% { box-shadow: 0 0 34px rgba(57,255,176,0.95), 0 8px 22px rgba(0,0,0,0.5); } }
      @keyframes tz-solflot-tiembla { 0%, 100% { rotate: 0deg; } 20% { rotate: -16deg; } 40% { rotate: 14deg; } 60% { rotate: -10deg; } 80% { rotate: 6deg; } }
      .tz-solflot-n { position: absolute; top: -4px; right: -4px; min-width: 21px; height: 21px; padding: 0 6px; box-sizing: border-box; border-radius: 999px;
        display: grid; place-items: center; font-size: 11.5px; font-weight: 900; color: #fff; background: #ff2f9e; box-shadow: 0 0 10px rgba(255,47,158,0.8); }
      .tz-solflot-fondo { position: fixed; inset: 0; z-index: 3100; background: rgba(5,3,12,0.5); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        animation: tz-solflot-fondo .35s ease both; }
      @keyframes tz-solflot-fondo { from { opacity: 0; } to { opacity: 1; } }
      .tz-solflot-panel { position: fixed; z-index: 3150; right: 16px; bottom: calc(84px + env(safe-area-inset-bottom, 0px)); width: min(340px, calc(100vw - 32px));
        max-height: calc(100dvh - 140px); overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 8px;
        font-family: 'Rajdhani', sans-serif; color: #f4f2ff; transform-origin: bottom right; animation: tz-solflot-panel .5s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-solflot-panel { from { opacity: 0; transform: translateY(14px) scale(.85); } to { opacity: 1; transform: none; } }
      .tz-solflot-titulo { margin: 0 4px 2px; text-align: right; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: #9c93c2; }
      .tz-solflot-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 16px;
        background: rgba(14,10,28,0.96); border: 1px solid rgba(57,255,176,0.4); box-shadow: 0 0 16px rgba(57,255,176,0.15), 0 8px 20px rgba(0,0,0,0.4);
        animation: tz-solflot-item .5s cubic-bezier(.34,1.56,.64,1) both; animation-delay: calc(var(--i, 0) * 70ms); }
      @keyframes tz-solflot-item { from { opacity: 0; transform: translateX(24px) scale(.94); } to { opacity: 1; transform: none; } }
      .tz-solflot-foto { width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; overflow: hidden; display: grid; place-items: center; color: #39ffb0; background: rgba(57,255,176,0.1); }
      .tz-solflot-foto.is-negocio { border-radius: 10px; }
      .tz-solflot-foto:has(> img) { background: none; }
      .tz-solflot-foto img { width: 100%; height: 100%; object-fit: cover; }
      .tz-solflot-foto.is-negocio img { object-fit: contain; }
      .tz-solflot-info { display: flex; flex-direction: column; min-width: 0; flex: 1; line-height: 1.25; }
      .tz-solflot-info b { font-size: 14.5px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-solflot-info small { font-size: 12px; color: #9c93c2; }
      .tz-solflot-acc { display: flex; gap: 6px; flex-shrink: 0; }
      .tz-solflot-acc button { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-solflot-acc button:active { transform: scale(.86); }
      .tz-solflot-acc button:disabled { opacity: .6; }
      .tz-solflot-no { color: #ff5470; background: rgba(255,84,112,0.1); border: 1px solid rgba(255,84,112,0.5); }
      .tz-solflot-si { color: #05080f; background: #39ffb0; border: 0; box-shadow: 0 0 12px rgba(57,255,176,0.6); }
      /* Solicitud de reparto como barra oscura (largo de «Entrega en curso»):
         el relleno verde se vacía con el tiempo que queda; tocarla despliega
         el detalle con resorte; al rechazarla sale por la izquierda. */
      .tz-oferta-slot { margin-top: 8px; animation: tz-entrega-entra 0.45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-oferta-barra { position: relative; overflow: hidden; isolation: isolate; display: flex; align-items: center; justify-content: space-between; gap: 8px;
        width: 100%; padding: 11px; border-radius: 10px; cursor: pointer; font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 13.5px;
        color: #ffffff; background: rgba(12,9,24,0.94); border: 1px solid rgba(18,183,106,0.75);
        box-shadow: 0 0 12px rgba(57,255,176,0.18); animation: tz-oferta-barra-luz 2.2s ease-in-out infinite;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), border-color .3s ease; }
      .tz-oferta-barra:active { transform: scale(.97); }
      .tz-oferta-barra::before { content: ""; position: absolute; inset: 0; z-index: -1; transform-origin: left center; transform: scaleX(var(--pct, 1));
        /* El mismo verde sólido de «Entrega en curso» (.tz-payment-save). */
        background: #12b76a; box-shadow: 0 0 20px rgba(18,183,106,0.45); transition: transform 1s linear; }
      @keyframes tz-oferta-barra-luz { 50% { box-shadow: 0 0 20px rgba(57,255,176,0.38); } }
      .tz-oferta-barra-txt { display: flex; align-items: center; gap: 6px; min-width: 0; text-align: left; }
      .tz-oferta-barra-txt svg { flex-shrink: 0; color: #ffffff; }
      .tz-oferta-barra-der { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      .tz-oferta-barra-der b { color: #ffffff; text-shadow: 0 1px 3px rgba(0,0,0,0.45); }
      .tz-oferta-barra-flecha { transition: transform .4s cubic-bezier(.34,1.56,.64,1); }
      .tz-oferta-slot.is-abierta .tz-oferta-barra-flecha { transform: rotate(180deg); }
      .tz-oferta-slot.is-abierta .tz-oferta-barra { border-color: rgba(57,255,176,0.8); }
      .tz-oferta-detalle { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .5s cubic-bezier(.34,1.3,.64,1); }
      .tz-oferta-slot.is-abierta .tz-oferta-detalle { grid-template-rows: 1fr; }
      .tz-oferta-detalle-in { min-height: 0; overflow: hidden; }
      .tz-oferta-detalle .tz-oferta-card { margin-top: 6px; padding-bottom: 12px; opacity: 0; transform: translateY(-8px); transition: opacity .3s ease, transform .45s cubic-bezier(.34,1.56,.64,1); }
      .tz-oferta-slot.is-abierta .tz-oferta-detalle .tz-oferta-card { opacity: 1; transform: none; }
      .tz-oferta-slot.is-resaltada .tz-oferta-barra { animation: tz-oferta-parpadeo .7s ease-in-out .45s 2; }
      .tz-oferta-slot.is-rechazada { overflow: hidden; pointer-events: none; animation: tz-oferta-sale .42s cubic-bezier(.5,0,.75,0) forwards; }
      @keyframes tz-oferta-sale {
        0% { max-height: var(--alto, 300px); }
        55% { transform: translateX(-120%) rotate(-3deg); opacity: 0; max-height: var(--alto, 300px); margin-top: 8px; }
        100% { transform: translateX(-120%) rotate(-3deg); opacity: 0; max-height: 0; margin-top: 0; } }
      /* «Ver pedido» desde el aviso: la petición parpadea 2 veces. */
      .tz-oferta-card.is-resaltada { animation: tz-oferta-parpadeo .7s ease-in-out .45s 2; }
      @keyframes tz-oferta-parpadeo {
        0%, 100% { box-shadow: none; }
        50% { background-color: rgba(var(--cyan-rgb), 0.16); border-color: var(--cyan);
              box-shadow: 0 0 0 2px var(--cyan), 0 0 26px rgba(var(--cyan-rgb), 0.6); }
      }
      .tz-oferta-ruta-btn {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 10px;
        border-radius: 8px;
        border: 1px solid rgba(43,232,255,0.4);
        background: rgba(43,232,255,0.1);
        color: var(--cyan);
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        -webkit-user-select: none;
        user-select: none;
        touch-action: none;
      }
      .tz-oferta-ruta-btn:active { background: rgba(43,232,255,0.25); box-shadow: 0 0 10px rgba(43,232,255,0.35); }

      /* Barra regresiva de 30s — pegada al borde inferior de la
         tarjeta, se achica de a poco (actualizada cada 250ms desde JS,
         no es una animation CSS: así arranca desde el % real aunque el
         componente se remonte a mitad de camino). */
      .tz-oferta-timeout-track {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 3px;
        background: rgba(255,255,255,0.06);
      }
      .tz-oferta-timeout-fill {
        height: 100%;
        background: var(--green);
        box-shadow: 0 0 8px rgba(57,255,176,0.7);
        transition: width 0.25s linear;
      }

      /* Vista previa de ruta ("Ver ruta") — modal tradicional: overlay a
         pantalla completa con blur de fondo, tarjeta 4:5 centrada con
         su propia X de cerrar. */
      .tz-ruta-preview-backdrop {
        position: fixed;
        inset: 0;
        z-index: 3500;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: rgba(5,3,12,0.55);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
      }
      .tz-ruta-preview-card {
        position: relative;
        width: min(340px, 82vw);
        aspect-ratio: 4 / 5;
        border-radius: 16px;
        overflow: hidden;
        background: #10141c;
        border: 1px solid rgba(43,232,255,0.35);
        box-shadow: 0 12px 40px rgba(0,0,0,0.55), 0 0 30px rgba(43,232,255,0.15);
        display: flex;
        flex-direction: column;
      }
      /* La X va por encima del mapa (Leaflet pinta sus capas con z-index
         400+) y con fondo propio para que se vea sobre cualquier zona. */
      .tz-ruta-preview-card > .tz-modal-close {
        z-index: 1200;
        background: rgba(10, 7, 22, 0.85);
        border-color: rgba(43, 232, 255, 0.6);
        box-shadow: 0 0 12px rgba(43, 232, 255, 0.45);
      }
      .tz-ruta-preview-map { flex: 1 1 auto; width: 100%; }
      .tz-ruta-preview-map .leaflet-container { background: #10141c; }
      .tz-ruta-preview-caption {
        flex-shrink: 0;
        padding: 8px 10px;
        text-align: center;
        font-size: 11.5px;
        font-weight: 700;
        color: var(--text-dim);
        background: rgba(255,255,255,0.04);
      }
      .tz-ruta-preview-faltante { color: var(--danger, #ff5470); }

      .tz-method-history {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tz-method-history-label {
        font-size: 10.5px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-dim);
        font-weight: 700;
      }
      .tz-method-history-empty {
        margin: 0;
        font-size: 12px;
        color: var(--text-dim);
        opacity: 0.8;
      }
      .tz-history-row-manual-note {
        font-size: 12px;
        color: var(--text-dim);
        font-style: italic;
      }
      .tz-history-rows {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
        /* Sin max-height/overflow propio a propósito: si una fila
           (ej. un cliente de la Libreta) se expande con mucho
           contenido, no queremos un scroll diminuto anidado que la
           recorte — el modal entero (.tz-modal) ya tiene su propio
           scroll y se encarga de todo el contenido de una sola vez.
           Esto también evita que las fotos de comprobantes en Pagos
           queden cortadas. */
      }
      .tz-history-row {
        border: 1px solid var(--border-soft);
        border-radius: 8px;
        background: rgba(255,255,255,0.02);
        overflow: hidden;
      }
      .tz-history-row-head {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 8px;
        background: transparent;
        border: none;
        padding: 8px 10px;
        cursor: pointer;
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
      }
      .tz-usuario-row-actions {
        display: flex;
        gap: 8px;
        padding: 0 10px 10px;
        border-top: 1px dashed var(--border-soft);
        margin-top: 2px;
        padding-top: 8px;
      }
      .tz-usuario-action-btn {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 7px 10px;
        font-size: 12px;
      }
      .tz-usuario-delete-btn {
        border-color: rgba(255,84,112,0.35);
        color: var(--danger);
      }
      .tz-usuario-delete-btn:hover { background: rgba(255,84,112,0.12); }
      .tz-history-row-method {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: var(--cyan);
        text-transform: uppercase;
      }
      .tz-history-row-amount {
        margin-left: auto;
        font-weight: 700;
        color: var(--pink);
        font-size: 12.5px;
      }
      .tz-history-row-detail {
        height: auto;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 2px 12px 10px;
        font-size: 12px;
        color: var(--text-dim);
      }
      .tz-history-row-detail strong { color: var(--text); font-weight: 700; }
      .tz-history-row-photo-link {
        display: inline-block;
        margin-top: 4px;
        width: fit-content;
      }
      .tz-history-row-photo {
        display: block;
        width: 64px;
        height: 64px;
        object-fit: cover;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
      }

      /* ---------- SUBMIT BAR ---------- */
      /* Igual que el header: fixed en vez de sticky para que quede
         anclada de forma confiable en móvil (incluidos navegadores
         embebidos) y también en PC. Altura dinámica (auto): crece
         hacia arriba según la cantidad de productos seleccionados,
         con un límite (max-height + overflow-y) en la lista interna. */
      .tz-submitbar {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 45;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
        margin: 0;
        height: auto;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
        background: rgba(15, 10, 30, 0.94);
        backdrop-filter: blur(10px);
        border: 1px solid rgba(43,232,255,0.25);
        border-left: none;
        border-right: none;
        border-bottom: none;
        border-radius: 0;
        padding: 14px 12px calc(14px + env(safe-area-inset-bottom, 0px));
        box-shadow: 0 -8px 30px rgba(0,0,0,0.4);
      }
      .tz-submitbar-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 8px;
        min-width: 0;
      }
      .tz-submitbar-message { margin: 0; justify-content: center; }

      .tz-cart-list {
        width: 100%;
        max-height: 40vh;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-right: 2px;
      }
      .tz-cart-row {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 8px;
        background: rgba(255,255,255,0.03);
        border: 1px solid var(--border-soft);
        font-size: 12.5px;
      }
      .tz-cart-row-info {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .tz-cart-row-name {
        flex: 1 1 auto;
        min-width: 0;
        text-align: left;
        color: var(--text);
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .tz-cart-row-amount-group {
        flex: 0 0 auto;
        display: flex;
        align-items: baseline;
        gap: 6px;
      }
      .tz-cart-row-original {
        color: var(--text-dim);
        text-decoration: line-through;
        font-size: 11px;
        font-weight: 600;
      }
      .tz-cart-row-amount {
        flex: 0 0 auto;
        color: var(--pink);
        font-weight: 700;
      }
      .tz-cart-row-controls {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
      }
      .tz-cart-qty-stepper { padding: 3px 6px; gap: 6px; }
      .tz-cart-qty-stepper button { width: 20px; height: 20px; }
      .tz-cart-qty-input {
        width: 38px;
        background: transparent;
        border: none;
        color: var(--text);
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 13px;
        text-align: center;
        -moz-appearance: textfield;
      }
      .tz-cart-qty-input:focus { outline: none; }
      .tz-cart-qty-input::-webkit-outer-spin-button,
      .tz-cart-qty-input::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      .tz-cart-remove-btn {
        flex-shrink: 0;
        width: 26px;
        height: 26px;
        border-radius: 8px;
        border: 1px solid rgba(255,84,112,0.35);
        background: rgba(255,84,112,0.12);
        color: var(--danger);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .tz-cart-remove-btn:hover { background: rgba(255,84,112,0.22); }

      .tz-submitbar-summary {
        margin: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
        color: var(--text-dim);
        font-weight: 600;
        font-size: 14px;
      }
      .tz-error {
        margin: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--danger);
        font-weight: 700;
        font-size: 13.5px;
      }
      .tz-success {
        margin: 0;
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--cyan);
        font-weight: 700;
        font-size: 14px;
      }
      .tz-submit-btn {
        width: 100%;
        box-sizing: border-box;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 13px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #16190a;
        background: var(--yellow);
        border: none;
        border-radius: 12px;
        padding: 14px 26px;
        cursor: pointer;
        box-shadow: 0 0 24px rgba(215,255,59,0.4);
        transition: transform 0.12s ease;
      }
      .tz-submit-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
      }
      .tz-submit-btn:hover { transform: translateY(-1px); }
      .tz-submit-btn:active { transform: translateY(0); }
      .tz-submit-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
        box-shadow: none;
        transform: none;
      }

      /* ---------- HISTORIAL ---------- */
      .tz-history { margin-top: 40px; }
      .tz-history-heading {
        display: flex;
        align-items: center;
        gap: 10px;
        color: var(--cyan);
        margin-bottom: 14px;
      }
      .tz-history-heading h2 {
        margin: 0;
        font-family: 'Orbitron', sans-serif;
        font-size: 15px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text);
      }

      .tz-empty {
        border: 1px dashed rgba(255,255,255,0.15);
        border-radius: 14px;
        padding: 28px;
        text-align: center;
        color: var(--text-dim);
      }
      .tz-empty p { margin: 0 0 6px; }
      .tz-empty-sub { font-size: 13px; opacity: 0.8; }

      .tz-table-wrap {
        overflow-x: auto;
        border-radius: 14px;
        border: 1px solid var(--border-soft);
      }
      .tz-history-toggle-btn {
        display: block;
        margin: 12px auto 0;
        padding: 8px 18px;
        border-radius: 999px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.04);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
      }
      .tz-history-toggle-btn:hover { background: rgba(255,255,255,0.09); }
      .tz-table {
        width: 100%;
        border-collapse: collapse;
        min-width: 640px;
        font-size: 13.5px;
      }
      .tz-table thead th {
        text-align: left;
        font-family: 'Orbitron', sans-serif;
        font-size: 10.5px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-dim);
        background: rgba(255,255,255,0.03);
        padding: 12px 14px;
        border-bottom: 1px solid var(--border-soft);
      }
      .tz-table tbody td {
        padding: 12px 14px;
        border-bottom: 1px solid rgba(255,255,255,0.05);
        font-weight: 600;
      }
      .tz-table tbody tr:hover { background: rgba(43,232,255,0.04); }
      .tz-id-cell {
        font-family: 'Orbitron', sans-serif;
        color: var(--yellow);
        font-size: 12px;
      }
      .tz-pink-cell { color: var(--pink); font-weight: 700; }
      .tz-dim-cell { color: var(--text-dim); }

      /* ---------- PANELES DEL CONDUCTOR (Viajes / Delivery en cubo 3D) ---------- */
      .tz-paneles-wrap { width: 100%; }
      .tz-paneles-tabs {
        display: flex;
        justify-content: center;
        gap: 8px;
        margin: 0 auto 14px;
      }
      .tz-paneles-tabs button {
        display: flex;
        align-items: center;
        gap: 6px;
        border: 1px solid var(--border-soft);
        background: transparent;
        color: var(--text-dim);
        border-radius: 999px;
        padding: 6px 14px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 10px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        transition: color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .tz-paneles-tabs button::before {
        content: "";
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: currentColor;
        opacity: 0.6;
      }
      .tz-paneles-tabs button.is-activa {
        color: var(--cyan);
        border-color: var(--cyan);
        box-shadow: 0 0 12px rgba(43,232,255,0.35);
      }
      .tz-paneles-tabs button.is-activa::before { opacity: 1; box-shadow: 0 0 8px currentColor; }
      /* touch-action: pan-y — el scroll vertical sigue siendo del navegador;
         el horizontal llega como pointer events y gira el cubo. */
      .tz-paneles { touch-action: pan-y; }
      /* El 3D solo mientras gira (ver PanelesConductor.jsx): quieto no debe
         haber perspective / preserve-3d / transform, o los avisos fixed de
         adentro quedan encerrados en la columna. */
      .tz-paneles.is-3d { perspective: 1100px; }
      .tz-paneles-cubo {
        position: relative;
        display: grid;
      }
      .tz-paneles.is-3d .tz-paneles-cubo { transform-style: preserve-3d; }
      .tz-panel-cara {
        grid-area: 1 / 1;
        min-width: 0;
      }
      .tz-paneles.is-3d .tz-panel-cara {
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
      }
      .tz-panel-cara.is-oculta {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 0;
        overflow: hidden;
        visibility: hidden;
        pointer-events: none;
      }
      .tz-panel-cara.is-oculta .tz-modal-backdrop {
        visibility: visible;
        pointer-events: auto;
      }
      /* ---- Contrato negocio–repartidor (ContratosReparto.jsx) ---- */
      .tz-contratos { margin: 14px 0 4px; display: flex; flex-direction: column; gap: 10px; }
      .tz-contrato-invitacion {
        position: relative;
        padding: 14px;
        border-radius: 16px;
        border: 1px solid var(--cyan);
        background: rgba(43, 232, 255, 0.07);
        box-shadow: 0 0 0 1px rgba(43, 232, 255, 0.2), 0 0 22px rgba(43, 232, 255, 0.28);
        animation: tz-contrato-llega 0.6s cubic-bezier(0.2, 1.5, 0.4, 1) both, tz-contrato-late 2.4s 0.6s ease-in-out infinite;
      }
      .tz-contrato-cab { display: flex; align-items: center; gap: 10px; }
      .tz-contrato-logo {
        width: 40px; height: 40px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
        display: inline-flex; align-items: center; justify-content: center;
        background: rgba(43, 232, 255, 0.15); color: var(--cyan);
        box-shadow: 0 0 10px rgba(43, 232, 255, 0.5);
      }
      .tz-contrato-logo img { width: 100%; height: 100%; object-fit: cover; }
      .tz-contrato-nombre { margin: 0; font-weight: 800; color: var(--text); }
      .tz-contrato-sub { margin: 0; font-size: 12.5px; color: var(--cyan); }
      .tz-contrato-texto { margin: 10px 0; font-size: 13px; color: var(--text-dim); }
      .tz-contrato-acciones, .tz-pago-envio-acciones { display: flex; gap: 8px; }
      .tz-contrato-btn {
        flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        padding: 9px 10px; border-radius: 999px; cursor: pointer; font-weight: 700;
        border: 1px solid rgba(255, 255, 255, 0.2); background: transparent; color: var(--text);
        transition: transform 0.25s cubic-bezier(0.2, 1.6, 0.4, 1);
      }
      .tz-contrato-btn:hover:not(:disabled) { transform: scale(1.04); }
      .tz-contrato-btn-si { border: none; color: #02201c; background: linear-gradient(110deg, #39ffb0, #2be8ff); box-shadow: 0 0 14px rgba(43, 232, 255, 0.5); }
      .tz-contratos-titulo { margin: 0 0 3px; font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-dim); }
      .tz-contratos-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .tz-contrato-chip {
        display: inline-flex; align-items: center; gap: 6px; padding: 5px 6px 5px 8px; border-radius: 999px;
        border: 1px solid rgba(57, 255, 176, 0.45); background: rgba(57, 255, 176, 0.08);
        color: var(--text); font-size: 12.5px; font-weight: 700;
      }
      .tz-contrato-chip img { width: 18px; height: 18px; border-radius: 50%; object-fit: cover; }
      .tz-contrato-chip button { border: none; background: rgba(255, 255, 255, 0.1); color: var(--text); border-radius: 999px; padding: 2px 7px; cursor: pointer; font-size: 11.5px; }
      .tz-contrato-chip-confirmar { border-color: rgba(255, 84, 112, 0.5); background: rgba(255, 84, 112, 0.08); }
      @keyframes tz-contrato-llega { from { opacity: 0; transform: translateY(12px) scale(0.94); } to { opacity: 1; transform: none; } }
      @keyframes tz-contrato-late {
        0%, 100% { box-shadow: 0 0 0 1px rgba(43, 232, 255, 0.2), 0 0 18px rgba(43, 232, 255, 0.22); }
        50% { box-shadow: 0 0 0 2px rgba(43, 232, 255, 0.4), 0 0 30px rgba(43, 232, 255, 0.45); }
      }
      /* Pago del envío al recoger (EntregaActivaModal.jsx). */
      .tz-pago-envio { margin-bottom: 10px; padding: 12px; border-radius: 14px; font-size: 13.5px; animation: tz-contrato-llega 0.5s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
      .tz-pago-envio p { margin: 0 0 10px; }
      .tz-pago-envio-espera { display: flex; align-items: center; gap: 10px; color: var(--text-dim); border: 1px dashed rgba(43, 232, 255, 0.45); }
      .tz-pago-envio-pagado { border: 1px solid rgba(57, 255, 176, 0.55); background: rgba(57, 255, 176, 0.08); box-shadow: 0 0 18px rgba(57, 255, 176, 0.25); color: var(--text); }
      .tz-pago-envio-nota { font-size: 12px; color: var(--yellow); }
      .tz-yape-config-fila { display: flex; gap: 8px; align-items: stretch; }
      .tz-yape-config-fila .tz-amount-input { flex: 1; min-width: 0; margin: 0; letter-spacing: .06em; }
      .tz-yape-config-fila .tz-scan-btn { flex: none; width: auto; padding: 0 14px; display: inline-flex; align-items: center; gap: 6px; }
      .tz-yape-config-ok { color: #39ffb0; animation: tz-contrato-llega .4s cubic-bezier(.34,1.56,.64,1) both; }
      /* ---- Yape del conductor/repartidor en el chat (YapeEnChat.jsx) ---- */
      .tz-yape-chat { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; padding: 16px;
        background: rgba(8, 4, 20, 0.55); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px);
        animation: tz-yape-fondo .35s ease both; }
      .tz-yape-chat.is-saliendo { animation: tz-yape-fondo-sale .45s ease both; }
      .tz-yape-chat-tarjeta { width: min(300px, 100%); box-sizing: border-box; padding: 18px 16px 14px; border-radius: 20px; text-align: center;
        color: #fff; background: linear-gradient(155deg, #7a1fa2, #4a1370 60%, #2a0c45);
        border: 1px solid rgba(214, 120, 255, 0.7); box-shadow: 0 0 28px rgba(190, 80, 255, 0.55), inset 0 0 18px rgba(255, 255, 255, 0.08);
        animation: tz-yape-entra .6s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-yape-chat.is-saliendo .tz-yape-chat-tarjeta { animation: tz-yape-sale .45s cubic-bezier(.6,-0.4,.7,.2) both; }
      .tz-yape-chat-logo { display: inline-grid; place-items: center; width: 38px; height: 38px; border-radius: 12px;
        background: #00d1b2; color: #2a0c45; box-shadow: 0 0 14px rgba(0, 209, 178, 0.7); }
      .tz-yape-chat-titulo { margin: 8px 0 2px; font-size: 13px; font-weight: 700; opacity: .85; }
      .tz-yape-chat-numero { margin: 0 0 12px; font-family: 'Orbitron', sans-serif; font-size: 25px; font-weight: 800; letter-spacing: .04em;
        text-shadow: 0 0 12px rgba(214, 120, 255, 0.9); user-select: all; -webkit-user-select: all; }
      .tz-yape-chat-copiar { width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 7px; padding: 11px;
        border-radius: 999px; border: none; cursor: pointer; font-weight: 800; font-size: 14px; color: #2a0c45;
        background: linear-gradient(110deg, #00ffd0, #00d1b2); box-shadow: 0 0 16px rgba(0, 255, 208, 0.55);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), background .3s; }
      .tz-yape-chat-copiar:active { transform: scale(.94); }
      .tz-yape-chat-copiar.is-ok { background: linear-gradient(110deg, #39ffb0, #b6ff3b); }
      .tz-yape-chat-nota { margin: 8px 0 0; font-size: 11px; opacity: .7; }
      .tz-yape-chat-mini { position: absolute; z-index: 25; top: 8px; left: 50%; transform: translateX(-50%);
        display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: 999px; cursor: pointer;
        font-size: 12px; font-weight: 800; color: #fff; background: linear-gradient(110deg, #7a1fa2, #4a1370);
        border: 1px solid rgba(214, 120, 255, 0.7); box-shadow: 0 0 12px rgba(190, 80, 255, 0.5);
        animation: tz-yape-mini .55s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-yape-fondo { from { opacity: 0; } to { opacity: 1; } }
      @keyframes tz-yape-fondo-sale { to { opacity: 0; } }
      @keyframes tz-yape-entra { from { opacity: 0; transform: scale(.7) translateY(16px); } to { opacity: 1; transform: none; } }
      @keyframes tz-yape-sale { to { opacity: 0; transform: scale(.6) translateY(-30px); filter: blur(4px); } }
      @keyframes tz-yape-mini { from { opacity: 0; transform: translateX(-50%) scale(.5); } to { opacity: 1; transform: translateX(-50%); } }
      /* ---- Saldo para repartos (SaldoReparto.jsx) ---- */
      .tz-saldo { margin: 12px 0 4px; padding: 12px 14px; border-radius: 16px; border: 1px solid rgba(57,255,176,0.4);
        background: linear-gradient(160deg, rgba(57,255,176,0.07), rgba(43,232,255,0.05)); box-shadow: 0 0 18px rgba(57,255,176,0.12);
        animation: tz-contrato-llega .5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-saldo-vacio { border-style: dashed; border-color: rgba(255,214,10,0.55); background: rgba(255,214,10,0.05); box-shadow: none; }
      .tz-saldo-vacio.is-abierto { box-shadow: 0 0 22px rgba(255,214,10,0.3); }
      .tz-saldo-titulo { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: 11px; font-weight: 800;
        letter-spacing: .12em; text-transform: uppercase; color: var(--text-dim); }
      .tz-saldo-fijo { margin-left: auto; font-size: 10px; letter-spacing: .04em; text-transform: none; font-weight: 700; color: var(--green); }
      .tz-saldo-texto { margin: 0 0 10px; font-size: 12.5px; color: var(--text-dim); line-height: 1.4; }
      .tz-saldo-barra { height: 6px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; margin: 4px 0 10px; }
      .tz-saldo-barra span { display: block; height: 100%; border-radius: inherit; transform-origin: left;
        background: linear-gradient(90deg, #39ffb0, #2be8ff); box-shadow: 0 0 10px rgba(57,255,176,0.7);
        transition: transform .9s cubic-bezier(.34,1.56,.64,1); }
      .tz-saldo-datos { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
      .tz-saldo-datos div { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,0.04); }
      .tz-saldo-datos span { font-size: 11px; color: var(--text-dim); }
      .tz-saldo-datos b { font-family: 'Orbitron', sans-serif; font-size: 14px; color: var(--text); }
      .tz-saldo-datos .is-libre b { color: var(--green); text-shadow: 0 0 10px rgba(57,255,176,0.6); }
      .tz-saldo-datos .is-envios b { color: var(--cyan); }
      .tz-saldo-nota { margin: 8px 0 0; font-size: 11.5px; color: var(--yellow); }
      .tz-saldo-form { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
      .tz-saldo-form.is-llamado { animation: tz-saldo-llamado .7s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-saldo-llamado { 0% { transform: scale(.94); } 40% { transform: scale(1.04); } 70% { transform: translateX(-4px); }
        85% { transform: translateX(4px); } 100% { transform: none; } }
      .tz-saldo-input { display: flex; align-items: center; gap: 8px; padding: 0 14px; border-radius: 12px; box-sizing: border-box;
        border: 1px solid var(--border-soft); background: rgba(255,255,255,0.05); }
      .tz-saldo-input:focus-within { border-color: var(--green); box-shadow: 0 0 14px rgba(57,255,176,0.35); }
      .tz-saldo-input span { font-family: 'Orbitron', sans-serif; font-weight: 800; color: var(--green); }
      .tz-saldo-input input { flex: 1; min-width: 0; padding: 12px 0; border: none; outline: none; background: transparent;
        color: var(--text); font-family: 'Orbitron', sans-serif; font-size: 18px; font-weight: 700; }
      .tz-saldo-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 14px; border-radius: 999px;
        border: none; cursor: pointer; font-weight: 800; color: #02201c; background: linear-gradient(110deg, #39ffb0, #2be8ff);
        box-shadow: 0 0 14px rgba(43,232,255,0.45); transition: transform .3s cubic-bezier(.34,1.56,.64,1), opacity .2s; }
      .tz-saldo-btn:active { transform: scale(.94); }
      .tz-saldo-btn:disabled { opacity: .45; box-shadow: none; }
      .tz-saldo-btn.is-no { background: transparent; color: var(--text); border: 1px solid rgba(255,255,255,0.25); box-shadow: none; }
      .tz-saldo-confirmar { animation: tz-contrato-llega .4s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-saldo-confirmar p { margin: 0 0 8px; font-size: 12.5px; color: var(--text); }
      .tz-saldo-confirmar div { display: flex; gap: 8px; }
      .tz-saldo-confirmar .tz-saldo-btn { flex: 1; }
      .tz-saldo-agregar { margin-top: 10px; width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        padding: 9px; border-radius: 999px; cursor: pointer; font-weight: 800; color: var(--yellow); background: rgba(255,214,10,0.08);
        border: 1px dashed rgba(255,214,10,0.6); animation: tz-contrato-llega .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-pago-envio-alerta { border: 1px solid rgba(255, 84, 112, 0.6); background: rgba(255, 84, 112, 0.08); color: var(--text); }
      .tz-cobro-cliente { color: var(--text); }
      .tz-reparto-vacio {
        margin: 18px 0 6px;
        padding: 22px 12px;
        border: 1px dashed var(--border-soft);
        border-radius: 14px;
        text-align: center;
        color: var(--text-dim);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 600;
        font-size: 14px;
      }
      /* Repartiendo / en carrera: el switch se ve encendido pero bloqueado
         (no se apaga ni cambia hasta terminar). */
      .tz-estado-toggle[data-estado="repartiendo"],
      .tz-delivery-toggle.tz-delivery-repartiendo {
        border-color: var(--cyan);
        animation: tz-estado-glow-repartiendo 2.2s ease-in-out infinite;
      }
      .tz-estado-toggle[data-estado="repartiendo"] .tz-estado-toggle-label,
      .tz-delivery-toggle.tz-delivery-repartiendo .tz-estado-toggle-label { color: var(--cyan); }
      @keyframes tz-estado-glow-repartiendo {
        0%, 100% { box-shadow: 0 0 12px rgba(43,232,255,0.45), 0 0 20px rgba(57,255,176,0.2); }
        50% { box-shadow: 0 0 20px rgba(43,232,255,0.8), 0 0 32px rgba(57,255,176,0.35); }
      }
      .tz-delivery-toggle.tz-delivery-carrera {
        border-color: var(--orange);
        animation: tz-estado-glow-ocupado 2.2s ease-in-out infinite;
      }
      .tz-delivery-toggle.tz-delivery-carrera .tz-estado-toggle-label { color: var(--orange) !important; }
      .tz-delivery-toggle.tz-delivery-pausa { border-color: var(--orange); animation: tz-estado-glow-ocupado 2.2s ease-in-out infinite; }
      .tz-delivery-toggle.tz-delivery-pausa .tz-estado-toggle-label { color: var(--orange) !important; }
      .tz-aviso-ocupado { margin: 8px auto 0; max-width: 420px; padding: 9px 12px; border-radius: 12px; text-align: center;
        font-size: 13px; line-height: 1.4; color: var(--text); border: 1px solid rgba(255,149,0,.55); background: rgba(255,149,0,.1);
        box-shadow: 0 0 14px rgba(255,149,0,.25); animation: tz-aviso-ocupado-in .5s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-aviso-ocupado-in { from { opacity: 0; transform: translateY(-8px) scale(.94); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-estado-toggle.tz-estado-toggle-trabajando:disabled,
      .tz-delivery-toggle.tz-delivery-repartiendo:disabled { opacity: 1; cursor: not-allowed; }

      /* Repartos aceptados: entran desde abajo y, al entregarse, salen
         deslizándose a la derecha mientras los de abajo suben. */
      .tz-entrega-item {
        margin-top: 8px;
        max-height: 140px;
        animation: tz-entrega-entra 0.35s ease-out;
      }
      /* Pegado a su etiqueta («Reparto · 1/3»): solo el gap de la sección. */
      .tz-method-history-label + .tz-entrega-item { margin-top: 0; }
      .tz-entrega-item.is-saliendo {
        overflow: hidden;
        pointer-events: none;
        animation: tz-entrega-sale 0.65s ease-in forwards;
      }
      @keyframes tz-entrega-entra {
        from { opacity: 0; transform: translateY(12px); }
        to { opacity: 1; transform: none; }
      }
      @keyframes tz-entrega-sale {
        0% { opacity: 1; transform: none; max-height: 140px; margin-top: 8px; }
        55% { opacity: 0; transform: translateX(70%); max-height: 140px; margin-top: 8px; }
        100% { opacity: 0; transform: translateX(70%); max-height: 0; margin-top: 0; }
      }

      /* Meta del día */
      .tz-meta-progreso { margin-top: 4px; }
      .tz-meta-progreso-cifras {
        display: flex;
        align-items: baseline;
        justify-content: center;
        gap: 8px;
        font-family: 'Orbitron', sans-serif;
      }
      .tz-meta-progreso-cifras strong { font-size: 24px; }
      .tz-meta-progreso-cifras span { color: var(--text-dim); font-size: 13px; }
      .tz-meta-track {
        width: 100%;
        height: 10px;
        margin-top: 10px;
        border-radius: 999px;
        background: rgba(255,255,255,0.1);
        overflow: hidden;
      }
      .tz-meta-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, var(--cyan), var(--green));
        box-shadow: 0 0 10px rgba(43,232,255,0.6);
        transition: width 0.6s ease;
      }
      .tz-meta-fill.is-cumplida { background: var(--green); box-shadow: 0 0 14px rgba(57,255,176,0.8); }

      .tz-delivery-toggle.is-on {
        border-color: var(--green);
        animation: tz-estado-glow-activo 2.2s ease-in-out infinite;
      }
      .tz-delivery-toggle.is-on .tz-estado-toggle-label { color: var(--green); }
      .tz-delivery-toggle .tz-estado-toggle-label { font-size: 19px; text-align: center; }

      /* ---------- TURNOS Y ESTADÍSTICAS DEL CONDUCTOR ---------- */
      .tz-turno-ver-detalle {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 6px auto 4px;
        border: none;
        background: transparent;
        color: var(--cyan);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
      }
      .tz-turno-ver-detalle svg { transition: transform 0.2s ease; }
      /* "Enviar a mi WhatsApp" del cierre de turno del conductor. */
      .tz-csv-btn.tz-turno-whatsapp { color: #25d366; border-color: rgba(37,211,102,0.45); background: rgba(37,211,102,0.08); text-decoration: none; }
      .tz-csv-btn.tz-turno-whatsapp:hover { box-shadow: 0 0 14px rgba(37,211,102,0.35); }
      .tz-turno-detalle {
        list-style: none;
        margin: 4px 0 10px;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .tz-turno-detalle li {
        display: grid;
        grid-template-columns: auto auto 1fr auto;
        align-items: center;
        gap: 8px;
        padding: 6px 10px;
        border-radius: 10px;
        background: rgba(255,255,255,0.04);
        font-family: 'Rajdhani', sans-serif;
        font-size: 13px;
      }
      .tz-turno-detalle li svg { color: var(--cyan); }
      .tz-turno-detalle-hora { color: var(--text-dim); font-variant-numeric: tabular-nums; }
      .tz-turno-detalle-texto { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-turno-detalle li strong { color: var(--green); }
      .tz-estad-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 10px;
        margin-top: 8px;
      }
      .tz-estad-card {
        border: 1px solid var(--border-soft);
        border-radius: 14px;
        padding: 10px 12px;
        background: rgba(255,255,255,0.03);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .tz-estad-card > .tz-stat-label {
        color: var(--cyan);
        text-shadow: 0 0 8px rgba(43,232,255,0.6);
      }
      .tz-estad-card > .tz-stat-label svg {
        color: var(--cyan);
        filter: drop-shadow(0 0 4px rgba(43,232,255,0.7));
      }
      /* Hoy y Semana arriba, Mes abajo al centro (triángulo). */
      .tz-estad-periodos {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 6px;
      }
      .tz-estad-periodo:nth-child(3) {
        grid-column: 1 / -1;
        justify-self: center;
        width: calc(50% - 3px);
      }
      .tz-estad-periodo {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 6px 4px;
        border-radius: 10px;
        background: rgba(57,255,176,0.08);
        border: 1px solid rgba(57,255,176,0.28);
      }
      .tz-estad-periodo span {
        font-family: 'Rajdhani', sans-serif;
        font-size: 11px;
        color: var(--text-dim);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .tz-estad-periodo strong {
        font-family: 'Orbitron', sans-serif;
        font-size: 13px;
        color: var(--green);
        text-shadow: 0 0 8px rgba(57,255,176,0.45);
        white-space: nowrap;
      }

      /* ---------- PIE DE PÁGINA (Cerrar Caja / Gastos / Editar Stock) ---------- */
      /* Flujo normal del documento (NO fixed): así nunca puede tapar el
         formulario de checkout, sin importar cuánto crezca. */
      .tz-page-footer {
        width: 100%;
        max-width: 100%;
        margin: 0 auto;
        box-sizing: border-box;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 10px;
        padding: 20px 12px calc(20px + env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--border-soft);
      }
      .tz-footer-btn {
        flex: 1 1 140px;
        max-width: 220px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: none;
        border-radius: 999px;
        padding: 12px 16px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 11px;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        cursor: pointer;
        white-space: nowrap;
      }
      .tz-footer-btn:hover { transform: translateY(-1px); }
      .tz-footer-btn-cierre {
        background: var(--danger);
        color: #2b0006;
        box-shadow: 0 0 20px rgba(255,84,112,0.4);
      }
      .tz-footer-btn-gastos {
        background: var(--orange);
        color: #241200;
        box-shadow: 0 0 20px rgba(255,149,0,0.4);
      }
      /* Cerrar sesión en el pie de página (admin): rojo neón, aparte del resto. */
      .tz-footer-btn-salir {
        background: linear-gradient(110deg, #ff5470, #ff2f9e);
        color: #2a0010;
        box-shadow: 0 0 20px rgba(255,84,112,0.45);
      }
      .tz-footer-btn-stock {
        background: var(--yellow);
        color: #16190a;
        box-shadow: 0 0 20px rgba(215,255,59,0.4);
      }
      .tz-footer-btn-misventas {
        background: var(--cyan);
        color: #06131a;
        box-shadow: 0 0 20px rgba(43,232,255,0.4);
      }
      .tz-footer-btn-catalogo {
        background: var(--pink);
        color: #240013;
        box-shadow: 0 0 20px rgba(255,47,158,0.4);
      }
      .tz-footer-btn-localidades {
        background: var(--green);
        color: #04140b;
        box-shadow: 0 0 20px rgba(57,255,176,0.4);
      }
      /* Solo el footer del Admin (AdminDashboardPage.jsx) — grid de 3
         columnas fijas en vez del flex-wrap que sigue usando
         RecolectorPage.jsx/App.jsx con la misma clase base
         .tz-page-footer. Con los 8 botones actuales (Localidades +
         Limpiar Chats sumados después) ya no queda ningún botón solo
         en la última fila para tener que centrarlo a mano — 3+3+2
         arriba, 2+2+2+2 en mobile (grid de 2 columnas), las dos
         reparticiones caen parejas solas. */
      /* 3 botones por fila (2 en celular) y la última fila, si queda
         incompleta, CENTRADA (antes era un grid y quedaba a la izquierda). */
      .tz-page-footer-admin-grid {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 10px !important;
      }
      .tz-page-footer-admin-grid .tz-footer-btn { max-width: none; flex: 0 0 calc((100% - 20px) / 3); }
      @media (max-width: 640px) {
        .tz-page-footer-admin-grid .tz-footer-btn { flex-basis: calc((100% - 10px) / 2); }
      }

      /* ---- Historial de ventas (mismo diseño que el super admin de Caja) ---- */
      .tz-sa-mes-nav { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 4px; }
      .tz-plan-pagos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
      .tz-plan-pagos li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 12px;
        padding: 8px 10px;
        border-radius: 10px;
        background: rgba(255,255,255,0.03);
        border: 1px solid var(--border-soft);
        font-size: 13px;
      }
      .tz-plan-pagos-hasta { color: var(--green); }
      .tz-plan-pagos-nota { flex-basis: 100%; color: var(--text-dim); font-size: 12px; }
      .tz-plan-pago-codigo { font-family: 'Orbitron', sans-serif; font-size: 12px; color: var(--cyan); }
      .tz-plan-pago-anulado { opacity: 0.55; }
      .tz-plan-pago-anulado > span:not(.tz-tag) { text-decoration: line-through; }
      .tz-plan-pago-ver {
        border: none;
        background: none;
        padding: 0;
        color: var(--cyan);
        text-decoration: underline;
        cursor: pointer;
        font-family: inherit;
        font-size: 12px;
      }
      .tz-cierre-anuladas, .tz-cierre-anuladas strong { color: #ff8fa3; }
      .tz-plan-pago-confirmar { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--yellow); }
      .tz-receipt.tz-plan-pago-anulado .tz-receipt-row { text-decoration: line-through; }
      .tz-receipt .tz-plan-pago-ver { margin-top: 8px; }
      /* Visor chico del comprobante adjunto (historiales). */
      .tz-comprobante-mini {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        margin-top: 10px;
        padding: 6px;
        border-radius: 10px;
        border: 1px dashed rgba(43,232,255,0.35);
        background: rgba(43,232,255,0.05);
        color: var(--cyan);
        font-family: inherit;
        font-size: 12px;
        text-align: left;
        cursor: pointer;
      }
      .tz-comprobante-mini img { width: 52px; height: 52px; object-fit: cover; border-radius: 8px; flex-shrink: 0; background: #fff; }
      .tz-comprobante-mini:hover { background: rgba(43,232,255,0.12); }

      /* ---- Gestor de recarga del conductor (⚡) — mismo gestor que el
         del super admin de Caja: apartados + Pagos estilo "Mis ventas" ---- */
      .tz-plan-filtros { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; }
      .tz-plan-filtros .tz-gasto-tipo-btn { flex: 0 0 auto; padding: 7px 12px; font-size: 12px; }
      .tz-plan-campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .tz-plan-campo > span { font-size: 11px; color: var(--text-dim); letter-spacing: 0.04em; text-transform: uppercase; }
      .tz-plan-campo-ancho { flex: 1 1 100%; }
      .tz-plan-seccion { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 12px; }
      .tz-plan-badge {
        display: inline-flex;
        align-items: center;
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: var(--tz-plan-color);
        border: 1px solid var(--tz-plan-color);
        background: color-mix(in srgb, var(--tz-plan-color) 12%, transparent);
        white-space: nowrap;
      }
      /* Recarga rápida del gestor (copiado tal cual del gestor del super
         admin de Caja, para que se vean idénticos). */
      .tz-plan-apartados { margin-bottom: 14px; }
      .tz-plan-total { font-size: 13px; color: var(--text-dim); }
      .tz-plan-total strong { color: var(--green); font-size: 15px; }
      .tz-recarga-bloqueada { line-height: 1.3; text-align: center; }
      .tz-recarga-comprobante-botones { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .tz-recarga-vuelto-rapidos { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .tz-recarga-vuelto-rapidos .tz-gasto-tipo-btn { flex: 0 0 auto; padding: 6px 10px; font-size: 12px; }
      .tz-recarga-vuelto-resultado { margin: 8px 0 0; font-family: 'Orbitron', sans-serif; font-size: 18px; color: var(--green); }
      .tz-recarga-vuelto-falta { color: var(--danger); }
      .tz-renovar-comprobante { display: block; max-width: 100%; max-height: 260px; margin: 10px auto 0; border-radius: 12px; border: 1px solid var(--border-soft); }
      .tz-renovar-datos { display: flex; flex-direction: column; gap: 8px; }
      .tz-renovar-copiar {
        display: grid;
        grid-template-columns: auto auto;
        grid-template-areas: "etiqueta accion" "valor accion" "titular accion";
        align-items: center;
        gap: 2px 16px;
        /* Al largo de los dígitos (y del titular), centrado. */
        width: max-content;
        max-width: 100%;
        align-self: center;
        margin: 0 auto;
        padding: 10px 14px;
        border-radius: 12px;
        border: 1.5px dashed rgba(43, 232, 255,0.55);
        background: rgba(43, 232, 255,0.06);
        color: var(--text);
        text-align: left;
        cursor: pointer;
        font-family: inherit;
      }
      .tz-renovar-copiar-titular { grid-area: titular; font-size: 12px; color: var(--text-dim); margin-top: 2px; }
      .tz-renovar-copiar-ok { border-style: solid; border-color: var(--green); background: rgba(57, 255, 176,0.1); }
      .tz-renovar-copiar-etiqueta { grid-area: etiqueta; font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.05em; }
      .tz-renovar-copiar-valor { grid-area: valor; font-size: 16px; font-weight: 700; letter-spacing: 0.03em; word-break: break-all; }
      .tz-renovar-copiar-accion { grid-area: accion; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 700; color: var(--cyan); }
      /* «Ver ruta» con Google: el mapa llena el lugar del de Leaflet. */
      .tz-ruta-preview-gm { position: relative; overflow: hidden; }
      .tz-ruta-preview-gm .tz-ruta-preview-gm-mapa { position: absolute; inset: 0; width: 100%; height: 100%; }
      .tz-ruta-preview-tramos { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 14px; padding: 8px 10px 0; font-size: 12.5px;
        color: var(--text-dim); animation: tz-copiar-abre .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-ruta-preview-tramos b { color: #39ffb0; }
      .tz-ruta-preview-tramos span, .tz-ruta-preview-caption > span { display: inline-flex; align-items: center; gap: 4px; }
      /* Íconos del mapa en la leyenda: del alto de la letra (como el emoji que reemplazan). */
      .tz-ley-ico { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto;
        width: 1.35em; height: 1.35em; font-size: inherit; line-height: 1; vertical-align: middle; }
      .tz-ley-ico img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .tz-ley-ico.is-tienda { border-radius: 50%; overflow: hidden; border: 1.5px solid #2be8ff; background: #0b1622;
        box-shadow: 0 0 6px rgba(43,232,255,.55); font-size: .8em; }
      .tz-ley-ico.is-tienda img { object-fit: cover; }
      .tz-ley-ico.is-destino { border-radius: 50%; border: 1.5px solid #2be8ff; background: #0b1622; font-size: .78em;
        box-shadow: 0 0 6px rgba(43,232,255,.55); }
      .tz-ley-ico.is-yo img { filter: drop-shadow(0 0 3px var(--c, #2be8ff)); }
      /* ---- Mis cobros (SeccionYape.jsx) y método al pedir el viaje ---- */
      .tz-cobro-campo { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
      .tz-cobro-campo > span { font-size: 12px; font-weight: 700; color: var(--text-dim); }
      .tz-cobro-campo .tz-amount-input { margin: 0; letter-spacing: .06em; }
      .tz-cobro-guardar { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; }
      .tz-solicitud-metodos { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 8px; }
      .tz-solicitud-metodos > small { font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: .06em; }
      .tz-solicitud-metodos > div { display: flex; flex-wrap: wrap; gap: 6px; }
      .tz-solicitud-metodos > p { margin: 0; font-size: 11.5px; color: var(--text-dim); animation: tz-copiar-abre .4s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-solicitud-metodo { padding: 6px 13px; border-radius: 999px; font-size: 12.5px; font-weight: 700; cursor: pointer; color: var(--text);
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.15);
        transition: background .3s, border-color .3s, box-shadow .3s, transform .35s cubic-bezier(.34,1.56,.64,1); }
      .tz-solicitud-metodo:active { transform: scale(.92); }
      .tz-solicitud-metodo.is-activo { background: var(--tz-sol-color, #2be8ff); border-color: var(--tz-sol-color, #2be8ff); color: #02141c;
        box-shadow: 0 0 14px color-mix(in srgb, var(--tz-sol-color, #2be8ff) 60%, transparent); }
      .tz-pago-tienda { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
      .tz-pago-tienda-metodos { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
      .tz-pago-tienda-paso { display: flex; flex-direction: column; gap: 8px; align-items: stretch;
        animation: tz-copiar-abre .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-pago-tienda-paso .tz-contrato-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
      /* ---- Puntos de recarga (PuntosRecarga.jsx / MiPuntoRecarga.jsx) ---- */
      .tz-puntos-recarga { display: flex; flex-direction: column; gap: 10px; }
      .tz-puntos-recarga-mapa { height: 240px; border-radius: 16px; overflow: hidden; }
      .tz-punto-recarga-pin { --tz-marker-color: #d7ff3b; background: #1a1f08; border-color: #d7ff3b; box-shadow: 0 0 14px rgba(215,255,59,0.7);
        animation: tz-punto-late 2.4s ease-in-out infinite; }
      .tz-punto-recarga-yo { display: block; width: 16px; height: 16px; border-radius: 50%; background: #2be8ff; border: 3px solid #fff;
        box-shadow: 0 0 0 6px rgba(43,232,255,0.25), 0 0 14px #2be8ff; box-sizing: border-box; }
      @keyframes tz-punto-late { 0%,100% { box-shadow: 0 0 10px rgba(215,255,59,0.5); } 50% { box-shadow: 0 0 22px rgba(215,255,59,0.95); } }
      .tz-puntos-recarga-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; max-height: 260px; overflow-y: auto; }
      .tz-puntos-recarga-lista li { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 14px; cursor: pointer;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(215,255,59,0.18);
        animation: tz-copiar-abre .5s var(--d, 0ms) cubic-bezier(.34,1.56,.64,1) both; transition: border-color .3s, box-shadow .3s; }
      .tz-puntos-recarga-lista li.is-foco { border-color: #d7ff3b; box-shadow: 0 0 14px rgba(215,255,59,0.35); }
      .tz-puntos-recarga-foto { flex: none; width: 34px; height: 34px; border-radius: 50%; overflow: hidden; display: grid; place-items: center;
        background: rgba(215,255,59,0.12); color: #d7ff3b; }
      .tz-puntos-recarga-foto img { width: 100%; height: 100%; object-fit: cover; }
      .tz-puntos-recarga-datos { flex: 1; min-width: 0; display: flex; flex-direction: column; }
      .tz-puntos-recarga-datos b { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .tz-puntos-recarga-datos small { font-size: 11.5px; color: var(--text-dim); display: flex; align-items: center; gap: 3px; }
      .tz-puntos-recarga-btn { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: #2be8ff;
        background: rgba(43,232,255,0.1); border: 1px solid rgba(43,232,255,0.4); transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-puntos-recarga-btn.is-wsp { color: #39ffb0; background: rgba(57,255,176,0.1); border-color: rgba(57,255,176,0.4); }
      .tz-puntos-recarga-btn:active { transform: scale(.88); }
      .tz-mi-punto { margin: 10px 0; padding: 12px 14px; border-radius: 16px; display: flex; flex-direction: column; gap: 8px;
        border: 1px solid rgba(215,255,59,0.35); background: rgba(215,255,59,0.05); animation: tz-copiar-abre .5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-mi-punto.is-falta { border-color: #d7ff3b; box-shadow: 0 0 18px rgba(215,255,59,0.35); }
      .tz-mi-punto-titulo { margin: 0; display: flex; align-items: center; gap: 6px; font-weight: 800; color: #d7ff3b; }
      .tz-mi-punto .tz-config-nota { margin: 0; }
      .tz-mi-punto-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
      /* Recordatorio al guardar números de pago (nadie los ve, solo se copian). */
      .tz-revisar-pago { margin: 8px 0; padding: 9px 12px; border-radius: 12px; font-size: 12.5px; line-height: 1.4; color: #ffd27a;
        background: rgba(255, 170, 0, 0.1); border: 1px solid rgba(255, 170, 0, 0.45); box-shadow: 0 0 14px rgba(255, 170, 0, 0.2);
        animation: tz-copiar-abre .45s cubic-bezier(.34,1.56,.64,1) both; }
      /* Sin el número a la vista: etiqueta y titular arriba, «Copiar» abajo. */
      .tz-renovar-copiar.tz-renovar-copiar-oculto { grid-template-columns: 1fr; grid-template-areas: "etiqueta" "titular" "accion"; justify-items: center;
        text-align: center; min-width: 210px; gap: 4px; animation: tz-copiar-abre .5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-renovar-copiar-oculto .tz-renovar-copiar-accion { margin-top: 4px; padding: 8px 16px; border-radius: 999px; font-size: 14px;
        background: rgba(43, 232, 255, 0.12); box-shadow: 0 0 14px rgba(43, 232, 255, 0.35); }
      .tz-renovar-copiar-oculto.tz-renovar-copiar-ok .tz-renovar-copiar-accion { background: rgba(57, 255, 176, 0.15); box-shadow: 0 0 14px rgba(57, 255, 176, 0.45); }
      .tz-renovar-copiar-mini { display: inline-flex; align-items: center; gap: 5px; align-self: center; margin: 0 auto; padding: 5px 12px;
        border-radius: 999px; cursor: pointer; font-size: 12px; font-weight: 800; color: var(--cyan);
        background: rgba(43, 232, 255, 0.08); border: 1px solid rgba(43, 232, 255, 0.45); box-shadow: 0 0 10px rgba(43, 232, 255, 0.3);
        animation: tz-copiar-recoge .55s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-copiar-abre { from { opacity: 0; transform: scale(.75); } to { opacity: 1; transform: none; } }
      @keyframes tz-copiar-recoge { from { opacity: 0; transform: scale(1.6); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-renovar-copiar-ok .tz-renovar-copiar-accion { color: var(--green); }
      /* Datos de pago + comprobante (DatosPagoComprobante.jsx): se despliega
         al elegir el método, primero los datos y después las dos opciones. */
      .tz-pagoc { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; }
      .tz-pagoc-datos, .tz-pagoc-sin-datos { animation: tz-pagoc-in 0.5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-pagoc-datos { display: flex; flex-direction: column; gap: 6px; }
      .tz-pagoc-titular { margin: 0; font-size: 12.5px; color: var(--text-dim); }
      .tz-pagoc-comprobante {
        display: flex; flex-direction: column; gap: 8px;
        animation: tz-pagoc-in 0.55s 0.12s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-pagoc-comprobante .tz-scan-btn { width: 100%; justify-content: center; cursor: pointer; }
      .tz-pagoc-adjuntar { box-shadow: 0 0 16px rgba(43, 232, 255, 0.25); }
      /* Recargas por pasos: cada paso se despliega con resorte al completar el anterior. */
      .tz-paso { transform-origin: top center; animation: tz-paso-abre 0.55s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-paso-abre {
        from { opacity: 0; transform: translateY(-10px) scaleY(0.94); filter: blur(3px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      /* Chip del descuento en la lista de planes / membresías (mismo en las dos apps). */
      .tz-chip-desc {
        display: inline-flex; align-items: center; margin-left: 8px; padding: 2px 8px; border-radius: 999px;
        font-size: 11px; font-weight: 800; color: #2be8ff; border: 1px solid rgba(43,232,255,0.45);
      }
      .tz-chip-desc.is-vigente {
        color: #fff; border-color: transparent; background: linear-gradient(90deg, #ff2f9e, #ff8a3d);
        box-shadow: 0 0 12px rgba(255,47,158,0.55); animation: tz-chip-desc-late 1.8s ease-in-out infinite;
      }
      @keyframes tz-chip-desc-late { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
      /* Comprobante: los dos botones iguales (mismo alto, mismo brillo). */
      .tz-pagoc-comprobante .tz-scan-btn { box-sizing: border-box; min-height: 46px; line-height: normal; box-shadow: 0 0 16px rgba(43, 232, 255, 0.25); }
      .tz-pagoc-comprobante .tz-pegar-comprobante { margin-top: 0; }
      .tz-pagoc-pista { margin: 2px 0 0; font-size: 12px; color: var(--text-dim); text-align: center; animation: tz-pagoc-in 0.5s cubic-bezier(.34,1.56,.64,1) both; }
      /* Espera de 8 s tras copiar: línea de carga en el borde inferior del modal. */
      .tz-pagoc-espera { position: fixed; height: 3px; z-index: 3600; /* debajo de Don Peje (3700) */ border-radius: 3px; background: rgba(255,255,255,0.08); overflow: hidden; pointer-events: none; }
      .tz-pagoc-espera-fill {
        display: block; height: 100%; width: 100%; transform-origin: left center; border-radius: 3px;
        background: linear-gradient(90deg, #2be8ff, #39ffb0); box-shadow: 0 0 10px rgba(43,232,255,0.8);
        animation-name: tz-pagoc-espera; animation-timing-function: linear; animation-fill-mode: both;
      }
      @keyframes tz-pagoc-espera { from { transform: scaleX(0); } to { transform: scaleX(1); } }
      .tz-pagoc-preview {
        display: block; max-width: 100%; max-height: 260px; margin: 2px auto 0; border-radius: 12px;
        border: 1px solid var(--border-soft); animation: tz-pagoc-in 0.5s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-pagoc-in {
        0% { opacity: 0; transform: translateY(12px) scale(0.96); filter: blur(4px); }
        60% { opacity: 1; filter: blur(0); }
        100% { opacity: 1; transform: none; filter: none; }
      }
      /* El botón de enviar aparece recién cuando ya está todo. */
      .tz-pagoc-enviar { animation: tz-pagoc-in 0.5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-renovar-estado { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 10px 0; }
      .tz-renovar-estado h3 { margin: 0; color: var(--yellow); }
      .tz-renovar-estado-icono {
        width: 58px;
        height: 58px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--yellow);
        background: rgba(215,255,59,0.1);
        box-shadow: 0 0 22px rgba(215,255,59,0.35);
      }
      .tz-gestor-recarga-datos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
      .tz-gestor-recarga-dato {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 10px 12px;
        border-radius: 12px;
        background: rgba(255,255,255,0.03);
        border: 1px solid var(--border-soft);
        font-size: 13px;
      }
      .tz-gestor-recarga-dato strong { color: var(--text); font-size: 14px; }
      .tz-gestor-recarga-dato span { font-size: 11px; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.04em; }

      /* Historial: filtro + buscador */
      .tz-historial-filtros { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; }
      .tz-historial-filtros .tz-gasto-tipo-btn { flex: 0 0 auto; padding: 7px 12px; }
      .tz-sa-buscador { display: flex; align-items: center; gap: 8px; color: var(--text-dim); }
      .tz-sa-buscador .tz-text-input { flex: 1 1 auto; }

      /* ---- Desplegable de venta registrada (como la caja de los
         negocios): Imprimir / Enviar resumen / Enviar boleta / Copiar ---- */
      .tz-submitbar.tz-panel-venta { z-index: 140; transition: transform 0.5s ease-in-out; }
      .tz-panel-venta.tz-submitbar-visible { transform: translateY(0); }
      .tz-panel-venta.tz-submitbar-hidden { transform: translateY(120%); }
      .tz-panel-venta .tz-submitbar-content { max-width: 520px; width: 100%; margin: 0 auto; }
      .tz-panel-venta .tz-whatsapp-send-btn { width: 100%; box-sizing: border-box; cursor: pointer; }
      .tz-submitbar-collapse {
        position: absolute;
        top: -30px;
        left: 50%;
        transform: translateX(-50%);
        width: 46px;
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(43,232,255,0.25);
        border-bottom: none;
        border-radius: 10px 10px 0 0;
        background: rgba(15, 10, 30, 0.94);
        color: var(--text-dim);
        cursor: pointer;
      }
      .tz-whatsapp-send-btn.tz-print-boleta-btn {
        background: rgba(43,232,255,0.14);
        border-color: rgba(43,232,255,0.5);
        color: var(--cyan);
      }
      .tz-whatsapp-send-btn.tz-print-boleta-btn:hover { background: rgba(43,232,255,0.22); }

      /* ---------- MODAL ---------- */
      /* Pantallazos (modales y escenas a pantalla completa): mientras hay
         uno abierto la página de atrás no se desliza ni muestra su barra
         de desplazamiento al costado. */
      html:has(.tz-modal-backdrop, .tz-fid-escena-fondo, .tz-fid-qr-fondo, .tz-calif-fondo, .tz-etq-fondo, .tz-fcanje-fondo, .tz-ficha-fondo, .tz-fidm-aviso-fondo, .tz-metag-fondo, .tz-mirep-fondo, .tz-opn-fondo, .tz-radm-fondo, .tz-rep-fondo, .tz-neon-telon),
      html:has(.tz-modal-backdrop, .tz-fid-escena-fondo, .tz-fid-qr-fondo, .tz-calif-fondo, .tz-etq-fondo, .tz-fcanje-fondo, .tz-ficha-fondo, .tz-fidm-aviso-fondo, .tz-metag-fondo, .tz-mirep-fondo, .tz-opn-fondo, .tz-radm-fondo, .tz-rep-fondo, .tz-neon-telon) body { overflow: hidden !important; }
      html:has(.tz-modal-backdrop, .tz-fid-escena-fondo, .tz-fid-qr-fondo, .tz-calif-fondo, .tz-etq-fondo, .tz-fcanje-fondo, .tz-ficha-fondo, .tz-fidm-aviso-fondo, .tz-metag-fondo, .tz-mirep-fondo, .tz-opn-fondo, .tz-radm-fondo, .tz-rep-fondo, .tz-neon-telon) body {
        padding-right: var(--tz-barra, 0px) !important; }
      .tz-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 60;
        background: rgba(5, 3, 12, 0.75);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 10px;
      }
      .tz-modal {
        position: relative;
        width: 100%;
        max-width: 460px;
        max-height: 90vh;
        overflow-y: auto;
        /* Sin esto, "overflow-y: auto" + el otro eje sin declarar
           computa a "overflow-x: auto" por regla del spec de CSS (los
           dos ejes de overflow se acoplan si uno no es "visible") —
           cualquier contenido que se pasara por 1px de ancho (ej. el
           preview de Gestión de Imagen) disparaba una scrollbar
           horizontal molesta abajo del modal. */
        overflow-x: hidden;
        background: var(--panel-solid);
        border: 1px solid rgba(43,232,255,0.25);
        border-radius: 18px;
        padding: 26px 18px 20px;
        box-shadow: 0 0 50px rgba(43,232,255,0.15);
        /* Firefox */
        scrollbar-width: thin;
        scrollbar-color: rgba(43,232,255,0.35) transparent;
      }
      .tz-modal-wide { max-width: 560px; }

      /* ---------- Fase 3: Radar / Mapas (RadarGlobal.jsx, MapaViaje.jsx) ---------- */
      .tz-radar-modal {
        position: relative;
        width: 100%;
        max-width: 480px;
        height: 82vh;
        max-height: 640px;
        border-radius: 18px;
        overflow: hidden;
        background: var(--panel-solid);
        border: 1px solid rgba(43,232,255,0.25);
        box-shadow: 0 0 50px rgba(43,232,255,0.15);
      }
      .tz-radar-map {
        width: 100%;
        height: 100%;
        z-index: 0;
      }
      /* Radar a pantalla completa (móvil y escritorio). En escritorio el
         buscador y los chips van arriba a la izquierda. */
      .tz-modal-backdrop.tz-radar-full { padding: 0; background: #05080f; backdrop-filter: none; }
      .tz-radar-full .tz-radar-modal {
        max-width: none; height: 100vh; height: 100dvh; max-height: none; border-radius: 0; border: 0; box-shadow: none;
        animation: tz-radar-full-in 0.45s cubic-bezier(.34,1.3,.64,1) both;
      }
      @keyframes tz-radar-full-in { from { opacity: 0; transform: scale(0.92); border-radius: 24px; } to { opacity: 1; transform: none; border-radius: 0; } }
      .tz-radar-full .tz-anuncio-close { top: calc(16px + env(safe-area-inset-top, 0px)); }
      .tz-radar-full .tz-radar-buscador-wrap,
      .tz-radar-full .tz-radar-cambiar-btn,
      .tz-radar-full .tz-radar-loading { top: calc(16px + env(safe-area-inset-top, 0px)); }
      .tz-radar-full .tz-radar-confirmar-btn { bottom: calc(78px + env(safe-area-inset-bottom, 0px)); }
      .tz-radar-full .tz-radar-empty { bottom: calc(16px + env(safe-area-inset-bottom, 0px)); }
      @media (min-width: 768px) {
        .tz-radar-full .tz-radar-buscador-wrap { width: 440px; }
      }
      .tz-radar-cambiar-btn {
        position: absolute;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 21;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 16px;
        border-radius: 999px;
        border: 1px solid var(--danger);
        background: rgba(5,3,12,0.75);
        backdrop-filter: blur(3px);
        color: var(--danger);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
      }
      .tz-radar-cambiar-btn:hover { background: rgba(255,84,112,0.18); }
      /* Buscador de direcciones movido acá adentro (RadarGlobal.jsx) —
         antes vivía en la barra superior de HomePage.jsx, esta ronda lo
         mudó para que viva exclusivamente dentro del Radar. */
      .tz-radar-buscador-wrap {
        position: absolute;
        top: 16px;
        left: 16px;
        /* Bug real: .tz-buscador-wrap (clase base, ver arriba) trae
           width:100% — en un elemento position:absolute eso fuerza el
           100% del CONTENEDOR (el modal entero), pisando por completo el
           ancho que left/right intentaban calcular solos. El buscador
           terminaba desbordando bien por encima de donde empieza la "X"
           de cerrar, superponiéndosele. El width explícito de acá abajo
           anula ese 100% y sí respeta el margen de 60px para la X. */
        width: calc(100% - 76px);
        z-index: 22;
      }
      .tz-radar-loading {
        position: absolute;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 16px;
        border-radius: 999px;
        background: rgba(5,3,12,0.75);
        backdrop-filter: blur(3px);
        border: 1px solid rgba(43,232,255,0.4);
        color: var(--cyan);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
      }
      .tz-radar-pin-manual {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -100%);
        z-index: 15;
        font-size: 34px;
        pointer-events: none;
        filter: drop-shadow(0 4px 6px rgba(0,0,0,0.6));
        animation: tz-radar-pin-bob 1.6s ease-in-out infinite;
      }
      @keyframes tz-radar-pin-bob {
        0%, 100% { transform: translate(-50%, -100%); }
        50% { transform: translate(-50%, -110%); }
      }
      .tz-radar-confirmar-btn {
        position: absolute;
        bottom: 78px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 12px 22px;
        border: none;
        border-radius: 999px;
        background: var(--pink);
        color: #0b0b12;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 15px;
        cursor: pointer;
        box-shadow: 0 6px 24px rgba(0,0,0,0.5);
      }
      /* Confirmar: píldora coral→rosado con brillo neón, texto blanco
         «CONFIRMAR» (como la etiqueta de descuento que pidió el usuario).
         Respira, rebota al tocar y vibra si se toca un vehículo sin
         confirmar (.is-vibra). */
      .tz-radar-confirmar-btn {
        white-space: nowrap;
        padding: 13px 34px;
        font-size: 17px;
        font-weight: 800;
        letter-spacing: 1.2px;
        color: #fff;
        text-shadow: 0 0 8px rgba(255,255,255,0.55);
        background: linear-gradient(90deg, #ff6a3d 0%, #ff3f6c 55%, #ff2f8a 100%);
        border: none;
        box-shadow: 0 0 18px rgba(255,63,108,0.75), 0 0 40px rgba(255,47,138,0.35), inset 0 1px 0 rgba(255,255,255,0.35);
        animation: tz-radar-confirmar-respira 2.2s ease-in-out infinite;
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), filter 0.2s ease;
      }
      .tz-radar-confirmar-btn:hover { filter: brightness(1.08); }
      .tz-radar-confirmar-btn:active { transform: translateX(-50%) scale(0.94); }
      .tz-radar-confirmar-btn.is-vibra {
        animation: tz-radar-confirmar-vibra 0.6s cubic-bezier(.36,.07,.19,.97) 2, tz-radar-confirmar-respira 2.2s ease-in-out 1.2s infinite;
      }
      @keyframes tz-radar-confirmar-respira {
        0%, 100% { box-shadow: 0 0 16px rgba(255,63,108,0.7), 0 0 34px rgba(255,47,138,0.3), inset 0 1px 0 rgba(255,255,255,0.35); }
        50% { box-shadow: 0 0 26px rgba(255,63,108,0.95), 0 0 56px rgba(255,47,138,0.5), inset 0 1px 0 rgba(255,255,255,0.35); }
      }
      @keyframes tz-radar-confirmar-vibra {
        0%, 100% { transform: translateX(-50%); }
        15% { transform: translateX(calc(-50% - 9px)) rotate(-2deg); }
        30% { transform: translateX(calc(-50% + 8px)) rotate(2deg); }
        45% { transform: translateX(calc(-50% - 6px)) rotate(-1.5deg); }
        60% { transform: translateX(calc(-50% + 5px)) rotate(1deg); }
        75% { transform: translateX(calc(-50% - 3px)); }
        90% { transform: translateX(calc(-50% + 2px)); }
      }
      /* Radar en Google Maps (fase 2, parte 3). */
      .tz-radar-map-g { position: relative; }
      .tz-radar-gm { position: absolute; inset: 0; }
      .tz-radar-zoom-g {
        position: absolute; right: 10px; bottom: 26px; z-index: 21; width: 42px;
        display: flex; flex-direction: column; align-items: center; border-radius: 999px; overflow: hidden;
        background: rgba(10,7,22,0.92); border: 1px solid rgba(43,232,255,0.55);
        box-shadow: 0 0 14px rgba(43,232,255,0.3), 0 6px 18px rgba(0,0,0,0.5);
        animation: tz-radar-mi-ubicacion-entra 0.55s cubic-bezier(.34,1.56,.64,1) 0.08s both;
      }
      .tz-radar-zoom-g button {
        width: 42px; height: 38px; display: grid; place-items: center; padding: 0; border: 0; background: none;
        color: var(--cyan); cursor: pointer; -webkit-tap-highlight-color: transparent;
        transition: transform 0.3s cubic-bezier(.34,1.56,.64,1), background 0.2s ease;
      }
      .tz-radar-zoom-g button:active { transform: scale(0.82); background: rgba(43,232,255,0.14); }
      .tz-radar-zoom-g span { width: 22px; height: 1px; background: rgba(43,232,255,0.3); }
      .tz-radar-map-g ~ .tz-radar-mi-ubicacion { bottom: 118px; }
      .tz-buscador-item-sec { display: block; margin-top: 2px; font-size: 11.5px; font-weight: 600; opacity: 0.65; }
      /* Chips: Casa, Trabajo y destinos frecuentes, bajo el buscador. */
      /* Una línea; la flechita despliega hasta 3 (más: se desplaza). El
         relleno de 10px deja entera la luz de cada chip (antes se cortaba
         arriba y abajo por el overflow). */
      .tz-radar-chips-caja { position: relative; margin-top: 2px; }
      .tz-radar-chips {
        display: flex; flex-wrap: wrap; column-gap: 7px; row-gap: 8px; box-sizing: border-box;
        margin: 0 -10px; padding: 10px; max-height: 52px; overflow: hidden;
        transition: max-height 0.45s cubic-bezier(.34,1.3,.64,1);
        scrollbar-width: none;
      }
      .tz-radar-chips::-webkit-scrollbar { display: none; }
      .tz-radar-chips-caja.con-flecha .tz-radar-chips { padding-right: 52px; }
      .tz-radar-chips-caja.is-abierta .tz-radar-chips { max-height: 132px; overflow-y: auto; }
      .tz-radar-chip.is-fuera { visibility: hidden; opacity: 0; }
      /* Desplegada: la dirección se lee entera (hasta 2 líneas por chip). */
      .tz-radar-chips-caja.is-abierta .tz-radar-chip { height: auto; min-height: 32px; border-radius: 16px; }
      .tz-radar-chips-caja.is-abierta .tz-radar-chip-main { white-space: normal; text-align: left; line-height: 1.15; padding: 6px 11px; }
      .tz-radar-chips-caja.is-abierta .tz-radar-chip-txt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .tz-radar-chips-caja.is-abierta .tz-radar-chips.is-desplaza {
        -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), transparent);
        mask-image: linear-gradient(to bottom, #000 calc(100% - 26px), transparent); }
      .tz-radar-chips-flecha {
        position: absolute; top: 10px; right: 0; z-index: 2; width: 32px; height: 32px; padding: 0;
        display: grid; place-items: center; border-radius: 50%; cursor: pointer;
        background: rgba(10,7,22,0.94); border: 1px solid rgba(43,232,255,0.6); color: var(--cyan);
        box-shadow: 0 0 12px rgba(43,232,255,0.35), 0 4px 12px rgba(0,0,0,0.45);
        animation: tz-radar-chip-entra 0.5s cubic-bezier(.34,1.56,.64,1) both;
        -webkit-tap-highlight-color: transparent;
      }
      .tz-radar-chips-flecha svg { transition: transform 0.45s cubic-bezier(.34,1.56,.64,1); }
      .tz-radar-chips-caja.is-abierta .tz-radar-chips-flecha svg { transform: rotate(180deg); }
      .tz-radar-chips-flecha:active { transform: scale(0.86); }
      .tz-radar-chip {
        flex-shrink: 0; display: inline-flex; align-items: center; height: 32px; box-sizing: border-box; max-width: 100%;
        transition: opacity 0.3s ease;
        border-radius: 999px; background: rgba(10,7,22,0.92); border: 1px solid rgba(43,232,255,0.45);
        box-shadow: 0 0 12px rgba(43,232,255,0.22), 0 4px 12px rgba(0,0,0,0.45);
        animation: tz-radar-chip-entra 0.5s cubic-bezier(.34,1.56,.64,1) both;
        animation-delay: calc(var(--i, 0) * 50ms);
      }
      .tz-radar-chip.is-fijo { border-color: rgba(255,216,74,0.7); box-shadow: 0 0 12px rgba(255,216,74,0.3), 0 4px 12px rgba(0,0,0,0.45); }
      .tz-radar-chip.is-nuevo { border-style: dashed; border-color: rgba(255,216,74,0.55); box-shadow: 0 4px 12px rgba(0,0,0,0.45); }
      .tz-radar-chip.is-nuevo.is-activo { border-style: solid; border-color: #ffd84a; box-shadow: 0 0 16px rgba(255,216,74,0.6); }
      .tz-radar-chip-main {
        display: inline-flex; align-items: center; gap: 5px; min-width: 0; padding: 7px 11px; border: 0; background: none;
        color: #fff; font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 13px; cursor: pointer; white-space: nowrap;
        transition: transform 0.3s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-radar-chip-main:active { transform: scale(0.92); }
      .tz-radar-chip-main svg { flex-shrink: 0; color: var(--cyan); }
      .tz-radar-chip.is-fijo .tz-radar-chip-main svg, .tz-radar-chip.is-nuevo .tz-radar-chip-main svg { color: #ffd84a; }
      .tz-radar-chip-txt { overflow: hidden; text-overflow: ellipsis; }
      .tz-radar-chip-x {
        flex-shrink: 0; display: grid; place-items: center; width: 22px; height: 22px; margin-right: 5px; padding: 0;
        border-radius: 50%; border: 0; background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.75); cursor: pointer;
        transition: transform 0.3s cubic-bezier(.34,1.56,.64,1), background 0.2s ease, color 0.2s ease;
      }
      .tz-radar-chip-x:hover { background: rgba(255,84,112,0.25); color: #fff; }
      .tz-radar-chip-x:active { transform: scale(0.8); }
      @keyframes tz-radar-chip-entra {
        0% { opacity: 0; transform: translateY(-6px) scale(0.8); }
        100% { opacity: 1; transform: none; }
      }
      .tz-radar-guardar-aviso {
        position: absolute; bottom: 140px; left: 14px; right: 64px; z-index: 21;
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 9px 10px 9px 14px; border-radius: 14px; background: rgba(12,6,24,0.94); color: #fff;
        border: 1px solid rgba(255,216,74,0.75); box-shadow: 0 0 22px rgba(255,216,74,0.4), 0 8px 24px rgba(0,0,0,0.55);
        font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 13.5px;
        animation: tz-radar-chip-entra 0.5s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-radar-guardar-aviso button {
        flex-shrink: 0; padding: 6px 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.3); background: none;
        color: #fff; font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 12.5px; cursor: pointer;
      }
      .tz-radar-mi-ubicacion {
        position: absolute; right: 10px; bottom: 96px; z-index: 21;
        width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center;
        border: 1px solid rgba(43,232,255,0.7); background: rgba(10,7,22,0.92); color: var(--cyan);
        box-shadow: 0 0 16px rgba(43,232,255,0.45), 0 6px 18px rgba(0,0,0,0.5);
        cursor: pointer;
        animation: tz-radar-mi-ubicacion-entra 0.55s cubic-bezier(.34,1.56,.64,1) both;
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), box-shadow 0.25s ease;
      }
      /* Conductores disponibles (RadarGlobal + TarjetasConductoresRadar):
         botón redondo bajo la X y tarjetas como las de los repartidores
         en el mapa de la Caja. */
      .tz-radar-ver-conductores { position: absolute; right: 16px; top: calc(68px + env(safe-area-inset-top, 0px)); z-index: 23;
        width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; cursor: pointer;
        border: 1px solid rgba(57,255,176,0.7); background: rgba(10,7,22,0.92); color: #39ffb0;
        box-shadow: 0 0 16px rgba(57,255,176,0.4), 0 6px 18px rgba(0,0,0,0.5);
        animation: tz-radar-mi-ubicacion-entra 0.55s cubic-bezier(.34,1.56,.64,1) both;
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), box-shadow 0.25s ease, background .25s ease, color .25s ease; }
      .tz-radar-ver-conductores:hover { transform: scale(1.08); }
      .tz-radar-ver-conductores:active { transform: scale(0.9); }
      .tz-radar-ver-conductores.is-on { color: #05080f; background: #39ffb0; box-shadow: 0 0 22px rgba(57,255,176,0.75); }
      .tz-radar-ver-conductores-n { position: absolute; top: -5px; right: -5px; min-width: 18px; height: 18px; padding: 0 5px; box-sizing: border-box;
        border-radius: 999px; display: grid; place-items: center; font-size: 10.5px; font-weight: 900; color: #05080f; background: #39ffb0;
        box-shadow: 0 0 10px rgba(57,255,176,0.8); animation: tz-amistad-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-radar-full .tz-rutas-cards.tz-radar-cards { z-index: 19; top: calc(40px + env(safe-area-inset-top, 0px));
        max-height: calc(100% - 190px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }
      .tz-radar-full .tz-rutas-cards.tz-radar-cards.con-buscador { top: calc(96px + env(safe-area-inset-top, 0px));
        max-height: calc(100% - 246px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }
      @media (max-width: 640px) { .tz-radar-full .tz-rutas-cards.tz-radar-cards { width: min(326px, calc(100vw - 40px)); } }
      .tz-radar-card-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; }
      .tz-radar-card-chip { padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 800; color: var(--c);
        background: color-mix(in srgb, var(--c) 14%, transparent); border: 1px solid color-mix(in srgb, var(--c) 40%, transparent); }
      .tz-radar-card-chip.is-libre { --c: #39ffb0; }
      .tz-radar-card-chip.is-carrera { --c: #ffb13d; }
      /* Tarjetas de conductores/repartidores en el mapa (mismo diseño que en la Caja). */
      .tz-rep-card { cursor: pointer; display: flex; flex-direction: column; gap: 6px; }
      .tz-rep-card-cab { display: flex; align-items: center; gap: 10px; }
      .tz-rep-card .tz-dlv-rep-foto { border-color: var(--c); box-shadow: 0 0 10px color-mix(in srgb, var(--c) 60%, transparent); }
      .tz-rep-card-info { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; gap: 1px; }
      .tz-rep-card-nombre { font-size: 14px; font-weight: 800; color: #fff; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-rep-card-info small { font-size: 11px; color: #9fb3c8; }
      .tz-rep-card-desc { margin: 0; font-size: 11.5px; line-height: 1.35; color: #c9d6e6;
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      .tz-rep-card-acc { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
      .tz-rep-card-acc .tz-btn-mini { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 10px;
        border-radius: 10px; cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 800; color: #05080f;
        background: var(--c); border: 0; box-shadow: 0 0 12px color-mix(in srgb, var(--c) 55%, transparent);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .25s ease; }
      .tz-rep-card-acc .tz-btn-mini:active { transform: scale(.94); }
      .tz-rep-slot { display: grid; grid-template-rows: 1fr; flex-shrink: 0;
        transition: grid-template-rows .5s cubic-bezier(.34,1.3,.64,1), margin .5s cubic-bezier(.34,1.3,.64,1), opacity .35s ease; }
      .tz-rep-slot > .tz-rep-card { min-height: 0; transition: transform .5s cubic-bezier(.34,1.56,.64,1), opacity .35s ease, box-shadow .4s ease; }
      .tz-rep-slot.is-escondida { grid-template-rows: 0fr; margin-top: -10px; pointer-events: none; }
      .tz-rep-slot.is-escondida > .tz-rep-card { animation: tz-rep-esconde .4s ease both; overflow: hidden; padding-top: 0; padding-bottom: 0; border-width: 0;
        transition: padding .45s cubic-bezier(.34,1.3,.64,1), border-width .45s ease; }
      @keyframes tz-rep-esconde { to { opacity: 0; transform: scale(.88) translateY(-10px); } }
      .tz-rep-card.is-visto { box-shadow: 0 0 0 2px var(--c), 0 0 16px 1px color-mix(in srgb, var(--c) 70%, transparent);
        animation: tz-rep-visto 1.8s ease-in-out infinite; }
      @keyframes tz-rep-visto { 50% { box-shadow: 0 0 0 2px var(--c), 0 0 22px 3px color-mix(in srgb, var(--c) 90%, transparent); } }
      .tz-radar-mi-ubicacion:hover { transform: scale(1.08); box-shadow: 0 0 24px rgba(43,232,255,0.7), 0 6px 18px rgba(0,0,0,0.5); }
      .tz-radar-mi-ubicacion:active { transform: scale(0.9); }
      .tz-radar-mi-ubicacion.is-buscando { box-shadow: 0 0 26px rgba(43,232,255,0.85); }
      @keyframes tz-radar-mi-ubicacion-entra {
        0% { opacity: 0; transform: scale(0.4); }
        100% { opacity: 1; transform: scale(1); }
      }
      .tz-radar-aviso-gps { bottom: auto; top: 76px; }
      .tz-radar-aviso-confirmar {
        position: absolute; bottom: 140px; left: 50%; z-index: 21;
        width: max-content; max-width: calc(100% - 128px); margin: 0;
        padding: 10px 16px; border-radius: 14px;
        background: rgba(12,6,24,0.94); color: #fff;
        border: 1px solid rgba(255,216,74,0.75);
        box-shadow: 0 0 22px rgba(255,216,74,0.45), 0 8px 24px rgba(0,0,0,0.55);
        font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 14px; text-align: center;
        transform: translateX(-50%);
        animation: tz-radar-aviso-entra 0.5s cubic-bezier(.34,1.56,.64,1) both, tz-radar-aviso-sale 0.35s ease 2.85s forwards;
      }
      @keyframes tz-radar-aviso-entra {
        0% { opacity: 0; transform: translateX(-50%) translateY(14px) scale(0.85); }
        100% { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
      }
      @keyframes tz-radar-aviso-sale {
        to { opacity: 0; transform: translateX(-50%) translateY(8px) scale(0.95); }
      }
      .tz-radar-confirmar-btn:disabled {
        opacity: 0.65;
        cursor: not-allowed;
      }
      .tz-radar-manual-error {
        position: absolute;
        bottom: 132px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        max-width: 85%;
        text-align: center;
        color: var(--danger);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 600;
        font-size: 12.5px;
      }
      .tz-radar-empty {
        position: absolute;
        bottom: 16px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        max-width: 90%;
        padding: 10px 16px;
        border-radius: 12px;
        background: rgba(5,3,12,0.75);
        backdrop-filter: blur(3px);
        border: 1px solid var(--border-soft);
        color: var(--text-dim);
        font-size: 12.5px;
        text-align: center;
      }
      /* Marcadores (divIcon) — compartidos por RadarGlobal.jsx y
         MapaViaje.jsx. 'tz-radar-marker-wrap' reemplaza la clase
         default de Leaflet ('leaflet-div-icon', fondo blanco + borde)
         para que el punto se vea con el glow de neón de la app, no
         como un pin genérico. */
      .tz-radar-marker-wrap { background: transparent; border: none; }
      .tz-radar-marker {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        border-radius: 50%;
        background: rgba(5,3,12,0.85);
        border: 2px solid var(--tz-marker-color, var(--cyan));
        box-shadow: 0 0 12px var(--tz-marker-color, var(--cyan));
        font-size: 13px;
        line-height: 1;
      }
      /* Panel de Categorías e Íconos, versión chica — mismo círculo/glow
         de .tz-radar-marker, pero para el mapa interno del chat
         (MapaViaje.jsx, 26px) en vez del Radar (48px). */
      .tz-radar-marker-mini-img {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        object-fit: cover;
        background: rgba(5,3,12,0.85);
        border: 2px solid var(--tz-marker-color, var(--cyan));
        box-shadow: 0 0 12px var(--tz-marker-color, var(--cyan));
      }
      /* Fase 3 "Colectivo" — badge flotante junto al carrito
         (RadarGlobal.jsx: iconoVehiculo). El punto (.tz-radar-marker)
         es lo que de verdad está anclado a la coordenada GPS; el badge
         solo flota al lado, no es clickeable (pointer-events:none, el
         click sigue siendo sobre el punto). */
      /* Radar: el vehículo con su luz (RutaNeon.jsx), sin círculo. */
      .tz-vehiculo-luz { width: 30px; height: 30px; flex-shrink: 0; }
      /* width 100%: en Google la marca centra su contenido; sin esto el
         vehículo se corría ~32 px a la derecha de su ancla (se veía
         «moverse» al hacer zoom). Pegado a la izquierda, como en Leaflet. */
      .tz-vehiculo-marker-group {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 6px;
        width: 100%;
        height: 100%;
      }
      /* Círculo perfecto (w-12 h-12 ~ 48px) — ancho/alto fijos y
         flex-shrink:0, no el 'width/height:100%' genérico de
         .tz-radar-marker (dentro de un flex row junto al badge, un
         100% relativo se prestaba a achicarse/estirarse de forma rara). */
      .tz-radar-marker-vehiculo {
        width: 48px;
        height: 48px;
        flex-shrink: 0;
      }
      /* Panel de Categorías e Íconos: reemplaza al 🚖 genérico cuando el
         Admin configuró un ícono propio para la categoría — mismo
         círculo/glow neón exacto que .tz-radar-marker (borde +
         box-shadow con el color de nivel_servicio), solo que con una
         imagen real adentro en vez de un emoji. */
      .tz-radar-marker-vehiculo-img {
        width: 48px;
        height: 48px;
        flex-shrink: 0;
        border-radius: 50%;
        object-fit: cover;
        background: rgba(5,3,12,0.85);
        border: 2px solid var(--tz-marker-color, var(--cyan));
        box-shadow: 0 0 12px var(--tz-marker-color, var(--cyan));
      }
      .tz-vehiculo-badge {
        display: flex;
        flex-direction: column;
        gap: 2px;
        pointer-events: none;
      }
      .tz-vehiculo-badge-estado {
        padding: 2px 6px;
        border-radius: 5px;
        font-family: 'Rajdhani', sans-serif;
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.4px;
        text-align: center;
        color: #05030c;
      }
      /* "LIBRE" fondo celeste / "EN CARRERA" fondo naranja — colores
         sólidos a propósito (no el glow translúcido del resto de la
         app), es un chip de estado tipo semáforo, tiene que leerse de
         un vistazo arriba de un mapa con movimiento. */
      .tz-vehiculo-badge-libre { background: var(--cyan); }
      .tz-vehiculo-badge-carrera { background: var(--orange, #ff9d3d); }
      .tz-vehiculo-badge-asientos {
        padding: 2px 6px;
        border-radius: 5px;
        background: rgba(5,3,12,0.85);
        border: 1px solid rgba(255,255,255,0.2);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-size: 10px;
        font-weight: 700;
        text-align: center;
      }

      /* Alerta intrusiva de "Hacer Señas" (ConductorPage.jsx) — a
         propósito NO reutiliza .tz-modal (esa tiene padding/scroll
         pensados para formularios largos); esto es una tarjeta chica,
         centrada, que solo interrumpe y deja pasar a "Ver Chat". */
      /* Sin cuadro: el ícono, el texto y el botón flotan sobre el fondo. */
      .tz-senas-fondo { background: rgba(3,2,10,0.82); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
      .tz-senas-alert {
        position: relative;
        width: 100%;
        max-width: 340px;
        text-align: center;
        background: none;
        border: 0;
        padding: 8px 18px;
        box-shadow: none;
        animation: tz-senas-entra .6s cubic-bezier(.34,1.56,.64,1) both;
      }
      /* inline-block con aire alrededor: en iPhone el emoji (más ancho que su
         caja) se cortaba con el filtro de brillo y al girar. */
      .tz-senas-alert-icon { font-size: 54px; line-height: 1.15; display: inline-block; padding: 14px 20px; margin: -14px 0 0; overflow: visible;
        filter: drop-shadow(0 0 18px rgba(57,255,176,0.55));
        animation: tz-senas-saludo 1.6s ease-in-out .4s infinite; transform-origin: 60% 90%; }
      .tz-senas-alert h2 {
        margin: 0 0 22px;
        font-family: 'Orbitron', sans-serif;
        font-size: 19px;
        color: var(--text);
        line-height: 1.4;
        background: none;
        border: 0;
        box-shadow: none;
        text-shadow: 0 0 16px rgba(57,255,176,0.55);
      }
      @keyframes tz-senas-entra { from { opacity: 0; transform: scale(.7) translateY(16px); } to { opacity: 1; transform: none; } }
      @keyframes tz-senas-saludo { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-12deg); } 75% { transform: rotate(10deg); } }
      /* Selector compuesto (no .tz-senas-alert-btn solo) a propósito:
         .tz-scan-btn está definido MÁS ABAJO en esta hoja con la misma
         especificidad (una clase) — sin el .tz-scan-btn acá adelante,
         su cian ganaba por orden de aparición y pisaba este verde. */
      .tz-reasignada-txt { margin: -12px 0 20px; font-size: 14px; line-height: 1.45; color: var(--text-dim); }
      .tz-scan-btn.tz-senas-alert-btn { background: var(--green-bg); border-color: rgba(57,255,176,0.5); color: var(--green); }

      /* ---- Chat Interno (ChatModal / ConductorChatInboxModal) ----
         Tema Rosado Neón a propósito (distinto del cyan del resto de
         la app) — así un modal de chat abierto se distingue de un
         modal de pagos/gestión de un vistazo. IMPORTANTE: el rosado va
         SOLO en el shell exterior del modal (.tz-chat-modal-shell),
         el botón de enviar y el nombre del hilo — la tarjeta del
         conductor (ConductorPublicCard, reusada tal cual acá) NUNCA
         pierde su glow por categoría (oro VIP / rosa Premium / cian
         Ejecutivo), a propósito no hay ningún override de sus colores
         acá. 'text-transform: none' explícito en el texto libre del
         chat (burbujas, input) — nada de esto debe heredar el
         uppercase que sí es correcto en headers/labels del resto de
         la UI. */
      .tz-modal-close { z-index: 5; }
      /* padding-top extra (el resto de .tz-modal usa 26px) — la 'X'
         ocupa top:14px a 44px de alto; sin este colchón, la tarjeta del
         conductor (ConductorPublicCard, que arranca pegada al padding
         normal) le quedaba justo debajo/pisada por el botón. Con 52px
         el contenido arranca claramente después del borde inferior de
         la 'X', ningún solape aunque el glow de la tarjeta agregue
         algo de blur visual alrededor. */
      /* Igual que el chat de Caja (y que los chats de Mensajes): borde cian
         del modal, los mensajes en una caja con borde y el pie de escribir
         pegado abajo de esa caja. */
      .tz-chat-modal-shell {
        padding-top: 52px;
        /* Antes heredaba de .tz-modal: 'overflow-y:auto' + 'max-height:
           90vh' sobre TODO el modal — hacer scroll movía la tarjeta del
           conductor y el input de escribir junto con los mensajes.
           Acá: altura tope fija (85vh) + flex-column — el único hijo
           que puede crecer/scrollear es .tz-chat-window (flex:1, ver
           abajo), todo lo demás (tarjeta compacta, "Chat", input)
           queda fijo arriba/abajo. 'overflow: visible' (no 'hidden'):
           un 'hidden' acá decapitaba el glow/box-shadow de la tarjeta
           compacta del conductor apenas se acercaba al borde — el
           scroll aislado NO depende de que este contenedor recorte
           nada, lo logran 'max-height' + 'min-height:0' en la cadena
           flex + el 'overflow-y:auto' propio de .tz-chat-messages más
           abajo, así que 'visible' acá es seguro.
           Fix UI (Colapso del Modal): 'height' explícito, no solo
           'max-height' — antes esto SOLO ponía un tope, sin piso: la
           altura real quedaba en 'auto' (a medida del contenido), así
           que ocultar el mapa (menos contenido) encogía el modal
           ENTERO en vez de cederle ese espacio a .tz-chat-messages.
           Con una altura fija de verdad, toda la cadena flex:1 de abajo
           (.tz-chat-window/.tz-chat-messages) recién tiene un tamaño
           real del cual repartirse el espacio libre. */
        display: flex;
        flex-direction: column;
        height: 85vh;
        max-height: 85vh;
        overflow: visible;
      }
      .tz-chat-modal-shell .tz-payment-modal {
        flex: 1 1 auto;
        min-height: 0;
        /* Mismo motivo que arriba: visible, no hidden, para no
           recortar el glow de la tarjeta compacta. */
        overflow: visible;
      }
      /* Todo menos la ventana de mensajes se queda fijo (flex-shrink:0)
         — la tarjeta compacta del conductor, el "Chat" y el input no
         se comprimen ni se mueven cuando el chat scrollea. */
      .tz-chat-modal-shell .tz-payment-modal > *:not(.tz-chat-window) {
        flex-shrink: 0;
      }
      /* Cabecera COMPACTA del conductor dentro del Chat (distinta de
         ConductorPublicCard a propósito, ver ChatModal.jsx): sin foto
         ni descripción, solo Nombre/Placa/Estado, para no comerse
         espacio vertical que le hace falta a los mensajes. Conserva el
         glow por categoría (data-nivel) igual que la tarjeta completa. */
      .tz-chat-conductor-compact {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 6px 10px;
        padding: 10px 14px;
        /* Colchón extra además del padding del modal — margen propio
           para que el glow (box-shadow) tenga de sobra dónde
           expandirse sin llegar a tocar el 'overflow:visible' del
           padre y sin superponerse al "Chat" de más abajo. */
        margin: 4px 4px 8px;
        border-radius: 12px;
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, rgba(43,232,255,0.55), rgba(255,47,158,0.5)) border-box;
        border: 1px solid transparent;
      }
      .tz-chat-conductor-compact[data-nivel="vip"] {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, #ffd700, #ff9f00) border-box;
        box-shadow: 0 0 0 1.5px #ffd700, 0 0 16px rgba(255,215,0,0.3);
      }
      .tz-chat-conductor-compact[data-nivel="premium"] {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, var(--pink), #ff85cf) border-box;
        box-shadow: 0 0 0 1.5px var(--pink), 0 0 16px rgba(255,47,158,0.3);
      }
      .tz-chat-conductor-compact[data-nivel="ejecutivo"] {
        background:
          linear-gradient(var(--panel-solid), var(--panel-solid)) padding-box,
          linear-gradient(135deg, var(--cyan), #8fe9ff) border-box;
        box-shadow: 0 0 0 1.5px var(--cyan), 0 0 14px rgba(43,232,255,0.28);
      }
      .tz-chat-conductor-compact-name {
        font-weight: 700;
        color: var(--text);
        font-size: 14px;
      }
      .tz-chat-conductor-compact-meta {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      /* Recorte de 4 líneas EXACTO — compartido por ConductorPublicCard
         (Home/ConductorPage/ChatModal): sea cual sea la vista, una
         descripción larga nunca deforma la tarjeta ni se sale del
         marco, se corta con "…" a la 4ª línea. */
      /* Tarjeta del conductor sin descripción (va en su perfil): estado
         y placa en una sola fila, la tarjeta queda más baja. */
      .tz-card-bottom.tz-card-bottom-fila { flex-direction: row; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; }
      .tz-card-bottom-fila .tz-card-priceqty { margin-left: auto; }
      .tz-card-desc-clamp {
        margin: 4px 0 0;
        color: var(--text-dim);
        font-size: 12.5px;
        line-height: 1.4;
        text-transform: none;
        display: -webkit-box;
        -webkit-line-clamp: 4;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
        overflow-wrap: anywhere;
      }
      .tz-chat-window {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 10px;
        /* Único elemento que crece/se achica dentro del shell del chat
           — 'min-height:0' es lo que permite que un hijo flex se
           angoste por debajo de su alto de contenido en vez de forzar
           al padre a desbordar (el motivo #1 por el que el scroll
           aislado no funciona si se te olvida ponerlo). 'overflow:
           hidden' acá (no en .tz-chat-modal-shell, ese sigue 'visible'
           por el glow de la tarjeta) blinda a que NADA de acá adentro
           pueda derramarse sobre otro elemento del modal. */
        flex: 1 1 auto;
        min-height: 0;
        /* visible: el brillo de los botones del pie (micrófono, enviar, gema)
           no se corta; el desplazamiento lo maneja .tz-chat-messages. */
        overflow: visible;
      }
      .tz-chat-messages {
        display: flex;
        flex-direction: column;
        gap: 8px;
        /* flex:1 + min-height:0 es la arquitectura completa del scroll
           aislado: crece para llenar el espacio libre, pero puede
           angostarse todo lo que haga falta para cederle su tamaño
           natural al footer (ver .tz-chat-footer) — antes tenía
           'min-height:100px', un piso que competía por espacio con el
           footer y lo aplastaba/recortaba en pantallas bajas (el bug
           reportado). El propio scroll interno (overflow-y:auto) es lo
           que garantiza que los mensajes siguen siendo alcanzables aun
           con poca altura visible. */
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        padding: 14px 6px;
        /* Bordes suaves arriba y abajo: los mensajes se desvanecen al
           entrar y salir del área visible en vez de cortarse en seco. */
        -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
        mask-image: linear-gradient(to bottom, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
        /* #root (index.css, plantilla de Vite) hereda text-align:center
           a todo el árbol — sin este reset, cada burbuja seguía
           parada a la izquierda/derecha por 'align-self' (eso ya
           andaba bien), pero el TEXTO de adentro quedaba centrado
           dentro de su propia caja en vez de pegado al borde natural
           de lectura, y en burbujas anchas eso se leía como "todo
           centrado". Estilo WhatsApp real: recibidos a la izquierda,
           enviados a la derecha — burbuja Y texto. */
        text-align: left;
      }
      /* Fase 2 "Contratos Inteligentes" — panel que aparece arriba de
         los mensajes cuando el hilo tiene una oferta aceptada
         (viajeIniciado, ver ChatWindow.jsx). 'flex-shrink:0' lo mete en
         la misma arquitectura que el footer: nunca se achica, y
         .tz-chat-messages (flex:1) le cede el lugar solo. */
      /* Fase 3: el panel ahora es columna — el mapa (MapaViaje.jsx)
         arriba, la fila de texto/acciones abajo (antes era todo una
         sola fila de texto). */
      /* Aviso de cancelación remota (ChatWindow.jsx) — flota arriba de
         todo lo demás del chat un momento antes de que el modal se
         cierre solo, para que no sea un cierre sorpresivo. */
      /* Aviso de viaje cancelado: va a document.body (portal) y queda por
         encima de todo — modales, mapa y avisos. La capa .tz-root solo
         aporta los colores del tema (sin fondo ni alto propios). */
      .tz-root.tz-chat-toast-capa {
        min-height: 0;
        width: 0;
        height: 0;
        background: none;
        overflow: visible;
      }
      .tz-chat-toast-capa .tz-chat-toast {
        background: rgba(40, 8, 18, 0.94);
        box-shadow: 0 0 18px rgba(255, 84, 112, 0.55);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
      }
      .tz-chat-toast {
        position: fixed;
        top: max(16px, env(safe-area-inset-top));
        left: 50%;
        transform: translateX(-50%);
        z-index: 100000;
        max-width: 92%;
        padding: 8px 16px;
        border-radius: 999px;
        background: rgba(255,84,112,0.15);
        border: 1px solid var(--danger);
        color: var(--danger);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12.5px;
        text-align: center;
        box-shadow: 0 4px 20px rgba(0,0,0,0.4);
      }
      /* Toast flotante de nivel página (HomePage.jsx) — "sin destino,
         no se puede pedir taxi". 'position:fixed' + z-index alto
         (encima de .tz-modal-backdrop, z-index:60) porque puede
         disparar con el RadarGlobal todavía abierto (clic en un
         vehículo sin haber buscado destino). */
      .tz-toast-flotante {
        position: fixed;
        top: 16px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 70;
        max-width: 90%;
        padding: 10px 18px;
        border-radius: 999px;
        background: rgba(255,84,112,0.18);
        backdrop-filter: blur(4px);
        border: 1px solid var(--danger);
        color: var(--danger);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        text-align: center;
        box-shadow: 0 4px 24px rgba(0,0,0,0.5);
      }
      /* UX: colapsar el mapa — el botón vive arriba de todo el panel,
         el mapa en sí se saca del flujo (display:none) sin desmontar
         el componente (ver el comentario en ChatWindow.jsx sobre por
         qué el lado Conductor no puede desmontarlo). */
      .tz-chat-mapa-toggle-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        align-self: center;
        padding: 4px 12px;
        border: none;
        border-radius: 999px;
        background: rgba(43,232,255,0.15);
        color: var(--cyan);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 11px;
        cursor: pointer;
      }
      .tz-chat-mapa-toggle-btn:hover { background: rgba(43,232,255,0.25); }
      .tz-chat-mapa-oculto { display: none; }
      .tz-chat-viaje-panel {
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
        border-radius: 12px;
        background: rgba(43,232,255,0.1);
        border: 1px solid rgba(43,232,255,0.35);
        color: var(--cyan);
        overflow: hidden;
      }
      .tz-chat-viaje-panel-conductor {
        background: var(--green-bg);
        border-color: rgba(57,255,176,0.4);
        color: var(--green);
      }
      .tz-chat-viaje-panel-info {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        text-align: center;
      }
      /* Mapa chico del viaje en curso — MapaViaje.jsx. */
      .tz-mapa-viaje {
        width: 100%;
        height: 140px;
        border-radius: 8px;
        z-index: 0;
      }
      .tz-mapa-viaje-loading {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 90px;
        color: var(--text-dim);
        font-size: 12.5px;
      }
      /* Overlay chico ENCIMA del mapa (no lo reemplaza) mientras
         todavía no llegó ninguna posición — el mapa (tiles, controles)
         se ve completo desde el primer render, ver MapaViaje.jsx. */
      .tz-mapa-viaje-loading-overlay {
        position: absolute;
        top: 8px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10;
        height: auto;
        padding: 5px 12px;
        border-radius: 999px;
        background: rgba(5,3,12,0.8);
        backdrop-filter: blur(3px);
        border: 1px solid rgba(255,255,255,0.15);
      }
      /* Botón "volver a vista amplia" — el mapa ahora se puede mover y
         hacer zoom libremente (el auto-encuadre solo corre una vez), así
         que hace falta una forma explícita de recentrar. */
      .tz-mapa-viaje-recentrar {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 999px;
        background: rgba(5,3,12,0.8);
        backdrop-filter: blur(3px);
        border: 1px solid rgba(255,255,255,0.15);
        color: var(--cyan);
        cursor: pointer;
      }
      .tz-mapa-viaje-recentrar:active {
        transform: scale(0.92);
      }
      /* Botón "Cancelar Viaje" — vive DENTRO del panel del Pasajero, no
         suelto: 'flex-wrap' arriba deja que baje de línea en pantallas
         angostas en vez de recortarse. */
      .tz-chat-cancelar-btn {
        flex-shrink: 0;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid var(--danger);
        background: rgba(255,84,112,0.12);
        color: var(--danger);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        white-space: nowrap;
        cursor: pointer;
      }
      .tz-chat-cancelar-btn:hover { background: rgba(255,84,112,0.22); }
      /* "Reportar" en pleno viaje (BotonReportar), al lado de Cancelar. */
      .tz-brep.tz-chat-reportar-btn { border-radius: 8px; font-family: 'Rajdhani', sans-serif; font-size: 12px; }
      /* "✅ Pasajero Recogido" (Conductor, Fase 3) — verde, al lado del
         rojo de Cancelar en el mismo panel. */
      /* Navegación Externa (Google Maps/Waze) — reemplaza al trazado
         interno de OSRM, ver ChatWindow.jsx/MapaViaje.jsx. Fila propia
         para que los dos "botones" (son <a>, no <button>) quepan uno al
         lado del otro sin competir con Cancelar/Finalizar. */
      .tz-chat-nav-externa-row {
        display: flex;
        gap: 8px;
        width: 100%;
        flex-wrap: wrap;
      }
      .tz-chat-nav-externa-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        flex: 1 1 auto;
        padding: 8px 12px;
        border-radius: 8px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        white-space: nowrap;
        text-decoration: none;
        cursor: pointer;
      }
      .tz-chat-nav-maps-btn {
        border: 1px solid rgba(43,232,255,0.5);
        background: rgba(43,232,255,0.12);
        color: var(--cyan);
      }
      .tz-chat-nav-maps-btn:hover { background: rgba(43,232,255,0.22); }
      .tz-chat-nav-waze-btn {
        border: 1px solid rgba(43,232,255,0.5);
        background: rgba(43,232,255,0.12);
        color: #7cf9ff;
      }
      .tz-chat-nav-waze-btn:hover { background: rgba(43,232,255,0.22); }
      .tz-chat-recogido-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        flex-shrink: 0;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid rgba(57,255,176,0.5);
        background: var(--green-bg);
        color: var(--green);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        white-space: nowrap;
        cursor: pointer;
      }
      .tz-chat-recogido-btn:hover:not(:disabled) { background: rgba(57,255,176,0.22); }
      /* Deshabilitado (Regla de Doble Proximidad, <100m del pasajero) —
         gris explícito, no solo verde atenuado, para que se lea claro
         que todavía no se puede tocar. */
      .tz-chat-recogido-btn:disabled {
        opacity: 0.6;
        cursor: not-allowed;
        background: rgba(255,255,255,0.05);
        border-color: var(--border-soft);
        color: var(--text-dim);
      }
      /* Modal de confirmación (Cancelar Viaje) — tarjeta chica, no el
         .tz-modal genérico (ese trae scroll/padding pensado para
         formularios largos). */
      .tz-confirm-dialog {
        position: relative;
        width: 100%;
        max-width: 300px;
        text-align: center;
        background: var(--panel-solid);
        border: 1px solid rgba(255,84,112,0.4);
        border-radius: 16px;
        padding: 22px 20px;
        box-shadow: 0 0 50px rgba(255,84,112,0.2);
      }
      .tz-confirm-dialog p {
        margin: 0 0 16px;
        color: var(--text);
        font-size: 14px;
        line-height: 1.4;
      }
      .tz-confirm-dialog-actions {
        display: flex;
        gap: 10px;
      }
      .tz-confirm-dialog-actions .tz-camera-cancel { flex: 1; }
      .tz-confirm-dialog-danger {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 10px;
        border-radius: 10px;
        border: 1px solid var(--danger);
        background: rgba(255,84,112,0.15);
        color: var(--danger);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
      }
      .tz-confirm-dialog-danger:hover:not(:disabled) { background: rgba(255,84,112,0.25); }
      .tz-confirm-dialog-danger:disabled { opacity: 0.5; cursor: not-allowed; }
      /* Pasajero, con viaje ya iniciado: el historial se "minimiza" a
         una franja baja con su propio scroll — el panel de arriba pasa
         a ser el protagonista visual. Va DESPUÉS de .tz-chat-messages
         en la hoja para poder pisar su 'flex:1 1 auto'. */
      .tz-chat-messages-mini {
        flex: 1 1 auto;
        min-height: 150px;
      }
      @keyframes tzChatBubbleIn {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .tz-chat-bubble {
        align-self: flex-start;
        max-width: 80%;
        min-width: 0;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 12px 12px 12px 4px;
        padding: 8px 12px;
        animation: tzChatBubbleIn 0.28s ease-out;
      }
      /* Tope de ~4 líneas (14px * 1.4 de line-height * 4) con scroll
         propio adentro — un mensaje gigante sin espacios (ej. "siii...")
         nunca estira la tarjeta ni se sale del modal; si es más largo
         que eso, se puede scrollear DENTRO de su propia burbuja en vez
         de perder el contenido. */
      .tz-chat-bubble p {
        margin: 0;
        color: var(--text);
        font-size: 14px;
        line-height: 1.4;
        max-height: calc(1.4em * 4);
        overflow-y: auto;
        overflow-wrap: anywhere;
        word-break: break-word;
        text-transform: none;
        white-space: pre-wrap;
      }
      /* Mini-Mapa en Mensaje de Señas — imagen estática de Mapbox
         (RadarGlobal/MapaViaje siguen siendo los únicos mapas
         interactivos, esto es solo una previsualización). Ancho
         completo de la burbuja, esquinas redondeadas propias (la
         burbuja ya tiene las suyas, pero la imagen pisa esa esquina si
         no se redondea aparte), separada del texto por un margen chico. */
      /* Mini-mapa A→B del primer mensaje (MiniMapaSenas.jsx): interactivo. */
      .tz-chat-minimapa {
        position: relative;
        display: block;
        width: min(260px, 100%);
        margin-bottom: 6px;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid rgba(43,232,255,0.35);
        box-shadow: 0 0 14px rgba(43,232,255,0.18);
        animation: tz-minimapa-in .55s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-chat-minimapa-mapa { width: 100%; height: 160px; z-index: 0; background: #0b0820; }
      .tz-chat-minimapa .tz-mapa-viaje-recentrar { z-index: 500; }
      @keyframes tz-minimapa-in { from { opacity: 0; transform: scale(.94); filter: blur(2px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-chat-bubble-mine {
        align-self: flex-end;
        text-align: right;
        background: rgba(255,47,158,0.12);
        border-color: rgba(255,47,158,0.45);
        border-radius: 12px 12px 4px 12px;
        box-shadow: 0 0 14px rgba(255,47,158,0.18);
      }
      .tz-chat-bubble-time {
        display: block;
        margin-top: 3px;
        font-size: 10.5px;
        color: var(--text-dim);
      }
      /* Checks de Lectura (Fase 6) — mismo criterio visual de WhatsApp:
         gris para "enviado" (✓), celeste/azul para "leído" (✓✓). Vive
         pegado a la hora, mismo tamaño chico. */
      .tz-chat-check {
        margin-left: 4px;
        color: var(--text-dim);
      }
      .tz-chat-check-leido {
        color: var(--cyan);
      }
      /* ---- "Escribiendo…": tres puntitos (PuntosEscribiendo.jsx) ---- */
      .tz-escribiendo {
        display: flex;
        align-items: center;
        gap: 8px;
        align-self: flex-start;
        margin: 4px 0 2px;
        padding: 9px 12px;
        border-radius: 14px 14px 14px 4px;
        background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.08);
        width: fit-content;
      }
      .tz-escribiendo-puntos { display: inline-flex; gap: 4px; }
      .tz-escribiendo-puntos i {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--pink);
        animation: tz-escribiendo-salto 1.1s ease-in-out infinite;
      }
      .tz-escribiendo-puntos i:nth-child(2) { animation-delay: 0.15s; }
      .tz-escribiendo-puntos i:nth-child(3) { animation-delay: 0.3s; }
      .tz-escribiendo-quien {
        font-family: 'Rajdhani', sans-serif;
        font-size: 12px;
        font-weight: 600;
        color: var(--text-dim);
      }
      @keyframes tz-escribiendo-salto {
        0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
        30% { transform: translateY(-4px); opacity: 1; }
      }
      .tz-chat-typing {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 11px 14px;
      }
      @keyframes tzTypingBounce {
        0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
        30% { transform: translateY(-4px); opacity: 1; }
      }
      .tz-chat-typing-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--pink);
        animation: tzTypingBounce 1.1s ease-in-out infinite;
      }
      .tz-chat-typing-dot:nth-child(2) { animation-delay: 0.15s; }
      .tz-chat-typing-dot:nth-child(3) { animation-delay: 0.3s; }
      /* Fase 1 "Contratos Inteligentes" — burbuja especial cuando el
         Pasajero recibe una propuesta de tarifa del Conductor (mensaje
         que arranca con "S/", ver MessageBubble en ChatWindow.jsx). */
      .tz-chat-bubble-contrato {
        align-self: center;
        width: 92%;
        max-width: 92%;
        text-align: center;
        background: rgba(215,255,59,0.08);
        border-color: rgba(215,255,59,0.4);
        border-radius: 14px;
      }
      .tz-chat-contrato-texto {
        margin: 0 0 8px;
        color: var(--text);
        font-size: 14px;
      }
      /* ---- Gema verde en la oferta (fase 2 de gemas) ---- */
      .tz-chat-gema-toggle { margin: 10px 0 2px; }
      .tz-chat-gema-toggle > button {
        width: 100%; display: flex; align-items: center; gap: 10px; text-align: left;
        padding: 9px 12px; border-radius: 14px; cursor: pointer; color: var(--text);
        border: 1px solid rgba(57,255,176,0.35);
        background: rgba(57,255,176,0.07);
        transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease, transform 0.25s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-chat-gema-toggle > button:active { transform: scale(0.98); }
      .tz-chat-gema-toggle.is-on > button {
        border-color: #39ffb0;
        background: linear-gradient(110deg, rgba(57,255,176,0.2), rgba(43,232,255,0.16));
        box-shadow: 0 0 18px rgba(57,255,176,0.35), inset 0 0 12px rgba(57,255,176,0.12);
      }
      .tz-chat-gema-toggle.is-bloqueado > button { opacity: 0.6; cursor: not-allowed; border-style: dashed; }
      .tz-chat-gema-ico { font-size: 18px; line-height: 1; filter: drop-shadow(0 0 6px rgba(57,255,176,0.8)); }
      .tz-chat-gema-toggle.is-on .tz-chat-gema-ico { animation: tz-chat-gema-late 1.4s ease-in-out infinite; }
      @keyframes tz-chat-gema-late {
        0%, 100% { transform: scale(1) rotate(0deg); }
        50% { transform: scale(1.22) rotate(-8deg); }
      }
      .tz-chat-gema-textos { flex: 1; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
      .tz-chat-gema-textos strong { font-size: 13px; }
      .tz-chat-gema-textos small { font-size: 11.5px; color: var(--text-dim); }
      .tz-chat-gema-toggle .tz-gemas-switch {
        position: relative; flex-shrink: 0; width: 46px; height: 26px; border-radius: 999px;
        border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
        transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
      }
      .tz-chat-gema-toggle .tz-gemas-switch-bola {
        position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%;
        background: var(--text-dim);
        transition: transform 0.45s cubic-bezier(0.2, 1.6, 0.4, 1), background 0.3s ease, box-shadow 0.3s ease;
      }
      .tz-chat-gema-toggle .tz-gemas-switch-on {
        background: linear-gradient(110deg, rgba(57,255,176,0.35), rgba(43,232,255,0.35));
        border-color: #2be8ff; box-shadow: 0 0 14px rgba(43,232,255,0.45);
      }
      .tz-chat-gema-toggle .tz-gemas-switch-on .tz-gemas-switch-bola { transform: translateX(20px); background: #fff; box-shadow: 0 0 10px #2be8ff; }
      /* La línea de gema NO hereda el scroll de '.tz-chat-bubble p': un
         overflow distinto de visible recortaba el brillo de la gema. */
      .tz-chat-bubble p.tz-chat-gema-linea, .tz-chat-gema-linea {
        max-height: none; overflow: visible; padding: 2px 0 2px 3px;
        margin: 6px 0 0; display: flex; align-items: center; gap: 6px; justify-content: center;
        font-size: 12px; font-weight: 700; color: #39ffb0;
        animation: tz-chat-gema-aparece 0.5s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-chat-gema-linea.is-conductor { justify-content: flex-start; }
      .tz-chat-gema-linea.is-devuelta { color: var(--text-dim); }
      @keyframes tz-chat-gema-aparece {
        from { opacity: 0; transform: translateY(4px) scale(0.92); filter: blur(2px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      .tz-chat-contrato-acciones {
        display: flex;
        gap: 8px;
      }
      .tz-chat-contrato-btn {
        flex: 1;
        padding: 8px 10px;
        border-radius: 10px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
        border: 1px solid transparent;
      }
      .tz-chat-contrato-aceptar {
        background: var(--green-bg);
        border-color: rgba(57,255,176,0.5);
        color: var(--green);
      }
      .tz-chat-contrato-aceptar:hover { background: rgba(57,255,176,0.22); }
      .tz-chat-contrato-rechazar {
        background: rgba(255,84,112,0.1);
        border-color: rgba(255,84,112,0.45);
        color: var(--danger);
      }
      .tz-chat-contrato-rechazar:hover { background: rgba(255,84,112,0.2); }
      /* Oferta ya resuelta (aceptada/rechazada) — reemplaza a los
         botones, ver MessageBubble en ChatWindow.jsx. */
      .tz-chat-contrato-resultado {
        margin: 0;
        color: var(--text-dim);
        font-size: 13px;
        font-weight: 700;
      }
      .tz-chat-contrato-resultado-ok { color: var(--green); }
      /* Mensaje de sistema (ej. "El pasajero rechazó la tarifa") — no
         es de nadie, burbuja centrada neutra sin acciones. */
      .tz-chat-bubble-sistema {
        align-self: center;
        max-width: 90%;
        background: rgba(255,255,255,0.04);
        text-align: center;
      }
      .tz-chat-bubble-sistema p {
        color: var(--text-dim);
        font-size: 12.5px;
        font-style: italic;
      }
      /* Footer del chat — TODO lo que no es el área scrolleable de
         mensajes vive acá (aviso de teléfono, fila de acciones rápidas,
         input), ver .tz-chat-footer en ChatWindow.jsx. 'flex-shrink:0'
         es el blindaje real: nunca se achica ni se recorta, pase lo que
         pase con el alto de los mensajes — es lo que faltaba antes y
         causaba que los chips de tarifa se aplastaran/superpusieran. */
      .tz-chat-footer {
        position: relative;
        flex-shrink: 0;
        /* Refuerzo Fase 2: redundante con el 'flex:1' de .tz-chat-messages
           (ese ya empuja al footer hasta el fondo en cualquier navegador
           que calcule bien la cadena flex), pero 'margin-top:auto' es un
           segundo ancla sin costo — si algo en el medio llegara a fallar,
           esto solo igual pega el footer contra el borde inferior de
           .tz-chat-window en vez de flotar a mitad de altura. */
        margin-top: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      /* Anti-Spam General (Fase 2): reemplaza a .tz-chat-input-row
         entero cuando el hilo ya cerró — mismo lugar, mismo ancho, para
         que el footer no salte de tamaño al pasar de un estado al
         otro. */
      .tz-chat-cerrado-aviso {
        margin: 4px 0 0;
        padding: 10px 4px;
        text-align: center;
        color: var(--text-dim);
        font-size: 13px;
      }
      /* Fila de acciones rápidas — un solo contenedor deslizable para
         los dos roles: adentro va o el botón "Hacer Señas" (Pasajero) o
         los chips de tarifa (Conductor), ver el renderizado condicional
         en ChatWindow.jsx. */
      .tz-chat-quickrow {
        display: flex;
        overflow-x: auto;
        gap: 8px;
        /* Padding en los 4 lados (no solo abajo): 'overflow-x:auto' acá
           recorta cualquier cosa que se salga de esta caja, glow
           incluido — sin aire alrededor, el box-shadow de
           .tz-chat-senas-btn se veía cortado en vez de difuminarse. */
        /* Flota centrada sobre el final del chat, como el botón de
           señas del pasajero. 14px de aire alrededor: el glow de los
           chips no se recorta (por eso 'bottom' descuenta ese aire). */
        position: absolute;
        bottom: calc(100% - 3px);
        left: 50%;
        transform: translateX(-50%);
        z-index: 2;
        width: max-content;
        max-width: calc(100% + 20px);
        padding: 14px;
        box-sizing: border-box;
        scrollbar-width: none;
      }
      .tz-chat-quickrow::-webkit-scrollbar { display: none; }
      /* Los chips de adentro NUNCA se achican (flex-shrink:0) ni
         parten su texto (white-space:nowrap) — así, si hay más de los
         que entran, el usuario desliza en vez de que se compriman. */
      .tz-chat-quickreply-btn {
        flex-shrink: 0;
        white-space: nowrap;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.15s, box-shadow 0.15s;
      }
      .tz-chat-quickreply-btn {
        padding: 8px 16px;
        border-radius: 999px;
        border: 1px solid rgba(43,232,255,0.4);
        background: rgba(43,232,255,0.1);
        color: var(--cyan);
        font-size: 13px;
      }
      .tz-chat-quickreply-btn:hover:not(:disabled) { background: rgba(43,232,255,0.2); box-shadow: 0 0 12px rgba(43,232,255,0.3); }
      .tz-chat-quickreply-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      /* Vibración sutil cada pocos segundos (señas y tarifas rápidas). */
      @keyframes tz-vibrar-sutil {
        0%, 82%, 100% { transform: translate(0, 0) rotate(0); }
        85% { transform: translate(-1px, 0) rotate(-2deg); }
        88% { transform: translate(1px, 0) rotate(2deg); }
        91% { transform: translate(-1px, 0) rotate(-1.5deg); }
        94% { transform: translate(1px, 0) rotate(1deg); }
        97% { transform: translate(0, 0) rotate(-0.5deg); }
      }
      .tz-chat-tonazo-btn:not(:disabled),
      .tz-chat-quickreply-btn:not(:disabled) {
        animation: tz-vibrar-sutil 3.2s ease-in-out infinite;
      }
      .tz-chat-quickreply-btn:nth-child(2) { animation-delay: 0.15s; }
      .tz-chat-quickreply-btn:nth-child(3) { animation-delay: 0.3s; }
      .tz-chat-quickreply-btn:nth-child(4) { animation-delay: 0.45s; }
      /* "Tonazo" (Pasajero, ChatWindow.jsx) — solo el logo, en píldora;
         el contador de restantes vive en el atributo title (tooltip),
         acá abajo solo se muestra el cooldown mientras está activo. */
      /* Flota sobre el final del chat (sin franja propia en el footer). */
      .tz-chat-tonazo-row {
        position: absolute;
        bottom: calc(100% + 11px);
        left: 50%;
        transform: translateX(-50%);
        z-index: 2;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        pointer-events: none;
      }
      .tz-chat-tonazo-row > * { pointer-events: auto; }
      /* Espacio al final de los mensajes para que el botón flotante no
         tape el último. */
      .tz-chat-messages-con-tonazo { padding-bottom: 74px; }
      /* Solo el logo (sin cuadro), 20 px más grande que antes; un brillo
         rosa propio para que se lea sobre cualquier fondo del chat. */
      .tz-chat-tonazo-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        flex-shrink: 0;
        border: none;
        background: none;
        box-shadow: none;
        color: var(--pink);
        cursor: pointer;
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1), filter 0.2s;
      }
      .tz-chat-tonazo-btn:hover:not(:disabled) { transform: scale(1.08); filter: brightness(1.12); }
      .tz-chat-tonazo-btn:active:not(:disabled) { transform: scale(0.94); }
      /* En espera entre avisos: apenas más tenue, nunca oscuro. */
      .tz-chat-tonazo-btn:disabled { opacity: 0.85; cursor: not-allowed; }
      /* Sin destino (Lógica de Negocio) — a propósito NO usa el
         atributo disabled nativo (ver el comentario en ChatWindow.jsx):
         sigue recibiendo el click para mostrar el toast de aviso. Ya no se
         apaga: se veía oscuro justo cuando el pasajero más lo usa. */
      .tz-chat-tonazo-btn-bloqueado { cursor: pointer; }
      .tz-chat-tonazo-logo {
        width: 68px;
        height: 52px;
        object-fit: contain;
        filter: brightness(1.12) saturate(1.15) drop-shadow(0 0 10px rgba(255,47,158,0.8));
      }
      .tz-chat-tonazo-cooldown {
        font-family: 'Rajdhani', sans-serif;
        font-size: 11px;
        color: var(--text-dim);
      }
      /* "+" (Negociación abierta, Conductor) — mismo chip que las
         tarifas fijas pero circular, sin texto. */
      .tz-chat-quickreply-plus {
        width: 34px;
        padding: 8px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .tz-chat-tarifa-custom-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: -4px;
      }
      .tz-chat-tarifa-custom-input {
        flex: 1;
        margin: 0;
      }
      /* "🏁 Finalizar Carrera" — recicla al botón rojo de Cancelar
         cuando el Conductor está a <50m del destino (ver
         DISTANCIA_PROXIMIDAD_M en ChatWindow.jsx). Mismo tamaño/forma
         que .tz-chat-cancelar-btn, verde en vez de rojo. */
      .tz-chat-finalizar-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        flex-shrink: 0;
        padding: 6px 12px;
        border-radius: 8px;
        border: 1px solid rgba(57,255,176,0.5);
        background: var(--green-bg);
        color: var(--green);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        white-space: nowrap;
        cursor: pointer;
      }
      .tz-chat-finalizar-btn:hover:not(:disabled) { background: rgba(57,255,176,0.22); }
      .tz-chat-finalizar-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      /* UX de Mensajes de Sistema Celeste Neón (ChatWindow.jsx) —
         reemplaza a la vieja "pantalla de cierre": "🚀 Viaje Iniciado"/
         "🏁 Viaje Finalizado" son burbujas más del historial, no un
         panel/modal aparte. Mismo layout centrado que .tz-chat-bubble-
         sistema (el aviso neutro), pero con el resplandor celeste. */
      .tz-chat-bubble-sistema-viaje {
        align-self: center;
        max-width: 85%;
        text-align: center;
        border: 1px solid #00ffff;
        background: rgba(8, 32, 38, 0.55);
        box-shadow: 0 0 10px #00ffff;
      }
      .tz-chat-bubble-sistema-viaje p {
        margin: 0;
        color: #7cf9ff;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 14px;
      }
      .tz-chat-cronometro {
        display: inline-block;
        margin-top: 4px;
        color: #7cf9ff;
        font-family: 'Orbitron', sans-serif;
        font-size: 15px;
        letter-spacing: 0.04em;
      }
      .tz-chat-viaje-cierre-detalle {
        margin: 4px 0 0 !important;
        color: rgba(124, 249, 255, 0.75) !important;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 500 !important;
        font-size: 11px !important;
      }
      .tz-chat-input-row {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
      }
      .tz-chat-input {
        flex: 1 1 auto;
        min-width: 0;
        margin: 0;
        text-transform: none;
      }
      .tz-chat-send-btn {
        flex: 0 0 auto;
        width: 42px;
        height: 42px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 12px;
        border: 1px solid #ff6ac1;
        background: linear-gradient(135deg, #ff2f9e, #ff6ac1);
        color: #ffffff;
        cursor: pointer;
        box-shadow: 0 0 12px rgba(255,47,158,0.55);
        transition: filter 0.15s, box-shadow 0.15s;
      }
      .tz-chat-send-btn:hover:not(:disabled) { filter: brightness(1.1); box-shadow: 0 0 16px rgba(255,47,158,0.75); }
      /* Sin texto: el mismo botón, apenas más tenue (antes quedaba casi negro). */
      .tz-chat-send-btn:disabled { opacity: 0.7; box-shadow: none; cursor: not-allowed; }
      /* Nombre de un hilo en la bandeja del Conductor — a propósito NO
         usa .tz-history-row-method (esa sí lleva uppercase, es correcta
         para lo demás que la usa) para no forzar mayúsculas acá. */
      .tz-chat-thread-name { font-size: 13px; font-weight: 700; color: var(--pink); }
      /* Nombre del pasajero arriba del chat abierto (Conductor). */
      .tz-chat-thread-titulo {
        margin: 0 0 8px;
        text-align: center;
        font-size: 16px;
        font-weight: 700;
        color: var(--cyan);
        text-shadow: 0 0 8px rgba(43, 232, 255, 0.75), 0 0 18px rgba(43, 232, 255, 0.45);
      }
      .tz-chat-thread-preview { color: var(--text-dim); font-weight: 400; }
      /* Fase 5 (Motor de Viajes Simultáneos) — Selector de Hilos: fila
         deslizable de pestañas chicas arriba del chat abierto, para
         cambiar de pasajero sin volver a la lista. Mismo criterio de
         'overflow-x:auto' + 'scrollbar' oculta que ya usa
         .tz-chat-quickrow, para que N pestañas nunca rompan el layout
         del modal aunque no entren todas a la vez. */
      .tz-chat-hilos-tabs {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 2px 2px 8px;
        scrollbar-width: none;
      }
      .tz-chat-hilos-tabs::-webkit-scrollbar { display: none; }
      .tz-chat-hilo-tab {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid rgba(255,47,158,0.3);
        background: transparent;
        color: var(--text-dim);
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }
      .tz-chat-hilo-tab-activo {
        background: rgba(255,47,158,0.18);
        border-color: var(--pink);
        color: var(--text);
      }
      /* Puntito verde: este hilo es un viaje YA en curso (aceptado/en
         tránsito), no solo una negociación abierta — mismo verde que
         .tz-vehiculo-badge-estado del Radar, para reusar el mismo
         código de color en toda la app. */
      .tz-chat-hilo-tab-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--green);
        box-shadow: 0 0 6px var(--green);
      }
      /* Punto rojo de "mensajes sin leer" sobre el botón Mensajes del
         Conductor — mismo patrón posicional que .tz-header-btn-badge. */
      .tz-chat-unread-dot {
        position: absolute;
        top: 4px;
        right: 4px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: var(--danger);
        box-shadow: 0 0 6px var(--danger);
      }
      .tz-modal::-webkit-scrollbar { width: 8px; }
      .tz-modal::-webkit-scrollbar-track { background: transparent; }
      .tz-modal::-webkit-scrollbar-thumb {
        background: rgba(43,232,255,0.3);
        border-radius: 8px;
      }
      .tz-modal::-webkit-scrollbar-thumb:hover { background: rgba(43,232,255,0.5); }

      /* ---- Escáner de códigos (html5-qrcode inyecta su propio DOM
         dentro de este contenedor: video, selector de cámara, botones
         de permiso) — solo lo encajamos en el tema oscuro, sin tocar
         su lógica interna. ---- */
      .tz-barcode-scanner-region {
        margin-top: 12px;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid var(--border-soft);
        background: #000;
      }
      .tz-barcode-scanner-region video { border-radius: 12px; }
      .tz-barcode-scanner-region select,
      .tz-barcode-scanner-region button {
        background: rgba(255,255,255,0.08);
        color: var(--text);
        border: 1px solid var(--border-soft);
        border-radius: 8px;
        padding: 6px 10px;
        font-family: 'Rajdhani', sans-serif;
        cursor: pointer;
      }
      .tz-barcode-scanner-region span,
      .tz-barcode-scanner-region a {
        color: var(--text-dim);
      }
      .tz-modal-close {
        position: absolute;
        top: 14px;
        right: 14px;
        width: 30px;
        height: 30px;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.04);
        color: var(--text-dim);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }

      .tz-pw-form {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 6px;
      }
      .tz-pw-icon {
        width: 52px;
        height: 52px;
        border-radius: 50%;
        background: rgba(43,232,255,0.1);
        color: var(--cyan);
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 6px;
      }
      .tz-pw-form h2 {
        margin: 0;
        font-family: 'Orbitron', sans-serif;
        font-size: 16px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .tz-pw-form p { margin: 0 0 10px; color: var(--text-dim); font-size: 13.5px; }
      .tz-pw-form input {
        width: 100%;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 12px 14px;
        color: var(--text);
        font-size: 15px;
        font-family: 'Rajdhani', sans-serif;
        text-align: center;
        letter-spacing: 0.1em;
      }
      .tz-pw-form input:focus { outline: none; border-color: var(--cyan); }
      .tz-pw-submit {
        margin-top: 10px;
        width: 100%;
        background: var(--cyan);
        color: #06131a;
        border: none;
        border-radius: 10px;
        padding: 12px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 12.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 0 20px rgba(43,232,255,0.35);
      }

      .tz-stock-editor h2 {
        margin: 0 0 4px;
        font-family: 'Orbitron', sans-serif;
        font-size: 16px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .tz-stock-editor-sub {
        margin: 0 0 18px;
        color: var(--text-dim);
        font-size: 13px;
      }
      /* Títulos y subtítulos de los modales siempre centrados (2026-12-09);
         la X de cerrar no los tapa. */
      .tz-modal > h2, .tz-modal > .tz-stock-editor > h2, .tz-payment-modal > h2 {
        text-align: center; justify-content: center; padding-left: 34px; padding-right: 34px; }
      .tz-stock-editor > h2 { text-align: center; justify-content: center; }
      .tz-modal > h2 + p, .tz-modal > h2 + .tz-stock-editor-sub, .tz-stock-editor > h2 + p, .tz-payment-modal > h2 + p { text-align: center; }
      .tz-image-manager-actions { justify-content: center; }
      .tz-image-manager-btn { justify-content: center; align-items: center; text-align: center; }
      .tz-stock-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-height: 46vh;
        overflow-y: auto;
        padding-right: 4px;
        margin-bottom: 14px;
      }
      .tz-stock-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: rgba(255,255,255,0.03);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 10px 12px;
      }
      .tz-stock-row-info { display: flex; flex-direction: column; gap: 2px; }
      .tz-stock-row-name { font-weight: 700; font-size: 13.5px; }
      .tz-stock-row-current { font-size: 11.5px; color: var(--text-dim); }
      /* Badge tenue con el 'detalle' (columna productos.descripcion:
         "750ml", "Personal") junto al nombre — para distinguir
         "Coca Cola (Personal)" de "Coca Cola (1L)" de un vistazo. */
      .tz-vis-row-detail {
        display: inline-block;
        width: fit-content;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.03em;
        color: var(--cyan);
        background: rgba(43,232,255,0.1);
        border: 1px solid rgba(43,232,255,0.3);
        border-radius: 6px;
        padding: 1px 7px;
      }
      .tz-stock-row-input {
        display: flex;
        align-items: center;
        gap: 4px;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 8px;
        padding: 4px 8px;
      }
      .tz-stock-plus { color: var(--yellow); font-weight: 800; }
      .tz-stock-row-input input {
        width: 52px;
        background: transparent;
        border: none;
        color: var(--text);
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 14px;
        text-align: center;
      }
      .tz-stock-row-input input:focus { outline: none; }

      /* ---- Costo Promedio Ponderado: fila de "Agregar Unidades al
         Stock" con 2 inputs (unidades + costo TOTAL de la compra) en
         vez del "+cantidad" simple — usa su propia clase de wrapper
         (no reutiliza '.tz-stock-row', que también usan las filas de
         "Visibilidad en catálogo" con un layout de una sola línea que
         no debe tocarse) porque necesita apilarse en columna. ---- */
      .tz-stock-cost-item {
        display: flex;
        flex-direction: column;
        gap: 8px;
        background: rgba(255,255,255,0.03);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 10px 12px;
      }
      .tz-stock-cost-inputs {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .tz-stock-cost-field {
        display: flex;
        flex-direction: column;
        gap: 3px;
        flex: 1 1 130px;
        min-width: 0;
      }
      .tz-stock-cost-field span {
        font-size: 10.5px;
        color: var(--text-dim);
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .tz-stock-cost-field input {
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 8px;
        padding: 8px 10px;
        color: var(--text);
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 13px;
        width: 100%;
        box-sizing: border-box;
      }
      .tz-stock-cost-field input:focus { outline: none; border-color: var(--cyan); }
      .tz-stock-cost-hint {
        margin: 0;
        font-size: 11px;
        color: var(--yellow);
        font-weight: 600;
      }

      .tz-stock-editor-section {
        margin: 24px 0 4px;
        padding-top: 18px;
        border-top: 1px solid var(--border-soft);
        font-family: 'Orbitron', sans-serif;
        font-size: 16px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      /* ---- Acordeón de "Visibilidad en catálogo público": Categoría
         -> Subgrupo -> productos. La animación de expand/collapse usa
         grid-template-rows 0fr/1fr (en vez de max-height con un valor
         arbitrario) porque se anima suave sin importar cuánto mida el
         contenido real — esto es lo que da la sensación "premium" de
         no saltar ni recortarse de golpe. ---- */
      .tz-vis-accordion {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .tz-vis-create-categoria { margin-bottom: 2px; }
      .tz-vis-create-categoria .tz-scanner-upload-btn { margin-top: 0; }
      .tz-vis-create-categoria .tz-vis-inline-edit-row { margin: 0; padding: 2px; }
      .tz-vis-category {
        border: 1px solid var(--border-soft);
        border-radius: 12px;
        overflow: hidden;
        background: rgba(255,255,255,0.02);
        transition: border-color 0.12s, box-shadow 0.12s, opacity 0.12s;
      }
      /* Drag & Drop de categorías (nativo HTML5, sin librería): el
         handle es el único elemento draggable; dragover/drop viven en
         toda la tarjeta para que soltar en cualquier parte cuente. */
      .tz-vis-drag-handle {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 30px;
        color: var(--text-dim);
        cursor: grab;
        touch-action: none;
      }
      .tz-vis-drag-handle:active { cursor: grabbing; }
      .tz-vis-category-dragging { opacity: 0.4; }
      .tz-vis-category-drag-over {
        border-color: var(--cyan);
        box-shadow: 0 0 0 1.5px var(--cyan), 0 0 16px rgba(43,232,255,0.35);
      }
      .tz-vis-category-header,
      .tz-vis-subgroup-header {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: transparent;
        border: none;
        cursor: pointer;
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        text-align: left;
        padding: 0;
        min-width: 0;
      }
      .tz-vis-category-header {
        font-family: 'Orbitron', sans-serif;
        font-size: 12.5px;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .tz-vis-subgroup-header {
        font-size: 12.5px;
        font-weight: 700;
        color: var(--cyan);
      }
      /* Panel de Categorías e Íconos: miniatura chica pegada al nombre
         de la categoría, mismo ícono que después usa RadarGlobal.jsx
         para el vehículo en el mapa — un placeholder gris punteado
         cuando todavía no se configuró ninguno, para que quede claro
         que ese botón hace algo. */
      .tz-vis-category-icono {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        object-fit: cover;
        flex-shrink: 0;
      }
      .tz-vis-category-icono-vacio {
        border: 1px dashed rgba(255,255,255,0.25);
      }
      /* Fila que envuelve el header clickable (categoría/subgrupo) +
         su botón de lápiz — el padding que antes vivía en el propio
         header ahora vive acá, para que el lápiz quede alineado e
         inserto en la misma fila sin anidar un <button> dentro de
         otro <button>. */
      .tz-vis-header-row,
      .tz-vis-inline-edit-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .tz-vis-category > .tz-vis-header-row,
      .tz-vis-category > .tz-vis-inline-edit-row {
        padding: 10px 12px;
      }
      .tz-vis-subsection > .tz-vis-header-row,
      .tz-vis-subsection > .tz-vis-inline-edit-row {
        padding: 7px 10px;
      }
      .tz-vis-inline-edit-row .tz-text-input {
        flex: 1 1 auto;
        min-width: 0;
        padding: 8px 10px;
      }
      /* Fix de Layout (AdminLocalidadesModal.jsx): Guardar/Cancelar
         llevan ícono+texto — flex-wrap + gap en vez de forzarlos dentro
         de .tz-vis-edit-btn (30x30 fijo, pensado solo para íconos). */
      .tz-vis-form-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 4px;
      }
      .tz-vis-form-actions > button { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
      /* Mini-mapa con pin arrastrable (AdminLocalidadesModal.jsx) — fijar
         coordenadas de una localidad a mano, además de/en vez del
         buscador. */
      .tz-admin-minimapa-wrap {
        width: 100%;
        height: 220px;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid var(--border-soft);
      }
      .tz-admin-minimapa { width: 100%; height: 100%; }
      .tz-vis-edit-btn {
        width: 30px;
        height: 30px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid rgba(43,232,255,0.35);
        background: rgba(43,232,255,0.08);
        color: var(--cyan);
        cursor: pointer;
      }
      .tz-vis-edit-btn:hover { background: rgba(43,232,255,0.18); }
      .tz-vis-edit-btn:disabled { opacity: 0.5; cursor: not-allowed; }

      /* ---- TaxiP: Directorio de Conductores (admin) — selector de
         estado que reemplaza al badge de stock viejo, y botones
         aprobar/rechazar para altas nuevas. Mismo tamaño/forma que
         .tz-vis-edit-btn de arriba, solo cambia el color por estado. ---- */
      .tz-estado-select {
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        padding: 7px 10px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        cursor: pointer;
        background: rgba(255,255,255,0.03);
        color: var(--text);
      }
      .tz-estado-select[data-estado="activo"] {
        border-color: var(--green);
        color: var(--green);
        background: var(--green-bg);
      }
      .tz-estado-select[data-estado="ocupado"] {
        border-color: var(--orange);
        color: var(--orange);
        background: rgba(255,149,0,0.12);
      }
      .tz-estado-select[data-estado="desconectado"] {
        border-color: var(--gris);
        color: var(--gris);
        background: rgba(156,163,175,0.12);
      }
      .tz-vis-approve-btn {
        width: 30px;
        height: 30px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid rgba(57,255,176,0.4);
        background: var(--green-bg);
        color: var(--green);
        cursor: pointer;
      }
      .tz-vis-approve-btn:hover { background: rgba(57,255,176,0.22); }
      .tz-vis-approve-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .tz-vis-reject-btn {
        width: 30px;
        height: 30px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid rgba(255,84,112,0.4);
        background: rgba(255,84,112,0.1);
        color: var(--danger);
        cursor: pointer;
      }
      .tz-vis-reject-btn:hover { background: rgba(255,84,112,0.22); }
      .tz-vis-reject-btn:disabled { opacity: 0.5; cursor: not-allowed; }

      .tz-vis-category-meta {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        font-weight: 600;
        color: var(--text-dim);
        flex-shrink: 0;
      }
      /* La animación de "acordeón CSS puro" (grid-template-rows 0fr/1fr)
         se cambió por montaje/desmontaje condicional en React: el
         contenido cerrado deja de existir en el DOM en vez de
         intentar colapsarlo a 0px con CSS. Es menos "cinematográfico"
         que la técnica de grid, pero es imposible que algo se filtre
         visualmente cuando el nodo directamente no está — que es lo
         que seguía pasando con la versión anterior. Se mantiene una
         animación de entrada breve (fade + slide) para no perder toda
         la sensación de transición. */
      @keyframes tzAccordionIn {
        from { opacity: 0; transform: translateY(-6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .tz-vis-accordion-inner {
        animation: tzAccordionIn 0.18s ease;
      }
      .tz-vis-category > .tz-vis-accordion-inner {
        padding: 4px 14px 14px;
      }
      .tz-vis-subsection {
        border-top: 1px solid var(--border-soft);
      }
      .tz-vis-subsection:first-child { border-top: none; }
      .tz-vis-subsection-body { padding: 10px 12px 12px; }
      .tz-vis-search-row {
        display: flex;
        align-items: stretch;
        gap: 8px;
        margin-bottom: 8px;
      }
      .tz-vis-search-row .tz-text-input {
        flex: 1 1 auto;
        /* Sin esto, el input usa su min-width intrínseco (bastante
           ancho) como piso y fuerza al row entero a desbordar en vez
           de respetar flex:1 — es lo que aplastaba el botón de al
           lado dentro del acordeón angosto. */
        min-width: 0;
        margin: 0;
        padding: 12px 14px;
      }
      /* Selector reforzado (.tz-vis-search-row .tz-vis-scan-btn, no solo
         .tz-vis-scan-btn): el botón también lleva la clase base
         .tz-scan-btn (width: 100%), y esa regla vive MÁS ABAJO en esta
         hoja de estilos — con igual especificidad (una sola clase),
         gana la que aparece último en el archivo. Sin este refuerzo,
         "width: 100%" de .tz-scan-btn le ganaba a "width: 42px" acá y
         el botón se estiraba a todo el ancho, aplastando el input (el
         bug visual reportado). */
      .tz-vis-search-row .tz-vis-scan-btn {
        flex: 0 0 auto;
        width: 42px;
        /* Sin alto fijo: 'align-items: stretch' en .tz-vis-search-row
           ya lo estira exactamente a la altura del input de al lado. */
        padding: 0;
        justify-content: center;
      }
      .tz-vis-row-actions {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
      }
      .tz-vis-delete-btn {
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid rgba(255,84,112,0.35);
        background: rgba(255,84,112,0.08);
        color: var(--danger);
        cursor: pointer;
      }
      .tz-vis-delete-btn:hover { background: rgba(255,84,112,0.18); }
      .tz-vis-confirm-delete {
        border: 1px solid rgba(255,84,112,0.35);
        background: rgba(255,84,112,0.06);
        border-radius: 10px;
        padding: 10px 12px;
        font-size: 12.5px;
      }
      .tz-vis-confirm-delete p { margin: 0 0 8px; }
      .tz-vis-confirm-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .tz-toggle {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 42px;
        height: 24px;
        flex: 0 0 auto;
        cursor: pointer;
      }
      .tz-toggle input {
        position: absolute;
        opacity: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        cursor: pointer;
      }
      .tz-toggle-slider {
        position: absolute;
        inset: 0;
        background: rgba(255,255,255,0.12);
        border: 1px solid var(--border-soft);
        border-radius: 999px;
        transition: background 0.15s ease;
      }
      .tz-toggle-slider::before {
        content: '';
        position: absolute;
        top: 2px;
        left: 2px;
        width: 18px;
        height: 18px;
        background: var(--text-dim);
        border-radius: 50%;
        transition: transform 0.15s ease, background 0.15s ease;
      }
      .tz-toggle input:checked + .tz-toggle-slider {
        background: rgba(57,255,176,0.25);
        border-color: var(--green);
      }
      .tz-toggle input:checked + .tz-toggle-slider::before {
        transform: translateX(18px);
        background: var(--green);
      }

      .tz-stock-saved {
        margin: 0 0 12px;
        color: var(--cyan);
        font-weight: 700;
        font-size: 13px;
        text-align: center;
      }
      .tz-stock-save {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        background: var(--yellow);
        color: #16190a;
        border: none;
        border-radius: 10px;
        padding: 13px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 12.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 0 20px rgba(215,255,59,0.35);
      }
      .tz-stock-save:disabled { opacity: 0.6; cursor: not-allowed; }

      /* ---------- "+ Nuevo Combo" (Editar Stock, solo admin) ---------- */
      .tz-new-combo-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-bottom: 16px;
        background: linear-gradient(135deg, rgba(255,47,158,0.9), rgba(43,232,255,0.75));
        color: #0a0714;
        border: none;
        border-radius: 10px;
        padding: 12px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 12.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 0 20px rgba(255,47,158,0.35);
      }
      .tz-new-combo-btn:hover { transform: translateY(-1px); }
      .tz-combo-search-results {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 6px 0 12px;
        max-height: 160px;
        overflow-y: auto;
      }
      .tz-combo-search-result {
        display: flex;
        align-items: center;
        text-align: left;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.04);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-size: 13.5px;
        cursor: pointer;
      }
      .tz-combo-search-result:hover { background: rgba(43,232,255,0.12); }
      .tz-combo-items {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 4px 0 12px;
      }
      .tz-combo-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.03);
      }
      .tz-combo-item-name {
        flex: 1 1 0%;
        min-width: 0;
        font-size: 13.5px;
        overflow-wrap: anywhere;
      }
      .tz-combo-item-qty {
        width: 52px;
        flex-shrink: 0;
        background: rgba(255,255,255,0.06);
        border: 1px solid var(--border-soft);
        border-radius: 6px;
        color: var(--text);
        padding: 5px 6px;
        text-align: center;
        font-family: 'Rajdhani', sans-serif;
        font-size: 13px;
      }
      .tz-combo-item-remove {
        flex-shrink: 0;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid rgba(255,84,112,0.35);
        background: rgba(255,84,112,0.1);
        color: var(--danger);
        cursor: pointer;
      }
      .tz-combo-item-remove:hover { background: rgba(255,84,112,0.22); }

      /* ---------- Modal: Gestión de Imagen (solo admin) ---------- */
      /* react-easy-crop se posiciona absolute llenando el contenedor
         padre — necesita un alto fijo y position:relative explícitos,
         si no colapsa a 0px. */
      /* Cuadrado (como el recorte): con "cover" el lado corto de la foto
         coincide con el cuadro de recorte y con la silueta guía. */
      .tz-cropper-container {
        position: relative;
        width: min(100%, 320px);
        aspect-ratio: 1 / 1;
        margin-left: auto !important;
        margin-right: auto !important;
        border-radius: 14px;
        overflow: hidden;
        background: #000;
        margin: 10px 0 8px;
      }
      .tz-cropper-zoom {
        width: 100%;
        margin: 4px 0 10px;
        accent-color: var(--pink);
      }
      /* Silueta guía sobre el cropper (solo foto de perfil) — SVG con
         viewBox propio, así el ancho/alto reales del contenedor no le
         importan: se reescala proporcional, nunca se deforma. */
      .tz-cropper-guide {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 2;
      }
      .tz-cropper-guide ellipse,
      .tz-cropper-guide path {
        fill: none;
        stroke: rgba(255,255,255,0.55);
        stroke-width: 2;
        stroke-dasharray: 5 5;
      }
      .tz-image-manager-preview {
        width: 100%;
        height: 160px;
        border-radius: 14px;
        overflow: hidden;
        background: rgba(255,255,255,0.04);
        border: 1px solid var(--border-soft);
        margin: 10px 0 14px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .tz-image-manager-preview img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .tz-image-manager-actions {
        display: flex;
        gap: 8px;
        margin-bottom: 12px;
      }
      .tz-image-manager-btn {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        cursor: pointer;
        text-align: center;
      }
      /* Guardar/Descartar del recorte de IA: relleno sólido verde/rojo
         a propósito (en vez de reusar .tz-stock-save amarillo o
         .tz-camera-cancel neutro, que son los tonos correctos para
         OTROS botones de la app, no para esta confirmación puntual). */
      .tz-btn-solido-verde {
        border: none;
        border-radius: 10px;
        padding: 13px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13.5px;
        cursor: pointer;
        background: var(--green);
        color: #04140d;
      }
      .tz-btn-solido-verde:disabled { opacity: 0.6; cursor: not-allowed; }
      .tz-btn-solido-rojo {
        border: none;
        border-radius: 10px;
        padding: 13px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13.5px;
        cursor: pointer;
        background: var(--danger);
        color: #2b0006;
      }
      .tz-btn-solido-rojo:disabled { opacity: 0.6; cursor: not-allowed; }
      /* Botón mágico ("Mejorar con IA"): gradiente violeta/rosa
         reusando --yape (el único morado ya definido en la paleta) en
         vez de inventar un color nuevo. Dispara @imgly/background-
         removal en el navegador del admin (ver handleAiEnhance). */
      .tz-ai-magic-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        background: linear-gradient(135deg, var(--yape), var(--pink));
        color: #fff;
        border: none;
        border-radius: 10px;
        padding: 13px;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 12.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        box-shadow: 0 0 20px rgba(182,33,255,0.45);
      }
      .tz-ai-magic-btn:hover:not(:disabled) { transform: translateY(-1px); }
      .tz-ai-magic-btn:disabled { opacity: 0.75; cursor: not-allowed; }

      /* Resultado de la IA (PNG con fondo transparente): el recuadro
         de previsualización es BLANCO a propósito (nuestra app es
         oscura/neón) para simular al toque el "efecto estudio" de una
         foto de catálogo — es la única superficie clara de todo el
         tema, adrede. */
      .tz-ai-result { margin-top: 6px; }
      .tz-ai-result-preview {
        width: 100%;
        height: 160px;
        border-radius: 14px;
        overflow: hidden;
        background: #ffffff;
        border: 1px solid var(--border-soft);
        margin: 8px 0 10px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .tz-ai-result-preview img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }

      /* ---------- MODAL: PAGO / ESCANEO ---------- */
      .tz-payment-modal {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .tz-payment-modal h2 {
        margin: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-family: 'Orbitron', sans-serif;
        font-size: 15px;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        text-align: center;
      }
      .tz-field-label {
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-dim);
        font-weight: 700;
      }
      .tz-field-hint {
        margin: 2px 0 0;
        font-size: 11px;
        color: var(--text-dim);
        opacity: 0.8;
        font-style: italic;
      }
      /* Nombre 70% / Detalle 30% en una sola fila (alta de producto al
         vuelo) — flex-grow en proporción 7:3 en vez de width en %, así
         no hay que restar el gap a mano. */
      .tz-nombre-detalle-row {
        display: flex;
        gap: 8px;
      }
      .tz-nombre-detalle-row input:first-child { flex: 7 1 0; min-width: 0; }
      .tz-nombre-detalle-row input:last-child { flex: 3 1 0; min-width: 0; }
      .tz-amount-input {
        width: 100%;
        box-sizing: border-box; /* el relleno no lo saca del recuadro (PIN del cliente) */
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 12px 14px;
        color: var(--text);
        font-family: 'Orbitron', sans-serif;
        font-size: 18px;
        font-weight: 700;
        text-align: center;
      }
      .tz-amount-input:focus { outline: none; border-color: var(--green); }

      .tz-text-input {
        width: 100%;
        box-sizing: border-box;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 10px;
        padding: 11px 12px;
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        /* Antes 14px: Safari/iOS hace zoom automático (feo, rompe el
           layout) en cualquier input con font-size < 16px al tocarlo.
           Es la clase compartida por casi todos los <input>/<textarea>
           de la app (incluido el del chat, vía .tz-chat-input), así que
           este único cambio cubre virtualmente todo. */
        font-size: 16px;
        font-weight: 600;
        text-align: left;
      }
      .tz-text-input:focus { outline: none; border-color: var(--cyan); }
      /* <select> pinta su propio menú desplegable con los estilos del
         sistema operativo — sin esto, las <option> salen con fondo
         blanco y texto blanco (ilegibles) aunque el <select> se vea
         bien. */
      select.tz-text-input option {
        background: var(--panel-solid);
        color: var(--text);
      }

      /* ---------- LIBRETA (FIADOS) ---------- */
      .tz-libreta-empty {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 14px;
        padding: 18px 0 6px;
        text-align: center;
      }
      .tz-cliente-nombre {
        color: var(--text) !important;
        text-transform: none !important;
        letter-spacing: 0 !important;
        font-weight: 700 !important;
      }
      .tz-cliente-debe { color: var(--danger); }
      .tz-cliente-favor { color: var(--green); }
      .tz-cliente-aldia { color: var(--text-dim); }

      .tz-cliente-detail { gap: 10px !important; }
      .tz-mov-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .tz-mov-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 9px;
        border-radius: 8px;
        background: rgba(255,255,255,0.03);
        border-left: 3px solid var(--border-soft);
        font-size: 12px;
      }
      .tz-mov-deuda { border-left-color: var(--danger); }
      .tz-mov-pago { border-left-color: var(--green); }
      .tz-mov-rechazado { border-left-color: var(--danger); opacity: 0.7; }
      .tz-mov-rechazado-monto {
        text-decoration: line-through;
        color: var(--text-dim);
        font-weight: 600;
      }
      .tz-mov-row-desc {
        display: flex;
        flex-direction: column;
        gap: 1px;
        color: var(--text);
        font-weight: 600;
      }
      .tz-mov-row-date {
        font-size: 10px;
        color: var(--text-dim);
        font-weight: 600;
      }
      .tz-mov-row strong { flex-shrink: 0; }

      .tz-cliente-actions {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .tz-cliente-action-btn {
        display: flex;
        align-items: center;
        gap: 4px;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.03);
        color: var(--text);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 11.5px;
        padding: 7px 10px;
        cursor: pointer;
        text-decoration: none;
      }
      .tz-cliente-action-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .tz-pago-pendiente-note {
        margin: 0 0 8px;
        color: var(--orange);
        font-size: 12px;
        font-weight: 700;
      }

      .tz-toast {
        margin: 0 0 16px;
        padding: 10px 14px;
        border-radius: 10px;
        font-weight: 700;
        font-size: 13.5px;
        text-align: center;
      }
      .tz-toast-aprobado {
        background: var(--green-bg);
        border: 1px solid rgba(57,255,176,0.4);
        color: var(--green);
      }
      .tz-toast-rechazado {
        background: rgba(255,84,112,0.12);
        border: 1px solid rgba(255,84,112,0.4);
        color: var(--danger);
      }

      /* ---------- BRANDING (pantallas de login) ---------- */
      .tz-brand-title {
        font-family: 'Orbitron', sans-serif;
        font-weight: 900;
        font-size: 30px;
        letter-spacing: 0.08em;
        text-align: center;
        margin: 4px 0 2px;
        background: linear-gradient(90deg, var(--cyan), var(--pink));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        /* text-shadow en vez de filter:drop-shadow — con
           background-clip:text, drop-shadow recorta el glow al
           bounding-box del texto en varios navegadores (bug de diseño
           reportado: "cortes en los bordes"). text-shadow no lo sufre. */
        text-shadow: 0 0 18px rgba(43,232,255,0.35);
      }
      .tz-brand-sub {
        text-align: center;
        color: var(--text-dim);
        font-size: 12.5px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        margin: 0 0 26px;
      }
      .tz-csv-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .tz-csv-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        color: var(--text-dim);
        border-radius: 8px;
        padding: 6px 10px;
        font-family: 'Rajdhani', sans-serif;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .tz-csv-btn:hover { border-color: var(--cyan); color: var(--cyan); }
      .tz-export-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .tz-export-buttons .tz-csv-btn { flex: 1 1 auto; justify-content: center; }

      .tz-arqueo-ok,
      .tz-arqueo-faltante,
      .tz-arqueo-sobrante {
        font-weight: 800;
        letter-spacing: 0.02em;
      }
      .tz-arqueo-ok { color: var(--cyan); }
      .tz-arqueo-faltante { color: var(--danger); }
      .tz-arqueo-sobrante { color: var(--green); }
      p.tz-arqueo-ok,
      p.tz-arqueo-faltante,
      p.tz-arqueo-sobrante {
        margin: -6px 0 0;
        font-size: 13.5px;
      }

      .tz-login-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin-bottom: 14px;
      }
      .tz-modal-logo {
        display: block;
        height: 88px;
        width: auto;
        margin: 0 auto 12px;
      }
      .tz-checkbox-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: -4px 0 16px;
        font-size: 13px;
        color: var(--text-dim);
        cursor: pointer;
        user-select: none;
      }
      .tz-checkbox-row input {
        width: 15px;
        height: 15px;
        accent-color: var(--cyan);
        cursor: pointer;
      }
      .tz-cliente-action-deuda { border-color: rgba(255,84,112,0.4); color: var(--danger); }
      .tz-cliente-action-deuda:hover { background: rgba(255,84,112,0.12); }
      .tz-cliente-action-pago { border-color: rgba(57,255,176,0.4); color: var(--green); }
      .tz-cliente-action-pago:hover { background: rgba(57,255,176,0.12); }
      .tz-cliente-action-whatsapp { border-color: rgba(37,211,102,0.5); color: #25d366; }
      .tz-cliente-action-whatsapp:hover { background: rgba(37,211,102,0.14); }
      .tz-cliente-action-delete { border-color: rgba(255,84,112,0.5); color: var(--danger); }
      .tz-cliente-action-delete:hover { background: rgba(255,84,112,0.14); }

      /* ---------- GASTOS + PROVEEDORES ---------- */
      .tz-gasto-row-2col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
      }
      .tz-gasto-tipo-buttons {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .tz-gasto-tipo-btn {
        flex: 1 1 auto;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.03);
        color: var(--text-dim);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        padding: 9px 8px;
        cursor: pointer;
        white-space: nowrap;
      }
      .tz-gasto-tipo-active {
        border-color: var(--orange);
        color: var(--orange);
        background: rgba(255,149,0,0.12);
      }

      .tz-ruc-hint {
        display: flex;
        align-items: center;
        gap: 5px;
        margin: -4px 0 0;
        font-size: 11.5px;
        font-weight: 600;
      }
      .tz-ruc-found { color: var(--green); }
      .tz-ruc-new { color: var(--orange); }

      .tz-gasto-items {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tz-gasto-item-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
      }
      .tz-gasto-item-desc { flex: 1 1 100%; }
      .tz-gasto-item-desc-wrap {
        flex: 1 1 100%;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .tz-gasto-item-desc-wrap .tz-gasto-item-desc { flex: 1 1 auto; min-width: 0; }
      .tz-gasto-item-linked {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        color: var(--cyan);
      }
      .tz-gasto-item-remove {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid rgba(255,84,112,0.35);
        background: rgba(255,84,112,0.08);
        color: var(--danger);
        cursor: pointer;
      }
      .tz-gasto-item-remove:hover { background: rgba(255,84,112,0.18); }
      /* Dentro de '.tz-stock-cost-inputs' (ítems de Gastos, mismo layout
         que "Agregar Unidades al Stock") el botón de eliminar es un
         hermano flex de los dos '.tz-stock-cost-field' (label + input,
         ~54px de alto) — sin esto quedaba pegado arriba, a la altura
         del label, en vez de a la altura del input. */
      .tz-stock-cost-inputs .tz-gasto-item-remove { align-self: flex-end; margin-bottom: 1px; }

      .tz-gasto-add-item {
        align-self: flex-start;
        display: flex;
        align-items: center;
        gap: 5px;
        background: transparent;
        border: 1px dashed var(--border-soft);
        border-radius: 8px;
        color: var(--text-dim);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        padding: 7px 12px;
        cursor: pointer;
      }
      .tz-gasto-add-item:hover { color: var(--text); border-color: rgba(43,232,255,0.35); }

      .tz-gasto-total-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 12px;
        border-radius: 10px;
        background: rgba(255,149,0,0.08);
        border: 1px solid rgba(255,149,0,0.3);
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
      }
      .tz-gasto-total-row span {
        font-size: 11px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-dim);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
      }
      .tz-gasto-total-row strong { color: var(--orange); font-size: 16px; }

      /* ---------- CIERRE DE CAJA (RECIBO NEÓN) ---------- */
      .tz-receipt {
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: linear-gradient(180deg, rgba(255,84,112,0.06), transparent 60%),
          var(--panel-solid);
        border: 1px solid rgba(255,84,112,0.35);
        border-radius: 12px;
        padding: 14px 16px;
        box-shadow: 0 0 22px rgba(255,84,112,0.18);
        font-family: 'Rajdhani', sans-serif;
      }
      .tz-receipt-compact { padding: 10px 12px; gap: 4px; }
      .tz-receipt-header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .tz-receipt-title {
        font-family: 'Orbitron', sans-serif;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--danger);
      }
      .tz-receipt-date {
        font-size: 10.5px;
        color: var(--text-dim);
        font-weight: 600;
      }
      .tz-receipt-divider {
        border-top: 1px dashed rgba(255,255,255,0.18);
        margin: 2px 0;
      }
      .tz-receipt-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 12.5px;
      }
      .tz-receipt-row span { color: var(--text-dim); font-weight: 600; }
      .tz-receipt-row strong { color: var(--text); font-weight: 700; }
      .tz-receipt-total span {
        font-family: 'Orbitron', sans-serif;
        font-size: 11px;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--text);
      }
      .tz-receipt-total strong {
        font-family: 'Orbitron', sans-serif;
        font-size: 16px;
        color: var(--green);
        text-shadow: 0 0 10px rgba(57,255,176,0.45);
      }
      .tz-cierre-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 320px;
        overflow-y: auto;
        padding-right: 2px;
      }

      /* ---------- MODAL TOP CLIENTES ---------- */
      .tz-top-clientes-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 420px;
        overflow-y: auto;
        padding-right: 2px;
      }
      .tz-top-cliente-row {
        padding: 10px 12px;
        border-radius: 10px;
        background: rgba(255,255,255,0.03);
        border: 1px solid var(--border-soft);
      }
      .tz-top-cliente-row:nth-child(1) { border-color: rgba(215,255,59,0.5); box-shadow: 0 0 14px rgba(215,255,59,0.2); }
      .tz-top-cliente-row:nth-child(2) { border-color: rgba(43,232,255,0.4); }
      .tz-top-cliente-row:nth-child(3) { border-color: rgba(255,149,0,0.4); }
      .tz-top-cliente-main {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .tz-top-cliente-rank {
        flex-shrink: 0;
        width: 26px;
        text-align: center;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        color: var(--text-dim);
      }
      .tz-top-cliente-row:nth-child(1) .tz-top-cliente-rank { color: var(--yellow); }
      .tz-top-cliente-info {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 3px;
      }
      .tz-top-cliente-nombre {
        font-weight: 700;
        color: var(--text);
        overflow-wrap: anywhere;
      }
      .tz-top-cliente-sub {
        font-size: 11px;
        color: var(--text-dim);
      }
      .tz-top-cliente-deuda { font-size: 10px; padding: 2px 8px; }
      .tz-top-cliente-monto {
        flex-shrink: 0;
        font-family: 'Orbitron', sans-serif;
        color: var(--green);
        font-size: 15px;
      }
      .tz-top-cliente-actions {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .tz-top-cliente-wa-btn,
      .tz-top-cliente-expand-btn {
        flex-shrink: 0;
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.06);
        color: var(--text-dim);
        cursor: pointer;
        text-decoration: none;
      }
      .tz-top-cliente-wa-btn {
        border-color: rgba(57,255,176,0.4);
        color: var(--green);
      }
      .tz-top-cliente-wa-btn:hover { background: rgba(57,255,176,0.15); }
      .tz-top-cliente-expand-btn:hover { background: rgba(43,232,255,0.15); color: var(--cyan); }
      .tz-top-cliente-favoritos {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px dashed rgba(255,255,255,0.12);
      }
      .tz-top-favoritos-list {
        margin: 0;
        padding: 0 0 0 4px;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 12.5px;
        color: var(--text-dim);
      }
      .tz-cierre-warning {
        display: flex;
        align-items: flex-start;
        gap: 7px;
        margin: 0;
        font-size: 12.5px;
        color: var(--yellow);
        font-weight: 600;
        line-height: 1.4;
      }
      /* Turno vencido (useTurnoCaja): aviso arriba del cierre con el botón
         para extender 30 minutos. */
      /* Turno sin extensiones: el cierre va encima de cualquier otro modal. */
      .tz-modal-backdrop.tz-cierre-obligatorio {
        z-index: 450;
      }
      /* Historial de verificaciones (Centro de Peticiones). */
      .tz-historial-verif-buscar {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 6px;
        color: var(--text-dim);
      }
      .tz-historial-verif-buscar .tz-text-input { flex: 1 1 auto; }
      .tz-historial-verif-cabecera {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .tz-historial-verif-rol {
        font-size: 11px;
        font-weight: 700;
        padding: 2px 8px;
        border-radius: 999px;
        color: var(--cyan);
        border: 1px solid rgba(43, 232, 255, 0.4);
        background: rgba(43, 232, 255, 0.08);
      }
      .tz-historial-verif-foto {
        background: none;
        border: none;
        padding: 0;
        cursor: zoom-in;
        color: inherit;
        font: inherit;
      }
      /* Peticiones: datos del conductor que el Admin confirma al aprobar. */
      .tz-peticion-datos {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px 8px;
        margin-top: 6px;
      }
      .tz-peticion-datos label {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .tz-peticion-datos label > span {
        font-size: 11px;
        color: var(--text-dim);
      }
      /* Contador de créditos del pasajero (ContadorCreditos.jsx). */
      /* Fila del pasajero: el filtro de localidad ocupa el 70 % desde la
         izquierda y los créditos el 30 % restante, centrados ahí. 13 px
         más de aire antes del botón del Radar. Sin sesión, el filtro solo
         y centrado como siempre. */
      .tz-fila-localidad { width: 100%; display: flex; justify-content: center; }
      .tz-fila-saldo-localidad {
        width: 100%;
        max-width: 560px;
        display: grid;
        grid-template-columns: 7fr 3fr;
        align-items: center;
        gap: 10px;
        padding: 0 6px;
      }
      /* Alto 0: las gemas (más altas que el desplegable) se centran sobre la
         fila, 6 px más arriba que el centro, sin agrandarla; así el
         destino y el botón del Radar quedan a la
         misma altura con o sin sesión. */
      .tz-fila-saldo { display: flex; justify-content: center; align-items: center; min-width: 0; height: 0; overflow: visible; position: relative; top: -6px; }
      .tz-fila-saldo .tz-cc { top: 0; }
      /* Gemas (créditos): en su recuadro, la palabra centrada encima de la
         gema y el número. */
      .tz-gemas { display: flex; flex-direction: column; align-items: center; gap: 2px; }
      .tz-fila-saldo .tz-stat-chip.tz-gemas { min-width: 80px; padding: 6px 10px; position: relative; left: -2px; border: none; background: transparent; box-shadow: none; }
      .tz-fila-saldo .tz-gemas .tz-stat-value { font-size: 15px; }
      /* La palabra va del color de las gemas que representa (cliente:
         celeste; conductor: verde). */
      .tz-gemas-label {
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--cyan);
        text-shadow: 0 0 6px rgba(43, 232, 255, 0.45);
      }
      /* Gemas cruzadas del pasajero: verde y celeste lado a lado; la
         palabra de los dos colores. */
      .tz-gemas-fila { display: inline-flex; align-items: center; gap: 12px; }
      .tz-gemas-label.tz-gemas-label-dual {
        background: linear-gradient(90deg, #39ffb0, #2be8ff);
        -webkit-background-clip: text;
        background-clip: text;
        -webkit-text-fill-color: transparent;
        text-shadow: none;
        filter: drop-shadow(0 0 4px rgba(43, 232, 255, 0.45));
      }
      /* Recuadros del conductor (Gemas / Vigencia) con todo centrado. */
      .tz-stats-centrados .tz-stat-chip { align-items: center; text-align: center; }
      .tz-stats-centrados .tz-stat-label { justify-content: center; }
      .tz-stat-label-gemas-verde { color: var(--green); text-shadow: 0 0 6px rgba(57, 255, 176, 0.4); }
      /* Sin localidades cargadas: los créditos solos, centrados. */
      .tz-fila-saldo:only-child { grid-column: 1 / -1; }
      .tz-fila-saldo-localidad .tz-localidad-filtro-wrap { max-width: none; min-width: 0; }
      /* Panel del conductor / recolector con la cuenta sin verificar. */
      .tz-cuenta-temporal {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 0 0 12px;
        padding: 12px;
        border-radius: 12px;
        border: 1px solid rgba(215, 255, 59, 0.45);
        background: rgba(215, 255, 59, 0.06);
      }
      .tz-cuenta-temporal.tz-cuenta-rechazada {
        border-color: rgba(255, 77, 109, 0.6);
        background: rgba(255, 77, 109, 0.1);
      }
      .tz-cuenta-rechazada strong {
        color: var(--danger);
      }
      .tz-btn-reenviar {
        background: var(--danger);
        color: #fff;
        border-color: var(--danger);
      }
      .tz-cuenta-temporal p {
        margin: 0;
        font-size: 13px;
        color: var(--text);
      }
      .tz-cuenta-temporal .tz-field-label {
        margin: 2px 0 0;
      }
      .tz-cierre-extensiones {
        margin: 0;
        font-size: 12px;
        color: var(--text-dim);
      }
      .tz-cierre-vencido {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin: 0 0 12px;
        padding: 12px;
        border-radius: 12px;
        border: 1px solid rgba(215, 255, 59, 0.45);
        background: rgba(215, 255, 59, 0.06);
      }
      /* Punto amarillo de aviso en un botón (caja sin cerrar). */
      .tz-btn-aviso {
        position: relative;
      }
      .tz-btn-aviso::after {
        content: "";
        position: absolute;
        top: -3px;
        right: -3px;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: var(--yellow);
        box-shadow: 0 0 8px rgba(215, 255, 59, 0.9);
        animation: tz-subtitle-parpadeo 1.2s steps(1) infinite;
      }

      /* ---------- CRM WHATSAPP EN EL COBRO ---------- */
      .tz-checkout-crm {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .tz-checkout-input { flex: 1 1 140px; font-size: 16px; padding: 9px 11px; }
      /* Los inputs de Nombre/WhatsApp con autocompletado van envueltos en
         '.tz-global-search-wrap' (para poder anclar el dropdown) — ese
         wrap, no el <input> directamente, es ahora el hijo flex real
         de '.tz-checkout-crm', así que hereda acá el mismo flex-basis
         que antes tenía '.tz-checkout-input'. */
      .tz-checkout-crm .tz-global-search-wrap { flex: 1 1 140px; }
      .tz-whatsapp-send-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        text-decoration: none;
        background: rgba(37,211,102,0.14);
        border: 1px solid rgba(37,211,102,0.5);
        color: #25d366;
        border-radius: 10px;
        padding: 10px 14px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
      }
      .tz-whatsapp-send-btn:hover { background: rgba(37,211,102,0.22); }
      .tz-whatsapp-send-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      /* Variante sólida: la boleta-imagen es la acción principal (vs. el
         resumen de texto, que queda como link secundario en outline) —
         más peso visual, mismo verde de marca de WhatsApp. */
      .tz-whatsapp-send-btn-solid {
        background: #25d366;
        border-color: #25d366;
        color: #05130c;
        margin-top: 8px;
      }
      .tz-whatsapp-send-btn-solid:hover { background: #2fe676; }

      /* ---------- MÉTODO DE PAGO (checkout) ---------- */
      .tz-metodo-pago {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-top: 10px;
        border-top: 1px dashed rgba(255,255,255,0.14);
      }
      .tz-metodo-pago-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .tz-metodo-pago-change {
        background: transparent;
        border: none;
        color: var(--cyan);
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        text-decoration: underline;
        cursor: pointer;
        padding: 0;
      }
      /* Cada método de pago con su color característico. Se ve tenue
         en reposo y con más fuerza (fondo + glow) cuando está elegido. */
      .tz-metodo-btn {
        text-transform: uppercase !important;
      }
      .tz-metodo-btn-yape { border-color: rgba(182,33,255,0.45); color: var(--yape); }
      .tz-metodo-btn-yape.tz-gasto-tipo-active {
        border-color: var(--yape);
        background: rgba(182,33,255,0.16);
        box-shadow: 0 0 14px rgba(182,33,255,0.35);
      }
      .tz-metodo-btn-plin { border-color: rgba(0,224,198,0.45); color: var(--plin); }
      .tz-metodo-btn-plin.tz-gasto-tipo-active {
        border-color: var(--plin);
        background: rgba(0,224,198,0.16);
        box-shadow: 0 0 14px rgba(0,224,198,0.35);
      }
      .tz-metodo-btn-otros { border-color: rgba(156,163,175,0.5); color: var(--gris); }
      .tz-metodo-btn-otros.tz-gasto-tipo-active {
        border-color: var(--gris);
        background: rgba(156,163,175,0.16);
        box-shadow: 0 0 14px rgba(156,163,175,0.3);
      }
      .tz-metodo-btn-fiado { border-color: rgba(255,149,0,0.5); color: var(--orange); }
      .tz-metodo-btn-fiado.tz-gasto-tipo-active {
        border-color: var(--orange);
        background: rgba(255,149,0,0.16);
        box-shadow: 0 0 14px rgba(255,149,0,0.4);
      }
      .tz-metodo-btn-efectivo { border-color: rgba(57,255,176,0.5); color: var(--green); }
      .tz-metodo-btn-efectivo.tz-gasto-tipo-active {
        border-color: var(--green);
        background: rgba(57,255,176,0.16);
        box-shadow: 0 0 14px rgba(57,255,176,0.4);
      }

      .tz-checkout-scan,
      .tz-checkout-fiado {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
        border: 1px dashed var(--border-soft);
        border-radius: 12px;
        animation: tz-drop-in 0.15s ease;
      }
      .tz-checkout-fiado-new {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .tz-vuelto-quick-buttons {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
      }
      .tz-vuelto-quick-btn {
        flex: 1 1 70px;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        border-radius: 8px;
        padding: 8px 6px;
        color: var(--text);
        font-family: 'Orbitron', sans-serif;
        font-weight: 700;
        font-size: 12.5px;
        cursor: pointer;
      }
      .tz-vuelto-quick-btn:hover { border-color: var(--green); color: var(--green); }
      .tz-vuelto-display {
        margin: 0;
        text-align: center;
        font-family: 'Orbitron', sans-serif;
        font-size: 13px;
        font-weight: 700;
        color: var(--text-dim);
        letter-spacing: 0.05em;
      }
      .tz-vuelto-display strong {
        display: block;
        margin-top: 2px;
        font-size: 26px;
        color: var(--green);
        text-shadow: 0 0 16px rgba(57,255,176,0.5);
      }
      .tz-checkout-fiado-selected {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0;
        font-size: 12.5px;
        color: var(--green);
        font-weight: 600;
      }
      .tz-checkout-fiado-selected strong { color: var(--text); }

      /* ---------- ETIQUETA DE MÉTODO EN EL HISTORIAL ---------- */
      .tz-metodo-tag {
        display: inline-block;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        border: 1px solid var(--border-soft);
      }
      .tz-metodo-tag-yape { color: var(--yape); border-color: rgba(182,33,255,0.5); background: rgba(182,33,255,0.1); }
      .tz-metodo-tag-plin { color: var(--plin); border-color: rgba(0,224,198,0.5); background: rgba(0,224,198,0.1); }
      .tz-metodo-tag-otros { color: var(--gris); border-color: rgba(156,163,175,0.5); background: rgba(156,163,175,0.1); }
      .tz-metodo-tag-fiado { color: var(--orange); border-color: rgba(255,149,0,0.5); background: rgba(255,149,0,0.1); }
      .tz-metodo-tag-efectivo { color: var(--green); border-color: rgba(57,255,176,0.5); background: rgba(57,255,176,0.1); }

      .tz-scan-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        background: rgba(43,232,255,0.1);
        border: 1px solid rgba(43,232,255,0.4);
        color: var(--cyan);
        border-radius: 10px;
        padding: 11px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13.5px;
        cursor: pointer;
      }
      .tz-scan-btn:hover { background: rgba(43,232,255,0.18); }
      .tz-scan-btn:disabled { opacity: 0.5; cursor: not-allowed; }

      .tz-camera-note {
        margin: -4px 0 0;
        font-size: 11.5px;
        color: var(--text-dim);
        text-align: center;
      }
      .tz-monto-ok {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        color: var(--green);
        font-weight: 700;
      }

      .tz-payment-save {
        margin-top: 2px;
        /* --green (#39ffb0) es un verde neón muy claro: el texto cian
           heredado de .tz-scan-btn quedaba casi ilegible encima. Se usa
           un verde sólido más oscuro (sigue leyéndose "vibrante") con
           texto blanco fijo para que el contraste sea alto en cualquier
           estado, habilitado o no. */
        background: #12b76a;
        color: #ffffff;
        box-shadow: 0 0 20px rgba(18,183,106,0.45);
      }
      .tz-payment-save:disabled {
        opacity: 0.55;
        cursor: not-allowed;
        color: #ffffff;
      }

      .tz-scan-result {
        background: rgba(57,255,176,0.08);
        border: 1px solid rgba(57,255,176,0.3);
        border-radius: 10px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .tz-scan-result-title {
        margin: 0 0 2px;
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--green);
        font-weight: 800;
        font-size: 12.5px;
      }
      .tz-scan-result-row {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        font-size: 12.5px;
        color: var(--text-dim);
      }
      .tz-scan-result-row strong { color: var(--text); }

      /* ---- Centro de Peticiones: las 3 fotos obligatorias de un
         conductor pendiente, en miniatura, para que el admin las revise
         sin salir de la tarjeta. ---- */
      .tz-peticion-fotos {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin: 8px 0;
      }
      .tz-peticion-foto {
        display: flex;
        flex-direction: column;
        gap: 4px;
        align-items: center;
      }
      .tz-peticion-foto img {
        width: 100%;
        aspect-ratio: 1;
        object-fit: cover;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
      }
      .tz-peticion-foto-placeholder {
        width: 100%;
        aspect-ratio: 1;
        border-radius: 8px;
        border: 1px dashed var(--border-soft);
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-dim);
      }
      .tz-peticion-foto span {
        font-size: 10px;
        color: var(--text-dim);
        text-align: center;
      }
      .tz-peticion-solicitud {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin: 8px 0;
      }
      .tz-peticion-solicitud strong { color: var(--text); font-size: 14px; }
      .tz-peticion-solicitud-meta {
        flex-basis: 100%;
        color: var(--text-dim);
        font-size: 12.5px;
      }
      .tz-comprobante-preview {
        display: block;
        margin: 4px 0;
        border-radius: 12px;
        border: 1px solid var(--border-soft);
        background: rgba(0,0,0,0.25);
        overflow: hidden;
        text-decoration: none;
        cursor: zoom-in;
      }
      .tz-comprobante-preview img {
        display: block;
        width: 100%;
        max-height: 260px;
        object-fit: contain;
      }
      .tz-comprobante-preview span {
        display: block;
        padding: 6px 10px;
        font-size: 11.5px;
        color: var(--text-dim);
        border-top: 1px solid var(--border-soft);
        text-align: center;
      }

      .tz-camera-view {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .tz-camera-video {
        width: 100%;
        aspect-ratio: 3 / 4;
        max-height: 70vh;
        border-radius: 12px;
        background: #000;
        border: 1px solid var(--border-soft);
        object-fit: cover;
        display: block;
      }
      .tz-camera-actions {
        display: flex;
        gap: 8px;
      }
      .tz-camera-actions .tz-scan-btn { flex: 1; }
      .tz-camera-cancel {
        flex: 0 0 auto;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-soft);
        color: var(--text-dim);
        border-radius: 10px;
        padding: 11px 16px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13px;
        cursor: pointer;
      }
      .tz-scanner-upload-btn {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-top: 10px;
      }
      .tz-scanner-upload-btn:disabled { opacity: 0.5; cursor: not-allowed; }

      .tz-scan-processing {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 24px 0;
        color: var(--text-dim);
      }
      .tz-scan-processing p { margin: 0; font-weight: 600; font-size: 13.5px; }

      /* ==================================================================
         RESPONSIVE: el diseño base de arriba es "mobile-first" (1 columna,
         100% de ancho, padding lateral chico). Estas media queries SOLO
         amplían el layout para pantallas más grandes.
         ================================================================== */

      /* Elimina las franjas laterales del boilerplate de Vite (#root)
         para que la app aproveche todo el ancho de la ventana. */
      #root {
        width: 100% !important;
        max-width: 100% !important;
        border-inline: none !important;
        padding: 0 !important;
        margin: 0 !important;
      }

      /* ---------- CELULARES ANGOSTOS (<= 380px) ---------- */
      /* En equipos de gama baja (~360px de ancho) la fila del nombre
         del producto + la botonera (%, lápiz, checkbox) puede quedar
         muy apretada. flex-basis:0 en .tz-card-info ya evita que se
         empujen fuera de la tarjeta, pero acá les damos además más
         aire: menos padding en la tarjeta, botones más chicos y menor
         gap entre ellos, para que los 3 siempre quepan cómodos. */
      @media (max-width: 380px) {
        .tz-card { padding: 14px; gap: 12px; }
        .tz-card-row { gap: 10px; }
        /* Más chico que en escritorio (144px) para no comerse toda la
           fila en ~320-360px, pero sigue siendo un cuadrado grande y
           protagonista — la info al lado usa flex-basis:0 y hace
           wrap, nunca se rompe por esto. */
        .tz-product-image { width: 112px; height: 112px; }
        .tz-card-name { font-size: 16px; }
        .tz-card-top-actions { gap: 6px; }
        .tz-variant-card-actions { gap: 5px; }
        .tz-card-discount-btn,
        .tz-card-edit-price-btn,
        .tz-checkbox,
        .tz-variant-add-btn {
          width: 24px;
          height: 24px;
        }
        /* Mismo criterio que arriba, aplicado a la fila de cada
           variante dentro del modal "¿Qué variante?": imagen + botonera
           un poco más chicas para que nunca compitan por espacio con el
           nombre en pantallas de gama baja (~320-360px). */
        .tz-variant-card { padding: 8px 10px; gap: 8px; }
        .tz-product-image-sm { width: 40px; height: 40px; }
      }

      /* ---------- TABLET (>= 768px) ---------- */
      @media (min-width: 768px) {
        .tz-header-row {
          max-width: 700px;
          margin: 0 auto;
        }
        .tz-header-btn { padding: 9px 12px; }
        .tz-header-btn-label { font-size: 11px; }
        .tz-main {
          max-width: 700px;
          margin: 0 auto;
          padding-left: 20px;
          padding-right: 20px;
          padding-top: 24px;
          padding-bottom: calc(var(--tz-footer-h, 0px) + 26px);
        }
        .tz-header { padding: 24px 20px; }
        .tz-logo { max-width: 170px; }
        /* El logo crece acá (170px, ratio ~1.39:1 ⇒ ~122px de alto) —
           el min-height fijo de la base (116px) se quedaba corto y el
           logo se salía del fondo oscuro del header. */
        .tz-header-row { min-height: 148px; }

        .tz-stats { gap: 12px; }
        .tz-stat-chip { padding: 12px 14px; border-radius: 14px; gap: 5px; }
        .tz-stat-label { font-size: 11px; letter-spacing: 0.09em; gap: 5px; }
        .tz-stat-value { font-size: 20px; }
        .tz-stat-sub { font-size: 10.5px; }
        .tz-tab { flex: 1 1 150px; font-size: 12px; padding: 13px 14px; }
        .tz-grid { grid-template-columns: repeat(2, 1fr); gap: 16px; }

        .tz-submitbar {
          /* left:0/right:0 + width acotado + márgenes auto = centrado real
             (antes le faltaba margin:auto y quedaba pegada a la izquierda) */
          max-width: 700px;
          margin: 0 auto;
          border-radius: 16px 16px 0 0;
          border-left: 1px solid rgba(43,232,255,0.25);
          border-right: 1px solid rgba(43,232,255,0.25);
          padding: 16px 20px calc(16px + env(safe-area-inset-bottom, 0px));
        }
        .tz-page-footer { max-width: 700px; margin: 0 auto; padding: 24px 20px; gap: 12px; }
        .tz-footer-btn { flex: 0 1 200px; padding: 13px 20px; font-size: 12px; }
      }

      /* ---------- ESCRITORIO (>= 1024px) ---------- */
      /* Aquí sí se "libera" el ancho: la app pasa a ocupar el 95% de la
         ventana (en vez de quedar encajonada en ~1100px con franjas a
         los lados) y la grilla de productos pasa a 3 columnas
         panorámicas. */
      @media (min-width: 1024px) {
        .tz-header-row,
        .tz-main,
        .tz-submitbar,
        .tz-page-footer {
          width: 95%;
          max-width: 1400px;
          margin-left: auto;
          margin-right: auto;
        }
        .tz-main {
          padding-left: 28px;
          padding-right: 28px;
          padding-top: 28px;
          padding-bottom: calc(var(--tz-footer-h, 0px) + 30px);
        }
        .tz-header { padding: 26px 16px; }
        .tz-logo { max-width: 190px; }
        /* Igual razón que en tablet — 190px de logo (~137px de alto)
           necesita más lugar que el min-height base. */
        .tz-header-row { min-height: 164px; }

        .tz-stats { gap: 14px; }
        .tz-stat-chip { padding: 14px 16px; }
        .tz-stat-value { font-size: 22px; }
        .tz-stat-label { font-size: 11px; }
        .tz-stat-sub { font-size: 11px; }

        /* Tarjetas panorámicas: 3+ columnas, cada tarjeta más ancha que alta */
        .tz-grid { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; }
        .tz-card { min-height: 168px; }
      }

      /* ==================== EASTER EGG: TONAZO ARCADE ==================== */
      .tz-eg-overlay {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: #050310;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        font-family: 'Rajdhani', sans-serif;
      }
      .tz-eg-close {
        position: absolute;
        top: 14px;
        right: 14px;
        z-index: 20;
        width: 38px;
        height: 38px;
        border-radius: 10px;
        border: 1px solid rgba(255,84,112,0.4);
        background: rgba(255,84,112,0.12);
        color: #ff5470;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .tz-eg-close:hover { background: rgba(255,84,112,0.24); }

      /* ---- selección de personaje / menú ---- */
      .tz-eg-select {
        width: 100%;
        max-width: 720px;
        max-height: 100%;
        overflow-y: auto;
        padding: 40px 24px;
        text-align: center;
        color: #e8f6ff;
      }
      .tz-eg-title {
        font-family: 'Orbitron', sans-serif;
        font-size: 26px;
        font-weight: 800;
        color: #2be8ff;
        text-shadow: 0 0 18px rgba(43,232,255,0.6);
        margin: 0 0 8px;
        letter-spacing: 0.04em;
      }
      .tz-eg-gold {
        margin: 0 0 24px;
        color: #ffd43b;
        font-weight: 700;
        font-size: 15px;
      }
      .tz-eg-char-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: 14px;
        margin-bottom: 28px;
      }
      .tz-eg-char-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 14px 10px;
        border-radius: 14px;
        border: 1px solid rgba(255,255,255,0.1);
        background: rgba(255,255,255,0.03);
      }
      .tz-eg-char-card-selected {
        border-color: #2be8ff;
        background: rgba(43,232,255,0.08);
      }
      .tz-eg-char-avatar {
        width: 56px;
        height: 56px;
        border-radius: 50%;
        border: 2px solid;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.4);
      }
      .tz-eg-char-avatar-dot {
        width: 22px;
        height: 22px;
        border-radius: 6px;
      }
      .tz-eg-char-name {
        font-size: 12.5px;
        font-weight: 700;
        color: #e8f6ff;
      }
      .tz-eg-char-btn {
        width: 100%;
        padding: 6px 8px;
        border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.15);
        background: rgba(255,255,255,0.06);
        color: #e8f6ff;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 12px;
        cursor: pointer;
      }
      .tz-eg-char-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .tz-eg-char-btn-locked { color: #ffd43b; border-color: rgba(255,212,59,0.35); }
      .tz-eg-play-btn {
        padding: 14px 32px;
        border-radius: 999px;
        border: none;
        background: linear-gradient(135deg, #2be8ff, #b98bff);
        color: #06131a;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 15px;
        letter-spacing: 0.03em;
        cursor: pointer;
        box-shadow: 0 0 24px rgba(43,232,255,0.4);
      }
      .tz-eg-controls-hint {
        margin-top: 18px;
        font-size: 12px;
        color: #8fa3c8;
        line-height: 1.6;
      }

      /* ---- área de juego ---- */
      .tz-eg-game-area {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .tz-eg-canvas {
        max-width: 100%;
        max-height: 100%;
        aspect-ratio: 960 / 540;
        image-rendering: crisp-edges;
        border: 1px solid rgba(43,232,255,0.15);
      }

      .tz-eg-overlay-msg {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 14px;
        background: rgba(5,3,16,0.82);
        color: #e8f6ff;
        text-align: center;
        padding: 20px;
      }
      .tz-eg-overlay-msg h2 {
        font-family: 'Orbitron', sans-serif;
        font-size: 22px;
        color: #b98bff;
        text-shadow: 0 0 16px rgba(185,139,255,0.6);
        margin: 0;
      }
      .tz-eg-continue-btn {
        padding: 12px 28px;
        border-radius: 999px;
        border: none;
        background: linear-gradient(135deg, #2be8ff, #b98bff);
        color: #06131a;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 14px;
        cursor: pointer;
      }

      /* ---- controles táctiles: solo en pantallas táctiles (pointer
         grueso) — en desktop con mouse/teclado quedan ocultos, ya que
         el teclado cubre ese caso. ---- */
      .tz-eg-joystick {
        position: absolute;
        left: 24px;
        bottom: 24px;
        width: 96px;
        height: 96px;
        border-radius: 50%;
        border: 2px solid rgba(43,232,255,0.4);
        background: rgba(43,232,255,0.06);
        touch-action: none;
        z-index: 15;
      }
      .tz-eg-joystick-nub {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 40px;
        height: 40px;
        margin-left: -20px;
        margin-top: -20px;
        border-radius: 50%;
        background: rgba(43,232,255,0.35);
        border: 2px solid #2be8ff;
        box-shadow: 0 0 14px rgba(43,232,255,0.5);
        pointer-events: none;
      }
      .tz-eg-btn {
        position: absolute;
        bottom: 30px;
        width: 74px;
        height: 74px;
        border-radius: 50%;
        border: 2px solid rgba(255,255,255,0.3);
        background: rgba(255,255,255,0.08);
        color: #e8f6ff;
        font-family: 'Orbitron', sans-serif;
        font-weight: 800;
        font-size: 11px;
        letter-spacing: 0.02em;
        touch-action: none;
        z-index: 15;
        cursor: pointer;
      }
      .tz-eg-btn-jump {
        right: 116px;
        border-color: rgba(215,255,59,0.5);
        background: rgba(215,255,59,0.1);
        color: #d7ff3b;
      }
      .tz-eg-btn-action {
        right: 24px;
        border-color: rgba(255,47,158,0.5);
        background: rgba(255,47,158,0.1);
        color: #ff2f9e;
      }

      @media (pointer: fine) {
        .tz-eg-joystick, .tz-eg-btn { display: none; }
      }

      /* ---- aviso de "gira tu dispositivo": el juego es 960x540
         (horizontal) — en pantallas táctiles angostas en vertical se
         cubre todo con este aviso en vez de mostrar el canvas
         aplastado. screen.orientation.lock('landscape') ya se intenta
         desde JS, pero iOS Safari no lo soporta, así que este overlay
         de CSS es el fallback real que sí funciona siempre. ---- */
      .tz-eg-rotate-hint {
        display: none;
      }
      @media (orientation: portrait) and (max-width: 900px) {
        .tz-eg-rotate-hint {
          display: flex;
          position: fixed;
          inset: 0;
          z-index: 30;
          align-items: center;
          justify-content: center;
          background: #050310;
          color: #2be8ff;
          font-family: 'Orbitron', sans-serif;
          font-size: 16px;
          text-align: center;
          padding: 24px;
        }
      }

      /* ---------- Pop-up de Anuncios (AnuncioPopupModal — Vista Cliente) ----------
         Dos casos, elegidos por orientación/contenido (NO por ancho de
         pantalla — antes 'con texto' pasaba a fila desde 768px y el
         video de YouTube quedaba angosto y deformado):
           - Con texto (16:9, YouTube o subida horizontal): SIEMPRE en
             columna, media arriba a ancho completo (aspect-ratio 16:9,
             object-fit cover), texto abajo. Ver .tz-anuncio-layout
             (default, sin modificador).
           - Solo multimedia / sin texto (típicamente 9:16 vertical): el
             media llena el modal entero, sin recorte a 16:9, la 'X'
             flota encima. Ver .tz-anuncio-layout-fill. */
      /* Botón con enlace del anuncio: al centro del pie, con margen; esquinas
         redondas y se pinta de celeste al pasar el cursor. Encima de la
         imagen/video cuando el anuncio es solo multimedia. */
      .tz-anuncio-boton-pie { display: flex; justify-content: center; padding: 4px 16px 28px; }
      .tz-anuncio-boton-pie.is-encima { position: absolute; left: 0; right: 0; bottom: 0; z-index: 3; padding-bottom: 30px; pointer-events: none; }
      .tz-anuncio-boton-pie.is-encima .tz-anuncio-boton { pointer-events: auto; }
      .tz-anuncio-boton {
        display: inline-flex; align-items: center; gap: 8px; padding: 11px 26px; border-radius: 999px;
        font-weight: 800; font-size: 14px; letter-spacing: 0.06em; text-transform: uppercase; text-decoration: none;
        color: #ffffff; background: #0c0a1c; border: 1.5px solid #2be8ff;
        box-shadow: 0 6px 20px rgba(0,0,0,0.45), 0 0 14px rgba(43,232,255,0.35);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        transition: background 0.25s, color 0.25s, transform 0.3s cubic-bezier(.34,1.56,.64,1), box-shadow 0.25s;
      }
      .tz-anuncio-boton:hover {
        background: #2be8ff; color: #04121a; border-color: #2be8ff; transform: translateY(-2px) scale(1.04);
        box-shadow: 0 8px 24px rgba(0,0,0,0.45), 0 0 22px rgba(43,232,255,0.75);
      }
      .tz-anuncio-puntos.is-arriba { bottom: 10px; }
      /* Carrusel de anuncios: flechas a los lados, puntos abajo y un cambio
         con deslizamiento suave (entra desde el lado hacia el que se va). */
      .tz-anuncio-carrusel { gap: 10px; }
      .tz-anuncio-flecha {
        flex-shrink: 0; width: 42px; height: 42px; border-radius: 999px; z-index: 2;
        display: flex; align-items: center; justify-content: center; cursor: pointer;
        border: 1px solid rgba(255,255,255,0.3); background: rgba(10,7,22,0.7); color: #fff;
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        box-shadow: 0 0 14px rgba(0,0,0,0.5);
        transition: transform 0.3s cubic-bezier(.34,1.56,.64,1), background 0.2s, box-shadow 0.2s;
      }
      .tz-anuncio-flecha:hover { transform: scale(1.12); background: rgba(255,47,158,0.75); box-shadow: 0 0 18px rgba(255,47,158,0.6); }
      .tz-anuncio-flecha:active { transform: scale(0.92); }
      @media (max-width: 560px) {
        .tz-anuncio-flecha { position: absolute; top: 50%; margin-top: -21px; }
        .tz-anuncio-flecha.is-izq { left: 6px; }
        .tz-anuncio-flecha.is-der { right: 6px; }
      }
      .tz-anuncio-entra-der { animation: tz-anuncio-entra-der 0.45s cubic-bezier(.22,.9,.3,1) both; }
      .tz-anuncio-entra-izq { animation: tz-anuncio-entra-izq 0.45s cubic-bezier(.22,.9,.3,1) both; }
      @keyframes tz-anuncio-entra-der {
        from { opacity: 0; transform: translateX(42px) scale(0.97); filter: blur(4px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      @keyframes tz-anuncio-entra-izq {
        from { opacity: 0; transform: translateX(-42px) scale(0.97); filter: blur(4px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      .tz-anuncio-puntos {
        position: absolute; left: 0; right: 0; bottom: 8px; z-index: 3; display: flex; justify-content: center; gap: 6px; pointer-events: none;
      }
      .tz-anuncio-puntos span {
        width: 7px; height: 7px; border-radius: 999px; background: rgba(255,255,255,0.35);
        transition: width 0.35s cubic-bezier(.34,1.56,.64,1), background 0.3s;
      }
      .tz-anuncio-puntos span.is-activo { width: 20px; background: var(--pink, #ff2f9e); box-shadow: 0 0 8px rgba(255,47,158,0.7); }
      .tz-anuncio-modal {
        position: relative;
        width: 100%;
        max-width: 480px;
        max-height: 90vh;
        border-radius: 18px;
        overflow: hidden;
        background: var(--panel-solid);
        border: 1px solid rgba(43,232,255,0.25);
        box-shadow: 0 0 50px rgba(43,232,255,0.15);
      }
      /* Solo multimedia Y vertical (9:16, medido en el cliente — ver
         AnuncioPopupModal.jsx): abandona el ancho genérico de arriba y
         toma forma de teléfono, para que un video/imagen 9:16 no quede
         deformado ni con márgenes. Mobile: ancho casi completo, alto
         limitado a 90vh. Desktop: se fija por el alto (90vh) y el ancho
         se ajusta solo, vía aspect-ratio. */
      .tz-anuncio-modal-vertical {
        max-width: 384px;
        width: 100%;
        max-height: 90vh;
        aspect-ratio: 9 / 16;
      }
      @media (min-width: 768px) {
        .tz-anuncio-modal-vertical {
          width: auto;
          height: 90vh;
          max-height: 90vh;
        }
      }
      .tz-anuncio-modal-vertical .tz-anuncio-layout {
        height: 100%;
        max-height: none;
      }
      .tz-anuncio-modal-vertical .tz-anuncio-media {
        height: 100%;
      }
      .tz-anuncio-modal-vertical .tz-anuncio-media img,
      .tz-anuncio-modal-vertical .tz-anuncio-media video {
        width: 100%;
        height: 100%;
        object-fit: cover;
        max-height: none;
        border-radius: 16px;
      }
      .tz-anuncio-close {
        position: absolute;
        top: 16px;
        right: 16px;
        z-index: 20;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        border: 1px solid rgba(255,255,255,0.25);
        background: rgba(0,0,0,0.5);
        backdrop-filter: blur(4px);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .tz-anuncio-layout {
        display: flex;
        flex-direction: column;
        max-height: 90vh;
        overflow-y: auto;
      }
      .tz-anuncio-media {
        position: relative;
        width: 100%;
        flex-shrink: 0;
        background: #000;
        display: flex;
      }
      /* Anuncio In-saltable: barra fina pegada al borde inferior del
         bloque de media — el "contador de tiempo" visual pedido, sin
         números, mismo criterio de barra de progreso que ya usa el
         resto de la app (thin track + fill con transición). */
      .tz-anuncio-progreso-track {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 4px;
        background: rgba(255,255,255,0.15);
        z-index: 5;
      }
      .tz-anuncio-progreso-fill {
        height: 100%;
        background: var(--cyan);
        box-shadow: 0 0 8px var(--cyan);
        transition: width 0.2s linear;
      }
      /* Las imágenes del anuncio se ven con su proporción original (sin
         recorte ni zoom para encuadrar el 9:16 del modal). */
      .tz-anuncio-modal-vertical .tz-anuncio-media img,
      .tz-anuncio-layout .tz-anuncio-media img { object-fit: contain !important; background: transparent; }
      .tz-barra-fluida { width: 100%; transform: scaleX(0); transform-origin: left center; transition: none; will-change: transform; }
      /* Caso "con texto" (default): fuerza el media a una caja 16:9
         arriba, el texto va abajo — columna siempre, en cualquier ancho. */
      .tz-anuncio-layout:not(.tz-anuncio-layout-fill) .tz-anuncio-media {
        aspect-ratio: 16 / 9;
      }
      .tz-anuncio-layout:not(.tz-anuncio-layout-fill) .tz-anuncio-media img,
      .tz-anuncio-layout:not(.tz-anuncio-layout-fill) .tz-anuncio-media video {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .tz-anuncio-layout:not(.tz-anuncio-layout-fill) .tz-anuncio-video-wrap {
        width: 100%;
        height: 100%;
      }
      /* Caso "solo multimedia": llena el ancho, sin forzar 16:9 — así
         un video/imagen vertical (9:16) se ve completo, no una franja
         angosta recortada. */
      .tz-anuncio-layout-fill .tz-anuncio-media img,
      .tz-anuncio-layout-fill .tz-anuncio-media video {
        width: 100%;
        display: block;
        object-fit: cover;
        max-height: 90vh;
      }
      .tz-anuncio-layout-fill .tz-anuncio-video-wrap {
        width: 100%;
        aspect-ratio: 16 / 9;
      }
      /* aspect-ratio (no padding-hack) — el iframe de YouTube queda
         100% responsive sin deformarse en ningún ancho. */
      .tz-anuncio-video-wrap {
        position: relative;
      }
      .tz-anuncio-video-wrap iframe {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        border: 0;
      }
      .tz-anuncio-text {
        padding: 18px 20px 22px;
      }
      .tz-anuncio-text h3 {
        margin: 0 0 6px;
        font-family: 'Orbitron', sans-serif;
        font-size: 17px;
        color: var(--text);
      }
      .tz-anuncio-text p {
        margin: 0;
        color: var(--text-dim);
        font-size: 14px;
        line-height: 1.5;
        white-space: pre-wrap;
      }
      @media (min-width: 768px) {
        .tz-anuncio-modal { max-width: 720px; }
      }

      /* ---- Fase Membresías: tabs de audiencia (Configurar Membresías,
         Admin) — capa EXTRA sobre .tz-gasto-tipo-buttons/-btn, que ya
         resuelve el tab interno de Membresía/Créditos. Un acento
         distinto (rosa en vez de cian) para que a simple vista se note
         que son dos filas de tabs distintas, no una sola fila rara. */
      .tz-audiencia-tab-btn.tz-gasto-tipo-active {
        background: var(--pink);
        border-color: var(--pink);
        color: #1a0714;
        box-shadow: 0 0 16px rgba(255,47,158,0.4);
      }

      /* ---- Drag & Drop de paquetes (dnd-kit) ---- */
      .tz-paquete-draggable-li {
        display: flex;
        align-items: stretch;
        gap: 4px;
      }
      .tz-paquete-draggable-li.tz-paquete-dragging {
        z-index: 5;
        box-shadow: 0 8px 24px rgba(0,0,0,0.4), 0 0 0 1.5px var(--cyan);
      }
      .tz-drag-handle {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        border: none;
        background: transparent;
        color: var(--text-dim);
        cursor: grab;
        touch-action: none;
        border-radius: 8px;
      }
      .tz-drag-handle:hover { color: var(--cyan); background: rgba(43,232,255,0.1); }
      .tz-drag-handle:active { cursor: grabbing; }

      /* ---- Glow Realtime: aviso no intrusivo en el <select> de
         paquetes del Recolector cuando el Admin edita/reordena el
         catálogo (Recarga Rápida y Autorecarga) — nada de alert(),
         solo un parpadeo neón temporal que se apaga solo. */
      .tz-select-glow-neon {
        animation: tz-select-glow-neon-pulse 0.55s ease-in-out infinite;
        border-radius: 10px;
      }
      /* En el Dropdown propio el parpadeo va en el botón, no en el contenedor. */
      .tz-dropdown.tz-select-glow-neon { animation: none; }
      .tz-dropdown.tz-select-glow-neon .tz-dropdown-trigger {
        animation: tz-select-glow-neon-pulse 0.55s ease-in-out infinite;
      }
      @keyframes tz-select-glow-neon-pulse {
        0%, 100% {
          border-color: var(--border-soft);
          box-shadow: none;
        }
        50% {
          border-color: var(--pink);
          box-shadow: 0 0 6px var(--pink), 0 0 22px rgba(255,47,158,0.55), 0 0 2px var(--cyan) inset;
        }
      }

      /* ---- Aviso Top (bug reportado): resultado de un login, chico y
         no intrusivo, arriba de la pantalla — se apaga solo (ver
         useAvisoTop.js). z-index alto para quedar por encima del
         propio tz-modal del login, que es lo único que comparte
         pantalla con esto. */
      .tz-aviso-top {
        position: fixed;
        top: max(14px, env(safe-area-inset-top));
        left: 50%;
        transform: translateX(-50%);
        z-index: 500;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px 18px;
        border-radius: 999px;
        font-family: 'Rajdhani', sans-serif;
        font-weight: 700;
        font-size: 13.5px;
        white-space: nowrap;
        box-shadow: 0 6px 24px rgba(0,0,0,0.35);
        animation: tz-aviso-top-in 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      .tz-aviso-top-exito {
        background: var(--green-bg);
        border: 1px solid rgba(57,255,176,0.5);
        color: var(--green);
      }
      .tz-aviso-top-error {
        background: rgba(255,84,112,0.14);
        border: 1px solid rgba(255,84,112,0.5);
        color: var(--danger);
      }
      @keyframes tz-aviso-top-in {
        0% { opacity: 0; transform: translate(-50%, -14px); }
        100% { opacity: 1; transform: translate(-50%, 0); }
      }

      /* ---- Reparto / delivery (EntregasRepartidorPanel, EntregaActivaModal) ---- */
      .tz-entrega-badge {
        display: inline-block;
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        border: 1px solid rgba(255,255,255,0.18);
        color: var(--text-dim, #9aa);
      }
      .tz-entrega-badge-aceptado   { color: var(--orange); border-color: rgba(255,170,64,0.5); background: rgba(255,170,64,0.12); }
      .tz-entrega-badge-retirado   { color: var(--cyan);   border-color: rgba(0,224,255,0.5);  background: rgba(0,224,255,0.12); }
      .tz-entrega-badge-en_ruta    { color: var(--cyan);   border-color: rgba(0,224,255,0.5);  background: rgba(0,224,255,0.12); }
      .tz-entrega-badge-entregado  { color: var(--green);  border-color: rgba(57,255,176,0.5); background: var(--green-bg); }
      .tz-entrega-badge-cancelado,
      .tz-entrega-badge-no_entregado { color: var(--danger); border-color: rgba(255,84,112,0.5); background: rgba(255,84,112,0.12); }
      /* Etiqueta de sucursal junto al badge de estado — mismo tamaño
         (.tz-entrega-badge de base), color rosado neón para distinguirla
         del estado. */
      .tz-entrega-badge-sucursal {
        color: var(--pink);
        border-color: rgba(255,47,158,0.5);
        background: rgba(255,47,158,0.12);
        text-transform: none;
      }

      .tz-entrega-chat {
        margin-top: 8px;
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 12px;
        overflow: hidden;
        background: rgba(0,0,0,0.18);
      }
      .tz-entrega-chat-scroll {
        max-height: 220px;
        overflow-y: auto;
        padding: 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .tz-entrega-msg {
        align-self: flex-start;
        max-width: 82%;
        padding: 7px 10px;
        border-radius: 12px;
        background: rgba(255,255,255,0.07);
        font-size: 13.5px;
        line-height: 1.35;
        word-break: break-word;
      }
      .tz-entrega-msg-propio {
        align-self: flex-end;
        background: var(--green-bg);
        border: 1px solid rgba(57,255,176,0.4);
      }
      .tz-entrega-msg-sistema {
        align-self: center;
        background: transparent;
        color: var(--text-dim, #9aa);
        font-size: 12px;
        font-style: italic;
      }
      .tz-entrega-msg-quien {
        display: block;
        font-size: 10.5px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.6;
        margin-bottom: 2px;
      }
      .tz-entrega-msg-check {
        display: inline-flex;
        vertical-align: -2px;
        margin-left: 4px;
        color: var(--green, #39ffb0);
        opacity: 0.7;
      }
      .tz-entrega-chat-input {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px;
        border-top: 1px solid rgba(255,255,255,0.1);
      }
      .tz-entrega-chat-input .tz-text-input {
        flex: 1 1 auto;
        min-width: 0;   /* sin esto el input no cede ancho y el botón lo aplasta */
      }
      .tz-entrega-chat-input .tz-scan-btn {
        background: linear-gradient(135deg, #ff2f9e, #ff6ac1);
        border-color: #ff6ac1;
        color: #ffffff;
        box-shadow: 0 0 12px rgba(255,47,158,0.55);
        flex: 0 0 42px;
        width: 42px;
        height: 42px;
        padding: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
      }

      /* Fila de la bandeja de chat del conductor con botón de borrar. */
      .tz-chat-inbox-row { display: flex; align-items: stretch; gap: 6px; }
      .tz-chat-inbox-row .tz-history-row-head { flex: 1 1 auto; min-width: 0; }
      .tz-chat-inbox-del {
        flex: 0 0 38px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 10px;
        border: 1px solid rgba(255,84,112,0.4);
        background: rgba(255,84,112,0.1);
        color: var(--danger);
        cursor: pointer;
      }
      .tz-chat-inbox-del:disabled { opacity: 0.5; cursor: default; }

      /* ---- Escáner QR (EscanerQrModal) ---- */
      .tz-qr-viewport {
        position: relative;
        width: 100%;
        aspect-ratio: 1 / 1;
        max-height: 320px;
        margin: 10px auto 0;
        border-radius: 14px;
        overflow: hidden;
        background: #000;
      }
      .tz-qr-viewport video {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .tz-qr-frame {
        position: absolute;
        inset: 16%;
        border: 3px solid var(--green, #39ffb0);
        border-radius: 12px;
        box-shadow: 0 0 0 9999px rgba(0,0,0,0.35);
      }
      .tz-qr-loading {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
      }
      /* Aviso de cuenta eliminada — marco rojo con glow pulsante,
         mismo lenguaje visual "neón" del resto de la app pero en rojo
         de alerta en vez de cyan/verde/rosa. */
      .tz-cuenta-eliminada-modal {
        border: 2px solid var(--danger);
        animation: tz-cuenta-eliminada-glow 2s ease-in-out infinite;
      }
      @keyframes tz-cuenta-eliminada-glow {
        0%, 100% { box-shadow: 0 0 18px rgba(255,84,112,0.5), 0 0 36px rgba(255,84,112,0.25); }
        50% { box-shadow: 0 0 30px rgba(255,84,112,0.75), 0 0 56px rgba(255,84,112,0.4); }
      }
      .tz-cuenta-eliminada-icono {
        width: 64px;
        height: 64px;
        margin: 0 auto;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(255,84,112,0.12);
        border: 1px solid var(--danger);
        color: var(--danger);
        box-shadow: 0 0 20px rgba(255,84,112,0.6);
      }
      .tz-cuenta-eliminada-salir-btn {
        background: var(--danger);
        border-color: var(--danger);
        color: #05030c;
      }

      /* Aviso del conductor sin GPS (ConductorPage.jsx): ubicación
         apagada o sin permiso mientras debería aparecer en el radar. */
      .tz-aviso-ubicacion {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        margin: 0 0 12px;
        padding: 10px 12px;
        border-radius: 12px;
        border: 1px solid var(--danger);
        background: rgba(255,84,112,0.1);
        color: var(--text);
        font-size: 13px;
        line-height: 1.45;
        animation: tz-cuenta-eliminada-glow 2s ease-in-out infinite;
      }
      .tz-aviso-ubicacion > svg { color: var(--danger); flex-shrink: 0; margin-top: 1px; }
      .tz-aviso-ubicacion p { margin: 0; }

      /* Chats fijados "Taxi PE" y "Tonazo" (mensajes/ChatsFijados.jsx). */
      .tz-mensajes-modal { max-width: 480px; }
      .tz-chatfijo-row { padding: 0; }
      .tz-chatfijo-btn {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 10px 12px;
        background: transparent;
        border: 0;
        color: var(--text);
        text-align: left;
        cursor: pointer;
        font: inherit;
      }
      .tz-chatfijo-logo {
        width: 40px;
        height: 40px;
        flex-shrink: 0;
        object-fit: contain;
      }
      /* Mensajes del pasajero: su(s) conductor(es) actual(es). */
      .tz-chatneg-seccion { list-style: none; margin: 10px 2px 2px; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-dim); }
      .tz-chatcond-foto { border-radius: 50%; object-fit: cover; }
      /* Mensajes y los chats (pasajero y bandeja del conductor) en formato
         vertical 9:16, como un teléfono, en PC y celular. */
      .tz-modal.tz-mensajes-modal,
      .tz-modal.tz-chat-modal-shell {
        /* El relleno va DENTRO del alto (como en Caja): antes medía 48 px más. */
        box-sizing: border-box;
        height: min(88vh, 820px);
        max-height: min(88vh, 820px);
        width: min(calc(min(88vh, 820px) * 9 / 16), 94vw);
        max-width: none;
      }
      .tz-modal.tz-mensajes-modal { display: flex; flex-direction: column; overflow-y: auto; }
      /* Un chat de viaje abierto dentro de Mensajes: la caja del chat (no
         scrollea entera; scrollean los mensajes). */
      .tz-modal.tz-mensajes-modal.tz-chat-modal-shell { overflow: visible; }
      .tz-chat-modal-shell .tz-chat-window { gap: 0; }
      .tz-chat-modal-shell .tz-chat-window > * + * { margin-top: 10px; }
      .tz-chat-modal-shell .tz-chat-messages {
        padding: 12px; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px 12px 0 0;
        background: rgba(0,0,0,0.18); -webkit-mask-image: none; mask-image: none;
      }
      .tz-chat-modal-shell .tz-chat-window > .tz-chat-footer {
        margin-top: 0; padding: 8px; border: 1px solid rgba(255,255,255,0.1); border-top: 0; border-radius: 0 0 12px 12px;
      }
      /* Bandeja del conductor: el título "Mensajes" igual que en Mensajes
         del pasajero y de Caja (no el de los modales de pagos). */
      .tz-mensajes-modal:not(.tz-chat-modal-shell) > .tz-payment-modal { flex: 1 1 auto; min-height: 0; }
      .tz-mensajes-modal .tz-payment-modal > .tz-chatfijo-abierto { flex: 1 1 auto; min-height: 0; }
      .tz-mensajes-modal .tz-payment-modal > h2 {
        font-family: inherit; font-size: 20px; text-transform: none; letter-spacing: -0.012em;
        justify-content: center; text-align: center; margin: 0 0 8px; animation: none;
      }
      /* Medidas iguales a Mensajes de Caja (medido lado a lado): sin el
         espacio extra entre bloques de .tz-payment-modal y, con un chat
         abierto, el mismo margen de arriba (26px) y 18px entre la cabecera
         y la caja de mensajes. */
      .tz-mensajes-modal > .tz-payment-modal { gap: 0; }
      .tz-modal.tz-mensajes-modal.tz-chat-modal-shell { padding-top: 26px; }
      .tz-mensajes-modal.tz-chat-modal-shell .tz-payment-modal > .tz-chat-window { margin-top: 8px; }
      .tz-mensajes-modal > .tz-chatfijo-abierto { flex: 1 1 auto; min-height: 0; }
      .tz-mensajes-modal .tz-chatfijo-abierto .tz-chatfijo-mensajes { flex: 1 1 auto; min-height: 0; max-height: none; }
      /* Bandeja del conductor con el estilo de Mensajes. */
      .tz-chatneg-avatar {
        width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center;
        background: rgba(43, 232, 255, 0.14); border: 1px solid rgba(43, 232, 255, 0.4);
        color: var(--cyan); font-weight: 800; font-size: 16px;
      }
      /* "Pegar comprobante" (BotonPegarComprobante.jsx), debajo de adjuntar. */
      .tz-pegar-comprobante { margin-top: 8px; width: 100%; justify-content: center; }
      .tz-pegar-comprobante-aviso { margin: 6px 2px 0; font-size: 12px; color: var(--text-dim); }
      /* ===== Chats: escribir con fotos y notas de voz (chat/EntradaChat.jsx) ===== */
      /* Aire a la derecha y abajo: el brillo del micrófono/enviar no se corta
         contra el borde del modal que hace scroll. */
      .tz-entrada { position: relative; display: flex; align-items: center; gap: 8px; width: 100%; flex-wrap: wrap; box-sizing: border-box; padding: 2px 8px 8px 2px; }
      .tz-entrada-campo { position: relative; flex: 1 1 auto; min-width: 0; }
      .tz-dlv-chat-input > .tz-entrada, .tz-chatneg-escribir > .tz-entrada, .tz-entrega-chat-input > .tz-entrada, .tz-chat-input-row > .tz-entrada { flex: 1 1 auto; min-width: 0; }
      .tz-entrada-input { width: 100%; margin: 0 !important; padding-right: 44px !important; text-transform: none; }
      .tz-entrada-mas {
        position: absolute; right: 6px; top: 50%; width: 30px; height: 30px; margin-top: -15px; border-radius: 999px;
        display: flex; align-items: center; justify-content: center; cursor: pointer;
        border: 1px solid rgba(43,232,255,0.55); background: rgba(43,232,255,0.12); color: var(--cyan, #2be8ff);
        transition: transform 0.45s cubic-bezier(.34,1.56,.64,1), background 0.25s, box-shadow 0.25s;
      }
      .tz-entrada-mas:hover:not(:disabled) { box-shadow: 0 0 12px rgba(43,232,255,0.55); }
      .tz-entrada-mas.is-abierto { transform: rotate(135deg) scale(1.08); background: rgba(255,47,158,0.22); border-color: #ff6ac1; color: #ff6ac1; }
      .tz-entrada-menu {
        position: absolute; right: 0; bottom: calc(100% + 10px); z-index: 5;
        transform-origin: 90% 100%; display: flex; flex-direction: column; align-items: stretch; gap: 6px;
        animation: tz-entrada-menu-in 0.5s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-entrada-menu-in {
        0% { opacity: 0; transform: translateY(14px) scale(0.55); filter: blur(6px); }
        60% { opacity: 1; filter: blur(0); }
        100% { opacity: 1; transform: none; filter: none; }
      }
      .tz-entrada-menu-btn {
        display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 14px; cursor: pointer;
        font: inherit; font-size: 13px; font-weight: 700; white-space: nowrap; color: #fff;
        /* Sólidos (no translúcidos): se leen sobre cualquier foto o burbuja. */
        border: 1px solid #2be8ff;
        background: linear-gradient(135deg, #0e5f74, #3d2391);
        box-shadow: 0 8px 24px rgba(0,0,0,0.55), 0 0 18px rgba(43,232,255,0.35);
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-entrada-menu-btn:hover { transform: translateY(-2px) scale(1.04); }
      /* PIN privado y código de activación (PinPrivado.jsx). */
      .tz-pinp-fondo { animation: tz-pinp-fondo-in 0.3s ease both; }
      .tz-modal-backdrop.tz-pinp-fondo { z-index: 70; }
      @keyframes tz-pinp-fondo-in { from { opacity: 0; } to { opacity: 1; } }
      .tz-pinp {
        max-width: 360px; text-align: center; padding: 28px 22px 22px;
        animation: tz-pinp-in 0.55s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-pinp-in {
        0% { opacity: 0; transform: translateY(24px) scale(0.86); filter: blur(6px); }
        60% { opacity: 1; filter: blur(0); }
        100% { opacity: 1; transform: none; filter: none; }
      }
      .tz-pinp-icono {
        width: 54px; height: 54px; margin: 0 auto 10px; border-radius: 999px;
        display: flex; align-items: center; justify-content: center; color: var(--cyan);
        background: rgba(43, 232, 255, 0.12); box-shadow: 0 0 22px rgba(43, 232, 255, 0.35);
        animation: tz-pinp-icono 2.4s ease-in-out infinite;
      }
      @keyframes tz-pinp-icono {
        0%, 100% { box-shadow: 0 0 14px rgba(43, 232, 255, 0.25); }
        50% { box-shadow: 0 0 28px rgba(43, 232, 255, 0.55); }
      }
      .tz-pinp-titulo { margin: 0 0 4px; font-size: 18px; color: var(--text); }
      .tz-pinp-sub { margin: 0 0 18px; font-size: 13px; color: var(--text-dim); }
      .tz-pinp-puntos { display: flex; justify-content: center; gap: 12px; margin-bottom: 8px; }
      .tz-pinp-puntos.is-error { animation: tz-pinp-sacudir 0.45s cubic-bezier(.36,.07,.19,.97) both; }
      @keyframes tz-pinp-sacudir {
        10%, 90% { transform: translateX(-2px); } 20%, 80% { transform: translateX(4px); }
        30%, 50%, 70% { transform: translateX(-7px); } 40%, 60% { transform: translateX(7px); }
      }
      .tz-pinp-punto {
        width: 15px; height: 15px; border-radius: 999px; border: 1.5px solid rgba(43, 232, 255, 0.45);
        transition: transform 0.32s cubic-bezier(.34,1.56,.64,1), background 0.2s, box-shadow 0.25s, border-color 0.2s;
      }
      .tz-pinp-punto.is-lleno {
        background: var(--cyan); border-color: var(--cyan); transform: scale(1.18);
        box-shadow: 0 0 12px rgba(43, 232, 255, 0.75);
      }
      .tz-pinp-puntos.is-error .tz-pinp-punto { border-color: var(--danger); }
      .tz-pinp-aviso { min-height: 18px; margin: 0 0 14px; font-size: 12.5px; color: var(--text-dim); transition: color 0.2s; }
      .tz-pinp-aviso.is-error { color: var(--danger); }
      .tz-pinp-teclado { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
      .tz-pinp-tecla {
        height: 54px; border-radius: 16px; cursor: pointer; font: inherit; font-size: 22px; font-weight: 700;
        color: var(--text); background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(43, 232, 255, 0.22);
        display: flex; align-items: center; justify-content: center;
        transition: transform 0.22s cubic-bezier(.34,1.56,.64,1), background 0.18s, box-shadow 0.2s;
        -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;
      }
      .tz-pinp-tecla:hover { background: rgba(43, 232, 255, 0.1); box-shadow: 0 0 14px rgba(43, 232, 255, 0.25); }
      .tz-pinp-tecla:active { transform: scale(0.9); background: rgba(43, 232, 255, 0.22); }
      .tz-pinp-tecla.is-borrar { color: var(--text-dim); }
      .tz-pinp-ausente { margin-top: 18px; width: 100%; justify-content: center; white-space: normal; }
      .tz-pinp-codigo {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 30px; font-weight: 800;
        letter-spacing: 6px; color: var(--cyan); padding: 14px 0; margin-bottom: 16px; border-radius: 14px;
        background: rgba(43, 232, 255, 0.08); border: 1px solid rgba(43, 232, 255, 0.3);
        text-shadow: 0 0 14px rgba(43, 232, 255, 0.6);
        animation: tz-pinp-codigo-in 0.7s 0.15s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-pinp-codigo-in {
        0% { opacity: 0; transform: scale(0.7); letter-spacing: 18px; filter: blur(8px); }
        100% { opacity: 1; transform: none; letter-spacing: 6px; filter: none; }
      }
      .tz-pinp-acciones { display: flex; flex-direction: column; gap: 10px; }
      .tz-pinp-accion { justify-content: center; text-decoration: none; }
      .tz-pinp-nota { margin: 14px 0 0; font-size: 12px; color: var(--text-dim); }
      .tz-codigo-activacion-input { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 4px; text-transform: uppercase; }
      .tz-entrada-accion {
        flex: 0 0 44px; width: 44px; height: 44px; border-radius: 999px; padding: 0; cursor: pointer;
        display: flex; align-items: center; justify-content: center; color: #fff; border: 1px solid transparent;
        animation: tz-entrada-morph 0.42s cubic-bezier(.34,1.56,.64,1) both;
        touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
      }
      @keyframes tz-entrada-morph {
        from { opacity: 0; transform: rotate(-110deg) scale(0.35); filter: blur(3px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      .tz-entrada-accion.is-enviar { background: linear-gradient(135deg, #ff2f9e, #ff6ac1); border-color: #ff6ac1; box-shadow: 0 0 14px rgba(255,47,158,0.6); }
      .tz-entrada-accion.is-enviar:disabled { opacity: 0.75; box-shadow: none; }
      .tz-entrada-accion.is-mic { background: linear-gradient(135deg, #12b5cf, #2be8ff); border-color: #7cf3ff; color: #03141b; box-shadow: 0 0 14px rgba(43,232,255,0.55); }
      .tz-entrada-accion.is-mic.is-grabando { background: linear-gradient(135deg, #ff2f6d, #ff6a8e); color: #fff; animation: tz-entrada-latido 1s ease-in-out infinite; }
      @keyframes tz-entrada-latido {
        0%, 100% { transform: scale(1.12); box-shadow: 0 0 0 0 rgba(255,47,109,0.6); }
        50% { transform: scale(1.22); box-shadow: 0 0 0 14px rgba(255,47,109,0); }
      }
      .tz-entrada-accion.is-subiendo { background: rgba(255,255,255,0.08); color: var(--cyan, #2be8ff); }
      /* Imagen pegada (Ctrl + V): un espacio que se despliega hacia arriba
         desde el campo, con la imagen anclada y una X para quitarla. */
      /* Flota encima del campo, sobre los mensajes: no agranda el pie del
         chat (antes se veía una franja con el fondo del pie). */
      .tz-entrada-pegada {
        position: absolute; left: 6px; bottom: calc(100% + 4px); z-index: 6;
        display: flex; gap: 14px; padding: 8px 8px 0 0; pointer-events: none;
      }
      .tz-entrada-pegada-marco { pointer-events: auto; }
      .tz-entrada-pegada-marco {
        position: relative; display: inline-flex; transform-origin: 0% 100%;
        animation: tz-entrada-pegada-img 0.6s cubic-bezier(.34,1.56,.64,1) 0.05s both;
      }
      .tz-entrada-pegada-marco + .tz-entrada-pegada-marco { animation-delay: 0.1s; }
      .tz-entrada-pegada-marco img {
        display: block; height: 64px; width: auto; max-width: 110px; border-radius: 10px; object-fit: cover;
        box-shadow: 0 0 9px rgba(43,232,255,0.35);
      }
      .tz-entrada-pegada-quitar {
        position: absolute; top: -7px; right: -7px; width: 20px; height: 20px; border-radius: 999px; cursor: pointer;
        display: flex; align-items: center; justify-content: center; padding: 0;
        border: 1px solid rgba(255,84,112,0.7); background: #2a0f1a; color: #ff5470;
        box-shadow: 0 0 10px rgba(255,84,112,0.45);
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-entrada-pegada-quitar:hover { transform: scale(1.15) rotate(90deg); }
      @keyframes tz-entrada-pegada-img {
        0% { opacity: 0; transform: translateY(16px) scale(0.6); filter: blur(6px); }
        100% { opacity: 1; transform: none; filter: none; }
      }
      .tz-entrada-error { flex-basis: 100%; margin: 2px 4px 0; font-size: 12px; color: var(--danger, #ff5470); }
      /* Grabando: el aura (AuraVoz) en el medio del chat, sin recuadro; el
         contador al centro y una ayuda corta debajo. */
      .tz-grabacion {
        position: fixed; left: 50%; top: 50%; z-index: 4000; transform: translate(-50%, -50%);
        display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: none; text-align: center;
        animation: tz-grabacion-in 0.5s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-grabacion-in {
        from { opacity: 0; transform: translate(-50%, -46%) scale(0.6); filter: blur(8px); }
        to { opacity: 1; transform: translate(-50%, -50%); filter: none; }
      }
      .tz-aura { position: relative; }
      .tz-aura canvas { display: block; }
      .tz-aura-centro { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #fff; }
      .tz-grabacion-tiempo { font-weight: 800; font-size: 26px; color: #fff; font-variant-numeric: tabular-nums; text-shadow: 0 0 12px rgba(255,255,255,0.6); }
      .tz-grabacion.is-cancelar .tz-aura-centro { color: #ff8fa3; }
      .tz-grabacion-ayuda {
        margin: 0; padding: 5px 12px; border-radius: 999px; font-size: 12px; color: rgba(255,255,255,0.85);
        background: #0c0a1c; border: 1px solid rgba(43,232,255,0.45);
      }
      /* Nota de voz (chat/NotaDeVoz.jsx): sin el cuadro del mensaje; la
         píldora lleva las clases de la burbuja del chat (el color del tema). */
      .tz-dlv-bubble.is-nota, .tz-chatfijo-burbuja.is-nota, .tz-chat-bubble.is-nota, .tz-entrega-msg.is-nota {
        background: none !important; border: none !important; box-shadow: none !important; padding: 0 !important;
      }
      .tz-nota {
        position: relative; display: flex !important; align-items: center; gap: 10px;
        width: 250px; max-width: 100% !important; min-width: 200px; margin: 0 0 3px !important;
        padding: 7px 12px 7px 7px !important; border-radius: 999px !important;
        -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: manipulation;
      }
      .tz-nota-play {
        flex: 0 0 34px; width: 34px; height: 34px; border-radius: 999px; padding: 0; cursor: pointer;
        display: flex; align-items: center; justify-content: center;
        border: none; background: rgba(255,255,255,0.18); color: inherit;
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1), background 0.2s;
      }
      .tz-nota-play:hover { transform: scale(1.08); background: rgba(255,255,255,0.28); }
      .tz-nota-barra { position: relative; flex: 1; height: 22px; cursor: pointer; touch-action: none; }
      .tz-nota-barra::before {
        content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 4px; margin-top: -2px;
        border-radius: 999px; background: currentColor; opacity: 0.28;
      }
      .tz-nota-barra-relleno { position: absolute; left: 0; top: 50%; height: 4px; margin-top: -2px; border-radius: 999px; background: currentColor; }
      .tz-nota-barra-punto {
        position: absolute; top: 50%; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%;
        background: currentColor; box-shadow: 0 0 8px rgba(255,255,255,0.5);
      }
      /* Sonando: botón y barra con el color principal del tema del negocio. */
      .tz-nota-barra-relleno, .tz-nota-barra-punto { transition: background 0.3s, box-shadow 0.3s; }
      .tz-nota.is-sonando .tz-nota-play { background: var(--cyan); color: #04121a; box-shadow: 0 0 14px var(--cyan); }
      .tz-nota.is-sonando .tz-nota-barra-relleno { background: var(--cyan); box-shadow: 0 0 8px var(--cyan); }
      .tz-nota.is-sonando .tz-nota-barra-punto { background: var(--cyan); box-shadow: 0 0 10px var(--cyan); }
      .tz-nota-tiempo { flex-shrink: 0; font-size: 12px; font-weight: 700; opacity: 0.85; font-variant-numeric: tabular-nums; }
      .tz-nota-tiempo b { margin-right: 2px; }
      .tz-nota-menu { right: auto; left: 0; display: flex; flex-direction: column; gap: 6px; transform-origin: 10% 100%; }
      /* Foto y nota de voz dentro de un mensaje (chat/AdjuntoMensaje.jsx). */
      .tz-adjunto-foto { display: block; padding: 0; margin: 0 0 4px; border: none; background: none; cursor: zoom-in; border-radius: 10px; overflow: hidden; }
      .tz-adjunto-foto img { display: block; max-width: 220px; max-height: 260px; width: auto; height: auto; object-fit: cover; border-radius: 10px; }
      .tz-adjunto-audio { display: block; width: 230px; max-width: 100%; height: 40px; margin: 2px 0 4px; }
      .tz-adjunto-visor {
        position: fixed; inset: 0; z-index: 4000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
        padding: 16px; background: rgba(5,3,12,0.42); cursor: zoom-out;
        -webkit-backdrop-filter: blur(14px) saturate(1.1); backdrop-filter: blur(14px) saturate(1.1);
        animation: tz-adjunto-visor-in 0.35s cubic-bezier(.22,.9,.3,1) both;
      }
      /* El visor es .tz-portal (toma los colores del tema), pero NO la escena
         del tema de fondo: solo se desenfoca el chat de atrás. */
      :root .tz-portal.tz-adjunto-visor { background: rgba(5,3,12,0.42) !important; }
      @keyframes tz-adjunto-visor-in {
        from { opacity: 0; -webkit-backdrop-filter: blur(0); backdrop-filter: blur(0); }
        to { opacity: 1; -webkit-backdrop-filter: blur(14px) saturate(1.1); backdrop-filter: blur(14px) saturate(1.1); }
      }
      /* Solo la foto del visor (hijo directo): no el logo de la boleta. */
      .tz-adjunto-visor > img {
        max-width: 100%; max-height: 78vh; border-radius: 14px; cursor: default; box-shadow: 0 20px 60px rgba(0,0,0,0.6);
        animation: tz-adjunto-foto-in 0.45s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-adjunto-foto-in { from { opacity: 0; transform: scale(0.85); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-adjunto-visor-acciones { display: flex; gap: 10px; cursor: default; }
      /* Descargar y X del visor: mismos botones (y entrada con resorte) que
         Subir foto / Descargar del chat. */
      .tz-adjunto-visor-acciones { animation: tz-entrada-menu-in 0.5s cubic-bezier(.34,1.56,.64,1) 0.12s both; }
      .tz-adjunto-visor-acciones .tz-entrada-menu-btn:disabled { cursor: default; opacity: 0.8; }
      .tz-adjunto-visor-nota { margin: 0; font-size: 12px; color: rgba(255,255,255,0.65); text-align: center; }
      /* Chat de Don Peje (ChatDonPeje.jsx, igual que en Caja): usa las burbujas
         del chat de delivery de Caja, que en Taxi no existían — el chat salía
         sin burbujas ni marco. Aquí, solo dentro de ese chat. */
      .tz-dp-chat { --cyan-rgb: 43, 232, 255; --pink-rgb: 255, 47, 158; --fg-rgb: 255, 255, 255; --shadow-rgb: 0, 0, 0; }
      .tz-dp-chat .tz-dlv-chat-scroll { margin-top: 8px; max-height: 220px; overflow-y: auto; display: flex; flex-direction: column;
        gap: 8px; padding: 12px; border: 1px solid rgba(var(--fg-rgb),0.1); border-radius: 12px 12px 0 0; background: rgba(var(--shadow-rgb),0.18); }
      .tz-dp-chat .tz-dlv-chat-empty { text-align: center; color: var(--text-dim); font-size: 13px; margin: auto; }
      .tz-dp-chat .tz-dlv-bubble { align-self: flex-start; max-width: 80%; min-width: 0; background: rgba(var(--fg-rgb),0.05);
        border: 1px solid rgba(var(--fg-rgb),0.12); border-radius: 12px 12px 12px 4px; padding: 8px 12px; }
      .tz-dp-chat .tz-dlv-bubble p { margin: 0; color: var(--text); font-size: 14px; line-height: 1.4; white-space: pre-wrap;
        overflow-wrap: anywhere; word-break: break-word; }
      .tz-dp-chat .tz-dlv-bubble-mine { align-self: flex-end; text-align: right; background: rgba(var(--pink-rgb),0.12);
        border-color: rgba(var(--pink-rgb),0.45); border-radius: 12px 12px 4px 12px; box-shadow: 0 0 14px rgba(var(--pink-rgb),0.18); }
      .tz-dp-chat .tz-dlv-bubble-time { display: flex; align-items: center; justify-content: flex-end; gap: 3px; margin-top: 3px; font-size: 10.5px; color: var(--text-dim); }
      .tz-mensajes-modal .tz-chatfijo-abierto .tz-dlv-chat-scroll { flex: 1 1 auto; min-height: 0; max-height: none; }
      .tz-dp-chat .tz-dlv-chat-input { display: flex; align-items: center; gap: 8px; padding: 8px;
        border: 1px solid rgba(var(--fg-rgb),0.1); border-top: 0; border-radius: 0 0 12px 12px; }
      /* ---------- DON PEJE (mascota y guía de bienvenida) ---------- */
      /* Taxi no define estos colores en "r,g,b" (Caja sí): sin ellos el fondo
         del globo quedaba inválido y no se veía el cuadro. Solo para Don Peje. */
      .tz-donpeje, .tz-guia-globo, .tz-guia-foco {
        --cyan-rgb: 43, 232, 255; --pink-rgb: 255, 47, 158; --yellow-rgb: 215, 255, 59;
        --green-rgb: 57, 255, 176; --fg-rgb: 255, 255, 255;
      }
      .tz-donpeje { position: fixed; z-index: 3700; padding: 0; margin: 0; border: 0; background: none; cursor: pointer; pointer-events: none;
        opacity: 0; transform: scale(.6) translateY(30px);
        transition: left .8s cubic-bezier(.34,1.18,.64,1), top .8s cubic-bezier(.34,1.18,.64,1), width .6s cubic-bezier(.34,1.3,.64,1),
          height .6s cubic-bezier(.34,1.3,.64,1), opacity .4s ease, transform .6s cubic-bezier(.34,1.56,.64,1); }
      .tz-donpeje.is-listo { opacity: 1; transform: none; }
      .tz-donpeje-toque { position: absolute; z-index: 2; left: 18%; right: 18%; top: 30%; bottom: 6%; border: 0; border-radius: 40%;
        background: none; cursor: pointer; pointer-events: auto;
        touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
      .tz-donpeje.is-oculto { opacity: 0; transform: scale(.4); }
      /* Abajo se desvanece suave: si algo lo corta (borde de la pantalla o la
         barra de Safari) no queda una línea dura. */
      .tz-donpeje-lienzo { position: relative; z-index: 1; display: block; width: 100%; height: 100%;
        -webkit-mask-image: linear-gradient(to bottom, #000 90%, transparent 100%); mask-image: linear-gradient(to bottom, #000 90%, transparent 100%); }
      .tz-donpeje-sombra { position: absolute; left: 18%; right: 18%; bottom: 3%; height: 9%; border-radius: 50%;
        background: radial-gradient(closest-side, rgba(0,0,0,.45), transparent); filter: blur(2px); }
      .tz-guia-foco { position: fixed; z-index: 3650; pointer-events: none; border-radius: 14px;
        box-shadow: 0 0 0 9999px rgba(5,3,12,.5), 0 0 0 3px var(--cyan), 0 0 26px rgba(var(--cyan-rgb), .8);
        transition: left .35s cubic-bezier(.34,1.3,.64,1), top .35s cubic-bezier(.34,1.3,.64,1), width .35s ease, height .35s ease;
        animation: tz-guia-foco-in .5s cubic-bezier(.34,1.56,.64,1) both, tz-guia-foco-late 1.8s ease-in-out .5s infinite; }
      @keyframes tz-guia-foco-in { from { opacity: 0; transform: scale(1.15); } to { opacity: 1; transform: none; } }
      @keyframes tz-guia-foco-late { 0%, 100% { outline: 0 solid rgba(var(--cyan-rgb), 0); } 50% { outline: 6px solid rgba(var(--cyan-rgb), .18); } }
      /* Globo de Don Peje: la misma nube glitch de "Hacer cliente" (esquinas en
         escalón, líneas de pantalla vieja, borde neón y texto con glitch), con
         la cola pixelada apuntando a su cabeza. */
      .tz-guia-globo { position: fixed; z-index: 3710; box-sizing: border-box; color: #e8fbff;
        filter: drop-shadow(0 0 0.7px var(--cyan)) drop-shadow(0 0 0.7px var(--cyan)) drop-shadow(0 0 10px rgba(var(--cyan-rgb), .65));
        animation: tz-guia-nube-aparece .5s steps(6, end) both, tz-guia-nube-flota 3s .5s ease-in-out infinite;
        transition: left .6s cubic-bezier(.34,1.2,.64,1), top .6s cubic-bezier(.34,1.2,.64,1), bottom .6s cubic-bezier(.34,1.2,.64,1); }
      .tz-guia-forma { box-sizing: border-box; padding: 14px 16px 26px;
        background: repeating-linear-gradient(0deg, rgba(var(--cyan-rgb), .09) 0 1px, transparent 1px 3px), rgba(4, 12, 20, .95); }
      .tz-guia-globo.is-abajo .tz-guia-forma { padding: 26px 16px 14px; }
      @keyframes tz-guia-nube-aparece {
        0% { opacity: 0; transform: translateY(8px) scale(.6); }
        40% { opacity: 1; transform: translate(4px, -2px) scale(1.04); }
        60% { opacity: .4; transform: translate(-3px, 0) scale(.98); }
        100% { opacity: 1; transform: none; } }
      @keyframes tz-guia-nube-flota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
      /* Globo dibujado con SVG (ya medido): sin drop-shadow ni fondo en la
         forma — el SVG pone halo, fondo con líneas y borde, y se ve igual en
         celular y en escritorio. */
      .tz-guia-globo.con-svg { filter: none; }
      .tz-guia-globo.con-svg .tz-guia-forma { background: none; position: relative; }
      .tz-guia-nube-svg { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
      .tz-nube-halo { fill: none; stroke: rgba(var(--cyan-rgb), .75); stroke-width: 7; }
      .tz-nube-fondo { fill: rgba(4, 12, 20, .95); }
      .tz-nube-linea { fill: rgba(var(--cyan-rgb), .09); }
      .tz-nube-borde { fill: none; stroke: var(--cyan); stroke-width: 1.5; }
      .tz-guia-globo-cabeza { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
      .tz-guia-globo-cabeza strong { margin-right: auto; font-family: 'Orbitron', 'Rajdhani', monospace; font-size: 12px; font-weight: 800;
        letter-spacing: .16em; color: var(--cyan); text-shadow: 0 0 6px rgba(var(--cyan-rgb), .9); }
      /* Glitch del texto (igual que la nube): copias magenta y cian que saltan. */
      .tz-guia-glitch { position: relative; display: inline-block; }
      .tz-guia-glitch::before, .tz-guia-glitch::after { content: attr(data-texto); position: absolute; inset: 0; pointer-events: none; opacity: .85; }
      .tz-guia-glitch::before { color: #ff2bd6; animation: tz-nube-glitch-a 3.2s steps(1) infinite; }
      .tz-guia-glitch::after { color: #2bf0ff; animation: tz-nube-glitch-b 3.2s steps(1) infinite; }
      .tz-guia-texto .tz-guia-glitch::before, .tz-guia-texto .tz-guia-glitch::after { animation-duration: 5.5s; }
      .tz-guia-progreso { display: flex; gap: 4px; margin-right: 4px; }
      .tz-guia-progreso i { width: 7px; height: 7px; background: rgba(var(--cyan-rgb), .2); transition: background .3s ease, transform .3s ease; }
      .tz-guia-progreso i.is-hecho { background: var(--green); }
      .tz-guia-progreso i.is-actual { background: var(--cyan); transform: scale(1.3); box-shadow: 0 0 8px var(--cyan); }
      .tz-guia-icono { width: 28px; height: 28px; display: grid; place-items: center; border: 1px solid rgba(var(--cyan-rgb), .45);
        background: rgba(var(--cyan-rgb), .08); color: var(--cyan); cursor: pointer;
        clip-path: polygon(0 4px, 4px 4px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px));
        transition: transform .25s cubic-bezier(.34,1.56,.64,1), background .2s ease; }
      .tz-guia-icono:hover { background: rgba(var(--cyan-rgb), .2); }
      .tz-guia-icono:active { transform: scale(.88); }
      .tz-guia-texto { margin: 0 0 12px; min-height: 3.2em; font-size: 15.5px; font-weight: 600; line-height: 1.5; cursor: pointer; white-space: pre-line;
        text-shadow: 0 0 6px rgba(var(--cyan-rgb), .35); }
      .tz-guia-oido { margin: 0 0 6px; font-size: 12.5px; color: rgba(var(--cyan-rgb), .85); font-style: italic;
        display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; overflow: hidden; overflow-wrap: anywhere; }
      .tz-guia-cursor { display: inline-block; width: 8px; height: 1em; margin-left: 2px; vertical-align: -2px; background: var(--cyan);
        animation: tz-guia-cursor .8s steps(2) infinite; }
      @keyframes tz-guia-cursor { 50% { opacity: 0; } }
      /* Escuchando: el globo NO cambia de tamaño; el texto de la guía se apaga
         y el aura emerge justo en medio de ese espacio. */
      .tz-guia-cuerpo { position: relative; }
      .tz-guia-cuerpo .tz-guia-texto, .tz-guia-cuerpo .tz-guia-oido { transition: opacity .25s ease, filter .25s ease; }
      .tz-guia-cuerpo.is-escuchando .tz-guia-texto, .tz-guia-cuerpo.is-escuchando .tz-guia-oido { opacity: 0; filter: blur(4px); pointer-events: none; }
      @keyframes tz-guia-escucha-in { from { opacity: 0; transform: scale(.6); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
      /* El aura, grande y centrada en un espacio fijo (lo que entiende va abajo). */
      /* El aura: centrada exacta sobre el espacio del texto (el lienzo de
         240 px se escala a ese espacio). */
      .tz-guia-aura { position: absolute; inset: 0; z-index: 1; pointer-events: none; display: grid; place-items: center;
        animation: tz-guia-escucha-in .5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-guia-aura-escala { position: absolute; left: 50%; top: 50%; width: 240px; height: 240px; transform-origin: center;
        transition: transform .45s cubic-bezier(.34,1.56,.64,1); }
      .tz-guia-aura .tz-guia-escucha-texto { position: relative; z-index: 1; }
      /* Lo que entiende: a la izquierda del micrófono (que no se mueve),
         alineado a la izquierda; 2 líneas que se escriben de arriba hacia
         abajo (lo más antiguo pasa a "…"). */
      .tz-guia-transcripcion { flex: 1; min-width: 0; margin: 0; align-self: center; text-align: left; font-size: 12.5px; line-height: 1.35;
        height: 2.7em; overflow: hidden; overflow-wrap: anywhere; color: rgba(var(--cyan-rgb), .9); font-style: italic;
        animation: tz-guia-escucha-in .35s ease both; }
      .tz-guia-escucha-texto { font-family: 'Orbitron', sans-serif; font-size: 11px; font-weight: 800; letter-spacing: .12em; color: #fff; }
      .tz-guia-acciones { display: flex; gap: 8px; align-items: center; justify-content: flex-start; flex-wrap: nowrap; }
      .tz-guia-mic { margin-left: auto; }
      /* Mientras haces el paso: el globo queda en una línea con la pista
         (tocarla muestra todo) y el botón de seguir / saltar. */
      .tz-guia-globo.is-compacto .tz-guia-forma { padding: 9px 10px 21px; }
      .tz-guia-globo.is-compacto.is-abajo .tz-guia-forma { padding: 21px 10px 9px; }
      .tz-guia-compacto { display: flex; align-items: center; gap: 8px; }
      .tz-guia-pista { flex: 1; min-width: 0; margin: 0; font-size: 13px; font-weight: 600; line-height: 1.4; cursor: pointer;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-shadow: 0 0 6px rgba(var(--cyan-rgb), .35); }
      .tz-guia-pista .tz-guia-glitch { display: inline; }
      .tz-guia-pista .tz-guia-glitch::before, .tz-guia-pista .tz-guia-glitch::after { animation-duration: 6s; }
      /* ---------- Chat con Don Peje ---------- */
      .tz-dp-chat-fondo { z-index: 3600; animation: tz-dp-fondo-in .3s ease both; }
      .tz-dp-chat-fondo.is-saliendo { animation: tz-dp-fondo-out .45s ease both; pointer-events: none; }
      .tz-dp-chat-fondo.is-saliendo .tz-dp-chat { animation: tz-dp-chat-out .45s cubic-bezier(.5,0,.75,0) both; }
      @keyframes tz-dp-fondo-in { from { opacity: 0; } to { opacity: 1; } }
      @keyframes tz-dp-fondo-out { to { opacity: 0; } }
      @keyframes tz-dp-chat-out { to { opacity: 0; transform: translateY(24px) scale(.94); filter: blur(3px); } }
      .tz-dp-chat { animation: tz-dp-chat-in .45s ease both !important;
        box-shadow: 0 0 0 1px rgba(var(--cyan-rgb), .35), 0 0 34px rgba(var(--cyan-rgb), .25); }
      @keyframes tz-dp-chat-in { from { opacity: 0; filter: blur(6px); } to { opacity: 1; filter: none; } }
      .tz-dp-chat-cabecera { min-height: 64px; }
      /* Su lugar en la cabecera (el mini vive fuera del modal para volar). */
      .tz-dp-mini-ancla { flex: 0 0 66px; height: 66px; margin: -8px 0 -4px; }
      .tz-dp-chat-nombre { flex: 1; min-width: 0; text-align: left; background: none; border: 0; padding: 4px 0; cursor: pointer; color: inherit; }
      .tz-dp-chat-nombre strong { font-family: 'Orbitron', 'Rajdhani', monospace; font-size: 14px !important; font-weight: 800; letter-spacing: .16em;
        color: var(--cyan); text-shadow: 0 0 6px rgba(var(--cyan-rgb), .9); }
      .tz-dp-chat-nombre small { margin-top: 3px; }
      .tz-dp-chat-nombre:active { transform: scale(.98); }
      /* Sus burbujas: el mismo neón de su globo. */
      .tz-dlv-bubble.tz-dp-burbuja { background: repeating-linear-gradient(0deg, rgba(var(--cyan-rgb), .07) 0 1px, transparent 1px 3px), rgba(4, 12, 20, .9);
        border-color: rgba(var(--cyan-rgb), .55); box-shadow: 0 0 12px rgba(var(--cyan-rgb), .18); }
      .tz-dlv-bubble.tz-dp-burbuja p { color: #e8fbff; }
      .tz-dp-entra { animation: tz-dp-entra .45s cubic-bezier(.34,1.56,.64,1) both; transform-origin: left bottom; }
      .tz-dlv-bubble-mine.tz-dp-entra { transform-origin: right bottom; }
      /* Sin desenfoque: en iPhone dejaba rayas pintadas sobre el texto del chat. */
      @keyframes tz-dp-entra { from { opacity: 0; transform: translateY(10px) scale(.85); } to { opacity: 1; transform: none; } }
      .tz-dp-chat-foto { display: block; max-width: 100%; max-height: 220px; border-radius: 9px; margin-bottom: 4px; object-fit: cover; }
      .tz-dp-chat .tz-dlv-bubble-time { display: inline-flex; align-items: center; gap: 3px; }
      /* Detalles (tocar "DON PEJE"). */
      .tz-dp-detalles { flex: 1 1 auto; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding: 4px 2px 8px;
        scrollbar-width: none; -ms-overflow-style: none; }
      .tz-dp-detalles::-webkit-scrollbar { display: none; }
      .tz-dp-ia { display: flex; gap: 10px; align-items: flex-start; padding: 12px; border-radius: 12px; color: var(--cyan);
        border: 1px solid rgba(var(--cyan-rgb), .4); background: rgba(var(--cyan-rgb), .07); }
      .tz-dp-ia strong { display: block; color: var(--text); font-size: 14px; }
      .tz-dp-ia small { display: block; color: var(--text-dim); font-size: 12px; line-height: 1.4; margin-top: 2px; }
      .tz-dp-titulo { margin: 6px 0 0; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--text-dim); }
      /* «Personaliza a Don Peje» (temasDonPeje.js): muestras del metal con su luz. */
      .tz-dp-temas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .tz-dp-tema { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 6px 8px; border-radius: 14px;
        cursor: pointer; font-family: inherit; color: var(--text); background: rgba(255,255,255,0.03); border: 1px solid var(--border-soft);
        transition: transform .35s cubic-bezier(.34,1.56,.64,1), border-color .3s ease, box-shadow .3s ease, background .3s ease; }
      .tz-dp-tema:hover { transform: translateY(-2px); }
      .tz-dp-tema:active { transform: scale(.94); }
      .tz-dp-tema.is-on { border-color: var(--led); background: color-mix(in srgb, var(--led) 10%, transparent);
        box-shadow: 0 0 0 1px var(--led), 0 0 18px color-mix(in srgb, var(--led) 45%, transparent); }
      .tz-dp-tema-muestra { position: relative; width: 38px; height: 38px; border-radius: 50%;
        background: radial-gradient(circle at 32% 28%, #fff 0%, var(--cuerpo) 28%, color-mix(in srgb, var(--cuerpo) 45%, #0b0b14) 78%);
        box-shadow: 0 0 14px color-mix(in srgb, var(--led) 55%, transparent); }
      .tz-dp-tema-muestra i { position: absolute; left: 50%; top: 50%; width: 20px; height: 6px; margin: -3px 0 0 -10px; border-radius: 4px;
        background: var(--led); box-shadow: 0 0 10px var(--led); animation: tz-dp-tema-led 2.2s ease-in-out infinite; }
      @keyframes tz-dp-tema-led { 50% { opacity: .55; } }
      .tz-dp-tema.is-on .tz-dp-tema-muestra { animation: tz-dp-tema-pop .5s cubic-bezier(.34,1.56,.64,1); }
      @keyframes tz-dp-tema-pop { from { transform: scale(.7) rotate(-20deg); } to { transform: none; } }
      .tz-dp-tema-nombre { font-size: 11.5px; font-weight: 800; }
      .tz-dp-tema.is-bloqueado { opacity: .55; }
      .tz-dp-tema.is-bloqueado .tz-dp-tema-muestra { filter: grayscale(.6); }
      .tz-dp-tema-candado { position: absolute; top: 6px; right: 6px; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%;
        color: #ffd36b; background: rgba(0,0,0,0.45); }
      .tz-dp-temas-nota { display: block; font-size: 11px; color: var(--text-dim); text-align: center; }
      .tz-dp-cifras { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
      .tz-dp-cifras span { padding: 10px 12px; border-radius: 12px; border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); }
      .tz-dp-cifras b { display: block; font-size: 22px; color: var(--cyan); font-family: 'Orbitron', sans-serif; }
      .tz-dp-cifras small { color: var(--text-dim); font-size: 11.5px; }
      .tz-dp-cupo { padding: 12px; border-radius: 12px; border: 1px solid rgba(var(--cyan-rgb), .3); background: rgba(var(--cyan-rgb), .06);
        animation: tz-dp-cupo-in .5s cubic-bezier(.34,1.4,.64,1) both; }
      @keyframes tz-dp-cupo-in { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
      .tz-dp-cupo-fila { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .tz-dp-cupo-fila strong { color: var(--text); font-size: 14px; }
      .tz-dp-cupo-fila small { color: var(--text-dim); font-size: 12px; }
      .tz-dp-cupo-barra { height: 8px; margin: 8px 0; border-radius: 99px; background: rgba(var(--fg-rgb), .08); overflow: hidden; }
      .tz-dp-cupo-barra i { display: block; height: 100%; border-radius: inherit; transform-origin: left; background: var(--cyan);
        box-shadow: 0 0 10px rgba(var(--cyan-rgb), .7); transition: transform .9s cubic-bezier(.34,1.3,.64,1); animation: tz-dp-barra-in 1s cubic-bezier(.34,1.3,.64,1) both; }
      .tz-dp-cupo-barra i.is-casi { background: #ff9f43; box-shadow: 0 0 10px rgba(255,159,67,.7); }
      @keyframes tz-dp-barra-in { from { transform: scaleX(0); } }
      .tz-dp-cupo-nota { display: block; color: var(--text-dim); font-size: 11.5px; line-height: 1.45; }
      .tz-dp-cupo-plan { display: block; margin-bottom: 6px; color: var(--cyan); font-size: 11.5px; font-weight: 700; }
      .tz-dp-mejorar { display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 10px; padding: 8px 14px; width: 100%;
        border: 1px solid rgba(255,159,67,.6); border-radius: 999px; background: linear-gradient(135deg, rgba(255,159,67,.22), rgba(255,47,158,.18));
        color: #ffb36b; font-size: 12.5px; font-weight: 800; cursor: pointer; box-shadow: 0 0 14px rgba(255,159,67,.25);
        animation: tz-dp-mejorar-in .55s cubic-bezier(.34,1.5,.64,1) both; transition: transform .25s cubic-bezier(.34,1.56,.64,1), box-shadow .25s; }
      .tz-dp-mejorar:hover { box-shadow: 0 0 22px rgba(255,159,67,.45); }
      .tz-dp-mejorar:active { transform: scale(.95); }
      @keyframes tz-dp-mejorar-in { from { opacity: 0; transform: translateY(6px) scale(.92); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-dp-opcion { display: flex; align-items: center; gap: 10px; width: 100%; padding: 11px 12px; border-radius: 12px; cursor: pointer; text-align: left;
        border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); color: var(--text); font-size: 13.5px; }
      .tz-dp-opcion span { flex: 1; }
      .tz-dp-opcion:disabled { opacity: .45; cursor: default; }
      .tz-dp-interruptor { width: 36px; height: 20px; border-radius: 999px; background: rgba(var(--fg-rgb), .18); position: relative; transition: background .25s ease; }
      .tz-dp-interruptor::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff;
        transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
      .tz-dp-interruptor.is-on { background: var(--cyan); }
      .tz-dp-interruptor.is-on::after { transform: translateX(16px); }
      .tz-dp-borrar { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; padding: 10px 12px; border-radius: 12px;
        border: 1px solid rgba(255, 80, 110, .45); background: rgba(255, 80, 110, .08); font-size: 13px; animation: tz-dp-entra .4s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-dp-borrar > span { flex: 1 1 100%; text-align: center; }
      .tz-dp-borrar-si { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 10px; border: 0; cursor: pointer;
        background: #ff4d6d; color: #fff; font-weight: 700; }
      .tz-dp-volver { align-self: center; margin-top: auto; }
      /* El tema del negocio pinta su escena en los .tz-portal: ni el globo ni
         el foco de luz la llevan. */
      :root .tz-portal.tz-guia-globo, :root .tz-portal.tz-guia-foco { background: none !important; }
      /* Celular (9:16): globo, texto y relleno más chicos; los botones igual. */
      .tz-guia-globo.is-movil .tz-guia-forma { padding: 11px 12px 22px; }
      .tz-guia-globo.is-movil.is-abajo .tz-guia-forma { padding: 22px 12px 11px; }
      .tz-guia-globo.is-movil .tz-guia-texto { font-size: 13.5px; min-height: 2.8em; margin-bottom: 9px; }
      .tz-guia-globo.is-movil .tz-guia-globo-cabeza strong { font-size: 10.5px; }
      .tz-guia-globo.is-movil .tz-guia-transcripcion { font-size: 12px; }
      .tz-guia-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 13px; border: 1px solid rgba(var(--cyan-rgb), .5);
        cursor: pointer; font-family: 'Orbitron', 'Rajdhani', sans-serif; font-weight: 800; font-size: 11px; letter-spacing: .08em; text-transform: uppercase;
        color: var(--cyan); background: rgba(var(--cyan-rgb), .08);
        clip-path: polygon(0 5px, 5px 5px, 5px 0, calc(100% - 5px) 0, calc(100% - 5px) 5px, 100% 5px, 100% calc(100% - 5px), calc(100% - 5px) calc(100% - 5px), calc(100% - 5px) 100%, 5px 100%, 5px calc(100% - 5px), 0 calc(100% - 5px));
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), background .2s ease, color .2s ease; }
      .tz-guia-btn:hover { background: rgba(var(--cyan-rgb), .2); color: #fff; }
      .tz-guia-btn:active { transform: scale(.94); }
      .tz-guia-btn.is-principal { color: #03141b; background: linear-gradient(90deg, var(--cyan), #39ffb0); border-color: transparent; }
      .tz-guia-btn.is-principal:hover { color: #03141b; filter: brightness(1.12); }
      /* Dormido: "Zzz" que suben y se apagan. */
      /* Don Peje fuera del chat: el aura en la esquina (AuraDonPeje.jsx). */
      .tz-aura-dp { position: fixed; z-index: 3700; pointer-events: none;
        transition: left .7s cubic-bezier(.34,1.3,.64,1), top .7s cubic-bezier(.34,1.3,.64,1), opacity .5s ease;
        animation: tz-aura-dp-in .8s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-aura-dp-in { from { opacity: 0; transform: scale(.3); filter: blur(10px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-aura-dp-escala { position: absolute; left: 50%; top: 50%; transition: transform .5s cubic-bezier(.34,1.56,.64,1); }
      .tz-aura-dp .tz-aura-centro { color: #fff; }
      .tz-aura-dp.is-dormida .tz-aura-dp-escala { opacity: .55; filter: saturate(.7); transition: transform .5s cubic-bezier(.34,1.56,.64,1), opacity .6s ease; }
      .tz-aura-dp.is-tapada { opacity: .75; }
      .tz-aura-dp-toque { position: absolute; inset: 12%; border-radius: 50%; border: 0; padding: 0; background: none; cursor: pointer;
        pointer-events: auto; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
        -webkit-tap-highlight-color: transparent; }
      .tz-aura-dp-toque:focus-visible { outline: 2px solid var(--cyan); outline-offset: 4px; }
      .tz-aura-dp-zzz { position: absolute; z-index: 2; left: 62%; top: 4%; pointer-events: none; font-family: 'Orbitron', sans-serif;
        font-weight: 900; color: #6fd8ff; text-shadow: 0 0 8px rgba(43,232,255,.9); }
      .tz-aura-dp-zzz i { position: absolute; font-style: normal; opacity: 0; animation: tz-donpeje-zzz 3s ease-in-out infinite; }
      .tz-aura-dp-zzz i:nth-child(1) { font-size: 17px; }
      .tz-aura-dp-zzz i:nth-child(2) { font-size: 13px; animation-delay: 1s; }
      .tz-aura-dp-zzz i:nth-child(3) { font-size: 10px; animation-delay: 2s; }
      /* El cuadro de Don Peje ya no tiene cola: relleno parejo. */
      .tz-guia-globo.is-cuadro .tz-guia-forma { padding: 14px 16px; }
      .tz-guia-globo.is-cuadro.is-movil .tz-guia-forma { padding: 11px 12px; }
      .tz-guia-globo.is-cuadro.is-compacto .tz-guia-forma { padding: 9px 10px; }
      /* El cuadro como chat, con el aura adentro (fila de abajo): nace del
         aura con un resorte; sin flotar, para que el aura quede quieta en él. */
      .tz-aura-dp { z-index: 3720; }
      .tz-guia-globo.is-chat { animation: tz-guia-chat-in .55s cubic-bezier(.34,1.56,.64,1) both;
        transition: width .45s cubic-bezier(.34,1.3,.64,1); }
      @keyframes tz-guia-chat-in { 0% { opacity: 0; transform: scale(.2); filter: blur(6px) brightness(1.8); }
        55% { opacity: 1; filter: none; } 100% { opacity: 1; transform: none; filter: none; } }
      .tz-guia-globo.is-chat .tz-guia-globo-cabeza { margin-bottom: 6px; }
      .tz-guia-vel { width: auto; min-width: 28px; padding: 0 5px; font-family: 'Orbitron', 'Rajdhani', sans-serif; font-size: 10px; font-weight: 800;
        letter-spacing: .02em; }
      /* Con aire a los lados y abajo: el brillo de las burbujas no se corta. */
      .tz-guia-hilo { display: flex; flex-direction: column; gap: 9px; max-height: min(34vh, 260px); overflow-y: auto; overscroll-behavior: contain;
        margin: -6px -10px 0; padding: 8px 14px 16px; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
      .tz-guia-hilo::-webkit-scrollbar { display: none; }
      .tz-guia-msj { box-sizing: border-box; max-width: 86%; padding: 7px 11px; font-size: 14.5px; font-weight: 600; line-height: 1.42;
        white-space: pre-line; overflow-wrap: anywhere; animation: tz-guia-msj-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-guia-msj.is-peje { align-self: flex-start; color: #e8fbff; background: rgba(var(--cyan-rgb), .1);
        border: 1px solid rgba(var(--cyan-rgb), .38); border-radius: 3px 12px 12px 12px; transform-origin: left top;
        box-shadow: 0 0 12px rgba(var(--cyan-rgb), .12); }
      .tz-guia-msj.is-yo { align-self: flex-end; color: #03141b; background: linear-gradient(90deg, var(--cyan), #39ffb0);
        border-radius: 12px 3px 12px 12px; transform-origin: right top; box-shadow: 0 0 14px rgba(var(--green-rgb), .35); }
      .tz-guia-msj.is-actual { cursor: pointer; }
      .tz-guia-msj.is-vivo { font-style: italic; opacity: .88; animation: tz-guia-msj-in .45s cubic-bezier(.34,1.56,.64,1) both,
        tz-guia-msj-vivo 1.4s ease-in-out .45s infinite; }
      @keyframes tz-guia-msj-in { from { opacity: 0; transform: scale(.55) translateY(8px); } to { opacity: 1; transform: none; } }
      @keyframes tz-guia-msj-vivo { 50% { box-shadow: 0 0 14px rgba(var(--green-rgb), .6); } }
      .tz-guia-globo.is-chat .tz-guia-acciones { box-sizing: border-box; justify-content: center; flex-wrap: wrap; gap: 6px; align-content: center; }
      .tz-guia-globo.is-chat .tz-guia-compacto { box-sizing: border-box; }
      .tz-guia-globo.is-chat.is-movil .tz-guia-msj { font-size: 13.5px; padding: 6px 10px; }
      .tz-guia-globo.is-chat.is-movil .tz-guia-btn { padding: 8px 11px; font-size: 10.5px; }
      .tz-donpeje-zzz { position: absolute; z-index: 2; left: 60%; top: 30%; pointer-events: none; font-family: 'Orbitron', sans-serif; font-weight: 900;
        color: #2be8ff !important; text-shadow: 0 0 10px rgba(43, 232, 255, .9) !important; } /* azul fijo: el tema de la tienda no lo cambia */
      .tz-donpeje-zzz i { position: absolute; font-style: normal; opacity: 0; animation: tz-donpeje-zzz 3s ease-in-out infinite; }
      .tz-donpeje-zzz i:nth-child(1) { font-size: 22px; }
      .tz-donpeje-zzz i:nth-child(2) { font-size: 17px; animation-delay: 1s; }
      .tz-donpeje-zzz i:nth-child(3) { font-size: 13px; animation-delay: 2s; }
      @keyframes tz-donpeje-zzz { 0% { opacity: 0; transform: translate(0, 10px) scale(.6); } 25% { opacity: 1; }
        100% { opacity: 0; transform: translate(26px, -48px) scale(1.15) rotate(12deg); } }
      /* Glitch de la nube (igual que en Caja). */
      @keyframes tz-nube-glitch-a {
        0%, 86%, 100% { transform: none; clip-path: inset(0 0 100% 0); }
        87% { transform: translate(-2px, 0); clip-path: inset(10% 0 55% 0); }
        89% { transform: translate(2px, 0); clip-path: inset(60% 0 5% 0); }
        91% { transform: translate(-1px, 0); clip-path: inset(30% 0 40% 0); }
        93% { transform: none; clip-path: inset(0 0 100% 0); }
      }
      @keyframes tz-nube-glitch-b {
        0%, 86%, 100% { transform: none; clip-path: inset(100% 0 0 0); }
        88% { transform: translate(2px, 0); clip-path: inset(45% 0 20% 0); }
        90% { transform: translate(-2px, 0); clip-path: inset(5% 0 70% 0); }
        92% { transform: translate(1px, 0); clip-path: inset(70% 0 0 0); }
        94% { transform: none; clip-path: inset(100% 0 0 0); }
      }
      /* Caras en los chats (personas y tiendas): la foto sola, sin marco ni
         fondo, como los logos de Taxi PE y Tonazo; sin foto, solo el sticker. */
      /* Fotos de perfil en Mensajes: marco de bordes redondos e invisible
         (sin borde ni fondo); la foto llena el marco y se recorta en sus esquinas. */
      .tz-chat-cara { width: 40px; height: 40px; flex-shrink: 0; object-fit: cover; border: none; border-radius: 12px; background: none; overflow: hidden; }
      /* Foto de una fila de chat (FilaChat, mismo en Taxi PE y Caja) y su
         punto verde de «activo ahora». */
      .tz-fila-chat-foto { position: relative; display: inline-flex; flex-shrink: 0; }
      .tz-punto-activo { position: absolute; right: -2px; bottom: -2px; width: 12px; height: 12px; border-radius: 50%;
        background: #39ffb0; border: 2px solid #0e0a1c; box-shadow: 0 0 8px rgba(57,255,176,.85);
        animation: tz-punto-activo-in .5s cubic-bezier(.34,1.56,.64,1) both, tz-punto-activo-late 2.2s .5s ease-in-out infinite; }
      @keyframes tz-punto-activo-in { from { transform: scale(0); } to { transform: scale(1); } }
      @keyframes tz-punto-activo-late { 0%, 100% { box-shadow: 0 0 6px rgba(57,255,176,.7); } 50% { box-shadow: 0 0 14px rgba(57,255,176,1); } }

      /* ---- Amigos (pasajero ↔ conductor) ---- */
      .tz-amistad { display: flex; flex-direction: column; align-items: center; gap: 6px; margin: 10px 0 2px; }
      .tz-amistad-fila { display: inline-flex; align-items: center; justify-content: center; gap: 6px; flex-wrap: wrap; }
      .tz-amistad-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 14px; border-radius: 999px;
        font: inherit; font-size: 13px; font-weight: 800; cursor: pointer; border: 1px solid transparent;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, filter .2s ease;
        animation: tz-amistad-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-amistad-btn:active { transform: scale(.92); }
      .tz-amistad-btn:disabled { opacity: .6; cursor: default; }
      .tz-amistad-btn.is-enviar { color: #04131a; background: linear-gradient(110deg, #2be8ff, #39ffb0); box-shadow: 0 0 16px rgba(43,232,255,.45); }
      .tz-amistad-btn.is-enviar:hover { box-shadow: 0 0 24px rgba(43,232,255,.7); }
      .tz-amistad-btn.is-sutil { color: var(--text-dim); background: rgba(255,255,255,.05); border-color: rgba(255,255,255,.14); padding: 6px 11px; font-size: 12px; }
      .tz-amistad-btn.is-peligro { color: #fff; background: linear-gradient(110deg, #ff4d6d, #ff2e93); box-shadow: 0 0 14px rgba(255,46,147,.4); padding: 6px 12px; font-size: 12px; }
      .tz-amistad-btn.is-icono { padding: 6px; width: 30px; height: 30px; }
      .tz-amistad-chip { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 800;
        color: var(--orange, #ff9d3d); background: rgba(255,157,61,.1); border: 1px solid rgba(255,157,61,.35); animation: tz-amistad-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-amistad-chip.is-amigos { color: #39ffb0; background: rgba(57,255,176,.1); border-color: rgba(57,255,176,.4); box-shadow: 0 0 12px rgba(57,255,176,.25); }
      .tz-amistad-aviso { margin: 0; font-size: 12px; color: var(--danger, #ff4d6d); text-align: center; animation: tz-amistad-in .4s ease both; }
      .tz-amistad-aviso.is-ok { color: #39ffb0; }
      @keyframes tz-amistad-in { from { opacity: 0; transform: translateY(5px) scale(.94); filter: drop-shadow(0 0 10px rgba(43,232,255,.6)); } to { opacity: 1; transform: none; filter: none; } }
      .tz-amistad-solicitud { display: flex; align-items: center; gap: 10px; padding: 8px 10px; animation: tz-amistad-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-amistad-solicitud .tz-chatfijo-texto { flex: 1; min-width: 0; }
      .tz-amistad-quitar { flex-shrink: 0; align-self: center; margin-right: 8px; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 999px;
        border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); color: var(--text-dim); cursor: pointer;
        transition: color .2s ease, transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
      .tz-amistad-quitar:hover { color: #ff4d6d; box-shadow: 0 0 10px rgba(255,77,109,.4); }
      .tz-amistad-quitar:active { transform: scale(.88); }
      .tz-fila-chat:has(> .tz-amistad-quitar), .tz-fila-chat:has(> .tz-amistad-borrar-confirmar) { display: flex; align-items: center; }
      .tz-fila-chat > .tz-chatfijo-btn { flex: 1; min-width: 0; }
      .tz-amistad-borrar-confirmar { margin-right: 8px; flex-shrink: 0; }

      /* Tarjeta de la otra persona (al tocar su nombre en el chat). */
      .tz-tarjeta-persona-fondo { z-index: 1200; }
      .tz-tarjeta-persona { position: relative; width: min(320px, calc(100vw - 32px)); padding: 26px 20px 20px; box-sizing: border-box; border-radius: 22px;
        display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center;
        background: rgba(14,10,28,0.98); border: 1px solid rgba(43,232,255,.3); box-shadow: 0 0 30px rgba(43,232,255,.18), 0 18px 40px rgba(0,0,0,.5);
        animation: tz-tarjeta-persona-in .5s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-tarjeta-persona-in { from { opacity: 0; transform: translateY(18px) scale(.9); box-shadow: 0 0 50px rgba(43,232,255,.6); } to { opacity: 1; transform: none; } }
      .tz-tarjeta-persona-foto { position: relative; width: 84px; height: 84px; border-radius: 50%; display: grid; place-items: center; margin-bottom: 6px;
        background: rgba(255,255,255,.06); color: var(--text-dim); border: 2px solid rgba(43,232,255,.45); }
      .tz-tarjeta-persona-foto img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
      .tz-tarjeta-persona-foto.is-en-linea { border-color: #39ffb0; box-shadow: 0 0 16px rgba(57,255,176,.45); }
      .tz-tarjeta-persona-foto .tz-punto-activo { width: 16px; height: 16px; right: 2px; bottom: 2px; }
      .tz-tarjeta-persona-nombre { font-size: 17px; }
      .tz-tarjeta-persona-usuario, .tz-tarjeta-persona-detalle { color: var(--text-dim); font-size: 12px; }
      .tz-tarjeta-persona-rep { display: flex; flex-direction: column; align-items: center; gap: 3px; margin-top: 4px; }
      .tz-tarjeta-persona-perfil { margin-top: 6px; }
      .tz-chat-cab-persona { padding: 0; border: 0; background: none; cursor: pointer; border-radius: 12px; display: inline-flex; flex-shrink: 0;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-chat-cab-persona:active { transform: scale(.9); }
      .tz-chat-cab-nombre-btn { cursor: pointer; }
      .tz-chat-cab-nombre-btn:hover { text-decoration: underline; text-underline-offset: 3px; }

      /* Botón «avisar a mis amigos» (izquierda del título de Mensajes). */
      /* El título «Mensajes» queda centrado como siempre; la bocina de
         avisar a los amigos va aparte, a la izquierda. */
      .tz-mensajes-titulo { position: relative; z-index: 40; justify-content: center; }
      /* Junto al título (no pegado a la esquina): a la izquierda del ícono de
         «Mensajes», con aire entre los dos. */
      .tz-mensajes-titulo > .tz-avisar-amigos { position: absolute; left: max(0px, calc(50% - 118px)); top: 50%; translate: 0 -50%; font-size: 1rem; font-weight: 400; }
      .tz-avisar-amigos { position: relative; display: inline-flex; }
      .tz-avisar-amigos-btn { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 999px; cursor: pointer;
        color: #04131a; border: 0; background: linear-gradient(120deg, #39ffb0, #2be8ff); box-shadow: 0 0 14px rgba(57,255,176,.5);
        animation: tz-amistad-in .5s cubic-bezier(.34,1.56,.64,1) both, tz-avisar-late 2.6s 1s ease-in-out infinite;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-avisar-amigos-btn:active, .tz-avisar-amigos-btn.is-abierto { transform: scale(.9) rotate(-12deg); }
      /* La bocina vibra cada tanto y suelta ondas de sonido. */
      .tz-avisar-amigos-btn:not(.is-abierto) { animation: tz-amistad-in .5s cubic-bezier(.34,1.56,.64,1) both, tz-avisar-late 2.6s 1s ease-in-out infinite, tz-avisar-vibra 2.6s 1.2s ease-in-out infinite; }
      @keyframes tz-avisar-vibra { 0%, 70%, 100% { rotate: 0deg; } 74% { rotate: -14deg; } 78% { rotate: 12deg; } 82% { rotate: -10deg; } 86% { rotate: 8deg; } 90% { rotate: -4deg; } }
      .tz-bocina { position: relative; display: grid; place-items: center; }
      .tz-bocina svg { animation: tz-bocina-sopla 2.6s 1.2s ease-in-out infinite; transform-origin: 30% 60%; }
      @keyframes tz-bocina-sopla { 0%, 70%, 100% { transform: scale(1); } 76%, 88% { transform: scale(1.16); } }
      .tz-bocina-onda { position: absolute; left: 13px; top: 50%; width: 8px; height: 14px; margin-top: -7px; border: 2px solid #04131a; border-left: 0; border-top-color: transparent; border-bottom-color: transparent;
        border-radius: 0 50% 50% 0; opacity: 0; animation: tz-bocina-onda 2.6s 1.2s ease-out infinite; }
      .tz-bocina-onda.is-2 { left: 16px; width: 11px; height: 20px; margin-top: -10px; animation-delay: 1.35s; }
      @keyframes tz-bocina-onda { 0%, 70% { opacity: 0; transform: translateX(-3px) scale(.6); } 78% { opacity: .9; } 96%, 100% { opacity: 0; transform: translateX(5px) scale(1.1); } }
      @keyframes tz-avisar-late { 0%, 100% { box-shadow: 0 0 10px rgba(57,255,176,.45); } 50% { box-shadow: 0 0 22px rgba(57,255,176,.9); } }
      .tz-avisar-amigos-pop { position: absolute; z-index: 30; top: calc(100% + 8px); left: 0; width: max-content; max-width: min(270px, 80vw);
        display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 14px; text-align: left;
        font-size: 13px; font-weight: 700; line-height: 1.3; background: rgba(14,10,28,0.97); backdrop-filter: blur(8px); border: 1px solid rgba(57,255,176,.4);
        box-shadow: 0 0 20px rgba(57,255,176,.2), 0 10px 26px rgba(0,0,0,.45); transform-origin: top left;
        animation: tz-avisar-pop .42s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-avisar-amigos-pop small { font-weight: 500; color: var(--text-dim); font-size: 11.5px; }
      .tz-avisar-amigos-pop .tz-amistad-fila { justify-content: flex-end; }
      .tz-avisar-amigos-pop.is-aviso { color: var(--orange, #ff9d3d); font-size: 12.5px; }
      .tz-avisar-amigos-pop.is-aviso.is-ok { color: #39ffb0; }
      @keyframes tz-avisar-pop { from { opacity: 0; transform: scale(.8) translateY(-6px); } to { opacity: 1; transform: none; } }

      /* Mensajes del conductor: pestañas Carreras | Pedidos. */
      .tz-mensajes-pestanas { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 10px 0 4px; padding: 4px; border-radius: 14px;
        background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08); }
      .tz-mensajes-pestana { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 10px; border-radius: 10px;
        font: inherit; font-size: 13.5px; font-weight: 800; color: var(--text-dim); background: transparent; border: 0; cursor: pointer;
        transition: color .25s ease, background .35s cubic-bezier(.34,1.56,.64,1), box-shadow .35s ease, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-mensajes-pestana:active { transform: scale(.95); }
      .tz-mensajes-pestana.is-activa { color: #04131a; background: linear-gradient(110deg, #2be8ff, #39ffb0); box-shadow: 0 0 14px rgba(43,232,255,.45); }
      .tz-mensajes-pestana .tz-chatfijo-badge { position: static; }

      /* Pantalla del conductor: clientes frecuentes. */
      .tz-frecuentes { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 10px; margin-top: 8px; }
      /* ---- Cara Viajes: frecuentes en chips + carreras (CarrerasConductor.jsx) ---- */
      /* Mismo tamaño que la tarjeta de nivel de la cara Delivery (NivelRepartidor). */
      .tz-gemas-bajo-estado .tz-gemrec { margin: 10px 0 4px; box-sizing: border-box; min-height: 119px;
        display: flex; flex-direction: column; justify-content: center; }
      .tz-frec-mini { margin: 14px 0 4px; }
      .tz-frec-mini .tz-contratos-titulo { display: flex; align-items: center; gap: 5px; }
      .tz-frec-chip { position: relative; cursor: pointer; font-family: inherit; padding: 4px 10px 4px 4px;
        border-color: rgba(43,232,255,0.45); background: rgba(43,232,255,0.08);
        animation: tz-contrato-llega .45s cubic-bezier(.34,1.56,.64,1) var(--d, 0ms) both;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
      .tz-frec-chip:active { transform: scale(.93); }
      /* Mismo tamaño en Viajes (clientes frecuentes) y Delivery (repartes
         para): foto de 22 px, mismo relleno y la X para quitarlo. */
      .tz-frec-chip { padding: 4px 4px 4px 4px; gap: 6px; font-size: 12.5px; min-height: 32px; box-sizing: border-box; }
      .tz-contrato-chip.tz-frec-chip { border-color: rgba(43,232,255,0.45); background: rgba(43,232,255,0.08); }
      .tz-contrato-chip.tz-frec-chip.is-pendiente { border-color: rgba(255,45,149,0.7); }
      .tz-frec-chip.sin-chat { cursor: default; }
      /* Encendida: algo pendiente con él (relleno de su color). */
      .tz-contrato-chip.tz-frec-chip.is-encendida { background: #2be8ff; border-color: #2be8ff; color: #02141c;
        box-shadow: 0 0 14px rgba(43,232,255,0.65), inset 0 0 8px rgba(255,255,255,0.35); }
      .tz-contrato-chip.tz-frec-chip.is-encendida .tz-frec-chip-x { background: rgba(2,20,28,0.18); color: #02141c; }
      .tz-contrato-chip.tz-frec-chip.is-encendida .tz-frec-chip-foto { background: rgba(2,20,28,0.15); color: #02141c; }
      .tz-contrato-chip.tz-frec-chip.is-encendida .tz-frec-chip-n { background: #ff2d95; color: #fff; }
      .tz-contrato-chip.tz-frec-chip.is-encendida.is-pendiente { border-color: #2be8ff; }
      /* Fila de una sola línea (FilaEtiquetas.jsx). */
      @property --fi { syntax: "<length>"; inherits: false; initial-value: 0px; }
      @property --fd { syntax: "<length>"; inherits: false; initial-value: 0px; }
      .tz-fila-etq { display: flex; align-items: center; gap: 6px; }
      .tz-fila-etq-linea { flex: 1; min-width: 0; display: flex; gap: 6px; overflow-x: auto; overflow-y: hidden; padding: 6px 2px;
        scrollbar-width: none; scroll-snap-type: x proximity; overscroll-behavior-x: contain;
        --fi: 0px; --fd: 0px; transition: --fi .25s, --fd .25s;
        -webkit-mask-image: linear-gradient(to right, transparent 0, #000 var(--fi), #000 calc(100% - var(--fd)), transparent 100%);
        mask-image: linear-gradient(to right, transparent 0, #000 var(--fi), #000 calc(100% - var(--fd)), transparent 100%); }
      .tz-fila-etq-linea::-webkit-scrollbar { display: none; }
      .tz-fila-etq-linea.con-izq { --fi: 22px; }
      .tz-fila-etq-linea.con-der { --fd: 22px; }
      .tz-fila-etq-celda { flex: none; display: inline-flex; scroll-snap-align: start; }
      .tz-fila-etq-celda > .tz-contrato-chip { white-space: nowrap; }
      .tz-fila-etq-mas { flex: none; display: inline-flex; align-items: center; gap: 2px; height: 32px; padding: 0 8px 0 6px; border-radius: 999px;
        border: 1px solid rgba(43,232,255,0.45); background: rgba(43,232,255,0.08); color: var(--cyan); cursor: pointer;
        animation: tz-contrato-llega .45s cubic-bezier(.34,1.56,.64,1) both; transition: transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-fila-etq-mas:active { transform: scale(.9) translateX(3px); }
      .tz-fila-etq-mas b { font-size: 11px; }
      .tz-fila-etq-aviso { margin: 4px 0 0; font-size: 11.5px; color: var(--text-dim); animation: tz-contrato-llega .4s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-frec-chip .tz-frec-chip-x { display: grid; place-items: center; width: 22px; height: 22px; padding: 0; margin-left: 2px;
        border: none; border-radius: 999px; background: rgba(255,255,255,0.1); color: var(--text); cursor: pointer; flex: none; }
      .tz-frec-chip-foto { position: relative; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%;
        background: rgba(255,255,255,0.08); color: var(--text-dim); flex: none; }
      .tz-frec-chip-foto img { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; }
      .tz-frec-chip-foto .tz-punto-activo { width: 9px; height: 9px; right: -3px; bottom: -3px; border-width: 1.5px; }
      .tz-frec-chip-n { min-width: 17px; height: 17px; padding: 0 4px; border-radius: 999px; display: grid; place-items: center;
        font-size: 10.5px; color: #fff; background: #ff2d95; box-shadow: 0 0 8px rgba(255,45,149,.7); }
      .tz-frec-chip.is-pendiente { border-color: rgba(255,45,149,0.7); box-shadow: 0 0 12px rgba(255,45,149,0.35);
        animation: tz-contrato-llega .45s cubic-bezier(.34,1.56,.64,1) var(--d, 0ms) both, tz-frec-vibra 2.4s ease-in-out .6s infinite; }
      @keyframes tz-frec-vibra { 0%, 78%, 100% { transform: none; } 80% { transform: translateX(-3px) rotate(-3deg); } 84% { transform: translateX(3px) rotate(3deg); }
        88% { transform: translateX(-2px) rotate(-2deg); } 92% { transform: translateX(2px) rotate(2deg); } 96% { transform: none; } }
      .tz-carreras { margin-top: 14px; }
      .tz-carreras .tz-reparto-vacio { margin-top: 8px; }
      .tz-carrera-modal { max-width: 460px; }
      .tz-carrera-modal-titulo { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0 36px 12px; text-align: center; }
      .tz-carrera-modal .tz-solicitud-card { animation: tz-entrega-entra .5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-carrera-ir-chat { display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; margin-top: 10px; }
      .tz-frecuente { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 8px 4px; border-radius: 14px; cursor: pointer;
        font: inherit; color: var(--text); background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08);
        animation: tz-amistad-in .45s var(--d, 0ms) cubic-bezier(.34,1.56,.64,1) both; transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease; }
      .tz-frecuente:hover { box-shadow: 0 0 14px rgba(43,232,255,.3); }
      .tz-frecuente:active { transform: scale(.93); }
      .tz-frecuente-nombre { font-size: 11.5px; font-weight: 700; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

      /* Editar perfil del conductor: su descripción. */
      .tz-perfil-descripcion { width: 100%; margin: 4px 0 12px; text-align: left; }
      .tz-perfil-descripcion-pie { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; }
      .tz-perfil-descripcion-pie small { color: var(--text-dim); font-size: 11.5px; }
      .tz-perfil-descripcion-pie .tz-payment-save { width: auto; padding: 7px 14px; }
      .tz-chatfijo-logo, .tz-chatped-foto { border-radius: 12px !important; border: none; overflow: hidden; }
      .tz-chat-sticker {
        width: 40px; height: 40px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
        color: var(--cyan); background: none; border: none; filter: drop-shadow(0 0 6px rgba(43,232,255,0.45));
      }
      .tz-chatneg-avatar-logo { object-fit: contain; padding: 4px; background: #ffffff; }
      .tz-chatneg-estado { font-size: 10.5px; font-weight: 600; color: var(--text-dim); display: inline-flex; align-items: center; gap: 4px; }
      .tz-chatneg-estado::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: 0.6; }
      .tz-chatneg-estado.is-en-linea { color: var(--green); }
      .tz-chatneg-estado.is-en-linea::before { opacity: 1; box-shadow: 0 0 6px var(--green); }
      .tz-chat-inbox-row.tz-chatfijo-row { display: flex; align-items: stretch; gap: 6px; }
      .tz-chat-inbox-row .tz-chatfijo-btn { flex: 1 1 auto; min-width: 0; }
      /* Círculo rojo con el número de mensajes sin leer (mismo de Caja). */
      .tz-badge-dot {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 999px;
        background: #ff2d55;
        color: #fff;
        font-size: 10px;
        font-weight: 800;
        line-height: 16px;
        text-align: center;
        box-shadow: 0 0 0 2px var(--bg, #0b0e14);
      }
      /* "Tus entregas" (conductor en modo delivery): la tienda y, agrupado
         debajo (se despliega solo), el cliente; un brillo verde recorre el
         borde de los dos juntos — mismo diseño que "Tus pedidos" en Caja. */
      .tz-chatent-row, .tz-chatpas-row { position: relative; display: flex; flex-direction: column; gap: 6px; border-radius: 14px; overflow: visible !important; }
      /* Dashboard en su propia página (fase 5). */
      .tz-dashboard-pagina { min-height: 100vh; padding: 16px 16px 40px; }
      .tz-dashboard-cabecera {
        max-width: 1100px; margin: 0 auto 8px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
        animation: tz-dashboard-in 0.5s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-dashboard-volver {
        display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 999px; cursor: pointer;
        font-weight: 700; font-size: 13px; color: var(--cyan); background: rgba(43,232,255,0.08);
        border: 1px solid rgba(43,232,255,0.35); transition: transform 0.25s cubic-bezier(.34,1.56,.64,1), box-shadow 0.25s ease;
      }
      .tz-dashboard-volver:hover { transform: translateX(-3px); box-shadow: 0 0 14px rgba(43,232,255,0.35); }
      .tz-dashboard-logo { height: 34px; width: auto; filter: drop-shadow(0 0 10px rgba(43,232,255,0.35)); }
      .tz-dashboard-titulo { margin: 0 0 0 auto; display: inline-flex; align-items: center; gap: 8px; font-size: 20px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text); }
      .tz-dashboard-contenido { max-width: 1100px; margin: 0 auto; animation: tz-dashboard-in 0.6s 0.08s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-dashboard-in { from { opacity: 0; transform: translateY(10px); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-footer-btn-dashboard {
        background: linear-gradient(110deg, #39ffb0, #2be8ff);
        color: #04161a;
        box-shadow: 0 0 20px rgba(43,232,255,0.45);
      }
      /* Destacados (directorio del admin): estrella, etiqueta de origen e interruptor. */
      .tz-destacados-estrella { color: var(--yellow); filter: drop-shadow(0 0 6px rgba(215,255,59,0.7)); flex-shrink: 0;
        animation: tz-estrella-brillo 2.4s ease-in-out infinite; }
      @keyframes tz-estrella-brillo { 0%, 100% { transform: scale(1) rotate(0); } 50% { transform: scale(1.15) rotate(12deg); } }
      .tz-tag.tz-tag-origen { color: var(--origen); border-color: var(--origen); background: color-mix(in srgb, var(--origen) 14%, transparent); }
      /* Varias gemas por viaje (fase 1b): contador debajo del interruptor. */
      .tz-usar-gema-cantidad { display: flex; align-items: center; gap: 10px; margin: 6px 4px 0; font-size: 12.5px; color: var(--text-dim);
        animation: tz-recordatorio-in-suave .4s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-recordatorio-in-suave { from { opacity: 0; transform: translateY(6px) scale(.96); } to { opacity: 1; transform: none; } }
      .tz-usar-gema-cantidad > span { font-weight: 700; color: var(--text); }
      .tz-usar-gema-cantidad small { font-size: 11px; }
      /* Ajustes del panel (admin): campos, filas de interruptores y montos ocultos. */
      .tz-ajustes-campo > span { display: flex; flex-direction: column; gap: 2px; color: var(--text); font-weight: 700; }
      .tz-ajustes-campo small { font-weight: 400; color: var(--text-dim); font-size: 11.5px; }
      .tz-ajustes-contador { flex: 0 0 auto !important; display: inline-flex; align-items: center; gap: 4px; padding: 3px; border-radius: 999px;
        border: 1px solid rgba(43,232,255,0.35); background: rgba(43,232,255,0.06); }
      .tz-ajustes-contador button { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 999px; border: 0;
        background: rgba(43,232,255,0.14); color: var(--cyan); cursor: pointer; transition: transform .25s cubic-bezier(.34,1.56,.64,1), opacity .2s; }
      .tz-ajustes-contador button:active { transform: scale(.85); }
      .tz-ajustes-contador button:disabled { opacity: .35; cursor: default; }
      .tz-ajustes-contador strong { min-width: 26px; text-align: center; font-size: 15px; color: var(--cyan);
        animation: tz-contador-pop .35s cubic-bezier(.34,1.56,.64,1); }
      @keyframes tz-contador-pop { from { transform: scale(1.35); opacity: .4; } to { transform: none; opacity: 1; } }
      .tz-tag.tz-tag-reportes { color: #ff9500; border-color: rgba(255,149,0,0.6); background: rgba(255,149,0,0.12); }
      .tz-ajustes-panel .tz-config-seccion + .tz-config-seccion { margin-top: 14px; }
      /* Taxi no define los colores en "r,g,b" (Caja sí): solo para la IA de Don Peje. */
      .tz-cdp, .tz-ia-roles, .tz-ia-niveles, .tz-ia-resumen, .tz-mian, .tz-ia-chips {
        --cyan-rgb: 43, 232, 255; --fg-rgb: 255, 255, 255; --yellow-rgb: 215, 255, 59;
      }
      .tz-ia-roles { transition: opacity .35s ease, filter .35s ease; }
      .tz-ia-niveles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 10px; }
      .tz-ia-niveles span { padding: 8px; border-radius: 10px; border: 1px solid rgba(var(--cyan-rgb), .25); background: rgba(var(--cyan-rgb), .05); text-align: center; }
      .tz-ia-niveles b { display: block; color: var(--cyan); font-size: 13px; }
      .tz-ia-niveles small { display: block; color: var(--text-dim); font-size: 10.5px; }
      .tz-cdp { margin-top: 10px; padding: 10px 12px; border-radius: 16px; border: 1px solid rgba(var(--cyan-rgb), .22); background: rgba(12,9,26,.45);
        transition: border-color .3s ease, box-shadow .3s ease; }
      .tz-cdp.is-activo { border-color: rgba(var(--cyan-rgb), .55); box-shadow: 0 0 16px rgba(var(--cyan-rgb), .18); }
      .tz-cdp-cab { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .tz-cdp-titulo { display: inline-flex; align-items: center; gap: 6px; font-weight: 800; color: var(--text); font-size: 13.5px; }
      .tz-cdp-num { width: 54px; border: 0; background: none; text-align: center; color: var(--cyan); font-weight: 800; font-size: 15px; outline: none; }
      .tz-cdp-nota { display: block; margin-top: 6px; color: var(--text-dim); font-size: 11.5px; line-height: 1.4; }
      .tz-cdp-niveles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 8px; }
      .tz-cdp-nivel { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 6px; border-radius: 12px; cursor: pointer; font-family: inherit;
        border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); color: var(--text-dim); text-align: center;
        transition: border-color .25s, background .25s, box-shadow .25s, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-cdp-nivel b { color: var(--text); font-size: 12.5px; }
      .tz-cdp-nivel small { font-size: 10.5px; line-height: 1.3; }
      .tz-cdp-nivel:active { transform: scale(.95); }
      .tz-cdp-nivel.is-on { border-color: rgba(var(--cyan-rgb), .7); background: rgba(var(--cyan-rgb), .12); box-shadow: 0 0 14px rgba(var(--cyan-rgb), .3); }
      .tz-cdp-nivel.is-on b { color: var(--cyan); }
      .tz-cdp-tok { color: var(--cyan); opacity: .8; }
      .tz-cdp-unidad { margin: 0 2px 0 -4px; color: var(--text-dim); font-size: 11.5px; font-weight: 700; }
      .tz-cdp-equiv { margin-top: 3px; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 800; color: var(--text);
        background: rgba(var(--cyan-rgb), .12); border: 1px solid rgba(var(--cyan-rgb), .3); animation: tz-dp-cupo-in .45s cubic-bezier(.34,1.4,.64,1) both; }
      .tz-cdp-nivel.is-on .tz-cdp-equiv { color: #03141a; background: var(--cyan); box-shadow: 0 0 12px rgba(var(--cyan-rgb), .5); }
      .tz-ia-roles.is-apagada { opacity: .45; filter: saturate(.4); }
      .tz-ia-roles .tz-ajustes-contador strong { min-width: 40px; }
      .tz-ia-resumen { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 8px; animation: tz-dp-cupo-in .5s cubic-bezier(.34,1.4,.64,1) both; }
      .tz-ia-resumen span { padding: 8px; border-radius: 10px; border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); text-align: center; }
      .tz-ia-resumen b { display: block; color: var(--cyan); font-size: 15px; }
      .tz-ia-resumen small { color: var(--text-dim); font-size: 10.5px; }
      @media (max-width: 480px) { .tz-ia-resumen { grid-template-columns: repeat(2, 1fr); } }
      /* Medidor de tokens por negocio (superadmin, 0217). */
      .tz-mian { margin-top: 14px; padding-top: 12px; border-top: 1px dashed rgba(var(--cyan-rgb), .25); }
      .tz-mian-titulo { margin: 0 0 8px; font-size: 13.5px; color: var(--text); }
      .tz-mian-filtros { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      @media (max-width: 480px) { .tz-mian-filtros { grid-template-columns: 1fr; } }
      .tz-mian-btn { min-height: 40px; min-width: 0; font-size: 14px; }
      .tz-mian-op { animation: tzMianOp .32s cubic-bezier(.34,1.4,.64,1) both; }
      @keyframes tzMianOp { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
      .tz-mian-lista { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
      .tz-mian-fila { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 12px; cursor: pointer; text-align: left;
        border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); color: var(--text); font-family: inherit;
        animation: tz-dp-cupo-in .45s cubic-bezier(.34,1.4,.64,1) both;
        transition: border-color .25s, box-shadow .25s, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-mian-fila:hover { border-color: rgba(var(--cyan-rgb), .5); box-shadow: 0 0 14px rgba(var(--cyan-rgb), .18); }
      .tz-mian-fila:active { transform: scale(.97); }
      .tz-mian-fila-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .tz-mian-fila-cab b { font-size: 13.5px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-mian-fila-cab small { flex: none; font-size: 11.5px; font-weight: 700; color: var(--cyan); }
      .tz-mian-fila-cab small.is-ambar, .tz-mian-cifra strong.is-ambar { color: #ffc35a; }
      .tz-mian-fila-cab small.is-rojo, .tz-mian-cifra strong.is-rojo { color: #ff6b7d; }
      .tz-mian-fila-cab small.is-sin, .tz-mian-cifra strong.is-sin { color: var(--text-dim); }
      .tz-mian-barra { position: relative; height: 6px; border-radius: 999px; overflow: hidden; background: rgba(var(--fg-rgb), .08); }
      .tz-mian-barra.is-grande { height: 12px; margin-top: 8px; }
      .tz-mian-lleno { position: absolute; inset: 0 auto 0 0; display: block; border-radius: inherit; overflow: hidden;
        background: linear-gradient(90deg, rgba(var(--cyan-rgb), .55), var(--cyan)); box-shadow: 0 0 12px rgba(var(--cyan-rgb), .6);
        animation: tzMianLlena .9s cubic-bezier(.22,1.2,.36,1) both; transform-origin: left center; }
      .tz-mian-barra.is-ambar .tz-mian-lleno { background: linear-gradient(90deg, #ffa53a, #ffd36b); box-shadow: 0 0 12px rgba(255,190,80,.55); }
      .tz-mian-barra.is-rojo .tz-mian-lleno { background: linear-gradient(90deg, #ff3d5e, #ff8a7a); box-shadow: 0 0 14px rgba(255,80,100,.6); }
      .tz-mian-barra.is-sin .tz-mian-lleno { background: rgba(var(--fg-rgb), .25); box-shadow: none; }
      .tz-mian-admin { position: absolute; inset: 0 auto 0 0; display: block; background: rgba(255,255,255,.35);
        box-shadow: inset -2px 0 0 rgba(0,0,0,.35); }
      @keyframes tzMianLlena { from { transform: scaleX(0); } to { transform: none; } }
      .tz-mian-detalle { margin-top: 10px; padding: 12px; border-radius: 16px; border: 1px solid rgba(var(--cyan-rgb), .4);
        background: rgba(var(--cyan-rgb), .05); box-shadow: 0 0 18px rgba(var(--cyan-rgb), .15);
        animation: tz-dp-cupo-in .5s cubic-bezier(.34,1.4,.64,1) both; }
      .tz-mian-cab { display: flex; align-items: center; gap: 10px; }
      .tz-mian-logo { width: 40px; height: 40px; flex: none; border-radius: 12px; object-fit: cover; border: 1px solid rgba(var(--cyan-rgb), .35); }
      .tz-mian-logo-vacio { display: grid; place-items: center; color: var(--cyan); background: rgba(var(--cyan-rgb), .1); }
      .tz-mian-nombre { display: flex; flex-direction: column; min-width: 0; }
      .tz-mian-nombre b { font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-mian-nombre small { color: var(--text-dim); font-size: 11.5px; }
      .tz-mian-cifra { display: flex; align-items: baseline; gap: 6px; margin-top: 10px; }
      .tz-mian-cifra b { font-size: 22px; color: var(--cyan); }
      .tz-mian-cifra span { color: var(--text-dim); font-size: 12.5px; }
      .tz-mian-cifra strong { margin-left: auto; font-size: 15px; color: var(--cyan); }
      .tz-mian-datos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 10px; }
      @media (max-width: 480px) { .tz-mian-datos { grid-template-columns: repeat(2, 1fr); } }
      .tz-mian-datos span { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 7px 4px; border-radius: 10px;
        border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); color: var(--cyan); }
      .tz-mian-datos b { color: var(--text); font-size: 14px; }
      .tz-mian-datos small { color: var(--text-dim); font-size: 10.5px; }
      .tz-mian-pie { margin: 8px 0 0; color: var(--text-dim); font-size: 11.5px; line-height: 1.4; }
      .tz-mian-mas { align-self: center; padding: 5px 14px; border-radius: 999px; border: 1px solid rgba(var(--cyan-rgb), .4); background: transparent;
        color: var(--cyan); font-family: inherit; font-weight: 700; cursor: pointer; }
      .tz-ia-sub { margin: 12px 0 0; font-size: 12.5px; font-weight: 800; color: var(--text); }
      .tz-ia-chips { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px 0 4px; }
      .tz-ia-chips::-webkit-scrollbar { display: none; }
      .tz-ia-chip { flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 999px; cursor: pointer;
        border: 1px solid var(--border-soft); background: rgba(var(--fg-rgb), .04); color: var(--text-dim); font-family: inherit; font-weight: 700; font-size: 12.5px;
        transition: border-color .25s, background .25s, color .25s, box-shadow .25s, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-ia-chip small { color: var(--cyan); font-size: 11px; }
      .tz-ia-chip:active { transform: scale(.94); }
      .tz-ia-chip.is-on { color: var(--text); border-color: rgba(var(--cyan-rgb), .7); background: rgba(var(--cyan-rgb), .12); box-shadow: 0 0 14px rgba(var(--cyan-rgb), .3); }
      .tz-mian-fila.is-fija { cursor: default; }
      .tz-mian-fila.is-fija:active { transform: none; }
      .tz-ajustes-campo { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 8px 0; font-size: 12.5px; color: var(--text-dim); }
      .tz-ajustes-campo > :last-child { flex: 0 1 230px; min-width: 0; }
      .tz-ajustes-fila, .tz-mascota-opciones { flex-wrap: wrap; gap: 8px; }
      /* Velocidad de la voz: un botón con el número centrado; cada toque la cambia. */
      .tz-mascota-vel { min-width: 66px; justify-content: center; font-family: 'Orbitron', sans-serif; font-weight: 800; letter-spacing: .02em; }
      .tz-mascota-vel span { display: inline-block; animation: tz-mascota-vel-in .4s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-mascota-vel-in { from { opacity: 0; transform: translateY(8px) scale(.6); } to { opacity: 1; transform: none; } }
      .tz-mascota-vel:active { transform: scale(.92); }
      .tz-chatfijo-avisos.tz-mascota-accion:not(.is-activo) { border-color: rgba(43,232,255,0.5); color: var(--cyan); }
      .tz-montos-ocultos .tz-stat-value.tz-pink, .tz-montos-ocultos .tz-stat-value.tz-green, .tz-montos-ocultos .tz-stat-sub,
      .tz-montos-ocultos .tz-payment-menu-amount {
        filter: blur(7px); transition: filter .35s ease; user-select: none;
      }
      .tz-montos-ocultos .tz-stat-chip:active .tz-stat-value, .tz-montos-ocultos .tz-stat-chip:active .tz-stat-sub { filter: none; }
      /* Recordatorio de cierre: aviso flotante arriba. */
      .tz-recordatorio-cierre { position: fixed; z-index: 3650; left: 50%; top: max(14px, env(safe-area-inset-top)); width: min(92vw, 420px);
        transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 16px;
        background: rgba(12,9,26,0.96); border: 1px solid var(--yellow); box-shadow: 0 0 24px rgba(215,255,59,0.35);
        animation: tz-recordatorio-in .55s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-recordatorio-cierre p { flex: 1; margin: 0; font-size: 13px; }
      .tz-recordatorio-cierre button { white-space: nowrap; }
      @keyframes tz-recordatorio-in { from { opacity: 0; transform: translate(-50%, -24px) scale(.94); } to { opacity: 1; transform: translate(-50%, 0); } }
      /* "Ajustes" del admin: morado, distinto de "Configurar Membresías". */
      .tz-footer-btn-ajustes {
        background: linear-gradient(110deg, #b98bff, #6c5bff);
        color: #120a2a;
        box-shadow: 0 0 20px rgba(140,110,255,0.45);
      }
      /* Cuentas verificadas (fase 5a). */
      .tz-cuentas-verificadas { margin: 14px 0; }
      .tz-cuentas-verificadas-titulo {
        display: flex; align-items: center; gap: 8px; margin: 0 0 10px; font-size: 14px; font-weight: 800;
        letter-spacing: 0.06em; text-transform: uppercase; color: var(--cyan);
      }
      .tz-cuentas-verificadas-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
      /* Cupo de conductores del recolector (fase 3b). */
      .tz-cupo-barra { display: block; height: 8px; margin: 8px auto 2px; width: 80%; border-radius: 999px; overflow: hidden; background: rgba(43,232,255,0.14); }
      /* Aviso antes de vencer y días de gracia (20261214110000). */
      .tz-aviso-vence { display: flex; align-items: center; gap: 10px; margin: 10px 0; padding: 11px 14px; border-radius: 14px;
        border: 1px solid rgba(255,190,80,0.6); background: rgba(255,190,80,0.1); color: var(--text); font-size: 13.5px; line-height: 1.4;
        box-shadow: 0 0 16px rgba(255,190,80,0.2); animation: tz-aviso-vence-in .5s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-aviso-vence > svg { flex: 0 0 auto; color: #ffbe50; filter: drop-shadow(0 0 6px rgba(255,190,80,0.7)); }
      .tz-aviso-vence strong { color: #ffbe50; }
      .tz-aviso-vence.is-gracia { border-color: rgba(255,80,110,0.7); background: rgba(255,80,110,0.1); box-shadow: 0 0 18px rgba(255,80,110,0.25);
        animation: tz-aviso-vence-in .5s cubic-bezier(.34,1.56,.64,1) both, tz-aviso-vence-pulso 2.4s ease-in-out .5s infinite; }
      .tz-aviso-vence.is-gracia > svg, .tz-aviso-vence.is-gracia strong { color: #ff5c7a; }
      @keyframes tz-aviso-vence-in { from { opacity: 0; transform: translateY(8px) scale(0.97); } to { opacity: 1; transform: none; } }
      @keyframes tz-aviso-vence-pulso { 0%, 100% { box-shadow: 0 0 12px rgba(255,80,110,0.2); } 50% { box-shadow: 0 0 24px rgba(255,80,110,0.5); } }
      .tz-cupo-barra > span {
        display: block; height: 100%; border-radius: 999px;
        background: linear-gradient(90deg, #39ffb0, #2be8ff, #39ffb0); background-size: 200% 100%;
        box-shadow: 0 0 10px rgba(43,232,255,0.7);
        transition: width 1s cubic-bezier(.2,.9,.3,1);
        animation: tz-cupo-flujo 2.4s linear infinite;
      }
      @keyframes tz-cupo-flujo { from { background-position: 0% 0; } to { background-position: 200% 0; } }
      /* Chat con algo pendiente al entrar a Mensajes: el relleno late en
         verde 3 s (mismo pulso que los pedidos del cliente en Caja). */
      .tz-chatped-pulso {
        position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 2;
        background: rgba(57, 255, 176, 0.32);
        animation: tz-chatped-pulso 0.6s ease-in-out 5 both;
      }
      @keyframes tz-chatped-pulso {
        0%, 100% { opacity: 0; }
        50% { opacity: 1; }
      }
      .tz-chatent-row.is-activo, .tz-chatpas-row.is-activo { box-shadow: 0 0 14px rgba(57,255,176,0.25) !important; }
      .tz-chatent-row.is-activo::before, .tz-chatpas-row.is-activo::before {
        content: "";
        position: absolute;
        inset: -1px;
        border-radius: inherit;
        padding: 2px;
        background: linear-gradient(90deg, rgba(57,255,176,0.1), rgba(57,255,176,1), rgba(57,255,176,0.1));
        background-size: 300% 100%;
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask-composite: exclude;
        animation: tz-chatent-brillo 2.6s linear infinite;
        pointer-events: none;
        z-index: 1;
      }
      @keyframes tz-chatent-brillo {
        from { background-position: 0% 0; }
        to { background-position: 300% 0; }
      }
      .tz-chatent-despliegue { overflow: hidden; animation: tz-chatent-desplegar 0.5s cubic-bezier(.2,.8,.2,1) both; }
      @keyframes tz-chatent-desplegar {
        from { max-height: 0; opacity: 0; transform: translateY(-8px); }
        to { max-height: 90px; opacity: 1; transform: none; }
      }
      .tz-chatent-estado { color: var(--green); font-weight: 700; }
      .tz-entrega-chat-input .tz-scan-btn:disabled { opacity: 0.7; box-shadow: none; }
      .tz-paneles-tabs button:disabled { opacity: 0.45; cursor: not-allowed; }
      /* "Mi perfil" del pasajero. */
      .tz-perfil-pasajero { max-width: 380px; text-align: center; }
      .tz-perfil-pasajero-foto {
        position: relative; width: 104px; height: 104px; margin: 6px auto 14px; padding: 0;
        border-radius: 50%; border: 2px solid var(--cyan); background-color: #14101f;
        color: var(--cyan); font-size: 40px; font-weight: 800; cursor: pointer;
        display: flex; align-items: center; justify-content: center; box-shadow: 0 0 16px rgba(43,232,255,0.35);
        /* Mismo aurora multicolor de las fotos de conductores (recortes sin fondo). */
        background-image:
          radial-gradient(circle at 20% 25%, rgba(43,232,255,0.65) 0%, rgba(43,232,255,0.22) 32%, transparent 62%),
          radial-gradient(circle at 80% 30%, rgba(255,47,158,0.6) 0%, rgba(255,47,158,0.2) 34%, transparent 64%),
          radial-gradient(circle at 50% 85%, rgba(215,255,59,0.5) 0%, rgba(215,255,59,0.16) 34%, transparent 64%);
        background-size: 200% 200%;
        animation: tz-aurora-drift 5s ease-in-out infinite alternate;
      }
      .tz-perfil-pasajero-foto img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
      .tz-perfil-pasajero-foto.is-lectura { cursor: default; }
      .tz-perfil-lectura-nombre { margin: 10px 0 2px; text-align: center; font-weight: 800; font-size: 16px; color: var(--text); }
      .tz-perfil-lectura-nota { margin: 0 0 6px; text-align: center; font-size: 12px; color: var(--text-dim); }
      .tz-perfil-pasajero-camara {
        position: absolute; right: 2px; bottom: 2px; width: 30px; height: 30px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        background: var(--cyan); color: #04121a; border: 2px solid var(--bg-1, #0b0e14);
      }
      .tz-perfil-pasajero-form { text-align: left; }
      .tz-perfil-pasajero-fila { display: flex; gap: 8px; }
      .tz-perfil-pasajero-fila .tz-text-input { flex: 1; min-width: 0; margin: 0; }
      .tz-perfil-usuario-input { position: relative; flex: 1; min-width: 0; display: flex; align-items: center; }
      .tz-perfil-usuario-input svg { position: absolute; left: 11px; color: var(--cyan); pointer-events: none; }
      .tz-perfil-usuario-input .tz-text-input { padding-left: 32px; text-transform: none; }
      .tz-perfil-usuario-estado {
        margin: 6px 2px 0; font-size: 12px; display: flex; align-items: center; gap: 4px; color: var(--text-dim);
        animation: tz-perfil-estado-in 0.35s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-perfil-usuario-estado.is-libre, .tz-perfil-usuario-estado.is-sugerido { color: var(--green); }
      .tz-perfil-usuario-estado.is-tomado, .tz-perfil-usuario-estado.is-invalido, .tz-perfil-usuario-estado.is-sinrevisar { color: var(--danger, #ff5470); }
      @keyframes tz-perfil-estado-in {
        from { opacity: 0; transform: translateY(-6px) scale(0.96); filter: blur(2px); }
        to { opacity: 1; transform: none; filter: none; }
      }
      .tz-perfil-pasajero-fila .tz-scan-btn { flex: 0 0 46px; width: 46px; padding: 0; margin: 0; }
      /* Entrega en curso: botones que abren su chat en Mensajes. */
      .tz-entrega-chats-btns { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; margin-top: 16px; }
      .tz-entrega-chats-btns > button { display: inline-flex; }
      /* Chat de una entrega abierto en la bandeja: ocupa todo el alto del
         modal 9:16 (antes quedaba encogido en 220px). */
      .tz-chat-modal-shell .tz-payment-modal > .tz-entrega-chat {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
      }
      .tz-chat-modal-shell .tz-entrega-chat-scroll { flex: 1 1 auto; min-height: 0; max-height: none; }
      .tz-chatent-cliente { margin-left: 18px; width: calc(100% - 18px); border-top: 1px dashed var(--border-soft); padding-top: 8px; }
      .tz-chatcond-foto-vacia { display: inline-flex; align-items: center; justify-content: center; background: rgba(43, 232, 255,0.12); border: 1px solid rgba(43, 232, 255,0.35); color: var(--cyan); }
      .tz-chatfijo-texto { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .tz-chatfijo-nombre { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 5px; }
      /* Fila común de Mensajes (mensajes/FilaChat.jsx) — MISMO bloque en
         Taxi-PE y Caja. Chat en curso: borde verde en movimiento. */
      .tz-fila-chat { position: relative; border-radius: 14px; overflow: visible !important; }
      .tz-fila-chat.is-activo { box-shadow: 0 0 14px rgba(57,255,176,0.25) !important; }
      .tz-fila-chat.is-activo::before {
        content: "";
        position: absolute;
        inset: -1px;
        border-radius: inherit;
        padding: 2px;
        background: linear-gradient(90deg, rgba(57,255,176,0.1), rgba(57,255,176,1), rgba(57,255,176,0.1));
        background-size: 300% 100%;
        -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask-composite: exclude;
        animation: tz-fila-chat-brillo 2.6s linear infinite;
        pointer-events: none;
        z-index: 1;
      }
      @keyframes tz-fila-chat-brillo {
        from { background-position: 0% 0; }
        to { background-position: 300% 0; }
      }
      .tz-fila-chat.is-cerrado { opacity: 0.75; }
      .tz-fila-chat .tz-chatfijo-nombre { flex-wrap: wrap; row-gap: 2px; }
      .tz-fila-chat-nombre { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-fila-chat-estrellas { display: inline-flex; align-items: center; font-size: 11px; }
      .tz-chatfijo-pin { color: var(--cyan); }
      .tz-chatfijo-preview { font-size: 12px; color: var(--text-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-chatfijo-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
      .tz-chatfijo-hora { font-size: 11px; color: var(--text-dim); }
      .tz-chatfijo-badge {
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 999px;
        background: #ff2d55;
        color: #fff;
        font-size: 11px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 10px rgba(255,47,158,0.6);
      }
      .tz-chatfijo-avisos {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border-radius: 999px;
        border: 1px solid var(--border-soft);
        background: transparent;
        color: var(--text-dim);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      .tz-chatfijo-avisos.is-activo { border-color: rgba(57,255,176,0.5); color: var(--green); }
      .tz-chatfijo-avisos:not(.is-activo) { border-color: rgba(255,84,112,0.55); color: var(--danger); }
      .tz-chatfijo-avisos-fila { display: flex; justify-content: flex-end; }
      .tz-chatfijo-avisos-fila .tz-chatfijo-avisos {
        width: 25%;
        min-width: max-content;
        justify-content: flex-start;
        margin: 0;
      }
      .tz-chatfijo-abierto { display: flex; flex-direction: column; min-height: 0; }
      /* Sin línea debajo del nombre (todos los chats, las dos apps): el
         cuadro de mensajes sube a ocupar ese espacio. */
      .tz-chatfijo-cabecera {
        display: flex;
        align-items: center;
        gap: 10px;
        padding-bottom: 0;
        margin-bottom: 6px;
        padding-right: 36px;
      }
      .tz-chatfijo-cabecera strong { display: block; font-size: 15px; }
      .tz-chatfijo-cabecera small { display: block; font-size: 11px; color: var(--text-dim); }
      .tz-chatfijo-volver {
        width: 30px;
        height: 30px;
        border-radius: 8px;
        border: 1px solid var(--border-soft);
        background: transparent;
        color: var(--text);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
      }
      .tz-chatfijo-mensajes { display: flex; flex-direction: column; gap: 10px; max-height: 60vh; overflow-y: auto; padding: 2px; }
      .tz-chatfijo-burbuja {
        align-self: flex-start;
        max-width: 88%;
        padding: 10px 12px;
        border-radius: 4px 14px 14px 14px;
        background: rgba(43,232,255,0.08);
        border: 1px solid rgba(43,232,255,0.25);
        font-size: 13px;
        line-height: 1.45;
      }
      .tz-chatfijo-burbuja strong { display: block; margin-bottom: 3px; color: var(--cyan); }
      .tz-enlace { color: var(--cyan); text-decoration: underline; word-break: break-all; }
      .tz-anuncio-media-tocable { cursor: pointer; }
      /* Imagen o video del mensaje con su resolución original: sin estirar ni
         franjas negras (un video vertical se ve vertical). */
      .tz-chatfijo-media { display: block; width: auto; height: auto; max-width: 100%; max-height: 360px; border-radius: 10px; margin-bottom: 6px; }
      /* Video de un anuncio en el chat: se reproduce solo al verse, sin
         sonido, con el botón para activarlo (VideoEnChat.jsx). */
      .tz-chatfijo-video-caja { position: relative; max-width: 100%; margin-bottom: 6px; border-radius: 14px; overflow: hidden; line-height: 0; }
      .tz-chatfijo-video-caja video { cursor: zoom-in; }
      .tz-chatfijo-video-caja .tz-anuncio-progreso-track { height: 3px; }
      .tz-chatfijo-video-botones { position: absolute; right: 8px; bottom: 10px; z-index: 6; display: flex; gap: 6px; line-height: normal; }
      .tz-chatfijo-video-botones .tz-chatfijo-sonido { position: static; }
      .tz-chatfijo-video-caja.is-youtube .tz-chatfijo-video-botones { top: 8px; bottom: auto; }
      /* Visor aparte del video, con todos los controles (VideoEnChat.jsx). */
      /* Reproductor propio del visor de video (mensajes/ReproductorVideo.jsx):
         nada del diseño del navegador. */
      .tz-repro {
        position: relative; max-width: 100%; border-radius: 14px; overflow: visible; cursor: default; line-height: 0;
        box-shadow: 0 20px 60px rgba(0,0,0,0.6); animation: tz-adjunto-foto-in 0.45s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-repro video { display: block; max-width: 100%; max-height: 80vh; border-radius: 14px; background: #000; cursor: pointer; }
      .tz-repro.is-oculto, .tz-repro.is-oculto video { cursor: none; }
      .tz-repro.is-completa { display: flex; align-items: center; justify-content: center; width: 100vw; height: 100vh; max-width: none; border-radius: 0; background: #000; }
      .tz-repro.is-completa video { width: 100%; height: 100%; max-height: none; object-fit: contain; border-radius: 0; }
      .tz-repro-grande {
        position: absolute; left: 50%; top: 50%; width: 68px; height: 68px; margin: -34px 0 0 -34px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center; cursor: pointer; color: #04121a;
        border: none; background: var(--cyan); box-shadow: 0 0 28px var(--cyan);
        animation: tz-entrada-menu-in 0.45s cubic-bezier(.34,1.56,.64,1) both;
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-repro-grande:hover { transform: scale(1.1); }
      .tz-repro-grande svg { margin-left: 4px; }
      .tz-repro-controles {
        position: absolute; left: 0; right: 0; bottom: 0; padding: 26px 12px 10px; line-height: normal; color: #fff;
        border-radius: 0 0 14px 14px; background: linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0));
        transition: opacity 0.35s ease, transform 0.35s cubic-bezier(.22,.9,.3,1);
      }
      .tz-repro.is-completa .tz-repro-controles { border-radius: 0; padding: 40px 24px 18px; }
      .tz-repro.is-oculto .tz-repro-controles { opacity: 0; transform: translateY(10px); pointer-events: none; }
      .tz-repro-barra { position: relative; height: 18px; cursor: pointer; touch-action: none; }
      .tz-repro-barra::before {
        content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 4px; margin-top: -2px; border-radius: 999px; background: rgba(255,255,255,0.3);
      }
      .tz-repro-barra-relleno {
        position: absolute; left: 0; top: 50%; height: 4px; margin-top: -2px; border-radius: 999px;
        background: var(--cyan); box-shadow: 0 0 8px var(--cyan);
      }
      .tz-repro-barra-punto {
        position: absolute; top: 50%; width: 13px; height: 13px; margin: -6.5px 0 0 -6.5px; border-radius: 50%;
        background: var(--cyan); box-shadow: 0 0 10px var(--cyan); transition: transform 0.2s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-repro-barra:hover .tz-repro-barra-punto { transform: scale(1.3); }
      .tz-repro-fila { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
      .tz-repro-espacio { flex: 1; }
      .tz-repro-tiempo { font-size: 12.5px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; margin-left: 4px; }
      .tz-repro-tiempo b { color: var(--cyan); }
      .tz-repro-btn {
        flex: 0 0 36px; width: 36px; height: 36px; border-radius: 999px; padding: 0; cursor: pointer; color: #fff;
        display: flex; align-items: center; justify-content: center; border: none; background: rgba(255,255,255,0.14);
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1), background 0.2s, color 0.2s, box-shadow 0.2s;
      }
      .tz-repro-btn:hover { transform: scale(1.1); background: rgba(255,255,255,0.26); }
      .tz-repro-btn.is-activo { background: var(--cyan); color: #04121a; box-shadow: 0 0 14px var(--cyan); }
      .tz-repro-mas-caja { position: relative; display: flex; }
      .tz-repro-menu { right: 0; left: auto; bottom: calc(100% + 12px); transform-origin: 90% 100%; }
      .tz-video-visor-yt {
        width: min(94vw, 960px); aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; cursor: default; box-shadow: 0 20px 60px rgba(0,0,0,0.6);
        animation: tz-adjunto-foto-in 0.45s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-video-visor-yt iframe { width: 100%; height: 100%; border: 0; }
      /* Chat fijo: la imagen/video de un mensaje va sola (sin el cuadro) y el
         texto en su burbuja debajo. */
      .tz-chatfijo-item { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; max-width: 88%; }
      .tz-chatfijo-item > .tz-chatfijo-burbuja { max-width: 100%; }
      .tz-chatfijo-item > .tz-chatfijo-video-caja, .tz-chatfijo-media-suelta { margin: 0; border-radius: 14px; }
      .tz-chatfijo-item > .tz-chatfijo-video-caja.is-youtube { width: 100%; }
      .tz-chatfijo-video-caja .tz-chatfijo-media, .tz-chatfijo-video-caja .tz-chatfijo-video { margin-bottom: 0; }
      .tz-chatfijo-sonido {
        position: absolute; right: 8px; bottom: 8px; z-index: 2; width: 32px; height: 32px; border-radius: 999px;
        display: flex; align-items: center; justify-content: center; cursor: pointer;
        border: 1px solid rgba(255,255,255,0.35); background: rgba(0,0,0,0.6); color: #fff;
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1), background 0.2s;
      }
      .tz-chatfijo-sonido:hover { transform: scale(1.1); }
      .tz-chatfijo-sonido.is-activo { background: var(--pink, #ff2f9e); border-color: transparent; }
      .tz-chatfijo-video { position: relative; width: 100%; aspect-ratio: 16 / 9; margin-bottom: 6px; border-radius: 10px; overflow: hidden; }
      .tz-chatfijo-video iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
      .tz-chatfijo-burbuja p { margin: 0; white-space: pre-wrap; }
      .tz-chatfijo-boton { align-self: flex-start; order: 1; margin-top: 2px; text-decoration: none; animation: tz-entrada-menu-in 0.5s cubic-bezier(.34,1.56,.64,1) backwards; }
      .tz-chatfijo-burbuja span { display: block; margin-top: 5px; font-size: 10.5px; color: var(--text-dim); text-align: right; }

      /* Avisos emergentes del dispositivo e "Instalar la app"
         (mensajes/AvisosDispositivo.jsx). */
      /* "Configuraciones y permisos" (ConfiguracionesModal.jsx): secciones
         que entran con resorte, una tras otra. */
      .tz-config-modal { max-width: 420px; }
      .tz-config-fila-btn {
        width: 100%; margin-top: 12px; padding: 11px 14px; border-radius: 12px; cursor: pointer;
        display: flex; align-items: center; justify-content: center; gap: 8px;
        font: inherit; font-size: 13px; font-weight: 800; color: #2be8ff;
        border: 1px solid rgba(43,232,255,0.4); background: rgba(43,232,255,0.08);
        box-shadow: 0 0 14px rgba(43,232,255,0.12);
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), box-shadow 0.3s ease;
      }
      .tz-config-fila-btn:hover { transform: translateY(-1px) scale(1.01); box-shadow: 0 0 22px rgba(43,232,255,0.3); }
      .tz-config-fila-btn:active { transform: scale(0.97); }
      .tz-config-seccion {
        margin-top: 14px; padding: 12px 14px; border-radius: 14px;
        border: 1px solid rgba(43,232,255,0.22); background: rgba(43,232,255,0.05);
        animation: tz-config-entra 0.55s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-config-seccion:nth-of-type(2) { animation-delay: 0.08s; }
      .tz-config-seccion:nth-of-type(3) { animation-delay: 0.16s; }
      .tz-config-seccion h3 { margin: 0 0 4px; display: flex; align-items: center; gap: 6px; font-size: 14px; color: var(--text); }
      .tz-config-nota { margin: 0 0 8px; font-size: 12px; color: var(--text-dim); }
      /* Zonas de trabajo del conductor (SeccionZonasTrabajo.jsx). */
      .tz-zonas-lista { list-style: none; margin: 0 0 10px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
      .tz-zona {
        display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 12px;
        border: 1px solid rgba(255,255,255,0.1); background: rgba(10,7,22,0.45);
        animation: tz-zona-entra 0.5s cubic-bezier(.34,1.56,.64,1) both;
        animation-delay: calc(var(--i, 0) * 0.05s);
        transition: border-color 0.3s ease, box-shadow 0.3s ease;
      }
      .tz-zona.is-visible { border-color: rgba(57,255,176,0.45); box-shadow: 0 0 14px rgba(57,255,176,0.16); }
      @keyframes tz-zona-entra { from { opacity: 0; transform: translateY(6px) scale(0.96); } to { opacity: 1; transform: none; } }
      .tz-zona-nombre { flex: 1; min-width: 0; display: flex; flex-direction: column; font-weight: 700; font-size: 13px; color: var(--text); }
      .tz-zona-nombre small { font-weight: 600; font-size: 11px; color: var(--text-dim); }
      .tz-zona.is-visible .tz-zona-nombre small { color: #39ffb0; }
      .tz-zona-estrella, .tz-zona-quitar {
        flex: 0 0 auto; width: 30px; height: 30px; display: grid; place-items: center; border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.14); background: transparent; color: var(--text-dim); cursor: pointer;
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), color 0.2s ease, border-color 0.2s ease, box-shadow 0.3s ease;
      }
      .tz-zona-estrella:active, .tz-zona-quitar:active { transform: scale(0.88); }
      .tz-zona-estrella.is-activa { color: #ffd23d; border-color: rgba(255,210,61,0.6); box-shadow: 0 0 12px rgba(255,210,61,0.3); }
      .tz-zona-estrella.is-activa svg { fill: currentColor; }
      .tz-zona-quitar:hover { color: var(--pink); border-color: rgba(255,62,165,0.5); }
      .tz-zonas-tope { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 8px; }
      .tz-zonas-tope .tz-config-nota { margin: 0; }
      .tz-zonas-mejorar {
        flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px;
        padding: 8px 14px; border: none; border-radius: 999px; cursor: pointer;
        background: linear-gradient(110deg, #ffd84a, #ff7ac6); color: #2a0718;
        font-family: 'Rajdhani', sans-serif; font-weight: 800; font-size: 13.5px;
        box-shadow: 0 0 18px rgba(255,216,74,0.5);
        animation: tz-zonas-mejorar-entra 0.55s cubic-bezier(.34,1.56,.64,1) both, tz-zonas-mejorar-brilla 2.4s ease-in-out 0.6s infinite;
        transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), filter 0.2s ease;
      }
      .tz-zonas-mejorar:hover { filter: brightness(1.08); transform: translateY(-1px) scale(1.04); }
      .tz-zonas-mejorar:active { transform: scale(0.94); }
      @keyframes tz-zonas-mejorar-entra {
        0% { opacity: 0; transform: scale(0.6); }
        100% { opacity: 1; transform: scale(1); }
      }
      @keyframes tz-zonas-mejorar-brilla {
        0%, 100% { box-shadow: 0 0 14px rgba(255,216,74,0.45); }
        50% { box-shadow: 0 0 26px rgba(255,122,198,0.75); }
      }
      .tz-zonas-switch { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; font-size: 13px; font-weight: 700; color: var(--text); }
      .tz-zonas-switch span { display: flex; flex-direction: column; }
      .tz-zonas-switch small { font-weight: 600; font-size: 11px; color: var(--text-dim); }
      .tz-zonas-switch.is-bloqueado .tz-toggle { opacity: 0.45; }
      .tz-zonas-ok { margin: 8px 0 0; color: #39ffb0; font-weight: 700; font-size: 13px; }
      .tz-zonas-guardar { margin-top: 10px; animation: tz-zona-entra 0.45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-config-modal .tz-chatfijo-avisos-fila { justify-content: flex-start; }
      .tz-avisos-dispositivo.is-config { align-items: flex-start; margin-top: 4px; }
      .tz-avisos-dispositivo.is-config p { text-align: left; }
      .tz-avisos-dispositivo p.tz-avisos-dispositivo-ok {
        display: flex; align-items: center; gap: 6px; color: #39ffb0; font-weight: 700;
        filter: drop-shadow(0 0 6px rgba(57,255,176,0.35));
      }
      @keyframes tz-config-entra {
        from { opacity: 0; transform: translateY(10px) scale(0.96); }
        to { opacity: 1; transform: none; }
      }
      .tz-avisos-dispositivo { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; margin-top: 8px; }
      .tz-avisos-dispositivo p { margin: 0; font-size: 12px; color: var(--text-dim); text-align: right; }
      .tz-avisos-dispositivo-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid rgba(43,232,255,0.5);
        background: rgba(43,232,255,0.08);
        color: var(--cyan);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .tz-avisos-dispositivo-btn.is-instalar { border-color: rgba(215,255,59,0.5); background: rgba(215,255,59,0.08); color: var(--yellow); }
      .tz-guia-instalar ol { margin: 8px 0 16px; padding-left: 20px; font-size: 14px; line-height: 1.6; }
      .tz-guia-instalar li { margin: 6px 0; }

      /* Términos y Condiciones (TerminosTexto / TerminosAceptarModal /
         /terminos). */
      .tz-terminos-modal { max-width: 560px; }
      .tz-terminos-scroll {
        max-height: 46vh;
        overflow-y: auto;
        padding: 4px 12px 4px 4px;
        border: 1px solid var(--border-soft);
        border-radius: 12px;
        background: rgba(0,0,0,0.18);
      }
      .tz-terminos-pagina { max-width: 760px; }
      .tz-terminos-texto { font-size: 13px; line-height: 1.55; color: var(--text); }
      .tz-terminos-texto h2 { font-size: 17px; margin: 10px 0 6px; }
      .tz-terminos-texto h3 { font-size: 14px; margin: 16px 0 6px; color: var(--cyan); }
      .tz-terminos-texto p { margin: 6px 0; }
      .tz-terminos-texto ol, .tz-terminos-texto ul { margin: 6px 0; padding-left: 20px; }
      .tz-terminos-texto li { margin: 4px 0; }
      .tz-terminos-link { color: var(--cyan); text-decoration: underline; }

      /* Modal de Soporte (SoporteModal.jsx): tres opciones grandes —
         conversar, bloqueo de emergencia (rojo) y recuperar cuenta. */
      .tz-soporte-opciones { display: flex; flex-direction: column; gap: 10px; margin-top: 6px; }
      .tz-soporte-opcion {
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 12px 14px;
        border-radius: 12px;
        border: 1px solid var(--border-soft);
        background: rgba(255,255,255,0.03);
        color: var(--text);
        text-align: left;
        cursor: pointer;
        font: inherit;
      }
      .tz-soporte-opcion:hover { border-color: var(--cyan); }
      .tz-soporte-opcion strong { display: block; font-size: 14px; }
      .tz-soporte-opcion small { display: block; color: var(--text-dim); font-size: 12px; margin-top: 2px; }
      .tz-soporte-opcion > svg { flex-shrink: 0; }
      .tz-soporte-opcion-peligro { border-color: rgba(255,84,112,0.55); }
      .tz-soporte-opcion-peligro > svg { color: var(--danger); }
      .tz-soporte-opcion-peligro:hover { border-color: var(--danger); box-shadow: 0 0 14px rgba(255,84,112,0.35); }
      .tz-soporte-aviso {
        border: 1px solid var(--danger);
        background: rgba(255,84,112,0.08);
        border-radius: 12px;
        padding: 12px 14px;
        font-size: 13px;
        line-height: 1.5;
        margin-bottom: 14px;
      }
      .tz-soporte-aviso strong { color: var(--danger); }
      .tz-soporte-foto {
        width: 100%;
        max-height: 180px;
        object-fit: contain;
        border-radius: 10px;
        margin-top: 8px;
        background: rgba(0,0,0,0.25);
      }
      .tz-soporte-razones { display: flex; flex-wrap: wrap; gap: 6px; }
      .tz-soporte-razones .tz-gasto-tipo-btn { flex: 1 1 45%; min-width: 0; white-space: normal; line-height: 1.3; }
      .tz-soporte-boton-peligro {
        background: var(--danger) !important;
        border-color: var(--danger) !important;
        color: #05030c !important;
      }

      /* Serpentinas (Confetti.jsx) — overlay a pantalla completa,
         fixed, por encima de todo (incluso del modal del QR, que ya usa
         z-index:90). Cada tira cae con 'fall' y gira con
         'var(--tz-confetti-rotate)'/'var(--tz-confetti-drift)' puestos
         inline por pieza — 'forwards' la deja invisible al terminar sin
         que haga falta desmontar el componente en el momento exacto. */
      .tz-confetti-wrap {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 4000;
        overflow: hidden;
      }
      .tz-confetti-piece {
        position: absolute;
        top: -12px;
        width: 9px;
        height: 14px;
        border-radius: 2px;
        opacity: 0;
        animation-name: tz-confetti-fall;
        animation-timing-function: ease-in;
        animation-fill-mode: forwards;
      }
      @keyframes tz-confetti-fall {
        0% { opacity: 1; transform: translate(0, 0) rotate(0deg); }
        100% {
          opacity: 0.9;
          transform: translate(var(--tz-confetti-drift, 0px), 100vh) rotate(var(--tz-confetti-rotate, 180deg));
        }
      }

      /* ---- Mapa de entrega (MapaEntrega) — reusa .tz-mapa-viaje ---- */
      .tz-entrega-mapa-wrap { margin-top: 10px; }
      /* Mapa del viaje (MapaViaje): misma barra que el delivery de Caja. */
      .tz-viaje-mapa-wrap { margin-top: 0; width: 100%; }
      .tz-viaje-mapa-wrap .tz-entrega-mapa-bar > :first-child { justify-self: end; }
      .tz-viaje-mapa-wrap .tz-viaje-vivo { margin: 0; }
      .tz-viaje-mapa { animation: tz-viaje-mapa-in .42s cubic-bezier(.34,1.56,.64,1) both; transform-origin: top center; }
      @keyframes tz-viaje-mapa-in { from { opacity: 0; transform: scaleY(.85); filter: drop-shadow(0 0 14px rgba(43,232,255,.55)); } to { opacity: 1; transform: none; filter: none; } }
      .tz-viaje-mapa-espera { display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--text-dim); font-size: 12.5px;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); }
      .tz-mapa-no-disponible { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; box-sizing: border-box; min-height: 90px;
        border-radius: 10px; text-align: center; font-size: 12.5px; color: var(--orange, #ff9d3d);
        background: rgba(255,157,61,0.07); border: 1px dashed rgba(255,157,61,0.4); animation: tz-viaje-tarjeta-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-mapa-no-disponible svg { flex-shrink: 0; }
      /* Tarjeta del conductor bajo el mapa (como la del repartidor). */
      .tz-viaje-tarjeta { display: flex; align-items: center; gap: 10px; width: 100%; box-sizing: border-box; margin-top: 8px; padding: 8px 12px;
        border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(43,232,255,0.22);
        animation: tz-viaje-tarjeta-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-viaje-tarjeta-in { from { opacity: 0; transform: translateY(6px) scale(.97); box-shadow: 0 0 16px rgba(43,232,255,.5); } to { opacity: 1; transform: none; box-shadow: none; } }
      .tz-viaje-tarjeta-icono { font-size: 20px; line-height: 1; flex-shrink: 0; }
      .tz-viaje-tarjeta-info { display: flex; flex-direction: column; min-width: 0; flex: 1; text-align: left; }
      .tz-viaje-tarjeta-info small { font-size: 11px; color: var(--text-dim); }
      .tz-viaje-tarjeta-info strong { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tz-viaje-tarjeta-dist { flex-shrink: 0; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 800; color: var(--cyan);
        border: 1px solid rgba(43,232,255,0.45); background: rgba(43,232,255,0.08); font-variant-numeric: tabular-nums; }
      /* «Ocultar mapa» justo al centro; el estado a su derecha. */
      .tz-entrega-mapa-bar {
        display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px; margin-bottom: 6px; width: 100%;
      }
      .tz-entrega-mapa-bar > :last-child { justify-self: start; }
      .tz-fresh {
        display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 22px; box-sizing: border-box;
        padding: 0 10px; border-radius: 999px; line-height: 1; white-space: nowrap;
        font-size: 11px; font-weight: 700;
      }

      /* Entrega en curso del repartidor: mismo diseño que los modales de
         delivery de la Caja (tarjeta del mapa + tarjeta de la persona). */
      .tz-dlv-estado-fila { display: flex; justify-content: center; margin-top: 2px; }
      .tz-modal h2.tz-dlv-titulo { display: flex; align-items: center; justify-content: center; gap: 8px; text-align: center; padding: 0 36px; }
      .tz-dlv-rep-foto.is-redonda { border-radius: 50%; }
      /* Logo del negocio: solo el logo, sin el cuadro de fondo. */
      /* Con foto: solo la foto (sin marco, fondo ni brillo), con sus esquinas redondas. */
      .tz-dlv-rep-foto:has(> img) { background: none !important; border: 0 !important; box-shadow: none !important; }
      .tz-dlv-rep-foto.is-logo { background: none !important; border: 0 !important; box-shadow: none !important; border-radius: 0; overflow: visible; }
      .tz-dlv-rep-foto.is-logo img { object-fit: contain; filter: drop-shadow(0 0 6px rgba(43,232,255,.35)); }
      /* Contador propio de asientos (ContadorAsientos.jsx): mismo alto que los campos. */
      .tz-contador-asientos { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; box-sizing: border-box;
        min-height: 46px; padding: 6px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid var(--border-soft); }
      .tz-contador-asientos button { width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; border: 1px solid rgba(43,232,255,0.4); cursor: pointer;
        display: flex; align-items: center; justify-content: center; color: #2be8ff; background: rgba(43,232,255,0.08);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), opacity .3s ease, box-shadow .3s ease; }
      .tz-contador-asientos button:not(:disabled):hover { box-shadow: 0 0 12px rgba(43,232,255,0.45); }
      .tz-contador-asientos button:active { transform: scale(.85); }
      .tz-contador-asientos button:disabled { opacity: .3; cursor: not-allowed; }
      .tz-contador-asientos-n { display: flex; align-items: baseline; gap: 6px; font-family: 'Orbitron', sans-serif; font-weight: 800; font-size: 17px; color: #fff;
        animation: tz-contador-pop .4s cubic-bezier(.34,1.56,.64,1); }
      .tz-contador-asientos-n small { font-family: inherit; font-size: 10px; font-weight: 700; color: var(--text-dim); letter-spacing: .04em; text-transform: uppercase; }
      @keyframes tz-contador-pop { from { transform: scale(.6); opacity: .3; } to { transform: none; opacity: 1; } }
      .tz-cat-asientos { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; margin-bottom: 10px; padding: 10px; border-radius: 12px;
        background: rgba(43,232,255,0.05); border: 1px solid rgba(43,232,255,0.2); }
      .tz-cat-asientos > span { flex: 1 1 140px; display: flex; flex-direction: column; font-size: 13px; font-weight: 700; color: var(--text); }
      .tz-cat-asientos > span small { font-size: 11px; font-weight: 500; color: var(--text-dim); }
      .tz-cat-asientos .tz-contador-asientos { width: auto; flex: 0 0 190px; }
      .tz-cat-asientos-btn { padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; cursor: pointer; color: var(--text-dim);
        background: transparent; border: 1px solid var(--border-soft); }
      .tz-cat-asientos-btn.is-on { color: #2be8ff; border-color: rgba(43,232,255,0.5); background: rgba(43,232,255,0.08); }
      /* Aviso «Ya tienes una cuenta» del registro (AvisoCuentaExistente.jsx). */
      .tz-aviso-cuenta-fondo { z-index: 4000; }
      .tz-aviso-cuenta { position: relative; width: min(360px, calc(100vw - 32px)); padding: 26px 22px 22px; border-radius: 20px; text-align: center;
        background: linear-gradient(160deg, rgba(43,232,255,0.1), rgba(10,8,24,0.97) 60%); border: 1px solid rgba(43,232,255,0.45);
        box-shadow: 0 18px 50px rgba(0,0,0,0.6), 0 0 30px rgba(43,232,255,0.25);
        animation: tz-aviso-cuenta-in .55s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-aviso-cuenta.is-bloqueado { background: linear-gradient(160deg, rgba(255,90,110,0.12), rgba(10,8,24,0.97) 60%);
        border-color: rgba(255,90,110,0.5); box-shadow: 0 18px 50px rgba(0,0,0,0.6), 0 0 30px rgba(255,90,110,0.25); }
      @keyframes tz-aviso-cuenta-in { from { opacity: 0; transform: translateY(18px) scale(.9); } to { opacity: 1; transform: none; } }
      .tz-aviso-cuenta-icono { display: inline-flex; align-items: center; justify-content: center; width: 58px; height: 58px; border-radius: 50%;
        color: #2be8ff; background: rgba(43,232,255,0.12); box-shadow: 0 0 22px rgba(43,232,255,0.4); animation: tz-aviso-cuenta-luz 2.4s ease-in-out infinite; }
      .tz-aviso-cuenta.is-bloqueado .tz-aviso-cuenta-icono { color: #ff6b81; background: rgba(255,90,110,0.12); box-shadow: 0 0 22px rgba(255,90,110,0.4); }
      @keyframes tz-aviso-cuenta-luz { 50% { transform: scale(1.06); filter: brightness(1.25); } }
      .tz-aviso-cuenta h3 { margin: 12px 0 6px; font-size: 18px; color: #fff; }
      .tz-aviso-cuenta p { margin: 0; font-size: 13.5px; line-height: 1.45; color: var(--text-dim, #b9c6d8); }
      .tz-aviso-cuenta p b { color: #fff; }
      .tz-aviso-cuenta-btn { width: 100%; margin-top: 16px; display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
      .tz-dlv-rep-rol { font-size: 10.5px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: var(--cyan, #2be8ff); }
      .tz-dlv-details-card .tz-entrega-mapa-wrap { margin-top: 0; }
      .tz-dlv-details-card { margin-top: 10px; padding: 10px 12px; border-radius: 12px;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); }
      .tz-dlv-conductor-card { display: flex; align-items: center; gap: 10px; margin-top: 10px; padding: 8px 10px; border-radius: 12px;
        border: 1px solid rgba(43,232,255,0.28); background: linear-gradient(135deg, rgba(43,232,255,0.07), rgba(255,255,255,0.02));
        animation: tz-contrato-llega 0.5s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
      .tz-dlv-rep-foto { width: 40px; height: 40px; flex-shrink: 0; border-radius: 10px; overflow: hidden; display: flex; align-items: center;
        justify-content: center; color: #2be8ff; background: rgba(255,255,255,0.05); border: 1px solid rgba(43,232,255,0.45);
        box-shadow: 0 0 8px rgba(43,232,255,0.25); }
      .tz-dlv-rep-foto img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .tz-dlv-rep-info { flex: 1; display: flex; flex-direction: column; align-items: flex-start; min-width: 0; line-height: 1.3; text-align: left; }
      .tz-dlv-rep-info strong { font-size: 13.5px; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
      .tz-dlv-rep-placa { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--text-dim); }
      .tz-dlv-rep-placa > svg { flex-shrink: 0; }
      /* Dirección de Google: aparece con un leve destello. */
      .tz-dlv-dir-google { min-width: 0; color: #e8f6ff; line-height: 1.3; animation: tz-dlv-dir-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-dlv-dir-google small { color: var(--text-dim); font-size: 11px; white-space: nowrap; }
      @keyframes tz-dlv-dir-in { from { opacity: 0; transform: translateY(3px); filter: blur(2px) drop-shadow(0 0 6px #2be8ff); } to { opacity: 1; transform: none; filter: none; } }
      .tz-dlv-cronometro { flex-shrink: 0; padding: 3px 9px; border-radius: 999px; font-size: 12.5px; font-weight: 800;
        font-variant-numeric: tabular-nums; color: var(--green); border: 1px solid rgba(57,255,176,0.5); background: rgba(57,255,176,0.08); }
      .tz-fresh::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
      .tz-fresh-live  { color: var(--green, #39ffb0); background: rgba(57,255,176,0.12); }
      .tz-fresh-stale { color: var(--orange, #ff9d3d); background: rgba(255,157,61,0.12); }
      .tz-fresh-none  { color: #8a8a98; background: rgba(255,255,255,0.06); }
      .tz-entrega-mapa-toggle {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        margin: 0 auto 6px;
        padding: 4px 12px;
        border-radius: 999px;
        background: rgba(0,224,255,0.12);
        border: 1px solid rgba(0,224,255,0.4);
        color: var(--cyan);
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .tz-entrega-mapa-wrap { display: flex; flex-direction: column; align-items: center; }
      .tz-entrega-mapa-wrap > div { width: 100%; }
      /* Grupo del pin del repartidor: vehículo chico (26px, igual que
         MapaViaje) + etiqueta LIBRE / EN CARRERA, sin contador de asientos. */
      .tz-entrega-marker-group {
        position: relative;
        width: 26px;
        height: 26px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .tz-entrega-marker-estado {
        position: absolute;
        top: -16px;
        left: 50%;
        transform: translateX(-50%);
        white-space: nowrap;
        padding: 1px 6px;
        border-radius: 999px;
        font-size: 9px;
        font-weight: 800;
        letter-spacing: 0.03em;
        color: #05030c;
        box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      }

      /* ---- Cabecera del pasajero, el conductor y el recolector: IGUAL a
         la del cliente de Caja Tonazo (alto, logo, texto, botones). Los
         admins no la usan. Caja arma su cabecera por flujo; acá las zonas
         siguen fijas (absolute) pero con sus mismas medidas: el logo
         arriba con el mismo relleno, el alto de la fila = logo + texto
         de Caja, los botones pegados a los bordes con 6 px entre ellos. */
      .tz-header.tz-header-cliente { padding: 40px 14px 22px; }
      .tz-header-cliente .tz-header-row { min-height: 126px; }
      .tz-header-cliente .tz-header-center { top: 0; transform: translateX(-50%); }
      .tz-header-cliente .tz-header-side { gap: 6px; }
      .tz-header-cliente .tz-header-side-left { left: 0; }
      .tz-header-cliente .tz-header-side-right { right: 0; }
      .tz-header-cliente .tz-subtitle-usuario { --tz-sub-ajuste: 5px; }
      @media (min-width: 768px) {
        .tz-header.tz-header-cliente { padding: 24px 20px; }
        .tz-header-cliente .tz-header-row { min-height: 141px; }
        .tz-header-cliente .tz-subtitle-usuario { --tz-sub-ajuste: 2px; }
      }
      @media (min-width: 1024px) {
        .tz-header.tz-header-cliente { padding: 26px 16px; }
        .tz-header-cliente .tz-header-row { min-height: 157px; }
        .tz-header-cliente .tz-subtitle-usuario { --tz-sub-ajuste: 3px; }
      }
      /* La franja con brillo bajo la línea, como la barra de filtros de
         Caja: el mismo degradado, sin brillo extra arriba, y se desvanece
         en sus últimos 34 px. */
      .tz-banda-filtros::before {
        box-shadow: none;
        -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 34px), transparent);
        mask-image: linear-gradient(to bottom, #000 calc(100% - 34px), transparent);
      }
      .tz-localidad-filtro-wrap { max-width: none; }
      @media (min-width: 768px) {
        .tz-localidad-filtro-wrap { max-width: 260px; }
      }

      /* Input de ubicación de los filtros (Departamento › Provincia ›
         Distrito): IGUAL en Taxi-PE y Caja — alto 44, esquinas 12, borde
         cian con brillo suave; 260 px desde tableta, ancho completo en
         celular. */
      .tz-localidad-filtro-wrap .tz-ubi-trigger.tz-dropdown-trigger {
        min-height: 44px;
        height: 44px;
        padding: 0 14px;
        border-radius: 12px;
        background: #140d28;
        border: 1px solid rgba(43,232,255,0.45);
        box-shadow: 0 0 14px rgba(43,232,255,0.18);
        font-size: 15px;
        transition: border-color 0.25s ease, box-shadow 0.3s ease, transform 0.35s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-localidad-filtro-wrap .tz-ubi-trigger.tz-dropdown-trigger:hover {
        border-color: var(--cyan);
        box-shadow: 0 0 20px rgba(43,232,255,0.4);
      }
      .tz-localidad-filtro-wrap .tz-ubi-trigger.tz-dropdown-trigger:active { transform: scale(0.98); }

      /* Barra de la Home como la de Caja Tonazo (tz-filtrobar-grid):
         celular → el filtro arriba, RADAR y gemas abajo cada uno en su
         mitad (sin sesión, RADAR solo y centrado); desde 768 px → RADAR a
         la izquierda, «Localidad» perfectamente centrado y las gemas a la
         derecha, cada costado centrado en su columna. */
      /* Franja a todo el ancho, fuera de .tz-main, con el mismo relleno que
         .tz-admin-filterbar de Caja (14 px arriba, 16 px a los costados):
         así la grilla mide lo mismo que allá y cada botón cae en el mismo
         pixel. */
      .tz-barra-radar-franja { position: relative; width: 100%; box-sizing: border-box; padding: 14px 16px 12px; }
      .tz-radar-bar:empty { display: none; }
      /* Con destino elegido: la píldora pegada a la barra (sin el aire de
         sobra entre las gemas y el destino). */
      .tz-barra-radar-franja + .tz-main:has(> .tz-radar-bar:not(:empty)) { padding-top: 0; }
      .tz-barra-radar-grid {
        display: grid; width: 100%; align-items: center;
        grid-template-columns: 1fr; grid-template-areas: "centro" "der";
        row-gap: 12px;
      }
      .tz-barra-radar-grid:not(.con-gemas) { grid-template-areas: "centro"; }
      .tz-barra-radar-grid:not(.con-gemas) .tz-barra-radar-der { display: none; }
      .tz-barra-radar-lado { display: flex; align-items: center; justify-content: center; min-width: 0; }
      /* Celular: las gemas solas y centradas debajo. */
      .tz-barra-radar-der { grid-area: der; justify-content: center; }
      /* Desplegable + radar en la misma fila; «Localidad» centrado sobre
         el desplegable (no sobre la fila). */
      .tz-barra-radar-centro { grid-area: centro; justify-self: center; width: 100%; max-width: 360px;
        display: flex; flex-direction: row; align-items: flex-end; gap: 8px; }
      .tz-barra-radar-localidad { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: stretch; gap: 5px; }

      /* Radar redondo: la pantalla gira sin parar y, cada tanto, se
         prenden puntos rojos en distintos lugares (duraciones distintas
         para que no se note la repetición). */
      .tz-radar-circulo {
        --tz-radar-lado: 44px;
        flex: 0 0 auto; width: var(--tz-radar-lado); height: var(--tz-radar-lado); padding: 0; border: none; background: none;
        border-radius: 50%; cursor: pointer; -webkit-tap-highlight-color: transparent;
        transition: transform .35s cubic-bezier(.34,1.56,.64,1), filter .3s ease;
        animation: tz-radar-circulo-in .6s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-radar-circulo:hover { transform: scale(1.12); filter: brightness(1.15); }
      .tz-radar-circulo:active { transform: scale(.92); }
      @keyframes tz-radar-circulo-in { from { opacity: 0; transform: scale(.3) rotate(-90deg); } to { opacity: 1; transform: none; } }
      .tz-radar-circulo-pantalla {
        position: relative; display: block; width: 100%; height: 100%; border-radius: 50%; overflow: hidden; box-sizing: border-box;
        border: 1.5px solid rgba(43,232,255,0.9);
        background:
          radial-gradient(circle, transparent 0 31%, rgba(43,232,255,0.35) 32% 34%, transparent 35% 64%, rgba(43,232,255,0.35) 65% 67%, transparent 68%),
          linear-gradient(rgba(43,232,255,0.28), rgba(43,232,255,0.28)) center / 1px 100% no-repeat,
          linear-gradient(rgba(43,232,255,0.28), rgba(43,232,255,0.28)) center / 100% 1px no-repeat,
          radial-gradient(circle, #0c1a2c, #05030c);
        box-shadow: 0 0 14px rgba(43,232,255,0.55), inset 0 0 10px rgba(43,232,255,0.25);
      }
      .tz-radar-circulo-barrido {
        position: absolute; inset: 0; border-radius: 50%;
        background: conic-gradient(from 0deg, rgba(43,246,255,0.85), rgba(43,246,255,0.25) 16%, transparent 28%);
        animation: tz-radar-mini-gira 2.2s linear infinite;
      }
      .tz-radar-circulo-blip {
        position: absolute; width: 5px; height: 5px; margin: -2.5px 0 0 -2.5px; border-radius: 50%;
        background: #ff3b4e; box-shadow: 0 0 6px #ff3b4e, 0 0 12px rgba(255,59,78,0.7);
        opacity: 0; transform: scale(.2);
        animation: tz-radar-circulo-blip 3.4s ease-out infinite;
      }
      .tz-radar-circulo-blip.is-1 { top: 28%; left: 66%; animation-duration: 3.4s; animation-delay: .3s; }
      .tz-radar-circulo-blip.is-2 { top: 70%; left: 34%; animation-duration: 4.6s; animation-delay: 1.5s; }
      .tz-radar-circulo-blip.is-3 { top: 40%; left: 24%; animation-duration: 5.3s; animation-delay: 2.7s; }
      .tz-radar-circulo-blip.is-4 { top: 74%; left: 70%; animation-duration: 3.9s; animation-delay: 3.6s; }
      .tz-radar-circulo-blip.is-5 { top: 20%; left: 42%; animation-duration: 6.1s; animation-delay: 4.4s; }
      @keyframes tz-radar-circulo-blip {
        0%, 62% { opacity: 0; transform: scale(.2); }
        66% { opacity: 1; transform: scale(1.5); }
        72% { opacity: 1; transform: scale(1); }
        92%, 100% { opacity: 0; transform: scale(.6); }
      }
      .tz-barra-radar-etiqueta {
        text-align: center; font-family: 'Orbitron', sans-serif; font-size: 9.5px; font-weight: 700;
        letter-spacing: 0.12em; text-transform: uppercase; color: var(--cyan);
        text-shadow: 0 0 10px rgba(43,232,255,0.5); margin-right: -0.12em;
      }
      .tz-barra-radar-grid .tz-localidad-filtro-wrap { max-width: none; width: 100%; }
      .tz-barra-radar-grid .tz-fila-saldo { height: auto; top: 0; }
      @media (min-width: 768px) {
        .tz-barra-radar-grid, .tz-barra-radar-grid:not(.con-gemas) {
          /* La columna del medio mide lo que la pareja Localidad + Sucursal
             de Caja (409 px): los costados quedan del mismo ancho que allá. */
          grid-template-columns: 1fr 409px 1fr; grid-template-areas: ". centro der"; column-gap: 12px;
        }
        .tz-barra-radar-grid:not(.con-gemas) .tz-barra-radar-der { display: flex; }
        .tz-barra-radar-der { justify-content: center; }
        /* Las gemas, en el mismo lugar de antes (como el saldo de Caja). */
        .tz-barra-radar-grid.con-gemas .tz-barra-radar-der .tz-fila-saldo { position: relative; left: 28px; }
        .tz-barra-radar-centro { width: 260px; }
        .tz-radar-circulo { --tz-radar-lado: 46px; }
        /* Mismo alto que los desplegables de Caja en escritorio. */
        .tz-barra-radar-grid .tz-localidad-filtro-wrap .tz-ubi-trigger.tz-dropdown-trigger { height: 46px; min-height: 46px; }
      }
      /* ---- Viaje con precio fijo (SolicitudViaje.jsx) ----
         Tarjeta de la solicitud (los dos lados) y el borrador del pasajero:
         entra con resorte y brillo del color del nivel del conductor. */
      .tz-solicitud-card {
        --tz-sol-color: #2be8ff;
        align-self: stretch; display: flex; flex-direction: column; gap: 10px;
        width: 100%; max-width: 420px; margin: 4px auto; padding: 12px; box-sizing: border-box;
        border-radius: 16px; background: linear-gradient(160deg, rgba(20,13,40,0.96), rgba(12,8,28,0.96));
        border: 1px solid color-mix(in srgb, var(--tz-sol-color) 55%, transparent);
        box-shadow: 0 0 22px color-mix(in srgb, var(--tz-sol-color) 22%, transparent), inset 0 0 18px color-mix(in srgb, var(--tz-sol-color) 6%, transparent);
        animation: tz-solicitud-in .55s cubic-bezier(.34,1.56,.64,1) both;
        text-align: left;
      }
      @keyframes tz-solicitud-in { from { opacity: 0; transform: translateY(14px) scale(.94); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
      .tz-solicitud-card.is-pendiente { animation: tz-solicitud-in .55s cubic-bezier(.34,1.56,.64,1) both, tz-solicitud-pulso 2.2s ease-in-out .6s infinite; }
      @keyframes tz-solicitud-pulso {
        0%, 100% { box-shadow: 0 0 18px color-mix(in srgb, var(--tz-sol-color) 18%, transparent); }
        50% { box-shadow: 0 0 30px color-mix(in srgb, var(--tz-sol-color) 42%, transparent); }
      }
      .tz-solicitud-card.is-resuelta { opacity: .92; }
      .tz-solicitud-cab { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .tz-solicitud-titulo { font-family: 'Orbitron', sans-serif; font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--tz-sol-color); text-shadow: 0 0 10px color-mix(in srgb, var(--tz-sol-color) 55%, transparent); }
      .tz-solicitud-reloj { display: inline-flex; align-items: center; gap: 4px; color: var(--text); font-size: 12px; }
      .tz-solicitud-reloj svg { transform: rotate(-90deg); }
      .tz-solicitud-reloj-fondo { fill: none; stroke: rgba(255,255,255,0.12); stroke-width: 3; }
      .tz-solicitud-reloj-arco { fill: none; stroke: var(--tz-sol-color); stroke-width: 3; stroke-linecap: round; transition: stroke-dashoffset .25s linear, stroke .3s ease; filter: drop-shadow(0 0 3px var(--tz-sol-color)); }
      .tz-solicitud-reloj.is-urgente .tz-solicitud-reloj-arco { stroke: var(--danger); filter: drop-shadow(0 0 4px var(--danger)); }
      .tz-solicitud-reloj.is-urgente b { color: var(--danger); animation: tz-solicitud-latido .5s ease-in-out infinite alternate; }
      @keyframes tz-solicitud-latido { from { transform: scale(1); } to { transform: scale(1.15); } }
      .tz-solicitud-mapa {
        position: relative; height: 170px; border-radius: 12px; overflow: hidden;
        border: 1px solid color-mix(in srgb, var(--tz-sol-color) 35%, transparent);
        animation: tz-minimapa-in .5s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-solicitud-mapa .tz-gm, .tz-solicitud-mapa-google { width: 100%; height: 100%; }
      .tz-solicitud-mapa-cargando { display: flex; align-items: center; justify-content: center; background: #10141c; color: var(--text-dim); }
      .tz-solicitud-card .tz-chat-minimapa { width: 100%; margin: 0; }
      .tz-solicitud-datos { display: flex; align-items: center; justify-content: center; gap: 14px; }
      .tz-solicitud-precio {
        flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; justify-content: center;
        min-width: 96px; padding: 8px 10px; border-radius: 12px;
        background: color-mix(in srgb, var(--tz-sol-color) 10%, transparent);
        border: 1px solid color-mix(in srgb, var(--tz-sol-color) 40%, transparent);
      }
      .tz-solicitud-precio small { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--text-dim); }
      .tz-solicitud-precio strong { font-family: 'Orbitron', sans-serif; font-size: 20px; color: var(--yellow); text-shadow: 0 0 12px rgba(215,255,59,0.55); white-space: nowrap; }
      .tz-solicitud-filas { flex: 0 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
      .tz-solicitud-filas p { margin: 0; display: flex; align-items: flex-start; gap: 6px; font-size: 13px; color: var(--text); line-height: 1.3; overflow: visible; }
      .tz-solicitud-filas p svg { flex: 0 0 auto; margin-top: 2px; color: var(--tz-sol-color); }
      .tz-solicitud-filas p span { min-width: 0; overflow-wrap: anywhere; }
      .tz-solicitud-gemas span { color: var(--green); }
      .tz-solicitud-acciones { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .tz-solicitud-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 44px; border-radius: 12px; border: none; cursor: pointer;
        font-family: 'Rajdhani', sans-serif; font-size: 16px; font-weight: 800; letter-spacing: .03em;
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, filter .2s ease;
      }
      .tz-solicitud-btn:hover { transform: translateY(-1px) scale(1.03); filter: brightness(1.1); }
      .tz-solicitud-btn:active { transform: scale(.96); }
      .tz-solicitud-btn:disabled { opacity: .6; cursor: default; transform: none; }
      .tz-solicitud-aceptar { background: var(--green); color: #06251a; box-shadow: 0 0 18px rgba(57,255,176,0.45); }
      .tz-solicitud-rechazar { background: rgba(255,84,112,0.14); color: var(--danger); border: 1px solid rgba(255,84,112,0.55); box-shadow: 0 0 14px rgba(255,84,112,0.2); }
      .tz-solicitud-espera { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--text-dim); }
      .tz-solicitud-espera span { display: inline-flex; align-items: center; gap: 6px; }
      .tz-solicitud-retirar { border: 1px solid rgba(255,84,112,0.5); background: transparent; color: var(--danger); border-radius: 999px; padding: 5px 12px; font-weight: 700; cursor: pointer; transition: transform .3s cubic-bezier(.34,1.56,.64,1), background .2s ease; }
      .tz-solicitud-retirar:hover { background: rgba(255,84,112,0.12); transform: scale(1.05); }
      .tz-solicitud-resultado { margin: 0; text-align: center; font-weight: 700; font-size: 14px; color: var(--text-dim); animation: tz-solicitud-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-solicitud-resultado.is-ok { color: var(--green); text-shadow: 0 0 10px rgba(57,255,176,0.45); }
      .tz-solicitud-error { margin: 0; font-size: 12.5px; }
      /* Resultado centrado y la hora en la misma franja, a la derecha. */
      .tz-solicitud-pie { position: relative; display: flex; justify-content: flex-end; align-items: center; min-height: 16px; margin-top: -4px; }
      .tz-solicitud-pie.con-resultado { justify-content: center; padding: 0 44px; }
      .tz-solicitud-pie .tz-chat-bubble-time { margin: 0; }
      .tz-solicitud-pie.con-resultado .tz-chat-bubble-time { position: absolute; right: 0; bottom: 0; }
      .tz-solicitud-puntos { display: flex; flex-direction: column; gap: 6px; }
      .tz-solicitud-punto { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-radius: 12px; background: rgba(255,255,255,0.03); border: 1px solid var(--border-soft); transition: border-color .3s ease, box-shadow .3s ease; }
      .tz-solicitud-punto.is-falta { border-color: rgba(255,149,0,0.55); box-shadow: 0 0 12px rgba(255,149,0,0.2); }
      .tz-solicitud-punto-ico { font-size: 17px; flex: 0 0 auto; }
      .tz-solicitud-punto-texto { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; font-size: 13.5px; color: var(--text); overflow-wrap: anywhere; }
      .tz-solicitud-punto-texto small { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--text-dim); }
      .tz-solicitud-mini-btn {
        flex: 0 0 auto; width: 32px; height: 32px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
        border: 1px solid color-mix(in srgb, var(--tz-sol-color) 45%, transparent); background: color-mix(in srgb, var(--tz-sol-color) 8%, transparent); color: var(--tz-sol-color);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease;
      }
      .tz-solicitud-mini-btn:hover { transform: scale(1.1); box-shadow: 0 0 12px color-mix(in srgb, var(--tz-sol-color) 45%, transparent); }
      .tz-solicitud-mini-btn:disabled { opacity: .7; cursor: default; transform: none; }
      .tz-solicitud-enviar {
        display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 48px; border: none; border-radius: 14px; cursor: pointer;
        background: linear-gradient(110deg, var(--tz-sol-color), color-mix(in srgb, var(--tz-sol-color) 55%, #ffffff));
        color: #0a0716; font-family: 'Orbitron', sans-serif; font-weight: 800; font-size: 14px; letter-spacing: .04em;
        box-shadow: 0 0 22px color-mix(in srgb, var(--tz-sol-color) 50%, transparent);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease, opacity .2s ease;
      }
      .tz-solicitud-enviar:hover { transform: translateY(-1px) scale(1.02); box-shadow: 0 0 30px color-mix(in srgb, var(--tz-sol-color) 70%, transparent); }
      .tz-solicitud-enviar:active { transform: scale(.97); }
      .tz-solicitud-enviar:disabled { opacity: .45; cursor: default; transform: none; box-shadow: none; }
      .tz-solicitud-nota { font-size: 11.5px; color: var(--text-dim); text-align: center; }
      .tz-senas-alert-detalle { margin: 0 0 12px; font-size: 15px; color: var(--text); }
      .tz-senas-alert-detalle strong { font-family: 'Orbitron', sans-serif; color: var(--yellow); text-shadow: 0 0 10px rgba(215,255,59,0.5); }

      /* «Tiempo real» del pasajero en el viaje aceptado (como en Caja). */
      .tz-viaje-vivo { display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: 999px; cursor: pointer;
        font-size: 12px; font-weight: 700; color: #b9b4d6; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.18);
        transition: color .25s ease, background .3s ease, border-color .3s ease, box-shadow .3s ease, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-viaje-vivo:hover { transform: scale(1.05); }
      .tz-viaje-vivo:active { transform: scale(.92); }
      .tz-viaje-vivo.is-on { color: #39ffac; background: rgba(57,255,172,0.12); border-color: rgba(57,255,172,0.55);
        box-shadow: 0 0 14px rgba(57,255,172,0.35); animation: tz-viaje-vivo-late 1.8s ease-in-out infinite; }
      .tz-viaje-vivo.is-error { color: #ff9d3d; background: rgba(255,157,61,0.12); border-color: rgba(255,157,61,0.5); box-shadow: none; animation: none; }
      @keyframes tz-viaje-vivo-late { 0%, 100% { box-shadow: 0 0 8px rgba(57,255,172,0.25); } 50% { box-shadow: 0 0 18px rgba(57,255,172,0.6); } }

      /* Tarifas por km (admin, TarifasModal.jsx). */
      .tz-tarifas-lista { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
      .tz-tarifa-fila {
        display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px;
        background: rgba(255,255,255,0.03); border: 1px solid var(--border-soft);
        animation: tz-solicitud-in .45s cubic-bezier(.34,1.56,.64,1) both;
      }
      .tz-tarifa-fila.is-editando { display: block; border-color: rgba(43,232,255,0.4); }
      .tz-tarifa-quien { flex: 1 1 180px; min-width: 0; display: flex; flex-direction: column; }
      .tz-tarifa-quien strong { color: var(--text); font-size: 14.5px; }
      .tz-tarifa-quien span { color: var(--text-dim); font-size: 12.5px; }
      .tz-tarifa-montos { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; font-size: 13px; color: var(--text-dim); }
      .tz-tarifa-montos b { color: var(--yellow); }
      .tz-tarifa-montos small { color: var(--cyan); }
      .tz-tarifa-acciones { display: flex; align-items: center; gap: 6px; }
      .tz-tarifa-mini {
        width: 32px; height: 32px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
        border: 1px solid rgba(43,232,255,0.4); background: rgba(43,232,255,0.06); color: var(--cyan);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease;
      }
      .tz-tarifa-mini:hover { transform: scale(1.1); box-shadow: 0 0 12px rgba(43,232,255,0.35); }
      .tz-tarifa-mini.is-peligro { border-color: rgba(255,84,112,0.5); background: rgba(255,84,112,0.08); color: var(--danger); }
      .tz-tarifa-confirmar { height: 32px; padding: 0 12px; border-radius: 10px; border: none; background: var(--danger); color: #fff; font-weight: 800; cursor: pointer; animation: tz-solicitud-in .35s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-tarifa-form { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; animation: tz-solicitud-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-tarifa-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .tz-tarifa-campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .tz-tarifa-campo > span { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); }
      .tz-tarifa-campo-ancho { grid-column: 1 / -1; }
      .tz-tarifa-ejemplo { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--cyan); }
      .tz-tarifa-form-acciones { display: flex; justify-content: flex-end; gap: 8px; }
      @media (max-width: 480px) { .tz-tarifa-form-grid { grid-template-columns: 1fr; } }

      /* Bonos de bienvenida: gestor del superadmin (GestorBonosModal.jsx) y
         tarjeta del bono en la lista de membresías (TarjetaBono.jsx). */
      @keyframes tz-bono-in { from { opacity: 0; transform: translateY(10px) scale(.96); } to { opacity: 1; transform: none; } }
      @keyframes tz-bono-late { 0%, 100% { box-shadow: 0 0 10px rgba(255,79,216,0.25); } 50% { box-shadow: 0 0 26px rgba(255,79,216,0.6); } }
      .tz-bonos-lista { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
      .tz-bono-fila {
        display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px;
        background: rgba(255,255,255,0.03); border: 1px solid var(--border-soft);
        animation: tz-bono-in .45s cubic-bezier(.34,1.56,.64,1) both;
        transition: border-color .3s ease, box-shadow .3s ease, opacity .3s ease;
      }
      .tz-bono-fila.is-vigente { border-color: rgba(255,79,216,0.55); box-shadow: 0 0 16px rgba(255,79,216,0.22); }
      .tz-bono-fila.is-pausado { opacity: .6; }
      .tz-bono-fila.is-editando { display: block; border-color: rgba(43,232,255,0.4); }
      .tz-bono-quien { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .tz-bono-quien strong { color: var(--text); font-size: 14.5px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .tz-bono-quien span { color: var(--text-dim); font-size: 12.5px; }
      .tz-bono-badge { font-style: normal; font-size: 10.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; padding: 2px 8px; border-radius: 999px;
        color: #ff4fd8; background: rgba(255,79,216,0.12); border: 1px solid rgba(255,79,216,0.5); animation: tz-bono-in .4s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-bono-badge.is-pausa { color: #ff9d3d; background: rgba(255,157,61,0.12); border-color: rgba(255,157,61,0.5); }
      .tz-bono-canjes { display: inline-flex; align-items: center; gap: 5px; color: var(--cyan) !important; }
      .tz-bono-acciones { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      .tz-bono-mini {
        width: 32px; height: 32px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
        border: 1px solid rgba(43,232,255,0.4); background: rgba(43,232,255,0.06); color: var(--cyan);
        transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .3s ease;
      }
      .tz-bono-mini:hover { transform: scale(1.1); box-shadow: 0 0 12px rgba(43,232,255,0.35); }
      .tz-bono-mini:active { transform: scale(.9); }
      .tz-bono-mini.is-peligro { border-color: rgba(255,84,112,0.5); background: rgba(255,84,112,0.08); color: var(--danger, #ff5470); }
      .tz-bono-confirmar { height: 32px; padding: 0 12px; border-radius: 10px; border: none; background: var(--danger, #ff5470); color: #fff; font-weight: 800; cursor: pointer; animation: tz-bono-in .35s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-bono-form { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; animation: tz-bono-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-bono-chips { display: flex; gap: 6px; flex-wrap: wrap; }
      .tz-bono-chip { padding: 7px 14px; border-radius: 999px; cursor: pointer; font-weight: 700; font-size: 13px; color: var(--text-dim);
        background: rgba(255,255,255,0.04); border: 1px solid var(--border-soft);
        transition: color .25s ease, background .3s ease, border-color .3s ease, box-shadow .3s ease, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-bono-chip:hover { transform: scale(1.04); }
      .tz-bono-chip.is-activo { color: #ff4fd8; background: rgba(255,79,216,0.12); border-color: rgba(255,79,216,0.55); box-shadow: 0 0 14px rgba(255,79,216,0.3); }
      .tz-bono-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .tz-bono-campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
      .tz-bono-campo > span { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); }
      .tz-bono-ancho { grid-column: 1 / -1; }
      .tz-bono-nota { margin: 0; font-size: 12px; color: var(--text-dim); }
      .tz-bono-form-acciones { display: flex; justify-content: flex-end; gap: 8px; }
      @media (max-width: 480px) { .tz-bono-grid { grid-template-columns: 1fr; } }

      .tz-bono-tarjeta {
        position: relative; display: flex; flex-direction: column; gap: 6px; margin: 4px 0 12px; padding: 14px 14px 12px; border-radius: 16px;
        background: linear-gradient(135deg, rgba(255,79,216,0.14), rgba(43,232,255,0.08));
        border: 1px solid rgba(255,79,216,0.55);
        animation: tz-bono-in .55s cubic-bezier(.34,1.56,.64,1) both, tz-bono-late 2.6s ease-in-out .6s infinite;
      }
      .tz-bono-tarjeta-badge { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px;
        font-size: 10.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #ff4fd8;
        background: rgba(255,79,216,0.14); border: 1px solid rgba(255,79,216,0.5); }
      .tz-bono-tarjeta-titulo { font-family: 'Orbitron', sans-serif; font-weight: 800; font-size: 15px; color: var(--text); }
      .tz-bono-tarjeta-sub { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--cyan); }
      .tz-bono-tarjeta-meta { font-size: 12.5px; color: var(--text-dim); }
      .tz-bono-tarjeta-meta b { color: #ff4fd8; }
      .tz-bono-barra { position: relative; height: 8px; border-radius: 999px; overflow: hidden; background: rgba(255,255,255,0.08); }
      .tz-bono-barra > span { position: absolute; inset: 0 auto 0 0; border-radius: inherit;
        background: linear-gradient(90deg, #2be8ff, #ff4fd8); box-shadow: 0 0 12px rgba(255,79,216,0.6);
        transition: width .9s cubic-bezier(.34,1.56,.64,1); }
      .tz-bono-canjear { align-self: center; margin-top: 4px; display: inline-flex; align-items: center; gap: 6px; animation: tz-bono-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-bono-tarjeta-ok { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: #39ffac; animation: tz-bono-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-bono-tarjeta.is-meta { border-color: rgba(57,255,172,0.6); }
      /* Igual en las dos apps: el modal de Caja centra el texto. */
      .tz-bonos-modal .tz-bono-fila, .tz-bonos-modal .tz-bono-form { text-align: left; }
      .tz-bonos-modal .tz-bono-quien { align-items: flex-start; }
      /* Programación de la campaña con calendario propio. */
      .tz-bono-campana { display: flex; flex-direction: column; gap: 8px; }
      .tz-bono-fechas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .tz-bono-fecha { position: relative; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 9px 30px 9px 10px; border-radius: 12px; cursor: pointer;
        text-align: left; color: var(--text); background: rgba(255,255,255,0.04); border: 1px solid var(--border-soft); font: inherit; font-size: 13px; font-weight: 700;
        transition: border-color .3s ease, box-shadow .3s ease, background .3s ease, transform .3s cubic-bezier(.34,1.56,.64,1); }
      .tz-bono-fecha > svg { flex-shrink: 0; color: var(--cyan); }
      .tz-bono-fecha > span { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
      .tz-bono-fecha small { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--text-dim); font-weight: 700; }
      .tz-bono-fecha.is-vacia > span { color: var(--text-dim); }
      .tz-bono-fecha:hover { transform: translateY(-1px); }
      .tz-bono-fecha.is-abierta { border-color: rgba(255,79,216,0.6); background: rgba(255,79,216,0.08); box-shadow: 0 0 16px rgba(255,79,216,0.3); }
      .tz-bono-fecha-quitar { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center; color: var(--text-dim); background: rgba(255,255,255,0.06); }
      .tz-bono-fecha-quitar:hover { color: #fff; background: rgba(255,84,112,0.5); }
      .tz-bono-cal { padding: 10px; border-radius: 14px; background: rgba(10,7,22,0.6); border: 1px solid rgba(255,79,216,0.35);
        box-shadow: 0 0 22px rgba(255,79,216,0.12); transform-origin: top center; animation: tz-bono-cal-in .45s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-bono-cal-in { from { opacity: 0; transform: scaleY(.6) translateY(-8px); } to { opacity: 1; transform: none; } }
      .tz-bono-cal-cabeza { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .tz-bono-cal-cabeza strong { font-family: 'Orbitron', sans-serif; font-size: 13px; text-transform: capitalize; color: var(--text); animation: tz-bono-in .35s ease both; }
      .tz-bono-cal-cabeza strong.is-izq { animation: tz-bono-cal-izq .35s cubic-bezier(.34,1.56,.64,1) both; }
      .tz-bono-cal-cabeza strong.is-der { animation: tz-bono-cal-der .35s cubic-bezier(.34,1.56,.64,1) both; }
      @keyframes tz-bono-cal-izq { from { opacity: 0; transform: translateX(-16px); } to { opacity: 1; transform: none; } }
      @keyframes tz-bono-cal-der { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } }
      .tz-bono-cal-ayuda { margin: 6px 0 8px; font-size: 11.5px; color: var(--text-dim); text-align: center; }
      .tz-bono-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
      .tz-bono-cal-sem { text-align: center; font-size: 10.5px; font-weight: 800; color: var(--text-dim); padding-bottom: 2px; }
      .tz-bono-cal-dia { aspect-ratio: 1; min-height: 32px; border-radius: 10px; border: 1px solid transparent; cursor: pointer; font: inherit; font-size: 13px; font-weight: 700;
        color: var(--text); background: rgba(255,255,255,0.03);
        animation: tz-bono-in .35s cubic-bezier(.34,1.56,.64,1) both;
        transition: background .25s ease, box-shadow .25s ease, transform .3s cubic-bezier(.34,1.56,.64,1), color .2s ease; }
      .tz-bono-cal-dia:hover { transform: scale(1.1); background: rgba(43,232,255,0.12); }
      .tz-bono-cal-dia:active { transform: scale(.9); }
      .tz-bono-cal-dia.is-hoy { border-color: rgba(43,232,255,0.55); }
      .tz-bono-cal-dia.is-rango { background: rgba(255,79,216,0.14); color: #ffc6f2; }
      .tz-bono-cal-dia.is-borde { color: #160717; background: linear-gradient(135deg, #ff4fd8, #2be8ff); box-shadow: 0 0 14px rgba(255,79,216,0.6); }
      @media (max-width: 480px) { .tz-bono-fechas { grid-template-columns: 1fr; } }

      /* Barra lateral de niveles de servicio (ScrollSpySidebar), la misma
         de Caja: carril fijo a la derecha, visible también en celular;
         cada punto del color de su nivel, el activo crece con brillo y
         al pasar el mouse se despliegan los nombres. */
      .tz-scrollspy {
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
        position: fixed; top: 50%; transform: translateY(-50%); z-index: 40;
        padding: 16px 12px; border-radius: 16px;
        background: rgba(10,7,22,0.55); border: 1px solid var(--border-soft); backdrop-filter: blur(6px);
        transition: background 0.2s ease, border-color 0.2s ease, padding 0.3s cubic-bezier(.34,1.56,.64,1), box-shadow 0.3s ease;
        animation: tz-scrollspy-in .5s cubic-bezier(.34,1.56,.64,1) both;
      }
      @keyframes tz-scrollspy-in { from { opacity: 0; translate: 24px 0; } to { opacity: 1; translate: 0 0; } }
      .tz-scrollspy-right { right: 10px; }
      .tz-scrollspy-left { left: 10px; }
      .tz-scrollspy-expanded {
        background: var(--panel-solid); border-color: rgba(43,232,255,0.3);
        padding: 18px 16px; box-shadow: 0 0 30px rgba(43,232,255,0.15);
      }
      .tz-scrollspy-item {
        --tz-spy-color: var(--yellow);
        display: flex; align-items: center; justify-content: center; gap: 10px;
        background: transparent; border: none; padding: 0; cursor: pointer; color: var(--text-dim);
      }
      .tz-scrollspy-right .tz-scrollspy-item { flex-direction: row-reverse; }
      .tz-scrollspy-dot {
        flex-shrink: 0; width: 11px; height: 11px; border-radius: 50%;
        background: color-mix(in srgb, var(--tz-spy-color) 35%, transparent);
        transition: background 0.2s ease, box-shadow 0.25s ease, transform 0.35s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-scrollspy-item-active .tz-scrollspy-dot {
        background: var(--tz-spy-color);
        box-shadow: 0 0 12px color-mix(in srgb, var(--tz-spy-color) 90%, transparent), 0 0 4px color-mix(in srgb, var(--tz-spy-color) 90%, transparent);
        transform: scale(1.3);
      }
      .tz-scrollspy-label {
        max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap;
        font-family: 'Rajdhani', sans-serif; font-weight: 700; font-size: 14px;
        transition: max-width 0.3s cubic-bezier(.34,1.56,.64,1), opacity 0.2s ease, color 0.15s ease, text-shadow 0.15s ease;
      }
      .tz-scrollspy-expanded .tz-scrollspy-label { max-width: 180px; opacity: 1; }
      .tz-scrollspy-item-active .tz-scrollspy-label,
      .tz-scrollspy-item:hover .tz-scrollspy-label {
        color: var(--tz-spy-color);
        text-shadow: 0 0 8px color-mix(in srgb, var(--tz-spy-color) 55%, transparent);
      }
      .tz-scrollspy-item:hover .tz-scrollspy-dot { background: color-mix(in srgb, var(--tz-spy-color) 70%, transparent); }
      .tz-scrollspy-item-active:hover .tz-scrollspy-dot { background: var(--tz-spy-color); }

      /* RADAR sin recuadro: solo el texto (glitch) y el mini radar, con el
         mismo zoom al pasar el cursor que el logo de Taxi PE en Caja. */
      .tz-radar-btn.tz-radar-btn-libre {
        width: auto; padding: 10px 8px; border-radius: 12px; background: none; box-shadow: none; overflow: visible;
        transition: transform 0.25s cubic-bezier(.34,1.56,.64,1);
      }
      .tz-radar-btn.tz-radar-btn-libre:hover { transform: scale(1.15); box-shadow: none; }
      .tz-radar-btn.tz-radar-btn-libre:active { transform: scale(0.94); }
      .tz-radar-btn-libre .tz-radar-btn-anim { height: 30px; }
      .tz-radar-btn-libre .tz-radar-btn-texto { font-size: 19px; letter-spacing: 3.5px;
        text-shadow: 0 0 10px rgba(43,232,255,0.75), 0 0 22px rgba(255,47,158,0.45); }
      .tz-radar-btn-libre .tz-radar-mini { width: 30px; height: 30px; margin: -15px 0 0 -15px;
        box-shadow: 0 0 12px rgba(43,232,255,0.7), 0 0 22px rgba(255,47,158,0.4); }

      /* ---- Pie de página por utilidad — MISMO bloque en Taxi-PE y Caja.
         Rojo solo para cerrar la caja (primero) y cerrar sesión (último).
         Cada grupo, un color; dentro del grupo, sólido y degradados:
         ventas celeste, gastos naranja, inventario y catálogo amarillo,
         resultados verde, clientes y difusión rosado, administración
         violeta. (Las temáticas de Caja pintan todo con su estilo, salvo
         cerrar sesión.) ---- */
      .tz-footer-btn { transition: transform 0.35s cubic-bezier(.34,1.56,.64,1), box-shadow 0.3s ease, filter 0.2s ease; }
      .tz-footer-btn:hover { filter: brightness(1.08); }
      .tz-footer-btn:active { transform: scale(0.95); }
      .tz-footer-btn.tz-pie-ventas { background: #2be8ff; color: #03141a; border: none; box-shadow: 0 0 20px rgba(43,232,255,0.45); }
      .tz-footer-btn.tz-pie-ventas.is-alt { background: linear-gradient(110deg, #2be8ff, #6aa8ff); }
      .tz-footer-btn.tz-pie-ventas.is-alt2 { background: linear-gradient(110deg, #9af6ff, #2be8ff); }
      .tz-footer-btn.tz-pie-gastos { background: #ff9a3d; color: #241200; border: none; box-shadow: 0 0 20px rgba(255,154,61,0.45); }
      .tz-footer-btn.tz-pie-gastos.is-alt { background: linear-gradient(110deg, #ff9a3d, #ffc85a); }
      .tz-footer-btn.tz-pie-inventario { background: #ffe066; color: #241b00; border: none; box-shadow: 0 0 20px rgba(255,224,102,0.45); }
      .tz-footer-btn.tz-pie-inventario.is-alt { background: linear-gradient(110deg, #ffe066, #d7ff3b); }
      .tz-footer-btn.tz-pie-inventario.is-alt2 { background: linear-gradient(110deg, #ffc85a, #ffe066); }
      .tz-footer-btn.tz-pie-resultados { background: linear-gradient(110deg, #39ffb0, #2be8ff); color: #03161a; border: none; box-shadow: 0 0 20px rgba(57,255,176,0.45); }
      .tz-footer-btn.tz-pie-resultados.is-alt { background: #39ffb0; }
      .tz-footer-btn.tz-pie-clientes { background: #ff7ac6; color: #2b0018; border: none; box-shadow: 0 0 20px rgba(255,122,198,0.45); }
      .tz-footer-btn.tz-pie-clientes.is-alt { background: linear-gradient(110deg, #ff7ac6, #ffb3dd); }
      .tz-footer-btn.tz-pie-clientes.is-alt2 { background: linear-gradient(110deg, #ff7ac6, #c98bff); }
      .tz-footer-btn.tz-pie-clientes.is-alt3 { background: linear-gradient(110deg, #ff7ac6, #ffe066); }
      .tz-footer-btn.tz-pie-admin { background: #b98cff; color: #1a0b33; border: none; box-shadow: 0 0 20px rgba(185,140,255,0.45); }
      .tz-footer-btn.tz-pie-admin.is-alt { background: linear-gradient(110deg, #b98cff, #8f7bff); }
      .tz-footer-btn.tz-pie-admin.is-alt2 { background: linear-gradient(110deg, #c98bff, #ff7ac6); }
      .tz-footer-btn.tz-pie-admin.tz-footer-btn-bloqueado { box-shadow: none; }
    `}</style>
  );
}
