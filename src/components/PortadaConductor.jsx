import { useEffect, useRef, useState } from "react";
import { Camera, Check, Loader2, Move, X } from "lucide-react";
import { supabase } from "../supabaseClient";

/* Foto de portada del perfil del conductor.
   El dueño la cambia ahí mismo (sin otro modal): elige la foto, la ve en la
   portada, la arrastra para encuadrarla y confirma con ✓. Se comprime a 720
   (lado corto 720 px, JPEG estándar) y el encuadre viaja en el enlace
   (#pos=x,y en %), así se ve igual en celular y en escritorio. */

const LADO_CORTO = 720;
const LADO_LARGO_MAX = 1600;
const CALIDAD = 0.82;

export function leerPortada(url) {
  if (!url) return { src: null, x: 50, y: 50 };
  const [src, frag = ""] = String(url).split("#");
  const m = frag.match(/pos=(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)/);
  return { src, x: m ? Number(m[1]) : 50, y: m ? Number(m[2]) : 50 };
}

const recortar = (n) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

function cargarImagen(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

async function comprimir(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await cargarImagen(url);
    const corto = Math.min(img.naturalWidth, img.naturalHeight);
    let escala = Math.min(1, LADO_CORTO / corto);
    escala = Math.min(escala, LADO_LARGO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * escala);
    const h = Math.round(img.naturalHeight * escala);
    const lienzo = document.createElement("canvas");
    lienzo.width = w;
    lienzo.height = h;
    lienzo.getContext("2d").drawImage(img, 0, 0, w, h);
    const blob = await new Promise((r) => lienzo.toBlob(r, "image/jpeg", CALIDAD));
    return { blob, w, h, vista: URL.createObjectURL(blob) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function PortadaConductor({ url, esMio = false, conductorId, onGuardada }) {
  const actual = leerPortada(url);
  const caja = useRef(null);
  const input = useRef(null);
  // Edición: { src, blob?, w, h, x, y }
  const [edicion, setEdicion] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const arrastre = useRef(null);

  useEffect(() => () => edicion?.blob && URL.revokeObjectURL(edicion.src), [edicion?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setError("");
    try {
      const { blob, w, h, vista } = await comprimir(archivo);
      setEdicion({ src: vista, blob, w, h, x: 50, y: 50 });
    } catch {
      setError("No se pudo leer esa imagen.");
    }
  };

  const ajustarActual = async () => {
    if (!actual.src) return;
    try {
      const img = await cargarImagen(actual.src);
      setEdicion({ src: actual.src, blob: null, w: img.naturalWidth, h: img.naturalHeight, x: actual.x, y: actual.y });
    } catch {
      setEdicion({ src: actual.src, blob: null, w: 1280, h: 720, x: actual.x, y: actual.y });
    }
  };

  // Arrastrar: cuánto sobra de la foto (background-size: cover) en cada eje.
  const sobra = () => {
    const r = caja.current?.getBoundingClientRect();
    if (!r || !edicion) return { sx: 0, sy: 0 };
    const escala = Math.max(r.width / edicion.w, r.height / edicion.h);
    return { sx: edicion.w * escala - r.width, sy: edicion.h * escala - r.height };
  };
  const bajar = (e) => {
    if (!edicion || guardando) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    arrastre.current = { px: e.clientX, py: e.clientY, x: edicion.x, y: edicion.y, ...sobra() };
  };
  const mover = (e) => {
    const a = arrastre.current;
    if (!a) return;
    const x = a.sx > 0 ? recortar(a.x - ((e.clientX - a.px) / a.sx) * 100) : 50;
    const y = a.sy > 0 ? recortar(a.y - ((e.clientY - a.py) / a.sy) * 100) : 50;
    setEdicion((ed) => (ed ? { ...ed, x, y } : ed));
  };
  const soltar = () => {
    arrastre.current = null;
  };

  const confirmar = async () => {
    if (!edicion || guardando) return;
    setGuardando(true);
    setError("");
    let src = edicion.src;
    if (edicion.blob) {
      const ruta = `portadas/${conductorId}-${Date.now()}.jpg`;
      const { error: e } = await supabase.storage.from("conductores-fotos").upload(ruta, edicion.blob, { contentType: "image/jpeg", upsert: false });
      if (e) {
        setGuardando(false);
        setError("No se pudo subir la foto. Intenta de nuevo.");
        return;
      }
      src = supabase.storage.from("conductores-fotos").getPublicUrl(ruta).data?.publicUrl;
    }
    const nuevo = `${src}#pos=${edicion.x},${edicion.y}`;
    const { error: e2 } = await supabase.from("conductores").update({ foto_portada_url: nuevo }).eq("id", conductorId);
    setGuardando(false);
    if (e2) {
      setError("No se pudo guardar la portada.");
      return;
    }
    onGuardada?.(nuevo);
    setEdicion(null);
  };

  const vista = edicion || actual;
  const estilo = vista.src ? { backgroundImage: `url("${vista.src}")`, backgroundPosition: `${vista.x}% ${vista.y}%` } : undefined;

  return (
    <div
      ref={caja}
      className={`tz-pc-portada ${edicion ? "is-editando" : ""}`}
      style={estilo}
      onPointerDown={bajar}
      onPointerMove={mover}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      {esMio && !edicion && (
        <div className="tz-pc-portada-acciones">
          {actual.src && (
            <button type="button" className="tz-pc-portada-btn" onClick={ajustarActual} aria-label="Ajustar la portada" title="Ajustar">
              <Move size={15} />
            </button>
          )}
          <button type="button" className="tz-pc-portada-btn" onClick={() => input.current?.click()} aria-label="Cambiar la foto de portada" title="Foto de portada">
            <Camera size={15} />
          </button>
          <input ref={input} type="file" accept="image/*" hidden onChange={elegir} />
        </div>
      )}
      {edicion && (
        <>
          <span className="tz-pc-portada-pista">
            <Move size={13} /> Arrastra para encuadrar
          </span>
          <div className="tz-pc-portada-acciones" onPointerDown={(e) => e.stopPropagation()}>
            <button type="button" className="tz-pc-portada-btn is-cancelar" onClick={() => setEdicion(null)} disabled={guardando} aria-label="Cancelar">
              <X size={15} />
            </button>
            <button type="button" className="tz-pc-portada-btn is-ok" onClick={confirmar} disabled={guardando} aria-label="Guardar el encuadre">
              {guardando ? <Loader2 size={15} className="tz-spin" /> : <Check size={16} />}
            </button>
          </div>
        </>
      )}
      {error && <span className="tz-pc-portada-error">{error}</span>}
    </div>
  );
}
