import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TEMAS, temaPermitido } from "./temasDonPeje";
import { createPortal } from "react-dom";
import { X, Plus, Send, Mic, ImagePlus, Camera, ChevronLeft, Volume2, VolumeX, Trash2, Sparkles, Rocket, ShieldCheck, Lock } from "lucide-react";
import PuntosEscribiendo from "../PuntosEscribiendo";
import CamaraFoto from "../chat/CamaraFoto";
import AuraVoz from "../chat/AuraVoz";
import { useEscucha } from "./useEscucha";

// Chat con Don Peje (mismo archivo en Caja Tonazo y Taxi-PE).
//   * Al abrirse, Don Peje "salta" adentro: él mismo (no otro modelo 3D)
//     vuela desde donde estaba hasta la cabecera, se achica y saluda. Piensa mirando
//     hacia arriba, mueve la boca al responder, asiente, y si le mandas una
//     foto se sorprende y la mira. Al cerrar vuela de vuelta y el grande
//     reaparece.
//   * Lo conversado (también lo que le dijiste por micrófono en el globo)
//     queda completo aquí. Fotos: subir o tomar con la cámara propia.
//   * Tocar "DON PEJE" abre los detalles: estado y consumo de la IA, sonido
//     y borrar la conversación.
// Las respuestas las da GuiaDonPeje (`onEnviar`); hasta que llegue la IA,
// entiende órdenes simples.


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

