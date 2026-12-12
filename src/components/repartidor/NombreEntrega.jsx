import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Store, User, MapPin } from "lucide-react";
import InsigniaReputacion from "../InsigniaReputacion";
import { leerReputacionEntrega } from "./ReputacionEntrega";
import { ESTILO_TARJETA } from "../TarjetaConductor";

/* Nombre del cliente o de la tienda de un reparto, para el repartidor, con
   la misma ficha desplegable que el nombre del repartidor en Caja
   (TarjetaRepartidor): al pasar el mouse o tocarlo se ve su foto o logo,
   su reputación (vive en Caja: ReputacionEntrega) y un dato del pedido.
   `tipo`: "cliente" | "negocio". `como="span"` dentro de otro botón. */

export default function NombreEntrega({ entregaId, tipo, nombre, foto = null, detalle = null, como = "button" }) {
  const [abierta, setAbierta] = useState(false);
  const [rep, setRep] = useState(undefined);
  const [pos, setPos] = useState(null);
  const ancla = useRef(null);
  const tCerrar = useRef(null);
  const tAbrir = useRef(null);

  const ubicar = () => {
    const r = ancla.current?.getBoundingClientRect();
    if (!r) return;
    const ancho = Math.min(280, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - ancho / 2, window.innerWidth - ancho - 12));
    const abajo = r.bottom + 8 + 200 < window.innerHeight;
    setPos({ left, ancho, top: abajo ? r.bottom + 8 : null, bottom: abajo ? null : window.innerHeight - r.top + 8 });
  };
  const abrir = () => {
    clearTimeout(tCerrar.current);
    ubicar();
    setAbierta(true);
    if (rep === undefined) {
      if (!entregaId) setRep(null);
      else leerReputacionEntrega(entregaId).then((d) => setRep(d?.[tipo] || null));
    }
  };
  const cerrarLuego = () => {
    clearTimeout(tAbrir.current);
    tCerrar.current = setTimeout(() => setAbierta(false), 220);
  };

  useEffect(() => {
    if (!abierta) return undefined;
    const fuera = (e) => {
      if (!ancla.current?.contains(e.target) && !e.target.closest?.(".tz-trep")) setAbierta(false);
    };
    window.addEventListener("pointerdown", fuera);
    window.addEventListener("scroll", ubicar, true);
    return () => {
      window.removeEventListener("pointerdown", fuera);
      window.removeEventListener("scroll", ubicar, true);
    };
  }, [abierta]);

  const Ancla = como;
  const esCliente = tipo === "cliente";
  return (
    <>
      <style>{ESTILO_TARJETA}</style>
      <Ancla
        {...(como === "button" ? { type: "button" } : { role: "button", tabIndex: 0 })}
        ref={ancla}
        className="tz-trep-ancla is-con-nombre is-solo-nombre"
        onMouseEnter={() => {
          clearTimeout(tCerrar.current);
          tAbrir.current = setTimeout(abrir, 180);
        }}
        onMouseLeave={cerrarLuego}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          abierta ? setAbierta(false) : abrir();
        }}
        onKeyDown={(e) => {
          if (como !== "button" && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            e.stopPropagation();
            abierta ? setAbierta(false) : abrir();
          }
        }}
        title={esCliente ? "Ver ficha del cliente" : "Ver ficha de la tienda"}
      >
        <span className="tz-trep-nombre">{nombre}</span>
      </Ancla>
      {abierta &&
        pos &&
        createPortal(
          <div
            className={`tz-trep ${pos.top != null ? "is-abajo" : "is-arriba"}`}
            style={{ left: pos.left, width: pos.ancho, top: pos.top ?? "auto", bottom: pos.bottom ?? "auto" }}
            onMouseEnter={() => clearTimeout(tCerrar.current)}
            onMouseLeave={cerrarLuego}
          >
            <div className="tz-trep-cab">
              <span className="tz-trep-foto">
                {foto ? <img src={foto} alt="" /> : esCliente ? <User size={18} /> : <Store size={18} />}
              </span>
              <span>
                <b>{nombre}</b>
                <small>{esCliente ? "CLIENTE DEL PEDIDO" : "TIENDA DEL PEDIDO"}</small>
              </span>
            </div>
            {rep === undefined ? (
              <Loader2 size={18} className="tz-spin" />
            ) : rep && Number(rep.total || 0) > 0 ? (
              <InsigniaReputacion rep={rep} etiquetas={rep.etiquetas || []} />
            ) : (
              <p className="tz-trep-vacio">Aún sin reputación</p>
            )}
            {detalle && (
              <div className="tz-trep-datos">
                <span>
                  <MapPin size={13} /> {detalle}
                </span>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
