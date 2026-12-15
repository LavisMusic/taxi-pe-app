import { useEffect, useState } from "react";
import { Banknote, Check, Loader2 } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { BotonCopiar } from "../DatosPagoComprobante";

// Cómo le paga el repartidor los productos a la tienda (20270119100000):
// efectivo o, si la tienda los configuró, Yape, Plin o transferencia. Al
// elegir uno digital se despliega el botón para COPIAR el número de la
// tienda (nunca se ve escrito) y, debajo, «Ya pagué por …».

export const COMO_PAGO = { EFECTIVO: "en efectivo", YAPE: "por Yape", PLIN: "por Plin", OTROS: "por transferencia" };

export default function PagoATienda({ entregaId, pagando, onPague }) {
  const [datos, setDatos] = useState(null);
  const [metodo, setMetodo] = useState(null);

  useEffect(() => {
    let vivo = true;
    supabase.rpc("rpc_entrega_pago_negocio", { p_entrega_id: entregaId }).then(({ data, error }) => {
      if (vivo && !error) setDatos(data || {});
    });
    return () => {
      vivo = false;
    };
  }, [entregaId]);

  const opciones = [
    { key: "EFECTIVO", label: "Efectivo" },
    ...(datos?.yape_plin ? [{ key: "YAPE", label: "Yape" }, { key: "PLIN", label: "Plin" }] : []),
    ...(datos?.cci ? [{ key: "OTROS", label: "Transferencia" }] : []),
  ];
  const valor = metodo === "OTROS" ? datos?.cci : metodo === "YAPE" || metodo === "PLIN" ? datos?.yape_plin : null;

  return (
    <div className="tz-pago-tienda">
      <div className="tz-pago-tienda-metodos" role="radiogroup" aria-label="Cómo le pagas a la tienda">
        {opciones.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={metodo === o.key}
            className={`tz-solicitud-metodo ${metodo === o.key ? "is-activo" : ""}`}
            onClick={() => setMetodo(o.key)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {metodo && (
        <div className="tz-pago-tienda-paso" key={metodo}>
          {valor && <BotonCopiar etiqueta={`${opciones.find((o) => o.key === metodo)?.label} de la tienda`} valor={valor} que={metodo === "OTROS" ? "CCI" : "número"} />}
          <button type="button" className="tz-contrato-btn tz-contrato-btn-si" disabled={!!pagando} onClick={() => onPague(metodo)}>
            {pagando === metodo ? <Loader2 size={14} className="tz-spin" /> : metodo === "EFECTIVO" ? <Banknote size={14} /> : <Check size={14} />}{" "}
            {metodo === "EFECTIVO" ? "Pagué en efectivo" : `Ya pagué ${COMO_PAGO[metodo]}`}
          </button>
        </div>
      )}
    </div>
  );
}
