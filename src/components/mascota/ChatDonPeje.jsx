import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Plus, Send, Mic, ImagePlus, Camera, ChevronLeft, Volume2, VolumeX, Trash2, Sparkles } from "lucide-react";
import PuntosEscribiendo from "../PuntosEscribiendo";
import CamaraFoto from "../chat/CamaraFoto";

// Chat con Don Peje (mismo archivo en Caja Tonazo y Taxi-PE).
//   * Al abrirse, el Don Peje grande "salta" adentro: un mini Don Peje 3D
//     vuela desde donde estaba hasta la cabecera y saluda. Piensa mirando
//     hacia arriba, mueve la boca al responder, asiente, y si le mandas una
//     foto se sorprende y la mira. Al cerrar vuela de vuelta y el grande
//     reaparece.
//   * Lo conversado (también lo que le dijiste por micrófono en el globo)
//     queda completo aquí. Fotos: subir o tomar con la cámara propia.
//   * Tocar "DON PEJE" abre los detalles: estado y consumo de la IA, sonido
//     y borrar la conversación.
// Las respuestas las da GuiaDonPeje (`onEnviar`); hasta que llegue la IA,
// entiende órdenes simples.

const MINI_W = 66;
const MINI_H = Math.round(MINI_W * 1.15);
const facil = (p) => 1 - (1 - p) ** 3;

// Foto chica (para guardarla en el dispositivo sin llenarlo).
export function comprimirImagen(file, lado = 560) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = reject;
    lector.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const k = Math.min(1, lado / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.72));
      };
      img.src = String(lector.result);
    };
    lector.readAsDataURL(file);
  });
}

const hora = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

// Dónde está el Don Peje grande (aunque esté escondido con transform).
function rectRobot() {
  const el = document.querySelector(".tz-donpeje");
  if (!el) return null;
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
}

