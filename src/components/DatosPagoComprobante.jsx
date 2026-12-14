import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Copy, Check } from "lucide-react";
import BotonPegarComprobante from "./BotonPegarComprobante";

/* Datos de pago + comprobante, el mismo bloque en todos los modales de pago
   (checkout del cliente, fiado, renovación del plan).

   Apenas se elige el método, se despliega:
     · Yape / Plin → el número y el titular (con botón de copiar),
     · Otros / transferencia → la cuenta y el titular,
   y debajo, una sobre otra y del mismo tamaño, las dos formas de adjuntar
   el comprobante:
     · "Adjuntar comprobante" (el celular ofrece cámara o galería: sin
       `capture`, que obligaba a usar la cámara),
     · "Pegar comprobante".
   Los dos aparecen recién después de copiar el número o la cuenta, tras
   8 segundos (el tiempo de ir a pagar) que se ven como una línea de carga
   en el borde inferior del modal. Sin datos para copiar, aparecen de una.
   El botón de enviar lo pone cada modal (aparece cuando ya hay archivo).

   `datos`: { yape_plin, titular, cuenta } — de la plataforma
   (plataforma_contacto) o del negocio (negocios.pago_*). */

export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Fallback (HTTP sin contexto seguro, navegadores viejos).
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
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

// El número (o la cuenta) nunca se muestra: solo se copia. Al copiarlo,
// el botón se recoge en uno chiquito «Copiar de nuevo» que lo vuelve a
// desplegar (igual que el Yape del conductor en el chat, YapeEnChat.jsx).
// `que`: lo que se copia ("número", "cuenta").
export function BotonCopiar({ etiqueta, valor, titular = null, onCopiado = null, que = "número" }) {
  const [estado, setEstado] = useState("listo"); // listo | copiado | recogido
  const [fallo, setFallo] = useState(false);
  if (!valor) return null;
  if (estado === "recogido") {
    return (
      <button type="button" className="tz-renovar-copiar-mini" onClick={() => setEstado("listo")}>
        <Copy size={13} /> Copiar de nuevo
      </button>
    );
  }
  const copiado = estado === "copiado";
  return (
    <button
      type="button"
      className={`tz-renovar-copiar tz-renovar-copiar-oculto ${copiado ? "tz-renovar-copiar-ok" : ""}`}
      onClick={async () => {
        if (copiado) return;
        // La espera del comprobante arranca al tocar "Copiar", aunque el
        // navegador no deje copiar (si no, el cliente quedaba sin botones).
        onCopiado?.();
        if (await copiarTexto(valor)) {
          setFallo(false);
          setEstado("copiado");
          setTimeout(() => setEstado("recogido"), 1100);
        } else {
          setFallo(true);
        }
      }}
    >
      <span className="tz-renovar-copiar-etiqueta">{etiqueta}</span>
      {titular && <span className="tz-renovar-copiar-titular">Titular: {titular}</span>}
      <span className="tz-renovar-copiar-accion">
        {copiado ? <Check size={15} /> : <Copy size={15} />}{" "}
        {copiado ? "¡Copiado!" : fallo ? "No se pudo, toca otra vez" : `Copiar ${que}`}
      </span>
    </button>
  );
}

const ESPERA_MS = 8000;

// ¿El cliente está fuera de la página? (en su app de pago, otra pestaña u
// otra ventana). La barra solo avanza mientras está fuera.
function estaFuera() {
  return document.visibilityState === "hidden" || !document.hasFocus();
}

