import { useEffect, useState } from "react";
import { X, UserRound, ArrowLeft } from "lucide-react";
import {
  useChatMensajes,
  REMITENTE_PASAJERO,
  TIPO_MENSAJE_OFERTA,
  ESTADO_OFERTA_PENDIENTE,
  ESTADO_OFERTA_ACEPTADA,
  ESTADO_OFERTA_EN_TRANSITO,
} from "../hooks/useChatMensajes";
import { MAPA_NIVEL_COLOR } from "../lib/nivelServicio";
import ChatWindow from "./ChatWindow";
import { ComponerSolicitud } from "./SolicitudViaje";
import ReputacionDe from "./ReputacionDe";
import ChatErrorBoundary from "./ChatErrorBoundary";
import TarjetaPersona from "./amigos/TarjetaPersona";
import TarjetaConductor from "./TarjetaConductor";

// El hook (y todo lo que puede fallar) vive DENTRO de este componente
// interno a propósito — es el que ChatErrorBoundary envuelve más
// abajo. Si `useChatMensajes` se llamara en el componente exportado
// (afuera del boundary), un error en su efecto de Realtime escaparía
// sin que el boundary lo vea — exactamente el bug que tuvo
// ConductorChatInboxModal.jsx.
//
// Automatización contextual: el botón manual "¡Hacer Señas!" (logo en
// la cabecera) se eliminó por completo — ahora CADA chat que se abre
// manda su primer mensaje solo, apenas se monta, con un texto que
// depende del estado ACTUAL del conductor (ver ESTADO_CONDUCTOR_ACTIVO
// más abajo). Esto es posible porque HomePage.jsx ya no deja abrir un
// chat sin que el pasajero haya elegido un `destino` primero (Bloqueo
// Estricto de Pasajeros Sin Destino) — así que acá `destino` siempre
// llega con datos reales.
// `onVolver`: abierto dentro de Mensajes — flecha para volver a la lista
// (como los demás chats de Mensajes).
export function ChatModalContenido({ conductor, pasajeroId, destino, autoContactar, categorias = [], onClose, onLimpiarDestino, onVolver = null, chatCerradoMotivo = null }) {
  // Panel de Categorías e Íconos: se resuelve ACÁ (no en HomePage.jsx)
  // por el mismo motivo que RadarGlobal.jsx lo hace en su propio
  // `.map()` — mantiene la búsqueda pegada a donde se usa
  // `conductor.categoria_id`, en vez de pasar un valor ya resuelto de
  // más arriba.
  const iconoCategoriaUrl = categorias.find((cat) => cat.id === conductor.categoria_id)?.icono_url || null;
  const {
    mensajes,
    loading,
    otroEscribiendo,
    enviarMensaje,
    responderOferta,
    marcarPasajeroRecogido,
    cancelarViaje,
    finalizarViaje,
    marcarFinDeViaje,
    notificarEscribiendo,
    marcarLeidoPorPasajero,
    cancelarSolicitud,
    vencerSolicitudes,
  } = useChatMensajes(conductor.id, pasajeroId);

  // Checks de Lectura (Fase 6): al abrir este chat, todo lo que mandó
  // el conductor queda "leído" — mismo momento exacto en que
  // ConductorChatInboxModal.jsx hace lo simétrico del otro lado.
  // Y también con el chat ya abierto: cada mensaje nuevo del conductor
  // se marca leído al llegar (si la pestaña está a la vista), así sus ✓✓
  // se ponen azules en vivo — antes solo se marcaba al abrir el chat.
  const hayNoLeidos = (mensajes ?? []).some((m) => m?.remitente === "conductor" && !m?.leido);
  useEffect(() => {
    if (!hayNoLeidos && mensajes) return undefined;
    const marcar = () => {
      if (document.visibilityState === "visible") marcarLeidoPorPasajero?.();
    };
    marcar();
    document.addEventListener("visibilitychange", marcar);
    return () => document.removeEventListener("visibilitychange", marcar);
  }, [marcarLeidoPorPasajero, hayNoLeidos, mensajes]);

  // Viaje con precio fijo: elegido el conductor en el Radar (con destino),
  // al final del chat aparece la solicitud para enviar (recojo, ruta, precio
  // y gemas). No aparece si ya hay una solicitud esperando o un viaje con él,
  // si el vehículo está lleno o si el pasajero viaja con otro conductor.
  const lista = mensajes ?? [];
  const ultimaSolicitud = [...lista].reverse().find((m) => m?.tipo === TIPO_MENSAJE_OFERTA && m?.remitente === REMITENTE_PASAJERO);
  const solicitudViva =
    ultimaSolicitud &&
    [ESTADO_OFERTA_PENDIENTE, ESTADO_OFERTA_ACEPTADA, ESTADO_OFERTA_EN_TRANSITO].includes(ultimaSolicitud.estado_oferta);
  const ofertaVieja = [...lista]
    .reverse()
    .find((m) => m?.tipo === TIPO_MENSAJE_OFERTA && m?.remitente !== REMITENTE_PASAJERO && [ESTADO_OFERTA_PENDIENTE, ESTADO_OFERTA_ACEPTADA, ESTADO_OFERTA_EN_TRANSITO].includes(m.estado_oferta));
  const cupoLleno = (conductor.asientos_ocupados ?? 0) >= (conductor.asientos_totales ?? 4);
  const mostrarBorrador = autoContactar && !!destino && !loading && !solicitudViva && !ofertaVieja && !chatCerradoMotivo && !cupoLleno;
  const colorNivel = MAPA_NIVEL_COLOR[conductor.nivel_servicio] || MAPA_NIVEL_COLOR.economico;
  // Tocar su foto o su nombre: su tarjeta (estrellas, solicitud de amistad).
  const [verTarjeta, setVerTarjeta] = useState(false);

  return (
    <>
      {/* Misma cabecera que el chat del conductor (foto, nombre y
          estrellas; la etiqueta abajo; placa y estado). */}
      <div className="tz-chatfijo-cabecera">
        {onVolver && (
          <button type="button" className="tz-chatfijo-volver" onClick={onVolver} aria-label="Volver a los chats">
            <ArrowLeft size={16} />
          </button>
        )}
        <button type="button" className="tz-chat-cab-persona" onClick={() => setVerTarjeta(true)} aria-label={`Ver la tarjeta de ${conductor.nombre}`}>
          {conductor.foto_url ? (
            <img src={conductor.foto_url} alt="" className="tz-chat-cara" />
          ) : (
            <span className="tz-chat-sticker">
              <UserRound size={26} />
            </span>
          )}
        </button>
        {/* Nombre | estrellas; abajo: placa | etiqueta (centrada bajo las estrellas). */}
        <span className="tz-chat-cab-datos">
          {/* El nombre despliega su ficha (como el del repartidor en Caja). */}
          <strong className="tz-chat-cab-nombre-btn">
            <TarjetaConductor conductorId={conductor.id} nombre={conductor.nombre} soloNombre como="span" />
          </strong>
          <span className="tz-chat-cab-estrellas">
            <ReputacionDe tipo="conductor" id={conductor.id} tamano="chico" mostrar="estrellas" />
          </span>
          <small>{conductor.placa ? `Placa ${conductor.placa}` : ""}</small>
          <span className="tz-chat-cab-etiqueta">
            <ReputacionDe tipo="conductor" id={conductor.id} tamano="chico" mostrar="etiquetas" />
          </span>
        </span>
      </div>
      {verTarjeta && (
        <TarjetaPersona
          tipo="conductor"
          id={conductor.id}
          nombre={conductor.nombre}
          foto={conductor.foto_url}
          detalle={conductor.placa ? `Placa ${conductor.placa}` : null}
          enLinea={conductor.estado === "activo"}
          usuarioId={pasajeroId}
          onClose={() => setVerTarjeta(false)}
        />
      )}

      {cupoLleno && autoContactar && !solicitudViva && (
        <p className="tz-error" style={{ marginTop: 0 }}>
          ⚠️ Este vehículo se llenó justo ahora — ya no tiene asientos disponibles. Cerrá este chat y elegí
          otro en el Radar.
        </p>
      )}

      <ChatWindow
        mensajes={mensajes ?? []}
        loading={loading}
        remitentePropio={REMITENTE_PASAJERO}
        // Lógica de Negocio: "Tonazo" lo necesita para bloquearse sin
        // destino elegido (ver ChatWindow.jsx) — puede llegar null en el
        // flujo manual ("Contactar" de la tarjeta general, autoContactar
        // false), que no lo exige para abrir el chat.
        destino={destino}
        contactoNuevo={autoContactar}
        onEnviar={enviarMensaje}
        onResponderOferta={responderOferta}
        onPasajeroRecogido={marcarPasajeroRecogido}
        onCancelarViaje={cancelarViaje}
        onFinalizarViaje={finalizarViaje}
        onMarcarFinDeViaje={marcarFinDeViaje}
        onCerrarPorCancelacion={onClose}
        onLimpiarDestino={onLimpiarDestino}
        conductorId={conductor.id}
        pasajeroId={pasajeroId}
        nivelServicio={conductor.nivel_servicio}
        iconoCategoriaUrl={iconoCategoriaUrl}
        otroEscribiendo={otroEscribiendo}
        onEscribiendo={notificarEscribiendo}
        onCancelarSolicitud={cancelarSolicitud}
        onVencerSolicitudes={vencerSolicitudes}
        chatCerradoMotivo={chatCerradoMotivo}
        borrador={
          mostrarBorrador ? (
            <ComponerSolicitud
              key={`${destino.lat},${destino.lon}`}
              conductor={conductor}
              destino={destino}
              color={colorNivel}
              iconoCategoriaUrl={iconoCategoriaUrl}
            />
          ) : null
        }
      />
    </>
  );
}

