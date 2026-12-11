-- =========================================================================
-- 20270105100000 — Repartidor en «Ocupado»: no disponible para repartos
-- =========================================================================
-- El conductor que se pone en «Ocupado» desde su panel seguía saliendo en
-- la lista de repartidores externos de Caja Tonazo como si estuviera
-- libre (solo contaban los viajes aceptados y los repartos en curso).
-- Ahora la lista lo marca como no disponible (en_carrera = true): Caja lo
-- saca de los externos y no se le puede enviar la petición.
--
-- No se toca taxi_conductor_en_carrera (con ella se decide, por ejemplo,
-- si puede apagar el modo delivery): solo el dato que lee Caja.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create or replace function public.rpc_conductores_para_reparto()
returns table (
  id               uuid,
  nombre           text,
  placa            text,
  foto_url         text,
  estado           text,
  ultima_lat       numeric,
  ultima_lng       numeric,
  en_carrera       boolean,
  repartos_activos integer
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.nombre, c.placa, c.foto_url, c.estado, c.ultima_lat, c.ultima_lng,
         public.taxi_conductor_en_carrera(c.id) or c.estado = 'ocupado',
         public.taxi_conductor_repartos_activos(c.id)
  from public.conductores c
  join public.usuarios u
    on u.telefono = c.telefono
   and u.rol = 'conductor'
   and coalesce(u.estado_verificacion, 'permanente') = 'permanente'
  where coalesce(c.aprobado, false)
    and coalesce(c.modo_delivery, false)
    and public.taxi__vigente_con_gracia(c.vencimiento_suscripcion, 'conductor')
    and c.ultima_lat is not null
    and c.ultima_lng is not null
    and c.ultima_actualizacion > now() - interval '2 minutes';
$$;
grant execute on function public.rpc_conductores_para_reparto() to anon, authenticated;

notify pgrst, 'reload schema';
