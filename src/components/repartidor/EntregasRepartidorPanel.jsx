import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import { divIconLuz, marcadorGoogle } from "../RutaNeon";
import MapaGoogle from "../MapaGoogle";
import { decodificarPolilinea, pedirRutas, textoDistancia, textoMinutos, useGoogleMapas } from "../../lib/googleMapas";
import "leaflet/dist/leaflet.css";
import { PackageCheck, Bike, MapPin, Store, Check, X, Loader2, Map as MapIcon, AlertTriangle, ChevronDown } from "lucide-react";
import { useEntregasRepartidor, MAX_REPARTOS } from "../../hooks/useEntregasRepartidor";
import { useEntregaGpsBroadcaster } from "../../hooks/useEntregaGpsBroadcaster";
import { MAPBOX_TILE_URL, MAPBOX_ATTRIBUTION } from "../../lib/mapboxConfig";
import { iconoTienda } from "../../lib/marcadorTienda";
import { MAPA_NIVEL_COLOR } from "../../lib/nivelServicio";
import { supabase } from "../../supabaseClient";
import EntregaActivaModal from "./EntregaActivaModal";
import ReputacionEntrega from "./ReputacionEntrega";
import NombreEntrega from "./NombreEntrega";
import { formatSoles } from "../../utils/format";

// Bandeja de reparto en la pantalla del conductor (ver DELIVERY.md §7).
// Solo se muestra si hay algo que atender: entregas en curso o pedidos
// ofrecidos por la Caja. No mete ruido si no hay nada.
//
// Repartiendo: el conductor sigue recibiendo solicitudes y acepta hasta
// MAX_REPARTOS a la vez (la base lo vuelve a validar). En carrera con un
// pasajero no recibe ni acepta repartos. Los aceptados van del más
// antiguo al más reciente y salen con un deslizamiento al entregarse.

// 1 minuto, igual que la solicitud de carrera del pasajero (y que Caja).
const TIMEOUT_OFERTA_MS = 60000;

