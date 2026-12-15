import { useState } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, X, Eye, EyeOff, LayoutGrid, Bell, BellOff, Volume2, VolumeX, Clock, ShieldCheck, ShieldAlert, Minus, Plus } from "lucide-react";
import SeccionMascota from "./mascota/SeccionMascota";
import SeccionIATaxi from "./SeccionIATaxi";
import Select from "./Select";
import { SeccionPermisos } from "./PermisosDispositivo";
import { activarPushAdmin } from "../lib/push";
import { useAjustesPlataforma, guardarAjustesPlataforma } from "../lib/ajustesPlataforma";

const NOTA_PUSH = {
  instalar: "En iPhone, primero instala la app en tu pantalla de inicio (Compartir → Agregar a inicio) y ábrela desde ahí.",
  no_soportado: "Este navegador no puede recibir notificaciones.",
  bloqueado: "El navegador tiene bloqueadas las notificaciones de esta página: actívalas en sus permisos.",
  falta_migracion: "Falta correr la migración de avisos del admin.",
  error: "No se pudo activar en este dispositivo. Inténtalo otra vez.",
};


// "Ajustes del panel" (pie de página del admin de Taxi PE): ajustes propios
// del administrador, guardados en su cuenta (useAjustesPanel).
const ORDENES = [
  { v: "nivel", t: "Por nivel (como siempre)" },
  { v: "vence", t: "Vence primero" },
  { v: "nuevos", t: "Más nuevos primero" },
  { v: "nombre", t: "Por nombre (A-Z)" },
];
const HORAS = Array.from({ length: 24 }, (_, i) => {
  const h = 12 + Math.floor(i / 2);
  return `${String(h).padStart(2, "0")}:${i % 2 ? "30" : "00"}`;
});

function Interruptor({ activo, onClick, si, no, iconoSi: Si, iconoNo: No }) {
  return (
    <button type="button" className={`tz-chatfijo-avisos ${activo ? "is-activo" : ""}`} onClick={onClick} aria-pressed={activo}>
      {activo ? <Si size={13} /> : <No size={13} />}
      {activo ? si : no}
    </button>
  );
}

// Umbral de reportes (para toda la plataforma de Taxi PE): quien junta esa
// cantidad recibe una marca en el panel y te llega un aviso. 0 = apagado.
function SeccionUmbral() {
  const plataforma = useAjustesPlataforma();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const valor = Number(plataforma.umbral_reportes || 0);
  const cambiarUmbral = async (v) => {
    setError("");
    setGuardando(true);
    const { error: e } = await guardarAjustesPlataforma({ umbral_reportes: v });
    setGuardando(false);
    if (e) setError(/does not exist|schema cache/i.test(e.message) ? "Falta correr la migración de ajustes." : e.message);
  };
  return (
    <section className="tz-config-seccion">
      <h3>
        <ShieldAlert size={15} /> Reportes
      </h3>
      <div className="tz-ajustes-campo">
        <span>
          Límite de reportes
          <small>{valor > 0 ? `Quien junte ${valor} reportes queda marcado y te aviso.` : "Apagado: nadie se marca."}</small>
        </span>
        <div className="tz-ajustes-contador">
          <button type="button" onClick={() => cambiarUmbral(Math.max(0, valor - 1))} disabled={guardando || valor <= 0} aria-label="Menos">
            <Minus size={14} />
          </button>
          <strong key={valor}>{valor || "—"}</strong>
          <button type="button" onClick={() => cambiarUmbral(Math.min(100, valor + 1))} disabled={guardando || valor >= 100} aria-label="Más">
            <Plus size={14} />
          </button>
        </div>
      </div>
      {error && <p className="tz-error">{error}</p>}
    </section>
  );
}

// Membresías (20261214110000): días de gracia de conductores y recolectores
// (siguen trabajando aunque haya vencido) y cuántos días antes se les avisa.
function SeccionGracia() {
  const plataforma = useAjustesPlataforma();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const cambiar = async (campo, v) => {
    setError("");
    setGuardando(true);
    const { error: e } = await guardarAjustesPlataforma({ [campo]: v });
    setGuardando(false);
    if (e) setError(/does not exist|schema cache|column/i.test(e.message) ? "Falta correr la migración de días de gracia." : e.message);
  };
  const filas = [
    {
      campo: "dias_gracia_conductor",
      titulo: "Días de gracia del conductor",
      nota: (v) => (v > 0 ? `Sigue trabajando ${v} día${v === 1 ? "" : "s"} después de vencer.` : "Sin gracia: al vencer deja de trabajar."),
      max: 30,
    },
    {
      campo: "dias_gracia_recolector",
      titulo: "Días de gracia del Punto P",
      nota: (v) => (v > 0 ? `Sigue vendiendo ${v} día${v === 1 ? "" : "s"} después de vencer.` : "Sin gracia: al vencer deja de vender."),
      max: 30,
    },
    {
      campo: "dias_aviso_vence",
      titulo: "Aviso antes de vencer",
      nota: (v) => (v > 0 ? `Se les avisa ${v} día${v === 1 ? "" : "s"} antes.` : "Sin aviso previo."),
      max: 15,
    },
  ];
  return (
    <section className="tz-config-seccion">
      <h3>
        <Clock size={15} /> Membresías
      </h3>
      {filas.map((f) => {
        const valor = Number(plataforma[f.campo] ?? (f.campo === "dias_aviso_vence" ? 3 : 0));
        return (
          <div className="tz-ajustes-campo" key={f.campo}>
            <span>
              {f.titulo}
              <small>{f.nota(valor)}</small>
            </span>
            <div className="tz-ajustes-contador">
              <button type="button" onClick={() => cambiar(f.campo, Math.max(0, valor - 1))} disabled={guardando || valor <= 0} aria-label="Menos">
                <Minus size={14} />
              </button>
              <strong key={valor}>{valor || "—"}</strong>
              <button type="button" onClick={() => cambiar(f.campo, Math.min(f.max, valor + 1))} disabled={guardando || valor >= f.max} aria-label="Más">
                <Plus size={14} />
              </button>
            </div>
          </div>
        );
      })}
      {error && <p className="tz-error">{error}</p>}
    </section>
  );
}

