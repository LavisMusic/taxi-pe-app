import { useEffect, useState } from "react";
import { X, MapPin, Store, PackageCheck, QrCode, KeyRound, Loader2, Check, CheckCheck, User, Bike, Banknote, Smartphone } from "lucide-react";
import { useEntregaChat } from "../../hooks/useEntregaChat";
import { useEscribiendo } from "../../hooks/useEscribiendo";
import { supabase } from "../../supabaseClient";
import PuntosEscribiendo from "../PuntosEscribiendo";
import { formatSoles } from "../../utils/format";
import { textoDistancia } from "../../lib/googleMapas";
import { useDireccion, textoCorto } from "../../lib/direccionGoogle";
import EscanerQrModal from "./EscanerQrModal";
import EntradaChat from "../chat/EntradaChat";
import AdjuntoMensaje from "../chat/AdjuntoMensaje";
import { claseNota } from "../../lib/adjuntosChat";
import MapaEntrega from "./MapaEntrega";
import NombreEntrega from "./NombreEntrega";

// Pantalla de la entrega en curso para el repartidor. Ver DELIVERY.md §7.
//   aceptado → (paga los productos en la tienda + la tienda confirma) → en_ruta → entregado
//   (entregas de antes de 20270115100000: la tienda le pagaba el envío)
//
// Finalizar: primero SIEMPRE el QR del cliente (codifica el PIN). Tras 3
// intentos fallidos —o si no hay cámara / se niega el permiso— se
// habilita el input de PIN como respaldo.

// Los chats con la tienda y con el cliente viven en Mensajes ("Tus
// entregas"); acá solo los botones que abren cada uno.
const CHATS = [
  { hilo: "cajero_conductor", label: "Chat tienda", icono: Store },
  { hilo: "cliente_conductor", label: "Chat cliente", icono: User },
];
const MAX_INTENTOS_QR = 3;