// Con su luz y sin círculo, como en el mapa de Google (RutaNeon.jsx).
const SPEC_DESTINO = {
  className: "tz-radar-marker-wrap",
  html: '<span class="tz-radar-marker tz-radar-marker-destino">🚩</span>',
  iconSize: [28, 28],
  iconAnchor: [14, 14], // al centro: la línea de la ruta empieza/termina en el medio
};
const ICONO_DESTINO = divIconLuz(SPEC_DESTINO, "#2be8ff", false);
// Él mismo en el mapa: el ícono de la categoría de su vehículo y la luz de
// su nivel (rpc_conductor_marcador), igual que en el mapa de la entrega.
// Sin ícono configurado: 🚖.
// iconoUrl "cargando": todavía no llegó (no se muestra el 🚖 un momento).
function specYo(iconoUrl, color) {
  const vehiculo = iconoUrl && iconoUrl !== "cargando"
    ? `<img class="tz-radar-marker-mini-img" src="${iconoUrl}" alt="" style="--tz-marker-color:${color}" />`
    : iconoUrl === "cargando"
      ? `<span class="tz-radar-marker" style="--tz-marker-color:${color};visibility:hidden"></span>`
      : `<span class="tz-radar-marker" style="--tz-marker-color:${color}">🚖</span>`;
  return {
    className: "tz-radar-marker-wrap",
    html: `<div class="tz-entrega-marker-group">${vehiculo}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  };
}
// Los mismos íconos del mapa, del tamaño de una letra, para la leyenda y
// los tramos (sin deformar: el logo y el vehículo van con object-fit contain).
function IcoTienda({ tienda }) {
  return (
    <span className="tz-ley-ico is-tienda" aria-hidden="true">
      {tienda?.logo ? <img src={tienda.logo} alt="" /> : "🏪"}
    </span>
  );
}
function IcoDestino() {
  return (
    <span className="tz-ley-ico is-destino" aria-hidden="true">
      🚩
    </span>
  );
}
function IcoYo({ iconoUrl, color }) {
  return (
    <span className="tz-ley-ico is-yo" style={{ "--c": color }} aria-hidden="true">
      {iconoUrl && iconoUrl !== "cargando" ? <img src={iconoUrl} alt="" /> : iconoUrl === "cargando" ? null : "🚖"}
    </span>
  );
}
function iconoYo(iconoUrl, color) {
  return divIconLuz(specYo(iconoUrl, color), color, false);
}

// Vista previa del trayecto — modal tradicional (botón "Ver ruta" junto
// al nombre del cliente lo abre, se cierra con la X o tocando afuera).
// Portal a <body> para superponer TODA la interfaz sin pelearse con el
// z-index/overflow de la tarjeta.
function RutaPreviewModal({ origen, destino, miPos, tienda = null, conductorId = null, onClose }) {
  const puntos = [origen, destino, miPos].filter(Boolean);
  const [marcador, setMarcador] = useState({ iconoUrl: "cargando", nivel: "economico" });
  useEffect(() => {
    if (!conductorId) return undefined;
    let vivo = true;
    supabase.rpc("rpc_conductor_marcador", { p_conductor_id: conductorId }).then(({ data }) => {
      if (!vivo) return;
      if (data && data[0]) setMarcador({ iconoUrl: data[0].icono_url || null, nivel: data[0].nivel_servicio || "economico" });
      else setMarcador((m) => ({ ...m, iconoUrl: null }));
    });
    return () => {
      vivo = false;
    };
  }, [conductorId]);
  const iconoMio = useMemo(
    () => iconoYo(marcador.iconoUrl, MAPA_NIVEL_COLOR[marcador.nivel] || MAPA_NIVEL_COLOR.economico),
    [marcador.iconoUrl, marcador.nivel]
  );
  // La sucursal con el logo del negocio en un círculo (lib/marcadorTienda.js).
  const iconoOrigen = useMemo(
    () => divIconLuz(iconoTienda({ nombre: tienda?.nombre, logo: tienda?.logo, tam: 34 }), "#2be8ff", false),
    [tienda?.nombre, tienda?.logo]
  );
  const centro = miPos || destino || origen || { lat: -12.0464, lng: -77.0428 };

  // Google Maps: la ruta por las calles — tú → la tienda (línea neón) y la
  // tienda → el cliente (punteada), como en el mapa de la entrega.
  const google = useGoogleMapas();
  const usarGoogle = google === "ok";
  const [tramos, setTramos] = useState(null); // { yoTienda, tiendaCliente } con puntos y metros
  const conYo = !!miPos;
  const [falloRuta, setFalloRuta] = useState(false);
  useEffect(() => {
    if (!usarGoogle || !origen || !destino) return undefined;
    let vivo = true;
    pedirRutas(
      supabase,
      miPos ? { origen: miPos, destino, paradas: [origen], trafico: true } : { origen, destino, trafico: true }
    ).then((rutas) => {
      if (!vivo) return;
      setFalloRuta(!rutas?.[0]);
      if (!rutas?.[0]) return;
      const r = rutas[0];
      const t = Array.isArray(r.tramos) && r.tramos.length >= 2 ? r.tramos : null;
      const armar = (x) => (x ? { puntos: decodificarPolilinea(x.polilinea), metros: x.distancia_m, seg: x.duracion_s } : null);
      setTramos(
        t
          ? { yoTienda: armar(t[0]), tiendaCliente: armar(t[1]) }
          : { yoTienda: null, tiendaCliente: armar(r) }
      );
    });
    return () => {
      vivo = false;
    };
    // Se pide de nuevo solo cuando llega tu posición (una vez).
  }, [usarGoogle, origen?.lat, origen?.lng, destino?.lat, destino?.lng, conYo]); // eslint-disable-line react-hooks/exhaustive-deps
  const colorYo = MAPA_NIVEL_COLOR[marcador.nivel] || MAPA_NIVEL_COLOR.economico;
  const marcadoresGoogle = usarGoogle
    ? [
        origen && marcadorGoogle("tienda", origen, iconoTienda({ nombre: tienda?.nombre, logo: tienda?.logo, tam: 34 }), "#2be8ff", true, 1),
        destino && marcadorGoogle("destino", destino, SPEC_DESTINO, "#2be8ff", true, 1),
        miPos && marcadorGoogle("yo", miPos, specYo(marcador.iconoUrl, colorYo), colorYo, true, 3),
      ].filter(Boolean)
    : [];
  const lineaPrincipal = tramos ? tramos.yoTienda?.puntos || tramos.tiendaCliente?.puntos : null;
  const lineaPrevia = tramos?.yoTienda ? tramos.tiendaCliente?.puntos : null;

  return createPortal(
    <div className="tz-ruta-preview-backdrop">
      <div className="tz-ruta-preview-card" onClick={(e) => e.stopPropagation()}>
        <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
          <X size={18} />
        </button>
        {usarGoogle ? (
          <div className="tz-ruta-preview-map tz-ruta-preview-gm">
            <MapaGoogle
              className="tz-ruta-preview-gm-mapa"
              centro={centro}
              zoom={14}
              marcadores={marcadoresGoogle}
              ruta={lineaPrincipal}
              previa={lineaPrevia}
              color="#2be8ff"
              encuadre={puntos}
              modoEncuadre="nuevos"
            />
            {!tramos && falloRuta && (
              <div className="tz-gm-eta tz-gm-trazando">No se pudo trazar la ruta: mira los puntos en el mapa.</div>
            )}
            {!tramos && !falloRuta && origen && destino && (
              <div className="tz-gm-eta tz-gm-trazando">
                <Loader2 size={12} className="tz-spin" /> Trazando la ruta…
              </div>
            )}
          </div>
        ) : (
        <MapContainer
          center={[centro.lat, centro.lng]}
          zoom={14}
          className="tz-ruta-preview-map"
          zoomControl={false}
          attributionControl={false}
        >
          <AjustarVistaPreview puntos={puntos} />
          <TileLayer url={MAPBOX_TILE_URL} attribution={MAPBOX_ATTRIBUTION} />
          {origen && <Marker position={[origen.lat, origen.lng]} icon={iconoOrigen} />}
          {destino && <Marker position={[destino.lat, destino.lng]} icon={ICONO_DESTINO} />}
          {miPos && <Marker position={[miPos.lat, miPos.lng]} icon={iconoMio} />}
        </MapContainer>
        )}
        {tramos && (
          <div className="tz-ruta-preview-tramos">
            {tramos.yoTienda && (
              <span>
                <IcoYo iconoUrl={marcador.iconoUrl} color={colorYo} /> → <IcoTienda tienda={tienda} />{" "}
                <b>{textoDistancia(tramos.yoTienda.metros)}</b>
                {tramos.yoTienda.seg ? ` · ${textoMinutos(tramos.yoTienda.seg)}` : ""}
              </span>
            )}
            {tramos.tiendaCliente && (
              <span>
                <IcoTienda tienda={tienda} /> → <IcoDestino /> <b>{textoDistancia(tramos.tiendaCliente.metros)}</b>
                {tramos.tiendaCliente.seg ? ` · ${textoMinutos(tramos.tiendaCliente.seg)}` : ""}
              </span>
            )}
          </div>
        )}
        <div className="tz-ruta-preview-caption">
          <span className={origen ? "" : "tz-ruta-preview-faltante"}>
            <IcoTienda tienda={tienda} /> Sucursal{!origen && " (sin coordenadas)"}
          </span>
          {" · "}
          <span className={destino ? "" : "tz-ruta-preview-faltante"}>
            <IcoDestino /> Entrega{!destino && " (sin coordenadas)"}
          </span>
          {" · "}
          <span className={miPos ? "" : "tz-ruta-preview-faltante"}>
            <IcoYo iconoUrl={marcador.iconoUrl} color={colorYo} /> Tu posición{!miPos && " (ubicando…)"}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}

function AjustarVistaPreview({ puntos }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const v = puntos.filter(Boolean);
    if (v.length >= 2) map.fitBounds(v.map((p) => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 16 });
    else if (v.length === 1) map.setView([v[0].lat, v[0].lng], 15);
  }, [puntos, map]);
  return null;
}

export default function EntregasRepartidorPanel({
  conductorId,
  datos,
  enCarrera = false,
  onEntregado,
  onVerPedido,
  mensajeVacio,
}) {
  // `datos`: el mismo useEntregasRepartidor ya abierto por la página (así
  // no hay dos sondeos); sin él, el panel abre el suyo.
  const propio = useEntregasRepartidor(datos ? null : conductorId);
  const {
    reasignada,
    cerrarReasignada,
    ofertas,
    entregasActivas,
    loading,
    error,
    aceptar,
    rechazar,
    expirarOferta,
    avanzar,
    finalizar,
    mensajesNuevos,
    marcarMensajesVistos,
    noLeidos,
    refresh,
  } = datos || propio;
  const lleno = entregasActivas.length >= MAX_REPARTOS;
  const bloqueado = enCarrera || lleno;

  // Entregas que se acaban de concretar: se siguen dibujando un momento
  // con la animación de salida y las de abajo suben.
  const [saliendo, setSaliendo] = useState([]);
  const previasRef = useRef(null);
  useEffect(() => {
    const previas = previasRef.current;
    previasRef.current = entregasActivas;
    if (!previas) return;
    const ids = new Set(entregasActivas.map((e) => e.id));
    const idas = previas.filter((e) => !ids.has(e.id));
    if (idas.length === 0) return;
    setSaliendo((s) => [...s.filter((x) => !idas.some((i) => i.id === x.id)), ...idas]);
    setTimeout(() => setSaliendo((s) => s.filter((x) => !idas.some((i) => i.id === x.id))), 700);
  }, [entregasActivas]);
  const listaEntregas = [
    ...entregasActivas.map((e) => ({ e, sale: false })),
    ...saliendo.filter((x) => !entregasActivas.some((e) => e.id === x.id)).map((e) => ({ e, sale: true })),
  ].sort((a, b) => new Date(a.e.aceptado_at || 0) - new Date(b.e.aceptado_at || 0));
  const [abiertaId, setAbiertaId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [aviso, setAviso] = useState("");

  // Vista previa de ruta — modal tradicional, oferta_id visible o null.
  const [verRutaId, setVerRutaId] = useState(null);
  const [miPos, setMiPos] = useState(null);

  const abrirVistaRuta = (ofertaId) => {
    setVerRutaId(ofertaId);
    if (!miPos && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setMiPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
      );
    }
  };
  const cerrarVistaRuta = () => setVerRutaId(null);

  // Transmite el GPS del repartidor a TODAS sus entregas activas a la vez.
  useEntregaGpsBroadcaster(
    entregasActivas.map((e) => e.id),
    conductorId
  );

  // Cuando llega una oferta de reparto NUEVA, mostrar el mismo pantallazo
  // intrusivo de "¡Alguien necesita tu servicio!" que ya se usa para las
  // señas de un pasajero (ver alertaSenas en ConductorPage.jsx).
  const [alertaOferta, setAlertaOferta] = useState(false);
  // «Ver pedido»: la petición más nueva se muestra (baja hasta ella) y
  // parpadea dos veces para que se note cuál es.
  const [resaltada, setResaltada] = useState(null);
  useEffect(() => {
    if (!resaltada) return undefined;
    const t1 = setTimeout(() => {
      document.querySelector(`[data-oferta="${resaltada}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 260);
    const t2 = setTimeout(() => setResaltada(null), 2600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [resaltada]);
  const ofertasVistasRef = useRef(new Set());
  const hidratadoRef = useRef(false);
  useEffect(() => {
    // Clave por oferta + hora de envío: si el negocio vuelve a mandarle
    // la petición (misma fila, created_at nuevo) cuenta como NUEVA y el
    // pantallazo vuelve a salir.
    const ids = ofertas.map((o) => `${o.oferta_id}:${o.oferta_creada_at || ""}`);
    if (!hidratadoRef.current) {
      // Primera pasada (abrió la app, recargó, volvió desde el aviso):
      // lo que ya había no se repite, salvo una petición recién llegada
      // que todavía puede responder.
      hidratadoRef.current = true;
      ids.forEach((id) => ofertasVistasRef.current.add(id));
      const fresca = ofertas.some(
        (o) => o.oferta_creada_at && Date.now() - new Date(o.oferta_creada_at).getTime() < 25000
      );
      if (fresca && !bloqueado) setAlertaOferta(true);
      return;
    }
    if (bloqueado) {
      ids.forEach((id) => ofertasVistasRef.current.add(id));
      return;
    }
    const hayNueva = ids.some((id) => !ofertasVistasRef.current.has(id));
    ids.forEach((id) => ofertasVistasRef.current.add(id));
    if (hayNueva) setAlertaOferta(true);
  }, [ofertas, bloqueado]);

  // Reloj de 30s por oferta: tick cada 250ms (solo mientras hay ofertas
  // pendientes) para la barra verde regresiva, y dispara la expiración
  // automática apenas una llega a 0 — una sola vez por oferta (ref con
  // los ids ya expirados, el poll de refresh() igual la va a traer con
  // estado 'pendiente' un ratito hasta que el RPC la cierre).
  const [ahora, setAhora] = useState(() => Date.now());
  const expirandoRef = useRef(new Set());
  useEffect(() => {
    if (ofertas.length === 0) return undefined;
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(t);
  }, [ofertas.length]);
  useEffect(() => {
    ofertas.forEach((o) => {
      if (!o.oferta_creada_at) return;
      // Clave por oferta_id + su propio 'created_at': al reofertar a
      // alguien que ya había rechazado/expirado, la fila es la MISMA
      // (mismo oferta_id, upsert) pero con un created_at NUEVO — sin
      // esto, una vez expirada una vez, este cliente nunca la volvía a
      // chequear (quedaba "marcada" para siempre por su id solo).
      const clave = `${o.oferta_id}:${o.oferta_creada_at}`;
      if (expirandoRef.current.has(clave)) return;
      const transcurrido = ahora - new Date(o.oferta_creada_at).getTime();
      if (transcurrido >= TIMEOUT_OFERTA_MS) {
        expirandoRef.current.add(clave);
        expirarOferta(o.oferta_id, o.entrega_id);
      }
    });
  }, [ahora, ofertas, expirarOferta]);

  // (Todos los hooks van ANTES de los return de abajo: si no, al llegar la
  // primera solicitud React veía más hooks y tumbaba la app → pantalla negra.)
  // Barras de solicitud: cuál está desplegada y cuáles salen por la
  // izquierda al rechazarlas (las demás vuelven a su lugar con resorte).
  const [ofertaAbierta, setOfertaAbierta] = useState(null);
  const [rechazando, setRechazando] = useState(() => new Set());
  useEffect(() => {
    if (!ofertaAbierta) return undefined;
    // Al desplegarla, la pantalla baja hasta ver los botones.
    const t = setTimeout(
      () => document.querySelector(`[data-oferta="${ofertaAbierta}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
      380
    );
    return () => clearTimeout(t);
  }, [ofertaAbierta]);

  // `mensajeVacio`: en el panel Delivery del conductor el espacio queda
  // reservado con ese aviso en vez de desaparecer.
  const vacio = mensajeVacio ? <p className="tz-reparto-vacio">{mensajeVacio}</p> : null;
  // La tienda le quitó el pedido para dárselo a otro (no llegó / demora).
  // Va también con el panel vacío: si era su único pedido, antes el aviso
  // recién salía cuando le llegaba otra petición.
  // Los avisos y modales van a document.body: dentro del panel quedaban
  // encerrados bajo la cabecera (y la pantalla se veía negra).
  const avisoReasignada =
    reasignada &&
    createPortal(
        <div className="tz-modal-backdrop tz-senas-fondo" key={reasignada.id}>
          <div className="tz-senas-alert tz-reasignada" onClick={(e) => e.stopPropagation()}>
            <span className="tz-senas-alert-icon" aria-hidden="true">
              🔁
            </span>
            <h2>{reasignada.sucursal} reasignó el pedido</h2>
            <p className="tz-reasignada-txt">Se lo dio a otro repartidor: ya no tienes que recogerlo.</p>
            <button type="button" className="tz-scan-btn tz-senas-alert-btn" onClick={cerrarReasignada}>
              Entendido
            </button>
          </div>
        </div>
     ,
      document.body
    );
  const nada = listaEntregas.length === 0 && (ofertas.length === 0 || enCarrera);
  const conAviso = (x) => (avisoReasignada ? <>{x}{avisoReasignada}</> : x);
  if (loading && nada) return conAviso(vacio);
  if (error) return conAviso(vacio);
  if (nada) return conAviso(vacio);

  const onAceptar = async (id) => {
    setBusyId(id);
    setAviso("");
    const r = await aceptar(id);
    setBusyId(null);
    if (r.status === "ya_tomada") setAviso("Otro repartidor tomó ese pedido primero.");
    else if (r.status === "limite_repartos") {
      setAviso(`Ya llevas ${MAX_REPARTOS} pedidos: entrega alguno para aceptar otro.`);
    } else if (r.status === "conductor_en_carrera") {
      setAviso("Estás en carrera: termina el viaje para aceptar repartos.");
    } else if (r.status === "saldo_insuficiente") {
      setAviso("Tu saldo para repartos no alcanza para pagar este pedido en la tienda.");
    } else if (r.status && r.status !== "ok") setAviso(`No se pudo aceptar (${r.status}).`);
  };

  const rechazarConSalida = (oferta) => {
    // Su alto actual: desde ahí se pliega (las de abajo suben con resorte).
    const el = document.querySelector(`[data-oferta="${oferta.oferta_id}"]`);
    if (el) el.style.setProperty("--alto", `${el.offsetHeight}px`);
    setRechazando((prev) => new Set(prev).add(oferta.oferta_id));
    setTimeout(async () => {
      await onRechazar(oferta);
      setRechazando((prev) => {
        const n = new Set(prev);
        n.delete(oferta.oferta_id);
        return n;
      });
    }, 420);
  };

  const onRechazar = async (oferta) => {
    setBusyId(oferta.oferta_id);
    setAviso("");
    await rechazar(oferta.oferta_id, oferta.entrega_id);
    setBusyId(null);
  };

  const entregaAbierta = entregasActivas.find((e) => e.id === abiertaId) || null;
  const ofertaConRuta = ofertas.find((o) => o.oferta_id === verRutaId) || null;

  return (
    <section className="tz-method-history" style={{ marginTop: 18 }}>
      <span className="tz-method-history-label">
        <Bike size={14} style={{ verticalAlign: "-2px", marginRight: 4 }} /> Reparto
        {entregasActivas.length > 0 && ` · ${entregasActivas.length}/${MAX_REPARTOS}`}
      </span>

      {listaEntregas.map(({ e: entrega, sale }) => (
        <div key={entrega.id} className={`tz-entrega-item ${sale ? "is-saliendo" : ""}`}>
        <button
          type="button"
          className="tz-scan-btn tz-payment-save"
          disabled={sale}
          onClick={() => {
            setAbiertaId(entrega.id);
            marcarMensajesVistos?.(entrega.id);
          }}
          style={{ width: "100%", justifyContent: "space-between", position: "relative" }}
        >
          {(mensajesNuevos?.has(entrega.id) || noLeidos?.[entrega.id]?.total > 0) && !sale && (
            <span className="tz-chat-unread-dot" aria-label="Mensaje nuevo" />
          )}
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {/* Ya aceptado: sin estrellas ni etiquetas (solo sirven para
                decidir en la oferta). */}
            <PackageCheck size={16} /> Entrega en curso · {entrega.cliente_nombre || "Cliente"}
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {entrega.caja_sucursal && (
              <span className="tz-entrega-badge tz-entrega-badge-sucursal">{entrega.caja_sucursal}</span>
            )}
            <span className={`tz-entrega-badge tz-entrega-badge-${sale ? "entregado" : entrega.estado}`}>
              {sale ? "entregado" : entrega.estado.replace("_", " ")}
            </span>
          </span>
        </button>
        </div>
      ))}

      {lleno && !enCarrera && ofertas.length > 0 && (
        <p className="tz-camera-note" style={{ marginTop: 8, textAlign: "center" }}>
          Llevas {MAX_REPARTOS} pedidos: entrega alguno para recibir más solicitudes.
        </p>
      )}

      {!bloqueado &&
        ofertas.map((o) => {
          const transcurrido = o.oferta_creada_at ? ahora - new Date(o.oferta_creada_at).getTime() : 0;
          const pct = Math.max(0, Math.min(1, 1 - transcurrido / TIMEOUT_OFERTA_MS));
          const tieneRuta = (o.entrega_lat && o.entrega_lng) || o.origen_lat != null;
          const abierta = ofertaAbierta === o.oferta_id;
          const sale = rechazando.has(o.oferta_id);
          return (
            <div
              key={o.oferta_id}
              data-oferta={o.oferta_id}
              className={`tz-oferta-slot ${abierta ? "is-abierta" : ""} ${sale ? "is-rechazada" : ""} ${resaltada === o.oferta_id ? "is-resaltada" : ""}`}
            >
              {/* Barra oscura del largo de «Entrega en curso»: el relleno se
                  vacía con el tiempo que queda; tocarla despliega el detalle. */}
              <button
                type="button"
                className="tz-oferta-barra"
                style={{ "--pct": pct }}
                aria-expanded={abierta}
                onClick={() => setOfertaAbierta((v) => (v === o.oferta_id ? null : o.oferta_id))}
              >
                <span className="tz-oferta-barra-txt">
                  <Bike size={16} /> Solicitud de reparto · {o.caja_sucursal || "Negocio"}
                </span>
                <span className="tz-oferta-barra-der">
                  {o.tarifa != null && <b>{formatSoles(o.tarifa)}</b>}
                  <ChevronDown size={16} className="tz-oferta-barra-flecha" />
                </span>
              </button>
              <div className="tz-oferta-detalle">
                <div className="tz-oferta-detalle-in">
                  <div className="tz-add-entry tz-oferta-card">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, margin: "0 0 4px" }}>
                      <p className="tz-nombre-rep" style={{ margin: 0, fontWeight: 600 }}>
                        <NombreEntrega entregaId={o.entrega_id} tipo="cliente" nombre={o.cliente_nombre || "Cliente"} detalle={o.direccion_entrega || null} />
                        <ReputacionEntrega entregaId={o.entrega_id} tipo="cliente" />
                      </p>
                      {tieneRuta && (
                        <button
                          type="button"
                          className="tz-oferta-ruta-btn"
                          aria-label="Ver ruta"
                          title="Ver ruta"
                          onClick={() => abrirVistaRuta(o.oferta_id)}
                        >
                          <MapIcon size={13} /> Ver ruta
                        </button>
                      )}
                    </div>
                    <p className="tz-camera-note" style={{ margin: "0 0 3px", display: "flex", gap: 6 }}>
                      <MapPin size={13} /> {o.direccion_entrega || "Sin dirección"}
                    </p>
                    <p className="tz-camera-note" style={{ margin: "0 0 3px", display: "flex", gap: 6 }}>
                      <Store size={13} />{" "}
                      <NombreEntrega entregaId={o.entrega_id} tipo="negocio" nombre={o.caja_sucursal || "Sucursal"} foto={o.caja_logo_url || null} />
                      <ReputacionEntrega entregaId={o.entrega_id} tipo="negocio" />
                    </p>
                    {o.total != null && (
                      <p className="tz-camera-note" style={{ margin: "0 0 3px" }}>
                        Pagas en la tienda: {formatSoles(o.total)}
                      </p>
                    )}
                    {o.tarifa != null && (
                      <p className="tz-camera-note" style={{ margin: "0 0 6px", color: "var(--green)", fontWeight: 700 }}>
                        💰 Tarifa de envío: {formatSoles(o.tarifa)}
                      </p>
                    )}
                    <div className="tz-add-entry-actions">
                      <button className="tz-camera-cancel" disabled={busyId === o.oferta_id || sale} onClick={() => rechazarConSalida(o)}>
                        <X size={15} /> Rechazar
                      </button>
                      <button
                        className="tz-scan-btn tz-payment-save"
                        disabled={busyId === o.oferta_id || sale}
                        onClick={() => onAceptar(o.oferta_id)}
                      >
                        {busyId === o.oferta_id ? <Loader2 size={15} className="tz-spin" /> : <Check size={15} />} Aceptar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

      {aviso && <p className="tz-error" style={{ marginTop: 6 }}>{aviso}</p>}

      {createPortal(
        <>
      {entregaAbierta && (
        <EntregaActivaModal
          entrega={entregaAbierta}
          conductorId={conductorId}
          avanzar={avanzar}
          finalizar={finalizar}
          onEntregado={onEntregado}
          noLeidos={noLeidos?.[entregaAbierta.id]}
          onClose={() => {
            setAbiertaId(null);
            refresh?.();
          }}
        />
      )}

      {avisoReasignada}

      {alertaOferta && !bloqueado && (
        <div className="tz-modal-backdrop tz-senas-fondo">
          <div className="tz-senas-alert" onClick={(e) => e.stopPropagation()}>
            <span className="tz-senas-alert-icon" aria-hidden="true">
              🙋‍♂️
            </span>
            <h2>¡Alguien necesita tu servicio!</h2>
            <button
              type="button"
              className="tz-scan-btn tz-senas-alert-btn"
              onClick={() => {
                setAlertaOferta(false);
                const nueva = [...ofertas].sort(
                  (x, y) => new Date(y.oferta_creada_at || 0).getTime() - new Date(x.oferta_creada_at || 0).getTime()
                )[0];
                if (nueva) {
                  setResaltada(nueva.oferta_id);
                  setOfertaAbierta(nueva.oferta_id);
                }
                onVerPedido?.();
              }}
            >
              Ver pedido
            </button>
          </div>
        </div>
      )}

      {ofertaConRuta && (
        <RutaPreviewModal
          origen={ofertaConRuta.origen_lat != null ? { lat: Number(ofertaConRuta.origen_lat), lng: Number(ofertaConRuta.origen_lng) } : null}
          destino={
            ofertaConRuta.entrega_lat && ofertaConRuta.entrega_lng
              ? { lat: Number(ofertaConRuta.entrega_lat), lng: Number(ofertaConRuta.entrega_lng) }
              : null
          }
          miPos={miPos}
          conductorId={conductorId}
          tienda={{ nombre: ofertaConRuta.caja_sucursal, logo: ofertaConRuta.caja_logo_url }}
          onClose={cerrarVistaRuta}
        />
      )}
        </>,
        document.body
      )}
    </section>
  );
}
