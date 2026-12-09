// Ícono de vehículo sin su fondo (2026-12-09) — MISMO archivo en Taxi-PE y
// Caja (src/lib/iconoSinFondo.js).
// Las imágenes de categoría que suben los admins a veces traen fondo negro
// (o blanco): en el mapa se veía un cuadrado/círculo oscuro en vez del
// vehículo con su luz detrás. Aquí se borra ese fondo recorriendo la imagen
// DESDE LOS BORDES (relleno por inundación): solo se quita el fondo que toca
// el borde, nunca lo negro de adentro (llantas, ventanas).
// Si la imagen no se puede leer (CORS) o no tiene fondo, se usa tal cual.
import { useEffect, useState } from "react";

const cache = new Map(); // url -> Promise<string>
const LADO = 160; // se trabaja a este tamaño (suficiente para un ícono de mapa)

function procesar(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const esc = Math.min(1, LADO / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round(img.naturalWidth * esc));
        const h = Math.max(1, Math.round(img.naturalHeight * esc));
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const cx = cv.getContext("2d", { willReadFrequently: true });
        cx.drawImage(img, 0, 0, w, h);
        const datos = cx.getImageData(0, 0, w, h);
        const p = datos.data;
        // Color del fondo: el de las esquinas (si son transparentes, no hay nada que hacer).
        const esquinas = [0, w - 1, (h - 1) * w, h * w - 1].map((i) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3]]);
        const opacas = esquinas.filter((c) => c[3] > 200);
        if (opacas.length < 3) return resolve(url);
        const fondo = [0, 1, 2].map((k) => Math.round(opacas.reduce((s, c) => s + c[k], 0) / opacas.length));
        const dist = (i) => Math.max(Math.abs(p[i] - fondo[0]), Math.abs(p[i + 1] - fondo[1]), Math.abs(p[i + 2] - fondo[2]));
        const CERCA = 46; // parecido al fondo: se borra
        const BORDE = 90; // transición: se borra a medias (borde suave)
        const visto = new Uint8Array(w * h);
        const pila = [];
        for (let x = 0; x < w; x++) pila.push(x, (h - 1) * w + x);
        for (let y = 0; y < h; y++) pila.push(y * w, y * w + w - 1);
        let borrados = 0;
        while (pila.length) {
          const j = pila.pop();
          if (visto[j]) continue;
          visto[j] = 1;
          const i = j * 4;
          const d = dist(i);
          if (d >= BORDE) continue;
          if (d < CERCA) {
            p[i + 3] = 0;
            borrados++;
          } else {
            p[i + 3] = Math.round((p[i + 3] * (d - CERCA)) / (BORDE - CERCA));
            continue; // el borde suave no sigue propagando
          }
          const x = j % w;
          const y = (j - x) / w;
          if (x > 0) pila.push(j - 1);
          if (x < w - 1) pila.push(j + 1);
          if (y > 0) pila.push(j - w);
          if (y < h - 1) pila.push(j + w);
        }
        if (borrados < w * h * 0.04) return resolve(url); // casi sin fondo: tal cual
        cx.putImageData(datos, 0, 0);
        resolve(cv.toDataURL("image/png"));
      } catch {
        resolve(url); // CORS u otro: tal cual
      }
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}

// Promesa con la url ya sin fondo (data:) o la misma si no se pudo.
export function iconoSinFondo(url) {
  if (!url || typeof document === "undefined") return Promise.resolve(url || null);
  if (!cache.has(url)) cache.set(url, procesar(url));
  return cache.get(url);
}

// En un componente: null mientras se prepara (así no se ve el fondo ni un
// instante), luego la url limpia.
export function useIconoSinFondo(url) {
  const [limpia, setLimpia] = useState(null);
  useEffect(() => {
    let vivo = true;
    setLimpia(null);
    if (url) iconoSinFondo(url).then((u) => vivo && setLimpia(u));
    return () => {
      vivo = false;
    };
  }, [url]);
  return url ? limpia : null;
}
