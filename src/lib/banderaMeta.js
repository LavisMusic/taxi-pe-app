// Bandera de meta (el destino del viaje) para los mapas: una bandera a
// cuadros hecha con código que flamea en bucle, dentro del círculo de
// siempre pero 7 px más chico (21 px) y con un brillo violeta eléctrico
// (distinto del cian, verde, rosa, naranja y dorado que ya se usan).
// Misma forma de "spec" que los demás íconos (className/html/iconSize/
// iconAnchor), para marcadorGoogle (RutaNeon.jsx).

const TELA_A = "M7 4.5 Q10 2.6 13 4.5 T19 4.5 L19 11.5 Q16 13.4 13 11.5 T7 11.5 Z";
const TELA_B = "M7 4.5 Q10 6.4 13 4.5 T19 4.5 L19 11.5 Q16 9.6 13 11.5 T7 11.5 Z";

const SVG_META = `<svg class="tz-meta-bandera-svg" viewBox="0 0 24 24" aria-hidden="true">
  <defs>
    <pattern id="tz-meta-cuadros" width="3" height="3" patternUnits="userSpaceOnUse">
      <rect width="3" height="3" fill="#ffffff"/>
      <rect width="1.5" height="1.5" fill="#15102a"/>
      <rect x="1.5" y="1.5" width="1.5" height="1.5" fill="#15102a"/>
    </pattern>
  </defs>
  <line x1="6.4" y1="3.4" x2="6.4" y2="21" stroke="#e9dcff" stroke-width="1.6" stroke-linecap="round"/>
  <path d="${TELA_A}" fill="url(#tz-meta-cuadros)" stroke="#c77dff" stroke-width=".6">
    <animate attributeName="d" dur="1.1s" repeatCount="indefinite" values="${TELA_A};${TELA_B};${TELA_A}" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/>
  </path>
</svg>`;

// Color del brillo de la meta en el mapa de Google (la "luz" de RutaNeon).
export const COLOR_META = "#b26bff";

export const ICONO_META = {
  className: "tz-radar-marker-wrap",
  html: `<span class="tz-radar-marker tz-radar-marker-destino tz-meta-bandera">${SVG_META}</span>`,
  iconSize: [25, 25],
  iconAnchor: [12.5, 12.5], // al centro: la línea de la ruta empieza/termina en el medio
};