export default function ChatDonPeje({
  historial,
  pensando,
  onEnviar,
  onCerrar,
  onRobotVuelve,
  onBorrar,
  sonido,
  onSonido,
  escucha,
  iaConectada = false,
  registrarCerrar,
}) {
  const [vista, setVista] = useState("chat"); // 'chat' | 'detalles'
  const [saliendo, setSaliendo] = useState(false);
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState(null); // dataURL por enviar
  const [menu, setMenu] = useState(false);
  const [camara, setCamara] = useState(false);
  const [error, setError] = useState("");
  const [borrar, setBorrar] = useState(false);
  const fileRef = useRef(null);
  const listaRef = useRef(null);
  const anclaRef = useRef(null);
  const miniRef = useRef(null);
  const lienzoRef = useRef(null);
  const motor = useRef(null);
  const vuelo = useRef(null); // { desde, hacia: 'ancla' | 'robot', inicio, dur, fin }

  // ---- Mini Don Peje 3D.
  useEffect(() => {
    let vivo = true;
    let m = null;
    import("./motorDonPeje.js")
      .then((mod) => mod.crearDonPeje(lienzoRef.current))
      .then((creado) => {
        if (!vivo) return creado.destruir();
        m = creado;
        motor.current = creado;
        creado.redimensionar(MINI_W, MINI_H);
        creado.girar(0.2);
        return null;
      })
      .catch(() => {
        /* sin WebGL: el chat igual funciona */
      });
    return () => {
      vivo = false;
      m?.destruir();
      motor.current = null;
    };
  }, []);

  // Sigue a su lugar en la cabecera (que entra con animación) y hace los
  // vuelos desde / hacia el Don Peje grande.
  useLayoutEffect(() => {
    let cuadro = 0;
    const r0 = rectRobot();
    vuelo.current = r0 ? { desde: r0, hacia: "ancla", inicio: performance.now(), dur: 650, fin: () => motor.current?.hacer("saludar") } : null;
    const paso = () => {
      const a = anclaRef.current?.getBoundingClientRect();
      const el = miniRef.current;
      if (el && a) {
        const ancla = { x: a.left, y: a.top + a.height - MINI_H, w: MINI_W, h: MINI_H };
        let r = ancla;
        const v = vuelo.current;
        if (v) {
          const p = Math.min(1, (performance.now() - v.inicio) / v.dur);
          const e = facil(p);
          const ini = v.hacia === "ancla" ? v.desde : ancla;
          const fin = v.hacia === "ancla" ? ancla : v.desde;
          r = { x: ini.x + (fin.x - ini.x) * e, y: ini.y + (fin.y - ini.y) * e - Math.sin(Math.PI * p) * 40, w: ini.w + (fin.w - ini.w) * e };
          if (p >= 1) {
            vuelo.current = null;
            v.fin?.();
          }
        }
        el.style.transform = `translate(${r.x}px, ${r.y}px) scale(${r.w / MINI_W})`;
      }
      cuadro = requestAnimationFrame(paso);
    };
    paso();
    return () => cancelAnimationFrame(cuadro);
  }, []);

  const cerrar = () => {
    if (saliendo) return;
    escucha?.escuchando && escucha.cancelar();
    setSaliendo(true);
    const r = rectRobot();
    if (!r) {
      onRobotVuelve?.();
      setTimeout(onCerrar, 300);
      return;
    }
    motor.current?.hacer("saltar");
    vuelo.current = { desde: r, hacia: "robot", inicio: performance.now(), dur: 560, fin: onCerrar };
    setTimeout(() => onRobotVuelve?.(), 390);
  };
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  useEffect(() => {
    registrarCerrar?.(() => cerrarRef.current());
    return () => registrarCerrar?.(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = (e) => e.key === "Escape" && cerrarRef.current();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  // ---- Reacciones del mini.
  const ultimo = historial[historial.length - 1];
  useEffect(() => {
    const m = motor.current;
    if (!m) return undefined;
    if (pensando) {
      m.emocion("normal");
      m.mirar(0.55, -0.7); // mirando arriba: "mmm…"
      return undefined;
    }
    m.mirar(0, 0);
    if (!ultimo) return undefined;
    if (ultimo.de === "yo" && ultimo.imagen) {
      m.hacer("sorpresa");
      m.mirar(0, 0.6); // mira la foto
      return undefined;
    }
    if (ultimo.de !== "peje") return undefined;
    m.emocion(ultimo.emocion || "normal");
    m.hacer(ultimo.accion || "asentir");
    // Mueve la boca mientras "dice" la respuesta.
    let i = 0;
    const veces = Math.min(60, Math.ceil((ultimo.texto || "").length / 2.5));
    const t = setInterval(() => {
      i += 1;
      m.hablar(i >= veces ? 0 : 0.3 + Math.random() * 0.6);
      if (i >= veces) clearInterval(t);
    }, 55);
    return () => {
      clearInterval(t);
      m.hablar(0);
    };
  }, [pensando, ultimo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Siempre al último mensaje.
  useLayoutEffect(() => {
    const l = listaRef.current;
    if (l) l.scrollTop = l.scrollHeight;
  }, [historial.length, pensando, vista]);

  // ---- Enviar.
  const elegirFoto = async (file) => {
    setMenu(false);
    setError("");
    if (!file) return;
    try {
      setFoto(await comprimirImagen(file));
    } catch {
      setError("No se pudo abrir esa imagen.");
    }
  };
  const enviar = () => {
    const t = texto.trim();
    if (!t && !foto) return;
    onEnviar({ texto: t, imagen: foto });
    setTexto("");
    setFoto(null);
  };
  const escuchando = !!escucha?.escuchando;
  const activo = texto.trim().length > 0 || !!foto;

  // ---- Detalles (consumo de la IA).
  const ahora = new Date();
  const delMes = historial.filter((m) => {
    const d = new Date(m.t || 0);
    return d.getMonth() === ahora.getMonth() && d.getFullYear() === ahora.getFullYear();
  });
  const preguntas = delMes.filter((m) => m.de === "yo").length;
  const fotos = delMes.filter((m) => m.de === "yo" && m.imagen).length;
  const porVoz = delMes.filter((m) => m.de === "yo" && m.via === "voz").length;

  return createPortal(
    <>
      <div className={`tz-modal-backdrop tz-portal tz-dp-chat-fondo ${saliendo ? "is-saliendo" : ""}`} onClick={cerrar}>
        <div className="tz-modal tz-mensajes-modal tz-dp-chat" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Chat con Don Peje">
          <button className="tz-modal-close" onClick={cerrar} aria-label="Cerrar">
            <X size={18} />
          </button>
          <div className="tz-chatfijo-abierto">
            <div className="tz-chatfijo-cabecera tz-dp-chat-cabecera">
              <span className="tz-dp-mini-ancla" ref={anclaRef} aria-hidden="true" />
              <button
                type="button"
                className="tz-dp-chat-nombre"
                onClick={() => setVista((v) => (v === "chat" ? "detalles" : "chat"))}
                title={vista === "chat" ? "Ver detalles" : "Volver al chat"}
              >
                <strong className="tz-guia-glitch" data-texto="DON PEJE">
                  DON PEJE
                </strong>
                <small>{pensando ? "pensando…" : escuchando ? "te escucha…" : vista === "chat" ? "Tu robot asistente · toca para ver detalles" : "Detalles"}</small>
              </button>
            </div>

            {vista === "chat" ? (
              <>
                <div className="tz-dlv-chat-scroll tz-dp-chat-lista" ref={listaRef}>
                  {historial.length === 0 && (
                    <p className="tz-dlv-chat-empty">Escríbeme, háblame o mándame una foto. Aquí queda todo lo que conversemos.</p>
                  )}
                  {historial.map((m) => (
                    <div key={m.id} className={`tz-dlv-bubble ${m.de === "yo" ? "tz-dlv-bubble-mine" : "tz-dp-burbuja"} tz-dp-entra`}>
                      {m.imagen && <img className="tz-dp-chat-foto" src={m.imagen} alt="Foto enviada" />}
                      {m.texto && <p>{m.texto}</p>}
                      <span className="tz-dlv-bubble-time">
                        {m.via === "voz" && <Mic size={11} />} {hora(m.t)}
                      </span>
                    </div>
                  ))}
                  {pensando && <PuntosEscribiendo quien="Don Peje" />}
                </div>

                <div className="tz-dlv-chat-input">
                  <div className="tz-entrada">
                    {foto && (
                      <div className="tz-entrada-pegada">
                        <span className="tz-entrada-pegada-marco">
                          <img src={foto} alt="Foto por enviar" />
                          <button type="button" className="tz-entrada-pegada-quitar" onClick={() => setFoto(null)} aria-label="Quitar foto">
                            <X size={12} />
                          </button>
                        </span>
                      </div>
                    )}
                    <div className="tz-entrada-campo">
                      <input
                        className="tz-text-input tz-entrada-input"
                        placeholder={escuchando ? "Te escucho…" : "Escríbele a Don Peje…"}
                        value={escuchando ? escucha.texto : texto}
                        readOnly={escuchando}
                        onChange={(e) => setTexto(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && enviar()}
                      />
                      <button
                        type="button"
                        className={`tz-entrada-mas ${menu ? "is-abierto" : ""}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setMenu((v) => !v)}
                        aria-label={menu ? "Cerrar adjuntos" : "Adjuntar"}
                        disabled={escuchando}
                      >
                        <Plus size={18} />
                      </button>
                      {menu && (
                        <div className="tz-entrada-menu">
                          <button type="button" className="tz-entrada-menu-btn" onClick={() => fileRef.current?.click()}>
                            <ImagePlus size={17} /> Subir foto
                          </button>
                          <button
                            type="button"
                            className="tz-entrada-menu-btn"
                            onClick={() => {
                              setMenu(false);
                              if (navigator.mediaDevices?.getUserMedia) setCamara(true);
                              else fileRef.current?.click();
                            }}
                          >
                            <Camera size={17} /> Tomar foto
                          </button>
                        </div>
                      )}
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => {
                          elegirFoto(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </div>
                    {activo && !escuchando ? (
                      <button key="enviar" type="button" className="tz-entrada-accion is-enviar" onClick={enviar} aria-label="Enviar">
                        <Send size={18} />
                      </button>
                    ) : (
                      <button
                        key="mic"
                        type="button"
                        className={`tz-entrada-accion is-mic ${escuchando ? "is-grabando" : ""}`}
                        onClick={() => (escuchando ? escucha.cancelar() : escucha?.iniciar())}
                        aria-label={escuchando ? "Dejar de escuchar" : "Háblale"}
                        title={escuchando ? "Dejar de escuchar" : "Háblale"}
                      >
                        <Mic size={19} />
                      </button>
                    )}
                    {error && <p className="tz-entrada-error">{error}</p>}
                  </div>
                </div>
              </>
            ) : (
              <div className="tz-dp-detalles tz-dp-entra">
                <div className="tz-dp-ia">
                  <Sparkles size={18} />
                  <span>
                    <strong>{iaConectada ? "IA conectada" : "IA todavía no conectada"}</strong>
                    <small>
                      {iaConectada
                        ? "Respondo tus preguntas y puedo hacer tareas por ti."
                        : "Por ahora entiendo órdenes simples (la guía, dormir, siguiente…). Pronto podré responderte de todo y leer tus fotos."}
                    </small>
                  </span>
                </div>
                <p className="tz-dp-titulo">Consumo de este mes</p>
                <div className="tz-dp-cifras">
                  <span>
                    <b>{preguntas}</b>
                    <small>mensajes</small>
                  </span>
                  <span>
                    <b>{porVoz}</b>
                    <small>por voz</small>
                  </span>
                  <span>
                    <b>{fotos}</b>
                    <small>fotos</small>
                  </span>
                  <span>
                    <b>{iaConectada ? "—" : "0"}</b>
                    <small>consultas a la IA</small>
                  </span>
                </div>
                <p className="tz-dp-titulo">Ajustes</p>
                <button type="button" className="tz-dp-opcion" onClick={onSonido}>
                  {sonido ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  <span>Sonidos de Don Peje</span>
                  <i className={`tz-dp-interruptor ${sonido ? "is-on" : ""}`} />
                </button>
                {borrar ? (
                  <div className="tz-dp-borrar">
                    <span>¿Borrar toda la conversación de este dispositivo?</span>
                    <button type="button" className="tz-camera-cancel" onClick={() => setBorrar(false)}>
                      No
                    </button>
                    <button
                      type="button"
                      className="tz-dp-borrar-si"
                      onClick={() => {
                        onBorrar();
                        setBorrar(false);
                      }}
                    >
                      <Trash2 size={14} /> Borrar
                    </button>
                  </div>
                ) : (
                  <button type="button" className="tz-dp-opcion" onClick={() => setBorrar(true)} disabled={!historial.length}>
                    <Trash2 size={16} />
                    <span>Borrar la conversación</span>
                  </button>
                )}
                <button type="button" className="tz-guia-btn is-principal tz-dp-volver" onClick={() => setVista("chat")}>
                  <ChevronLeft size={15} /> Volver al chat
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* El mini Don Peje vive fuera del modal: así puede volar desde / hacia el grande. */}
      <div className="tz-dp-mini" ref={miniRef} style={{ width: MINI_W, height: MINI_H }}>
        <canvas ref={lienzoRef} width={MINI_W} height={MINI_H} />
        <button type="button" className="tz-dp-mini-toque" onClick={() => motor.current?.hacer("molesto")} aria-label="Don Peje" />
      </div>

      {camara && (
        <CamaraFoto
          onFoto={(file) => {
            setCamara(false);
            elegirFoto(file);
          }}
          onCerrar={() => setCamara(false)}
          onFallo={() => {
            setCamara(false);
            setError("No se pudo abrir la cámara. Revisa que la app tenga permiso para usarla.");
          }}
        />
      )}
    </>,
    document.body
  );
}