export default function ChatDonPeje({
  historial,
  pensando,
  onEnviar,
  onCerrar,
  onAncla,
  motor,
  onBorrar,
  sonido,
  sinOk = null, // null: sin acciones (no se muestra el ajuste)
  onSinOk = null,
  onSonido,
  escucha,
  ia = null, // uso de la IA del mes (donpeje_ia_mi_uso) o null
  onLeerIa,
  registrarCerrar,
  tema = "plata", // temasDonPeje.js
  onTema = null,
}) {
  const iaConectada = !!ia?.activa;
  // Su plan o membresía no trae consultas (la IA sí está prendida).
  const sinConsultas = !!ia?.ia_global && !iaConectada;
  const mejorar = (destino) => {
    window.dispatchEvent(new CustomEvent("tz-donpeje-mejorar", { detail: { destino } }));
    cerrar();
  };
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

  // Su lugar en la cabecera: el mismo Don Peje (sin cargar otro) vuela
  // hasta aquí y se achica; al cerrar vuelve a su sitio.
  useLayoutEffect(() => {
    const medir = () => {
      const a = anclaRef.current?.getBoundingClientRect();
      if (a) onAncla?.({ x: a.left, y: a.top, w: a.width, h: a.height });
    };
    medir();
    window.addEventListener("resize", medir);
    const saludo = setTimeout(() => motor?.current?.hacer("saludar"), 900);
    return () => {
      window.removeEventListener("resize", medir);
      clearTimeout(saludo);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Dictado del chat: lo dicho queda escrito en la caja para revisarlo y
  // enviarlo (no se manda solo), con el aura de los otros chats.
  const viaVoz = useRef(false);
  const dictado = useEscucha((dicho, motivo) => {
    if (dicho) {
      viaVoz.current = true;
      setTexto((t) => (t.trim() ? `${t.trim()} ${dicho}` : dicho));
      setTimeout(() => inputRef.current?.focus(), 60);
    } else if (motivo) setError(motivo);
  });
  const inputRef = useRef(null);

  const cerrar = () => {
    if (saliendo) return;
    escucha?.escuchando && escucha.cancelar();
    dictado.escuchando && dictado.cancelar();
    setSaliendo(true);
    setTimeout(onCerrar, 280);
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

  // ---- Reacciones (el mismo Don Peje, chiquito en la cabecera).
  const ultimo = historial[historial.length - 1];
  useEffect(() => {
    const m = motor?.current;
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
    onEnviar({ texto: t, imagen: foto, ...(viaVoz.current ? { via: "voz" } : {}) });
    viaVoz.current = false;
    setTexto("");
    setFoto(null);
  };
  const escuchando = dictado.escuchando;
  const alternarDictado = () => {
    setError("");
    if (escucha?.escuchando) escucha.cancelar();
    // Tocar de nuevo termina y deja lo dicho en la caja.
    if (dictado.escuchando) dictado.detener();
    else dictado.iniciar();
  };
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
                onClick={() => {
                  if (vista === "chat") onLeerIa?.();
                  setVista((v) => (v === "chat" ? "detalles" : "chat"));
                }}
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
                      {m.de !== "yo" && (m.mejorar === "plan" || m.mejorar === "membresia") && (
                        <button type="button" className="tz-dp-mejorar" onClick={() => mejorar(m.mejorar)}>
                          <Rocket size={14} /> {m.mejorar === "plan" ? "Mejorar plan" : "Mejorar membresía"}
                        </button>
                      )}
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
                        ref={inputRef}
                        placeholder={escuchando ? "Te escucho…" : "Escríbele a Don Peje…"}
                        value={escuchando ? [texto.trim(), dictado.texto].filter(Boolean).join(" ") : texto}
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
                        onClick={alternarDictado}
                        aria-label={escuchando ? "Terminar de dictar" : "Dictar un mensaje"}
                        title={escuchando ? "Terminar de dictar" : "Dictar"}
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
                    <strong>
                      {iaConectada ? "IA conectada" : sinConsultas ? "Tu plan no trae consultas" : ia ? "IA apagada por ahora" : "IA todavía no conectada"}
                    </strong>
                    <small>
                      {iaConectada
                        ? "Respondo tus preguntas, veo tus fotos y te llevo a cada paso de la guía."
                        : sinConsultas
                          ? "Con más consultas te respondo de todo, leo tus fotos y reviso tus números."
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
                    <b>{ia ? ia.por_voz : porVoz}</b>
                    <small>por voz</small>
                  </span>
                  <span>
                    <b>{ia ? ia.fotos : fotos}</b>
                    <small>fotos</small>
                  </span>
                  <span>
                    <b>{ia ? ia.consultas : 0}</b>
                    <small>consultas a la IA</small>
                  </span>
                </div>
                {(iaConectada || sinConsultas) && <CupoIA ia={ia} onMejorar={mejorar} />}
                {onTema && (
                  <>
                    <p className="tz-dp-titulo">Personaliza a Don Peje</p>
                    <div className="tz-dp-temas" role="radiogroup" aria-label="Tema de Don Peje">
                      {TEMAS.map((t) => {
                        const libre = temaPermitido(t.id, ia?.nivel);
                        const activo = tema === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            role="radio"
                            aria-checked={activo}
                            className={`tz-dp-tema ${activo ? "is-on" : ""} ${libre ? "" : "is-bloqueado"}`}
                            style={{ "--cuerpo": t.cuerpo, "--led": t.led }}
                            onClick={() => (libre ? onTema(t.id) : mejorar(ia?.mejorar === "membresia" ? "membresia" : "plan"))}
                            title={libre ? t.nombre : `${t.nombre}: viene con un plan mayor`}
                          >
                            <span className="tz-dp-tema-muestra" aria-hidden="true">
                              <i />
                            </span>
                            <span className="tz-dp-tema-nombre">{t.nombre}</span>
                            {!libre && (
                              <span className="tz-dp-tema-candado" aria-hidden="true">
                                <Lock size={11} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {TEMAS.some((t) => !temaPermitido(t.id, ia?.nivel)) && (
                      <small className="tz-dp-temas-nota">Los temas con candado vienen con un plan mayor: tócalos para mejorarlo.</small>
                    )}
                  </>
                )}
                <p className="tz-dp-titulo">Ajustes</p>
                <button type="button" className="tz-dp-opcion" onClick={onSonido}>
                  {sonido ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  <span>Sonidos de Don Peje</span>
                  <i className={`tz-dp-interruptor ${sonido ? "is-on" : ""}`} />
                </button>
                {onSinOk && (
                  // Acceso completo: los cambios que le pidas se guardan sin el Ok.
                  <button type="button" className="tz-dp-opcion" onClick={onSinOk}>
                    <ShieldCheck size={16} />
                    <span>
                      Guardar cambios sin preguntarme
                      <small className="tz-dp-opcion-nota" style={{ display: "block", marginTop: 2, fontSize: 11.5, fontWeight: 500, opacity: 0.7 }}>
                        {sinOk ? "Don Peje guarda directo lo que le pidas." : "Te muestra el cambio y espera tu «Guardar»."}
                      </small>
                    </span>
                    <i className={`tz-dp-interruptor ${sinOk ? "is-on" : ""}`} />
                  </button>
                )}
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
      {escuchando && (
        <div className="tz-root">
          <div className="tz-grabacion tz-dp-dictado" aria-live="polite">
            <AuraVoz analizador={dictado.analizador}>
              <Mic size={24} />
            </AuraVoz>
            <p className="tz-grabacion-ayuda">
              {dictado.texto ? "Toca el micrófono al terminar" : "Te escucho…"}
            </p>
          </div>
        </div>
      )}
    </>,
    document.body
  );
}

// Cuánto le queda del mes: consultas y tokens aproximados (los mismos
// números que ve el superadmin al poner el límite).
const miles = (n) => {
  const f = (x) => x.toFixed(1).replace(/\.0$/, "").replace(".", ",");
  return n >= 1e6 ? `${f(n / 1e6)} M` : n >= 1e4 ? `${Math.round(n / 1000)} mil` : n >= 1000 ? `${f(n / 1000)} mil` : `${Math.round(n)}`;
};
const NIVEL = { breve: "respuestas breves", normal: "respuestas normales", detallado: "respuestas detalladas" };
function CupoIA({ ia, onMejorar }) {
  // Desde 0215 el cupo es en TOKENS: cada consulta gasta los que usa.
  const tk = ia.unidad === "tokens";
  const pct = ia.limite > 0 ? Math.min(1, (tk ? ia.tokens : ia.consultas) / ia.limite) : 0;
  const puede = ia.mejorar === "plan" || ia.mejorar === "membresia";
  return (
    <div className="tz-dp-cupo">
      {ia.plan && (
        <small className="tz-dp-cupo-plan">
          {ia.mejorar === "membresia" ? "Membresía" : "Plan"} {ia.plan} · {NIVEL[ia.nivel] || NIVEL.breve}
          {ia.bolsa === "negocio" ? ` · ${tk ? "tokens compartidos" : "consultas compartidas"} con tu negocio` : ""}
        </small>
      )}
      <div className="tz-dp-cupo-fila">
        <strong>{tk ? `${miles(ia.tokens)} de ${miles(ia.limite)} tokens` : `${ia.consultas} de ${ia.limite} consultas`}</strong>
        <small>
          {ia.restantes > 0 ? (tk ? `te alcanzan ≈ ${ia.consultas_aprox} consultas más` : `te quedan ${ia.restantes}`) : "se acabaron este mes"}
        </small>
      </div>
      <div className="tz-dp-cupo-barra">
        <i style={{ transform: `scaleX(${pct})` }} className={pct >= 0.9 ? "is-casi" : ""} />
      </div>
      <small className="tz-dp-cupo-nota">
        {tk
          ? `Llevas ${ia.consultas} consultas este mes. Cada una gasta los tokens que usa: una corta gasta poco y una que revisa tus números, más (≈ ${miles(
              ia.tokens_por_consulta
            )} en promedio; una foto suma ≈ 1 mil). Se renueva el 1 de cada mes.`
          : `≈ ${miles(ia.tokens)} de ${miles(ia.tokens_limite)} tokens · cada consulta ≈ ${miles(
              ia.tokens_por_consulta
            )} tokens (una foto suma ≈ 1 mil). Se renueva el 1 de cada mes.`}
      </small>
      {puede && (
        <button type="button" className="tz-dp-mejorar" onClick={() => onMejorar(ia.mejorar)}>
          <Rocket size={14} /> {ia.mejorar === "plan" ? "Mejorar plan" : "Mejorar membresía"} · {tk ? "más tokens" : "más consultas"} y respuestas más completas
        </button>
      )}
      {ia.mejorar === "admin" && <small className="tz-dp-cupo-nota">¿Necesitas más? Pídele a tu admin que mejore el plan.</small>}
    </div>
  );
}