export default function AjustesPanelModal({ ajustes, cambiar, localidades = [], onClose }) {
  const [notaPermiso, setNotaPermiso] = useState("");

  const alternarNotificacion = async () => {
    setNotaPermiso("");
    if (ajustes.avisoNotificacion) {
      cambiar({ avisoNotificacion: false });
      return;
    }
    // Avisos al celular aunque el panel esté cerrado (Web Push del admin).
    const estado = await activarPushAdmin();
    if (estado !== "activo") {
      setNotaPermiso(NOTA_PUSH[estado] || NOTA_PUSH.error);
      return;
    }
    cambiar({ avisoNotificacion: true });
  };

  return createPortal(
    <div className="tz-portal">
      <div className="tz-modal-backdrop" onClick={onClose}>
        <div className="tz-modal tz-config-modal tz-ajustes-panel" onClick={(e) => e.stopPropagation()}>
          <button className="tz-modal-close" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <SlidersHorizontal size={18} /> Ajustes del panel
          </h2>

          <section className="tz-config-seccion">
            <h3>
              <ShieldCheck size={15} /> Privacidad
            </h3>
            <p className="tz-config-nota">Oculta lo recaudado y la ganancia del día, por si alguien mira tu pantalla. Mantén presionado un monto para verlo.</p>
            <div className="tz-chatfijo-avisos-fila tz-ajustes-fila">
              <Interruptor
                activo={!ajustes.ocultarMontos}
                onClick={() => cambiar({ ocultarMontos: !ajustes.ocultarMontos })}
                si="Montos visibles"
                no="Montos ocultos"
                iconoSi={Eye}
                iconoNo={EyeOff}
              />
            </div>
          </section>

          <section className="tz-config-seccion">
            <h3>
              <LayoutGrid size={15} /> Directorio de conductores
            </h3>
            <label className="tz-ajustes-campo">
              <span>Localidad al abrir</span>
              <Select className="tz-text-input" value={ajustes.dirLocalidad} onChange={(e) => cambiar({ dirLocalidad: e.target.value })}>
                <option value="">Todas las localidades</option>
                {localidades.map((l) => (
                  <option key={l.id} value={l.nombre}>
                    {l.nombre}
                  </option>
                ))}
              </Select>
            </label>
            <label className="tz-ajustes-campo">
              <span>Orden</span>
              <Select className="tz-text-input" value={ajustes.dirOrden} onChange={(e) => cambiar({ dirOrden: e.target.value })}>
                {ORDENES.map((o) => (
                  <option key={o.v} value={o.v}>
                    {o.t}
                  </option>
                ))}
              </Select>
            </label>
            <div className="tz-chatfijo-avisos-fila tz-ajustes-fila">
              <Interruptor
                activo={!ajustes.dirOcultarSinSaldo}
                onClick={() => cambiar({ dirOcultarSinSaldo: !ajustes.dirOcultarSinSaldo })}
                si="Mostrar a los que no tienen plan vigente"
                no="Ocultar a los que no tienen plan vigente"
                iconoSi={Eye}
                iconoNo={EyeOff}
              />
            </div>
          </section>

          <section className="tz-config-seccion">
            <h3>
              <Bell size={15} /> Avisos
            </h3>
            <p className="tz-config-nota">
              Cuando llega una petición o un reporte nuevo. El sonido suena con el panel abierto; la notificación te llega al celular aunque lo tengas cerrado.
            </p>
            <div className="tz-chatfijo-avisos-fila tz-ajustes-fila">
              <Interruptor
                activo={ajustes.avisoSonido}
                onClick={() => cambiar({ avisoSonido: !ajustes.avisoSonido })}
                si="Con sonido"
                no="Sin sonido"
                iconoSi={Volume2}
                iconoNo={VolumeX}
              />
              <Interruptor
                activo={ajustes.avisoNotificacion}
                onClick={alternarNotificacion}
                si="Con notificación"
                no="Sin notificación"
                iconoSi={Bell}
                iconoNo={BellOff}
              />
            </div>
            {notaPermiso && <p className="tz-error">{notaPermiso}</p>}
          </section>

          <section className="tz-config-seccion">
            <h3>
              <Clock size={15} /> Recordatorio de cierre
            </h3>
            <p className="tz-config-nota">A esa hora te aviso que cierres la caja (si todavía no la cerraste hoy).</p>
            <label className="tz-ajustes-campo">
              <span>Hora</span>
              <Select className="tz-text-input" value={ajustes.cierreHora} onChange={(e) => cambiar({ cierreHora: e.target.value })}>
                <option value="">Sin recordatorio</option>
                {HORAS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
            </label>
          </section>

          <SeccionUmbral />
          <SeccionGracia />
          <SeccionIATaxi />

          <SeccionPermisos />
          <SeccionMascota onRepetir={onClose} />
        </div>
      </div>
    </div>,
    document.body
  );
}
