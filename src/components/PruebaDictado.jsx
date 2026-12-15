import { useRef, useState } from "react";
import { Mic, AudioLines, Square } from "lucide-react";
import { idiomasDictado, recordarIdiomaDictado, esErrorDeIdioma, AYUDA_RECONOCIMIENTO } from "./mascota/useEscucha";

// Prueba del dictado y del micrófono, sin nada más de la app — MISMO archivo
// en Taxi-PE y Caja (src/components/PruebaDictado.jsx). Va en «Permisos» de
// Configuraciones. Muestra en pantalla lo que responde el teléfono (eventos
// del reconocimiento de voz y nivel del micrófono) para saber si un fallo es
// de la app o del teléfono.

export default function PruebaDictado() {
  const [log, setLog] = useState([]);
  const [activo, setActivo] = useState(null); // "dictado" | "micro" | null
  const [nivel, setNivel] = useState(0);
  const rec = useRef(null);
  const micro = useRef(null);
  const t0 = useRef(0);

  const anotar = (txt) => {
    const ms = Math.round(performance.now() - t0.current);
    setLog((l) => [...l.slice(-14), `${(ms / 1000).toFixed(1)} s · ${txt}`]);
  };

  // Dictado puro: se arranca dentro del mismo click, sin audio ni voz.
  const probarDictado = () => {
    if (activo === "dictado") {
      try {
        rec.current?.stop();
      } catch (e) {
        anotar("stop falló: " + e.message);
      }
      return;
    }
    t0.current = performance.now();
    setLog([]);
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return anotar("❌ Este navegador no tiene dictado (SpeechRecognition)");
    const r = new R();
    const idiomas = idiomasDictado();
    let i = 0;
    let otro = false;
    r.lang = idiomas[0];
    anotar(`página segura: ${window.isSecureContext ? "sí" : "NO"} · ${location.host}`);
    anotar(`idioma ${r.lang}`);
    r.interimResults = true;
    r.continuous = false;
    r.onstart = () => anotar("▶️ start: arrancó");
    r.onaudiostart = () => {
      recordarIdiomaDictado(r.lang);
      anotar(`🎙️ audiostart: tiene el micrófono (idioma ${r.lang}, guardado para Don Peje)`);
    };
    r.onsoundstart = () => anotar("🔊 soundstart: oye sonido");
    r.onspeechstart = () => anotar("🗣️ speechstart: oye voz");
    r.onresult = (e) => {
      const t = Array.from(e.results).map((x) => x[0].transcript).join(" ");
      anotar(`📝 result${e.results[e.results.length - 1]?.isFinal ? " (final)" : ""}: «${t}»`);
    };
    r.onnomatch = () => anotar("nomatch: no entendió");
    r.onerror = (e) => {
      anotar(`❌ error: ${e.error}${e.message ? " — " + e.message : ""}`);
      if (esErrorDeIdioma(e.error, e.message) && i < idiomas.length - 1) {
        otro = true;
        setTimeout(siguiente, 250);
        return;
      }
      if (/permission check/i.test(e.message || "")) anotar("👉 " + AYUDA_RECONOCIMIENTO);
      // Safari a veces no manda onend tras un error: se termina igual.
      setTimeout(terminar, 400);
    };
    let terminado = false;
    const terminar = () => {
      if (terminado) return;
      terminado = true;
      anotar("⏹️ end: terminó");
      rec.current = null;
      setActivo(null);
    };
    const siguiente = () => {
      if (!otro) return false;
      otro = false;
      i += 1;
      r.lang = idiomas[i];
      try {
        r.start();
        anotar(`↻ probando idioma ${r.lang}`);
      } catch (err) {
        anotar("❌ start() falló: " + err.message);
        terminar();
      }
      return true;
    };
    r.onspeechend = () => anotar("speechend");
    r.onaudioend = () => anotar("audioend");
    r.onend = () => {
      if (siguiente()) return;
      terminar();
    };
    rec.current = r;
    try {
      r.start();
      anotar("start() llamado");
      setActivo("dictado");
    } catch (e) {
      anotar("❌ start() falló: " + e.message);
    }
  };

  // Micrófono puro: nivel de entrada durante 6 s.
  const probarMicro = async () => {
    if (activo === "micro") return micro.current?.parar();
    t0.current = performance.now();
    setLog([]);
    if (!navigator.mediaDevices?.getUserMedia) return anotar("❌ Sin getUserMedia (¿página sin https?)");
    try {
      anotar("pidiendo el micrófono…");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      anotar("🎙️ micrófono entregado: habla");
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      await ctx.resume?.();
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const datos = new Uint8Array(an.fftSize);
      let max = 0;
      let raf = 0;
      const parar = () => {
        cancelAnimationFrame(raf);
        clearTimeout(micro.current?.t);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close?.();
        anotar(max > 0.04 ? `✅ el micrófono capta (pico ${Math.round(max * 100)}%)` : "⚠️ el micrófono no captó sonido");
        micro.current = null;
        setNivel(0);
        setActivo(null);
      };
      const medir = () => {
        an.getByteTimeDomainData(datos);
        let m = 0;
        for (const v of datos) m = Math.max(m, Math.abs(v - 128) / 128);
        max = Math.max(max, m);
        setNivel(m);
        raf = requestAnimationFrame(medir);
      };
      medir();
      micro.current = { parar, t: setTimeout(parar, 6000) };
      setActivo("micro");
    } catch (e) {
      anotar(`❌ ${e.name}: ${e.message}`);
    }
  };

  return (
    <div className="tz-prueba-dictado">
      <style>{CSS_PRUEBA}</style>
      <div className="tz-prueba-botones">
        <button type="button" className={`tz-chatfijo-avisos ${activo === "dictado" ? "is-activo" : ""}`} onClick={probarDictado} disabled={activo === "micro"}>
          {activo === "dictado" ? <Square size={13} /> : <Mic size={13} />} {activo === "dictado" ? "Detener" : "Probar dictado"}
        </button>
        <button type="button" className={`tz-chatfijo-avisos ${activo === "micro" ? "is-activo" : ""}`} onClick={probarMicro} disabled={activo === "dictado"}>
          <AudioLines size={13} /> {activo === "micro" ? "Detener" : "Probar micrófono"}
        </button>
      </div>
      {activo === "micro" && (
        <div className="tz-prueba-nivel">
          <i style={{ transform: `scaleX(${Math.min(1, nivel * 3)})` }} />
        </div>
      )}
      {log.length > 0 && (
        <ol className="tz-prueba-log">
          {log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ol>
      )}
    </div>
  );
}

const CSS_PRUEBA = `
.tz-prueba-dictado { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; text-align: left; }
.tz-prueba-botones { display: flex; flex-wrap: wrap; gap: 8px; }
.tz-prueba-nivel { height: 8px; border-radius: 99px; background: rgba(255,255,255,0.06); overflow: hidden; }
.tz-prueba-nivel i { display: block; height: 100%; transform-origin: left; background: linear-gradient(90deg, #2be8ff, #39ffac);
  box-shadow: 0 0 12px rgba(43,232,255,0.6); transition: transform .08s linear; }
.tz-prueba-log { margin: 0; padding: 8px 10px 8px 26px; border-radius: 12px; background: rgba(0,0,0,0.3); border: 1px solid rgba(43,232,255,0.2);
  font-size: 12px; line-height: 1.5; color: var(--text, #fff); max-height: 220px; overflow-y: auto;
  animation: tz-permiso-in .4s cubic-bezier(.34,1.56,.64,1) both; }
.tz-prueba-log li { word-break: break-word; }
`;
