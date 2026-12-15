import { useEffect, useState } from "react";
import { Check, Copy, Smartphone } from "lucide-react";

// Yape del conductor / repartidor centrado en el chat — MISMO archivo en
// Taxi-PE y Caja (src/components/YapeEnChat.jsx). Aparece al terminar el
// viaje o al confirmar la entrega; al copiarlo el número se borra y queda
// un botoncito para verlo una vez más (y se vuelve a borrar al copiarlo).
//
// `cargar()`: promesa con { numero, nombre, metodo } o null (sin número o
// en efectivo: no se ve nada). `metodo`: YAPE, PLIN u OTROS (= su CCI).
// `clave`: recuerda en este navegador que ya lo copió.
const NOMBRE_METODO = { YAPE: "Yape", PLIN: "Plin", OTROS: "Transferencia" };

const leerCopiado = (clave) => {
  try {
    return window.localStorage.getItem(clave) === "1";
  } catch {
    return false;
  }
};
const guardarCopiado = (clave) => {
  try {
    window.localStorage.setItem(clave, "1");
  } catch {
    // Sin almacenamiento: a lo sumo vuelve a aparecer.
  }
};

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:-1000px;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export default function YapeEnChat({ cargar, clave }) {
  const [datos, setDatos] = useState(null);
  const [visible, setVisible] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.resolve(cargar?.())
      .then((d) => {
        if (!vivo || !d?.numero) return;
        setDatos(d);
        setVisible(!leerCopiado(clave));
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  if (!datos) return null;
  const metodo = NOMBRE_METODO[datos.metodo] ? datos.metodo : "YAPE";
  const nombreMetodo = NOMBRE_METODO[metodo];
  const que = metodo === "OTROS" ? "CCI" : "número";

  const copiar = async () => {
    const ok = await copiarTexto(datos.numero);
    if (!ok) {
      setFallo(true);
      return;
    }
    setCopiado(true);
    guardarCopiado(clave);
    // Se ve el «Copiado» un instante y el número se borra.
    setTimeout(() => setSaliendo(true), 650);
    setTimeout(() => {
      setVisible(false);
      setSaliendo(false);
      setCopiado(false);
    }, 1100);
  };

  if (!visible) {
    return (
      <button type="button" className="tz-yape-chat-mini" onClick={() => setVisible(true)}>
        <Smartphone size={13} /> Copiar {metodo === "OTROS" ? "CCI" : nombreMetodo}
      </button>
    );
  }

  return (
    <div className={`tz-yape-chat ${saliendo ? "is-saliendo" : ""}`}>
      <div className="tz-yape-chat-tarjeta" role="dialog" aria-label={`${nombreMetodo} para pagar`}>
        <span className="tz-yape-chat-logo">
          <Smartphone size={18} />
        </span>
        <p className="tz-yape-chat-titulo">
          {nombreMetodo} de {datos.nombre || "tu conductor"}
        </p>
        <button type="button" className={`tz-yape-chat-copiar ${copiado ? "is-ok" : ""}`} onClick={copiar}>
          {copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "¡Copiado!" : `Copiar ${que}`}
        </button>
        <p className="tz-yape-chat-nota">
          {fallo ? "No se pudo copiar: toca el botón otra vez." : "Cópialo, págale desde tu app y listo."}
        </p>
      </div>
    </div>
  );
}