// Línea de carga pegada al borde inferior del modal (fixed, medida sobre
// el modal: el modal hace scroll y una línea "absolute" se iría con él).
// `progreso` 0..1: avanza solo mientras el cliente está fuera.
function LineaEspera({ ancla, progreso }) {
  const [caja, setCaja] = useState(null);
  useEffect(() => {
    const modal = ancla?.closest(".tz-modal");
    if (!modal) return undefined;
    const medir = () => {
      const r = modal.getBoundingClientRect();
      const radio = parseFloat(getComputedStyle(modal).borderBottomLeftRadius) || 0;
      setCaja({ left: r.left + radio, width: Math.max(0, r.width - radio * 2), top: r.bottom - 3 });
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [ancla]);
  if (!caja) return null;
  return createPortal(
    <span className="tz-pagoc-espera" style={{ left: caja.left, width: caja.width, top: caja.top }} aria-hidden="true">
      <span
        className="tz-pagoc-espera-fill"
        style={{ animation: "none", transform: `scaleX(${Math.min(1, progreso)})`, transition: "transform .25s linear" }}
      />
    </span>,
    document.body
  );
}

// Qué datos mostrar según el método elegido (cada modal nombra sus
// métodos a su manera: "YAPE", "Yape", "Transferencia", "OTROS"...).
export function tipoDePago(metodo) {
  const m = String(metodo || "").toLowerCase();
  if (m === "yape") return "yape";
  if (m === "plin") return "plin";
  if (m === "otros" || m === "transferencia") return "cuenta";
  return null;
}

export default function DatosPagoComprobante({
  metodo,
  datos,
  archivo,
  preview,
  onArchivo,
  pedirComprobante = true,
  sinDatosTexto = "Todavía no hay datos de pago configurados.",
  // Para el modal que pone su propio botón de comprobante (recolector):
  // avisa cuando ya se puede mostrar.
  onListoComprobante = null,
}) {
  const tipo = tipoDePago(metodo);
  const valor = tipo === "cuenta" ? datos?.cuenta : datos?.yape_plin;
  const raiz = useRef(null);
  // "copiar" → (copia) → "contando": la barra avanza solo mientras el
  // cliente está fuera pagando (8 s acumulados) y se pausa mientras se queda
  // en la página → "listo": recién ahí los botones.
  const [espera, setEspera] = useState("copiar");
  const [progreso, setProgreso] = useState(0);
  useEffect(() => {
    setEspera(archivo || !valor ? "listo" : "copiar");
    // Al cambiar de método o de datos vuelve a empezar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo, valor]);
  useEffect(() => {
    if (archivo) setEspera("listo");
  }, [archivo]);
  // Tiempo fuera acumulado con marcas de tiempo (el celular congela los
  // timers mientras la página está oculta: al volver se suma lo que pasó).
  useEffect(() => {
    if (espera !== "contando") return undefined;
    let acumulado = 0;
    let desde = estaFuera() ? Date.now() : null;
    const total = () => acumulado + (desde != null ? Date.now() - desde : 0);
    const revisar = () => {
      const fuera = estaFuera();
      if (fuera && desde == null) desde = Date.now();
      else if (!fuera && desde != null) {
        acumulado += Date.now() - desde;
        desde = null;
      }
      const t = total();
      setProgreso(t / ESPERA_MS);
      if (t >= ESPERA_MS) setEspera("listo");
    };
    setProgreso(0);
    const id = setInterval(revisar, 200);
    document.addEventListener("visibilitychange", revisar);
    window.addEventListener("blur", revisar);
    window.addEventListener("focus", revisar);
    window.addEventListener("pageshow", revisar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", revisar);
      window.removeEventListener("blur", revisar);
      window.removeEventListener("focus", revisar);
      window.removeEventListener("pageshow", revisar);
    };
  }, [espera]);
  useEffect(() => {
    onListoComprobante?.(espera === "listo");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [espera]);

  if (!tipo) return null;
  const etiqueta = tipo === "cuenta" ? "Transfiere a" : tipo === "plin" ? "Plinea a" : "Yapea a";

  const elegir = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) onArchivo(f);
  };

  return (
    // key = método: al cambiarlo, el bloque vuelve a desplegarse.
    <div className="tz-pagoc" key={tipo} ref={raiz}>
      {valor ? (
        <div className="tz-pagoc-datos">
          <BotonCopiar
            etiqueta={etiqueta}
            que={tipo === "cuenta" ? "cuenta" : "número"}
            valor={valor}
            titular={datos?.titular || null}
            onCopiado={() => setEspera((e) => (e === "copiar" ? "contando" : e))}
          />
          {espera === "copiar" && <p className="tz-pagoc-pista">Copia el número, paga y vuelve: aquí adjuntas tu comprobante.</p>}
          {espera === "contando" && <p className="tz-pagoc-pista">Abre tu app de pago y paga; al volver aquí adjuntas tu comprobante.</p>}
        </div>
      ) : (
        <p className="tz-stock-editor-sub tz-pagoc-sin-datos">{sinDatosTexto}</p>
      )}

      {espera === "contando" && <LineaEspera ancla={raiz.current} progreso={progreso} />}

      {pedirComprobante && espera === "listo" && (
        <div className="tz-pagoc-comprobante">
          <label className="tz-scan-btn tz-pagoc-adjuntar">
            <Camera size={16} /> {archivo ? "Cambiar comprobante" : "Adjuntar comprobante"}
            <input type="file" accept="image/*" hidden onChange={elegir} />
          </label>
          <BotonPegarComprobante onArchivo={onArchivo} />
          {preview && <img src={preview} alt="Comprobante" className="tz-pagoc-preview" />}
        </div>
      )}
    </div>
  );
}
