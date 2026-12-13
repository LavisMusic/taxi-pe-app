import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Check, Loader2, Plus, Wallet, X } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { formatSoles } from "../../utils/format";

// Saldo para repartos (migración 20270115100000). El repartidor paga los
// productos en la tienda antes de salir: aquí indica con cuánto trabaja
// (no deposita nada). Sin saldo fijado no enciende el delivery; queda fijo
// todo el turno y solo puede agregar más cuando se le acaba. Baja cuando la
// tienda confirma su pago y vuelve solo si la tienda cancela el pedido o lo
// marca «No se entregó» (la devolución del dinero es en persona).
//
// `ref.pedirSaldo()`: lo llama el switch de delivery cuando falta fijarlo.
// `onFijado(primeraVez)`: tras fijarlo por primera vez se enciende el delivery.

const MAX = 5000;

const SaldoReparto = forwardRef(function SaldoReparto({ conductorId, recargarCon = 0, onFijado }, ref) {
  const [saldo, setSaldo] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [monto, setMonto] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [llamar, setLlamar] = useState(0);
  const inputRef = useRef(null);

  const leer = useCallback(async () => {
    if (!conductorId) return;
    const { data, error: e } = await supabase.rpc("taxi_mi_saldo_reparto");
    if (!e && data) setSaldo(data);
  }, [conductorId]);

  useEffect(() => {
    leer();
    const t = setInterval(() => document.visibilityState === "visible" && leer(), 30000);
    return () => clearInterval(t);
  }, [leer, recargarCon]);

  useImperativeHandle(ref, () => ({
    tieneSaldo: () => !!saldo?.tiene_saldo,
    pedirSaldo: () => {
      setAbierto(true);
      setLlamar((n) => n + 1);
      setTimeout(() => inputRef.current?.focus(), 350);
    },
  }));

  const valor = Math.round((Number(String(monto).replace(",", ".")) || 0) * 100) / 100;
  const valido = valor >= 1 && valor <= MAX;
  const primeraVez = !saldo?.tiene_saldo;

  const guardar = async () => {
    setGuardando(true);
    setError("");
    const { data, error: e } = await supabase.rpc("taxi_fijar_saldo_reparto", { p_monto: valor });
    setGuardando(false);
    if (e || data?.status !== "ok") {
      setError(
        data?.status === "ya_fijado"
          ? "Tu saldo ya está fijado para este turno. Podrás agregar cuando se te acabe."
          : data?.status === "monto_invalido"
            ? `Indica un monto entre S/ 1 y S/ ${MAX}.`
            : "No se pudo guardar. Intenta de nuevo."
      );
      setConfirmar(false);
      return;
    }
    setSaldo((s) => ({ ...(s || {}), ...data.saldo }));
    setAbierto(false);
    setConfirmar(false);
    setMonto("");
    onFijado?.(primeraVez);
    leer();
  };

  if (!saldo) return null;

  const formulario = (
    <div className={`tz-saldo-form ${llamar ? "is-llamado" : ""}`} key={`f-${llamar}`}>
      <label className="tz-saldo-input">
        <span>S/</span>
        <input
          ref={inputRef}
          inputMode="decimal"
          placeholder="0.00"
          value={monto}
          onChange={(e) => {
            if (/^\d{0,4}([.,]\d{0,2})?$/.test(e.target.value)) setMonto(e.target.value);
            setConfirmar(false);
          }}
        />
      </label>
      {!confirmar ? (
        <button type="button" className="tz-saldo-btn" disabled={!valido} onClick={() => setConfirmar(true)}>
          {primeraVez ? "Fijar saldo" : "Agregar"}
        </button>
      ) : (
        <div className="tz-saldo-confirmar">
          <p>
            {primeraVez
              ? `¿Fijar ${formatSoles(valor)} para todo tu turno? No podrás cambiarlo hasta cerrar el turno.`
              : `¿Agregar ${formatSoles(valor)} a tu saldo de este turno?`}
          </p>
          <div>
            <button type="button" className="tz-saldo-btn is-no" disabled={guardando} onClick={() => setConfirmar(false)}>
              <X size={14} /> No
            </button>
            <button type="button" className="tz-saldo-btn" disabled={guardando} onClick={guardar}>
              {guardando ? <Loader2 size={14} className="tz-spin" /> : <Check size={14} />} Sí
            </button>
          </div>
        </div>
      )}
      {error && <p className="tz-error">{error}</p>}
    </div>
  );

  if (primeraVez) {
    return (
      <section className={`tz-saldo tz-saldo-vacio ${abierto ? "is-abierto" : ""}`}>
        <p className="tz-saldo-titulo">
          <Wallet size={14} /> Saldo para repartos
        </p>
        <p className="tz-saldo-texto">
          Al recoger cada pedido le pagas sus productos a la tienda. Indica con cuánto trabajarás hoy (no depositas nada):
          solo te llegan pedidos que puedas pagar. Queda fijo todo el turno.
        </p>
        {formulario}
      </section>
    );
  }

  const fijado = Number(saldo.fijado) || 0;
  const libre = Number(saldo.libre) || 0;
  const pct = fijado > 0 ? Math.max(0, Math.min(1, libre / fijado)) : 0;
  return (
    <section className="tz-saldo">
      <p className="tz-saldo-titulo">
        <Wallet size={14} /> Saldo para repartos
        <span className="tz-saldo-fijo">fijo hasta cerrar el turno</span>
      </p>
      <div className="tz-saldo-barra" aria-hidden="true">
        <span style={{ transform: `scaleX(${pct})` }} />
      </div>
      <div className="tz-saldo-datos">
        <div>
          <span>Fijado</span>
          <b>{formatSoles(fijado)}</b>
        </div>
        <div>
          <span>Usado en pedidos</span>
          <b>{formatSoles(Number(saldo.usado) - Number(saldo.devuelto || 0))}</b>
        </div>
        <div className="is-libre">
          <span>Disponible</span>
          <b>{formatSoles(libre)}</b>
        </div>
        <div className="is-envios">
          <span>Ganado en envíos</span>
          <b>{formatSoles(saldo.envios_ganados)}</b>
        </div>
      </div>
      {Number(saldo.comprometido) > 0 && (
        <p className="tz-saldo-nota">{formatSoles(saldo.comprometido)} apartados para pedidos que aún no pagas en la tienda.</p>
      )}
      {saldo.puede_agregar &&
        (abierto ? (
          formulario
        ) : (
          <button type="button" className="tz-saldo-agregar" onClick={() => setAbierto(true)}>
            <Plus size={14} /> Se te acabó: agregar saldo
          </button>
        ))}
    </section>
  );
});

export default SaldoReparto;
