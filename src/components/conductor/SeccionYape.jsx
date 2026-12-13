import { useEffect, useState } from "react";
import { Check, Loader2, Smartphone } from "lucide-react";
import { supabase } from "../../supabaseClient";

// "Mi Yape" en Configuraciones del conductor: el número que ve su pasajero
// al terminar el viaje y el cliente de Caja al confirmar la entrega
// (YapeEnChat.jsx, 20270116100000).
export default function SeccionYape() {
  const [numero, setNumero] = useState("");
  const [guardado, setGuardado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let vivo = true;
    supabase.rpc("taxi_mi_yape").then(({ data, error }) => {
      if (!vivo) return;
      if (!error) {
        setNumero(data || "");
        setGuardado(data || "");
      }
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const limpio = numero.replace(/\D/g, "");
  const valido = limpio === "" || /^9\d{8}$/.test(limpio);
  const cambio = limpio !== (guardado || "");

  const guardar = async () => {
    if (!valido || !cambio) return;
    setGuardando(true);
    setAviso(null);
    const { data, error } = await supabase.rpc("taxi_guardar_mi_yape", { p_numero: limpio || null });
    setGuardando(false);
    if (error || data?.status !== "ok") {
      setAviso({ error: true, texto: data?.status === "numero_invalido" ? "Ese número no es válido." : "No se pudo guardar. Intenta de nuevo." });
      return;
    }
    setGuardado(data.numero || "");
    setNumero(data.numero || "");
    setAviso({ texto: data.numero ? "Listo: tus pasajeros y clientes verán este número al terminar." : "Quitaste tu Yape." });
  };

  return (
    <section className="tz-config-seccion tz-yape-config">
      <h3>
        <Smartphone size={15} /> Mi Yape
      </h3>
      <p className="tz-config-nota">
        Tu pasajero lo ve al terminar el viaje y tu cliente de delivery al confirmar la entrega, para copiarlo y pagarte.
      </p>
      {cargando ? (
        <Loader2 size={16} className="tz-spin" />
      ) : (
        <div className="tz-yape-config-fila">
          <input
            className="tz-amount-input"
            inputMode="numeric"
            maxLength={11}
            placeholder="9XX XXX XXX"
            value={numero}
            onChange={(e) => {
              setNumero(e.target.value.replace(/[^\d ]/g, ""));
              setAviso(null);
            }}
            aria-label="Tu número de Yape"
          />
          <button type="button" className="tz-scan-btn tz-payment-save" onClick={guardar} disabled={!valido || !cambio || guardando}>
            {guardando ? <Loader2 size={15} className="tz-spin" /> : <Check size={15} />} Guardar
          </button>
        </div>
      )}
      {!valido && <p className="tz-error">Debe ser un celular de 9 dígitos que empiece con 9.</p>}
      {aviso && <p className={aviso.error ? "tz-error" : "tz-config-nota tz-yape-config-ok"}>{aviso.texto}</p>}
    </section>
  );
}
