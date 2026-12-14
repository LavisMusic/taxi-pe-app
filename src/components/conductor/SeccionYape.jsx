import { useEffect, useState } from "react";
import { Check, Loader2, Wallet } from "lucide-react";
import { supabase } from "../../supabaseClient";

// "Mis cobros" en Configuraciones del conductor (20270119100000): su Yape,
// su Plin y su cuenta interbancaria (CCI) para transferencias. El pasajero
// elige uno de estos al pedir el viaje (y el cliente de delivery al pedir
// su pedido); al terminar le aparece el botón para COPIAR ese número
// (YapeEnChat.jsx). Nadie ve los números: por eso, al guardar, se pide
// confirmar que estén bien escritos.

const CAMPOS = [
  { key: "yape", label: "Yape", placeholder: "9XX XXX XXX", max: 11, celular: true },
  { key: "plin", label: "Plin", placeholder: "9XX XXX XXX", max: 11, celular: true },
  { key: "cci", label: "Transferencia (CCI)", placeholder: "20 dígitos", max: 24, celular: false },
];
const limpiar = (v) => String(v || "").replace(/\D/g, "");
const validoCampo = (c, v) => {
  const n = limpiar(v);
  return n === "" || (c.celular ? /^9\d{8}$/.test(n) : /^\d{20}$/.test(n));
};

export default function SeccionYape() {
  const [valores, setValores] = useState({ yape: "", plin: "", cci: "" });
  const [guardado, setGuardado] = useState({ yape: "", plin: "", cci: "" });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [revisar, setRevisar] = useState(false);
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_mis_cobros").then(({ data, error }) => {
      if (!vivo) return;
      if (!error && data) {
        const v = { yape: data.yape || "", plin: data.plin || "", cci: data.cci || "" };
        setValores(v);
        setGuardado(v);
      }
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const todosValidos = CAMPOS.every((c) => validoCampo(c, valores[c.key]));
  const cambio = CAMPOS.some((c) => limpiar(valores[c.key]) !== limpiar(guardado[c.key]));

  const guardar = async () => {
    if (!todosValidos || !cambio) return;
    // Primero el recordatorio; el segundo toque guarda.
    if (!revisar && CAMPOS.some((c) => limpiar(valores[c.key]))) {
      setRevisar(true);
      return;
    }
    setRevisar(false);
    setGuardando(true);
    setAviso(null);
    const { data, error } = await supabase.rpc("taxi_guardar_mis_cobros", {
      p_yape: limpiar(valores.yape) || null,
      p_plin: limpiar(valores.plin) || null,
      p_cci: limpiar(valores.cci) || null,
    });
    setGuardando(false);
    if (error || data?.status !== "ok") {
      const txt = {
        yape_invalido: "El número de Yape no es válido.",
        plin_invalido: "El número de Plin no es válido.",
        cci_invalida: "La CCI debe tener 20 dígitos.",
      }[data?.status];
      setAviso({ error: true, texto: txt || "No se pudo guardar. Intenta de nuevo." });
      return;
    }
    const v = { yape: data.yape || "", plin: data.plin || "", cci: data.cci || "" };
    setValores(v);
    setGuardado(v);
    setAviso({ texto: "Listo: tus pasajeros y clientes podrán elegir estos métodos para pagarte." });
  };

  return (
    <section className="tz-config-seccion tz-yape-config">
      <h3>
        <Wallet size={15} /> Mis cobros
      </h3>
      <p className="tz-config-nota">
        Al pedirte un viaje (o un delivery), el cliente elige cómo pagarte: efectivo o uno de estos. Al terminar le aparece el botón
        para copiar el número. Nadie lo ve escrito.
      </p>
      {cargando ? (
        <Loader2 size={16} className="tz-spin" />
      ) : (
        <>
          {CAMPOS.map((c) => (
            <label key={c.key} className="tz-cobro-campo">
              <span>{c.label}</span>
              <input
                className="tz-amount-input"
                inputMode="numeric"
                maxLength={c.max}
                placeholder={c.placeholder}
                value={valores[c.key]}
                onChange={(e) => {
                  setValores((v) => ({ ...v, [c.key]: e.target.value.replace(/[^\d ]/g, "") }));
                  setRevisar(false);
                  setAviso(null);
                }}
              />
              {!validoCampo(c, valores[c.key]) && (
                <small className="tz-error">{c.celular ? "Celular de 9 dígitos que empiece con 9." : "La CCI tiene 20 dígitos."}</small>
              )}
            </label>
          ))}
          {revisar && (
            <p className="tz-revisar-pago">
              ⚠️ ¿Revisaste que los números estén bien escritos? Nadie los ve: solo los copian para pagarte. Toca «Guardar» otra vez
              para confirmar.
            </p>
          )}
          <button
            type="button"
            className="tz-scan-btn tz-payment-save tz-cobro-guardar"
            onClick={guardar}
            disabled={!todosValidos || !cambio || guardando}
          >
            {guardando ? <Loader2 size={15} className="tz-spin" /> : <Check size={15} />} {revisar ? "Sí, guardar" : "Guardar"}
          </button>
        </>
      )}
      {aviso && <p className={aviso.error ? "tz-error" : "tz-config-nota tz-yape-config-ok"}>{aviso.texto}</p>}
    </section>
  );
}