// Reemplaza al viejo "Contactar" (wa.me con el teléfono real del
// conductor) — el pasajero nunca ve el número de nadie, todo pasa por
// `chat_mensajes`. El header usa ChatConductorHeader (compacto: sin
// foto ni descripción, solo Nombre/Placa/Estado — a propósito distinto
// de ConductorPublicCard, para no comerse espacio vertical que le hace
// falta al chat) pero conserva el mismo glow por categoría (oro VIP,
// rosa Premium, cian Ejecutivo) — el Rosado Neón de esta pantalla
// queda afuera, solo en el "shell" del modal (.tz-chat-modal-shell,
// ver Styles.jsx), el botón de enviar y el nombre del hilo, nunca
// pisando el color de categoría de la cabecera. El modal entero es
// flex-column con altura tope (85vh) — SOLO el área de mensajes
// (.tz-chat-window, dentro de ChatWindow.jsx) scrollea; esta cabecera,
// el título "Chat" y el input de escribir quedan fijos.
//
// `conductor` le llega como prop desde HomePage.jsx, que lo deriva en
// vivo de `conductores` (ya suscrito a Realtime) buscándolo por id en
// cada render — no es una copia estática tomada al abrir el chat, así
// que si el conductor cambia de estado mientras el chat está abierto,
// la etiqueta de acá se actualiza sola.
//
// `destino` solo es obligatorio en el flujo automático (autoContactar
// true, viene del Radar) — HomePage.jsx lo exige ahí (ver abrirChat).
// El flujo manual ("Contactar" de la tarjeta general, autoContactar
// false) puede llegar sin destino: no lo necesita, no manda nada solo.
export default function ChatModal({
  conductor,
  pasajeroId,
  destino = null,
  autoContactar = true,
  categorias = [],
  onClose,
  onLimpiarDestino,
  chatCerradoMotivo = null,
}) {
  // Sin conductor no hay nada que mostrar — evita romper el árbol de
  // React leyendo propiedades de undefined si este modal llegara a
  // montarse sin datos todavía listos.
  if (!conductor) return null;

  return (
    <div className="tz-modal-backdrop">
      <div className="tz-modal tz-chat-modal-shell" onClick={(e) => e.stopPropagation()}>
        <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        <div className="tz-payment-modal">
          <ChatErrorBoundary>
            <ChatModalContenido
              conductor={conductor}
              pasajeroId={pasajeroId}
              destino={destino}
              autoContactar={autoContactar}
              categorias={categorias}
              onClose={onClose}
              onLimpiarDestino={onLimpiarDestino}
              chatCerradoMotivo={chatCerradoMotivo}
            />
          </ChatErrorBoundary>
        </div>
      </div>
    </div>
  );
}
