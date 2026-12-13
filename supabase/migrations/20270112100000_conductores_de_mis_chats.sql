-- =========================================================================
-- Datos del conductor en los chats del pasajero (nombre, foto, placa…).
--
-- Mensajes del pasajero lista sus chats según el borrado elegido por el
-- admin (diario → 24 h; mensual → hasta el 1.º del mes), pero esta función
-- solo devolvía a los conductores de las últimas 24 h: los chats más
-- viejos salían como «Conductor», sin foto, y no se podían abrir.
-- Ahora: todo conductor con el que el pasajero tenga mensajes (el borrado
-- programado ya limita cuánto duran) y sus amigos conductores (para abrir
-- el chat con un amigo aunque todavía no se hayan escrito).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create or replace function public.taxi_conductores_de_mis_chats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'nombre', c.nombre,
    'nombre_usuario', (
      select u.nombre_usuario from public.usuarios u
      where u.telefono = c.telefono and u.rol = 'conductor'
      limit 1
    ),
    'placa', c.placa,
    'telefono', c.telefono,
    'foto_url', c.foto_url,
    'foto_portada_url', c.foto_portada_url,
    'descripcion', c.descripcion,
    'estado', c.estado,
    'categoria_id', c.categoria_id,
    'localidad', c.localidad,
    'nivel_servicio', c.nivel_servicio,
    'subgrupo_id', c.subgrupo_id,
    'asientos_totales', c.asientos_totales,
    'asientos_ocupados', c.asientos_ocupados,
    'ultima_actualizacion', c.ultima_actualizacion,
    'ultima_lat', c.ultima_lat,
    'ultima_lng', c.ultima_lng,
    'aprobado', c.aprobado
  )), '[]'::jsonb)
  from public.conductores c
  where auth.uid() is not null
    and (
      c.id in (
        select distinct m.conductor_id
        from public.chat_mensajes m
        where m.pasajero_id = auth.uid()
      )
      or c.id in (
        select a.conductor_id
        from public.taxi_amistades a
        where a.pasajero_id = auth.uid() and a.estado = 'aceptada'
      )
    );
$$;
revoke all on function public.taxi_conductores_de_mis_chats() from public, anon;
grant execute on function public.taxi_conductores_de_mis_chats() to authenticated;

notify pgrst, 'reload schema';