// Tiempo desde que aceptó — mismo cronómetro que ve la tienda en la Caja.
function Cronometro({ inicioISO }) {
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const seg = Math.max(0, Math.floor((ahora - new Date(inicioISO).getTime()) / 1000));
  const h = Math.floor(seg / 3600);
  const mm = String(Math.floor((seg % 3600) / 60)).padStart(2, "0");
  const ss = String(seg % 60).padStart(2, "0");
  return <span className="tz-dlv-cronometro">⏱ {h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`}</span>;
}

function Chat({ entregaId, conductorId, hilo }) {
  const { mensajes, enviar, marcarLeido } = useEntregaChat({
    entregaId,
    conductorId,
    emisorRol: "conductor",
  });
  const delHilo = mensajes.filter((m) => m.hilo === hilo);
  const { escribiendo, avisar, apagar } = useEscribiendo(supabase, entregaId ? `entrega-${entregaId}-${hilo}` : null, "conductor");
  const ultimo = delHilo[delHilo.length - 1];
  useEffect(() => {
    if (ultimo && ultimo.emisor_rol !== "conductor") apagar();
  }, [ultimo?.id, ultimo?.emisor_rol, apagar]);
  const noLeidosDeOtro = delHilo.filter((m) => m.emisor_rol !== "conductor" && m.emisor_rol !== "sistema" && !m.leido).length;

  // Marca leídos los del otro cuando este hilo está a la vista.
  useEffect(() => {
    if (noLeidosDeOtro > 0) marcarLeido(hilo);
  }, [hilo, noLeidosDeOtro, marcarLeido]);

  return (
    <div className="tz-entrega-chat">
      <div className="tz-entrega-chat-scroll">
        {delHilo.length === 0 ? (
          <p className="tz-camera-note" style={{ textAlign: "center" }}>Sin mensajes todavía.</p>
        ) : (
          delHilo.map((m) => (
            <div
              key={m.id}
              className={`tz-entrega-msg ${m.emisor_rol === "conductor" ? "tz-entrega-msg-propio" : ""} ${
                m.emisor_rol === "sistema" ? "tz-entrega-msg-sistema" : ""
              } ${claseNota(m.mensaje)}`}
            >
              {m.emisor_rol !== "conductor" && m.emisor_rol !== "sistema" && (
                <span className="tz-entrega-msg-quien">{m.emisor_rol}</span>
              )}
              <AdjuntoMensaje
                texto={m.mensaje}
                claseBurbuja={`tz-entrega-msg ${m.emisor_rol === "conductor" ? "tz-entrega-msg-propio" : ""}`}
              >
                <span>{m.mensaje}</span>
              </AdjuntoMensaje>
              {m.emisor_rol === "conductor" && (
                <span className="tz-entrega-msg-check">
                  {m.leido ? <CheckCheck size={13} /> : <Check size={13} />}
                </span>
              )}
            </div>
          ))
        )}
        {escribiendo && <PuntosEscribiendo quien={escribiendo === "cajero" ? "La tienda" : "El cliente"} />}
      </div>
      <div className="tz-entrega-chat-input">
        <EntradaChat onEnviar={(t) => enviar(hilo, t)} onEscribir={avisar} />
      </div>
    </div>
  );
}

export default function EntregaActivaModal({ entrega, conductorId, onClose, avanzar, finalizar, onEntregado, noLeidos = null }) {
  const [escaneando, setEscaneando] = useState(false);
  const [intentosQr, setIntentosQr] = useState(0);
  const [pinForzado, setPinForzado] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const estado = entrega.estado;
  const pinDisponible = pinForzado || intentosQr >= MAX_INTENTOS_QR;
  // Sin Waze / Google Maps: la ruta por las calles y «Rutas» están en el mapa.
  // La tarjeta de abajo muestra a quién va ahora: la tienda (antes de
  // recoger) o el cliente (llevando el pedido), con lo que le falta. La
  // dirección escrita no: venía de Mapbox y no siempre coincidía con el punto.
  // La de Google (direccion-google) sale del punto exacto.
  const [faltaM, setFaltaM] = useState(null);
  // La dirección real (Google) del punto al que va: la tienda y luego el
  // cliente. Sin Google queda la distancia, como antes.
  const metaDir =
    entrega?.estado === "en_ruta"
      ? entrega?.entrega_lat != null && entrega?.entrega_lng != null
        ? { lat: entrega.entrega_lat, lng: entrega.entrega_lng }
        : null
      : entrega?.origen_lat != null && entrega?.origen_lng != null
        ? { lat: entrega.origen_lat, lng: entrega.origen_lng }
        : null;
  const direccionMeta = useDireccion(supabase, metaDir);
  const [caraCliente, setCaraCliente] = useState(null);
  useEffect(() => {
    if (!conductorId) return undefined;
    let vivo = true;
    supabase.rpc("rpc_entrega_caras_conductor", { p_conductor_id: conductorId }).then(({ data }) => {
      const fila = (data || []).find((f) => f.entrega_id === entrega.id);
      if (vivo && fila) setCaraCliente({ foto: fila.cliente_foto_url || null, usuario: fila.cliente_usuario || null });
    });
    return () => {
      vivo = false;
    };
  }, [conductorId, entrega.id]);

  // ---- Pago del envío al recoger (contrato, migración 20261107100000):
  // la tienda paga, el repartidor confirma, y recién ahí puede salir. Se
  // vuelve a leer cada pocos segundos mientras espera el pago.
  const [pagoLeido, setPagoLeido] = useState(null);
  const filaPago = pagoLeido && pagoLeido.id === entrega.id ? pagoLeido : entrega;
  const pago = {
    tarifa: Number(filaPago.tarifa) || 0,
    pagadoAt: filaPago.envio_pagado_at || null,
    metodo: filaPago.envio_pago_metodo || null,
    monto: Number(filaPago.envio_monto_pagado) || 0,
    recibidoAt: filaPago.envio_recibido_at || null,
    noRecibidoAt: filaPago.envio_no_recibido_at || null,
  };
  pago.falta = !!filaPago.pago_envio_requerido && pago.tarifa > 0 && !pago.recibidoAt;
  // Modelo 20270115100000: él paga los productos y la tienda lo confirma.
  const prod = {
    requerido: !!filaPago.pago_producto_requerido,
    monto: Number(filaPago.producto_monto ?? filaPago.total ?? 0),
    metodo: filaPago.producto_pago_metodo || null,
    pagadoAt: filaPago.producto_pagado_at || null,
    recibidoAt: filaPago.producto_recibido_at || null,
    noRecibidoAt: filaPago.producto_no_recibido_at || null,
  };
  prod.falta = prod.requerido && !prod.recibidoAt;
  const cobroCliente = Number(filaPago.total || 0) + pago.tarifa;
  const metodoCliente = filaPago.cliente_metodo_pago || null;
  const releerPago = async () => {
    const { data } = await supabase.rpc("rpc_entrega_activa_conductor", { p_conductor_id: conductorId });
    const fila = (data || []).find((e) => e.id === entrega.id);
    if (fila) setPagoLeido(fila);
  };
  useEffect(() => {
    if (estado !== "aceptado" || !(pago.falta || prod.falta)) return undefined;
    const t = setInterval(releerPago, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, pago.falta, prod.falta, entrega.id]);

  // «Pagué por Yape / en efectivo»: la tienda lo confirma en Caja.
  const [pagando, setPagando] = useState(null);
  const pagueProducto = async (metodo) => {
    setPagando(metodo);
    setMsg("");
    const { data, error: e } = await supabase.rpc("rpc_entrega_pague_producto", {
      p_entrega_id: entrega.id,
      p_metodo: metodo,
    });
    setPagando(null);
    if (e || (data?.status && data.status !== "ok")) setMsg("No se pudo avisar a la tienda. Intenta de nuevo.");
    releerPago();
  };

  const confirmarPago = async (recibido) => {
    setBusy(true);
    setMsg("");
    const { data, error: e } = await supabase.rpc("rpc_entrega_confirmar_pago", {
      p_entrega_id: entrega.id,
      p_recibido: recibido,
    });
    if (e || (data?.status && data.status !== "ok")) {
      setBusy(false);
      setMsg("No se pudo confirmar el pago. Intenta de nuevo.");
      releerPago();
      return;
    }
    if (!recibido) {
      setBusy(false);
      releerPago();
      return;
    }
    // "Recibí el pago" = pedido recogido: sale directo a la entrega.
    const r = await avanzar(entrega.id, "en_ruta");
    setBusy(false);
    if (r?.status && r.status !== "ok") setMsg(`Pago confirmado, pero no se pudo iniciar la entrega (${r.status}).`);
    releerPago();
  };

  const marcarRecogido = async () => {
    setBusy(true);
    setMsg("");
    const r = await avanzar(entrega.id, "en_ruta");
    setBusy(false);
    if (r?.status === "falta_pago_envio") {
      setMsg("Primero confirma que recibiste el pago del envío.");
      releerPago();
    } else if (r?.status === "falta_pago_producto") {
      setMsg("La tienda todavía no confirma tu pago.");
      releerPago();
    } else if (r?.status && r.status !== "ok") setMsg(`No se pudo (${r.status}).`);
  };

  // Intenta finalizar con un código (del QR o del PIN). Si sale bien,
  // cierra el escáner Y este modal al toque, y avisa a 'onEntregado':
  // la celebración (AnimacionExitoNeon) la monta ConductorPage a
  // pantalla completa — no puede vivir acá ni en el panel de reparto,
  // que se desmonta solo apenas no quedan entregas activas.
  const intentarFinalizar = async (codigo) => {
    setBusy(true);
    setMsg("");
    const r = await finalizar(entrega.id, codigo);
    setBusy(false);
    if (r?.status === "ok") {
      setEscaneando(false);
      onEntregado?.();
      onClose();
      return true;
    }
    setMsg(
      r?.status === "pin_incorrecto"
        ? "El código no corresponde a esta entrega."
        : `No se pudo finalizar (${r?.status}).`
    );
    return false;
  };

  const onQrLeido = async (texto) => {
    const ok = await intentarFinalizar(texto);
    if (!ok) {
      // Si salió bien, intentarFinalizar ya cerró todo.
      setEscaneando(false);
      setIntentosQr((n) => n + 1);
      setMsg("Ese QR no corresponde a esta entrega. Intentá de nuevo.");
    }
  };

  const onQrTimeout = () => {
    setEscaneando(false);
    setIntentosQr((n) => n + 1);
    setMsg("No se pudo leer el QR. Volvé a intentar.");
  };

  const onSinCamara = (m) => {
    setEscaneando(false);
    setPinForzado(true);
    setMsg(`${m} Pídele al cliente el PIN que aparece en su app.`);
  };

  const onConfirmarPin = async () => {
    if (pin.trim().length < 4) {
      setMsg("Ingresá el PIN completo.");
      return;
    }
    await intentarFinalizar(pin);
  };

  return (
    <div className="tz-modal-backdrop">
      <div className="tz-modal" onClick={(e) => e.stopPropagation()}>
        <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>

        {/* Mismo diseño que los modales de delivery de la Caja (cliente y
            negocio): título, el mapa en su tarjeta y la tarjeta de quién
            recibe con el cronómetro. */}
        <h2 className="tz-dlv-titulo">
          <Bike size={18} style={{ verticalAlign: "-3px" }} /> Entrega en curso
        </h2>
        <div className="tz-dlv-estado-fila">
          <span className={`tz-entrega-badge tz-entrega-badge-${estado}`}>
            {estado === "en_ruta" ? "Llevando el pedido" : estado === "aceptado" ? "Yendo a la tienda" : estado.replace("_", " ")}
          </span>
        </div>

        {/* El mapa se DESMONTA mientras el escáner está abierto — leaflet
            usa z-index altos y se filtraba por encima del modal. */}
        {!escaneando && (
          <div className="tz-dlv-details-card">
          <MapaEntrega
            entregaId={entrega.id}
            estado={estado}
            conductorId={entrega.conductor_id || conductorId}
            tienda={{ nombre: entrega.caja_sucursal, logo: entrega.caja_logo_url }}
            destino={
              entrega.entrega_lat && entrega.entrega_lng
                ? { lat: Number(entrega.entrega_lat), lng: Number(entrega.entrega_lng) }
                : null
            }
            origen={
              entrega.origen_lat != null
                ? { lat: Number(entrega.origen_lat), lng: Number(entrega.origen_lng) }
                : null
            }
            posInicial={
              entrega.repartidor_lat != null
                ? { lat: Number(entrega.repartidor_lat), lng: Number(entrega.repartidor_lng), at: entrega.repartidor_pos_at }
                : null
            }
            onDistancia={setFaltaM}
          />
          </div>
        )}

        {estado === "en_ruta" ? (
          <div className="tz-dlv-conductor-card">
            <span className="tz-dlv-rep-foto is-redonda">
              {caraCliente?.foto ? <img src={caraCliente.foto} alt="" /> : <User size={18} />}
            </span>
            <span className="tz-dlv-rep-info">
              <small className="tz-dlv-rep-rol">Llevas el pedido a</small>
              <strong>
                <NombreEntrega
                  entregaId={entrega.id}
                  tipo="cliente"
                  nombre={entrega.cliente_nombre || caraCliente?.usuario || "Cliente"}
                  foto={caraCliente?.foto || null}
                  detalle={entrega.direccion_entrega || null}
                />
              </strong>
              <span className="tz-dlv-rep-placa">
                <MapPin size={12} />
                {direccionMeta ? (
                  <span className="tz-dlv-dir-google">
                    {textoCorto(direccionMeta)}
                    {faltaM != null && <small> · {textoDistancia(faltaM)}</small>}
                  </span>
                ) : faltaM != null ? (
                  `A ${textoDistancia(faltaM)} de ti`
                ) : (
                  "Ubicándote…"
                )}
              </span>
            </span>
            {entrega.aceptado_at && <Cronometro inicioISO={entrega.aceptado_at} />}
          </div>
        ) : (
          <div className="tz-dlv-conductor-card">
            <span className={`tz-dlv-rep-foto ${entrega.caja_logo_url ? "is-logo" : ""}`}>
              {entrega.caja_logo_url ? <img src={entrega.caja_logo_url} alt="" /> : <Store size={18} />}
            </span>
            <span className="tz-dlv-rep-info">
              <small className="tz-dlv-rep-rol">Recoges el pedido en</small>
              <strong>
                <NombreEntrega entregaId={entrega.id} tipo="negocio" nombre={entrega.caja_sucursal || "La tienda"} foto={entrega.caja_logo_url || null} />
              </strong>
              <span className="tz-dlv-rep-placa">
                <MapPin size={12} />
                {direccionMeta ? (
                  <span className="tz-dlv-dir-google">
                    {textoCorto(direccionMeta)}
                    {faltaM != null && <small> · {textoDistancia(faltaM)}</small>}
                  </span>
                ) : faltaM != null ? (
                  `A ${textoDistancia(faltaM)} de ti`
                ) : (
                  "Ubicándote…"
                )}
              </span>
            </span>
            {entrega.aceptado_at && <Cronometro inicioISO={entrega.aceptado_at} />}
          </div>
        )}

        {/* Acción según estado */}
        <div style={{ marginTop: 12 }}>
          {estado === "aceptado" && pago.falta && !pago.pagadoAt && (
            <div className="tz-pago-envio tz-pago-envio-espera">
              <Loader2 size={15} className="tz-spin" />
              <span>
                Al recoger el pedido, la tienda te paga el envío
                {pago.tarifa > 0 ? ` (${formatSoles(pago.tarifa)})` : ""}. Espera su pago para salir.
              </span>
            </div>
          )}
          {estado === "aceptado" && pago.falta && pago.pagadoAt && (
            <div className="tz-pago-envio tz-pago-envio-pagado">
              <p>
                💵 La tienda te pagó <strong>{formatSoles(pago.monto)}</strong>{" "}
                {pago.metodo === "EFECTIVO" ? "en efectivo" : "por Yape"}.
              </p>
              {pago.noRecibidoAt && <p className="tz-pago-envio-nota">Le avisamos a la tienda que todavía no lo recibes.</p>}
              <div className="tz-pago-envio-acciones">
                <button type="button" className="tz-contrato-btn" disabled={busy} onClick={() => confirmarPago(false)}>
                  No lo recibí
                </button>
                <button type="button" className="tz-contrato-btn tz-contrato-btn-si" disabled={busy} onClick={() => confirmarPago(true)}>
                  {busy ? <Loader2 size={14} className="tz-spin" /> : <Check size={14} />} Recibí el pago
                </button>
              </div>
              <p className="tz-pago-envio-nota">Al confirmarlo sales directo a la entrega.</p>
            </div>
          )}
          {/* Modelo 20270115100000: paga los productos en la tienda. */}
          {estado === "aceptado" && prod.falta && !prod.pagadoAt && (
            <div className="tz-pago-envio tz-pago-envio-pagado">
              <p>
                🏪 Al llegar, paga <strong>{formatSoles(prod.monto)}</strong> por los productos. Con la confirmación de la
                tienda sales con el pedido.
              </p>
              <div className="tz-pago-envio-acciones">
                <button type="button" className="tz-contrato-btn" disabled={!!pagando} onClick={() => pagueProducto("EFECTIVO")}>
                  {pagando === "EFECTIVO" ? <Loader2 size={14} className="tz-spin" /> : <Banknote size={14} />} Pagué en efectivo
                </button>
                <button type="button" className="tz-contrato-btn tz-contrato-btn-si" disabled={!!pagando} onClick={() => pagueProducto("YAPE")}>
                  {pagando === "YAPE" ? <Loader2 size={14} className="tz-spin" /> : <Smartphone size={14} />} Pagué por Yape
                </button>
              </div>
            </div>
          )}
          {estado === "aceptado" && prod.falta && prod.pagadoAt && (
            <div className={`tz-pago-envio ${prod.noRecibidoAt ? "tz-pago-envio-alerta" : "tz-pago-envio-espera"}`}>
              {prod.noRecibidoAt ? (
                <>
                  <p>
                    ⚠️ La tienda dice que todavía no recibió tu pago de <strong>{formatSoles(prod.monto)}</strong>. Revísalo con
                    ella.
                  </p>
                  <div className="tz-pago-envio-acciones">
                    <button type="button" className="tz-contrato-btn" disabled={!!pagando} onClick={() => pagueProducto("EFECTIVO")}>
                      {pagando === "EFECTIVO" ? <Loader2 size={14} className="tz-spin" /> : <Banknote size={14} />} Pagué en efectivo
                    </button>
                    <button type="button" className="tz-contrato-btn tz-contrato-btn-si" disabled={!!pagando} onClick={() => pagueProducto("YAPE")}>
                      {pagando === "YAPE" ? <Loader2 size={14} className="tz-spin" /> : <Smartphone size={14} />} Pagué por Yape
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Loader2 size={15} className="tz-spin" />
                  <span>
                    Le avisaste que pagaste {formatSoles(prod.monto)} {prod.metodo === "EFECTIVO" ? "en efectivo" : "por Yape"}.
                    Esperando que la tienda lo confirme…
                  </span>
                </>
              )}
            </div>
          )}
          {estado === "aceptado" && prod.requerido && prod.recibidoAt && (
            <>
              <div className="tz-pago-envio tz-pago-envio-pagado">
                <p style={{ margin: 0 }}>
                  <CheckCheck size={14} style={{ verticalAlign: "-2px" }} /> La tienda confirmó tu pago. Ya puedes salir.
                </p>
              </div>
              <button className="tz-scan-btn tz-payment-save" style={{ width: "100%" }} disabled={busy} onClick={marcarRecogido}>
                {busy ? <Loader2 size={16} className="tz-spin" /> : <PackageCheck size={16} />} Salir con el pedido
              </button>
            </>
          )}
          {/* Solo entregas sin cobro de envío ni pago de productos (las de
              antes): con cobro, "Recibí el pago" ya marca el recojo. */}
          {estado === "aceptado" && !pago.falta && !prod.requerido && (
            <button className="tz-scan-btn tz-payment-save" style={{ width: "100%" }} disabled={busy} onClick={marcarRecogido}>
              {busy ? <Loader2 size={16} className="tz-spin" /> : <PackageCheck size={16} />} Pedido recogido
            </button>
          )}

          {estado === "en_ruta" && prod.requerido && (
            <div className="tz-pago-envio tz-pago-envio-espera tz-cobro-cliente">
              {metodoCliente === "EFECTIVO" ? <Banknote size={15} /> : <Smartphone size={15} />}
              <span>
                Cobra al cliente <strong>{formatSoles(cobroCliente)}</strong>
                {pago.tarifa > 0 ? ` (productos ${formatSoles(Number(filaPago.total || 0))} + envío ${formatSoles(pago.tarifa)})` : ""}{" "}
                {{ EFECTIVO: "en efectivo", YAPE: "por Yape", PLIN: "por Plin", OTROS: "por el medio que acuerden" }[metodoCliente] || ""}.
              </span>
            </div>
          )}
          {estado === "en_ruta" && (
            <>
              <button
                className="tz-scan-btn tz-payment-save"
                style={{ width: "100%" }}
                disabled={busy}
                onClick={() => { setMsg(""); setEscaneando(true); }}
              >
                <QrCode size={16} /> Escanear QR y finalizar
                {intentosQr > 0 && !pinDisponible ? ` (intento ${intentosQr + 1}/${MAX_INTENTOS_QR})` : ""}
              </button>

              {pinDisponible && (
                <div className="tz-add-entry" style={{ marginTop: 10 }}>
                  <label className="tz-field-label">
                    <KeyRound size={13} style={{ verticalAlign: "-2px" }} /> PIN del cliente (respaldo)
                  </label>
                  <input
                    className="tz-amount-input"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="______"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  />
                  <div className="tz-add-entry-actions">
                    <button className="tz-scan-btn tz-payment-save" disabled={busy} onClick={onConfirmarPin}>
                      {busy ? <Loader2 size={16} className="tz-spin" /> : <PackageCheck size={16} />} Confirmar entrega
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {msg && <p className="tz-error" style={{ marginTop: 8 }}>{msg}</p>}

        <div className="tz-entrega-chats-btns">
          {CHATS.map(({ hilo, label, icono: Icono }) => (
            <button
              key={hilo}
              type="button"
              className="tz-camera-cancel tz-image-manager-btn"
              onClick={() => {
                onClose();
                window.dispatchEvent(new CustomEvent("tz-abrir-chat-entrega", { detail: { id: entrega.id, hilo } }));
              }}
              style={{ position: "relative" }}
            >
              <Icono size={14} /> {label}
              {noLeidos?.[hilo] > 0 && <span className="tz-badge-dot">{noLeidos[hilo] > 9 ? "+9" : noLeidos[hilo]}</span>}
            </button>
          ))}
        </div>
      </div>

      {escaneando && (
        <EscanerQrModal
          onLeido={onQrLeido}
          onTimeout={onQrTimeout}
          onSinCamara={onSinCamara}
          onCancelar={() => setEscaneando(false)}
        />
      )}
    </div>
  );
}

// Chat de un hilo de la entrega: lo usa Mensajes del conductor ("Tus entregas").
export { Chat as ChatEntregaConductor };
