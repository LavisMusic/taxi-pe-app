-- Directorio del pasajero: "No se pudo cargar el directorio de conductores"
-- (403 en conductores_publicos).
--
-- La vista (20261214110000) llamaba a taxi__vigente_con_gracia(), y esa
-- función no la pueden ejecutar anon ni authenticated (revoke a propósito).
-- En una vista, las FUNCIONES se revisan con los permisos de quien consulta
-- (no del dueño de la vista), así que la consulta fallaba con "permission
-- denied". Aquí la regla de gracia va escrita dentro de la vista: las TABLAS
-- sí se leen con los permisos del dueño, y la función sigue cerrada.
--
-- Mismas columnas y mismo orden que antes (los permisos de la vista se mantienen).

create or replace view public.conductores_publicos
with (security_invoker = false) as
  select
    c.id,
    c.nombre,
    c.placa,
    c.foto_url,
    c.foto_portada_url,
    c.descripcion,
    c.estado,
    c.categoria_id,
    c.subgrupo_id,
    c.localidad,
    c.nivel_servicio,
    c.asientos_totales,
    c.asientos_ocupados,
    c.aprobado,
    c.modo_delivery,
    c.ultima_actualizacion,
    case when c.ultima_actualizacion > now() - interval '20 minutes' then c.ultima_lat end as ultima_lat,
    case when c.ultima_actualizacion > now() - interval '20 minutes' then c.ultima_lng end as ultima_lng
  from public.conductores c
  where c.estado in ('activo', 'ocupado')
    and (
      coalesce(c.creditos, 0) > 0
      or (
        c.vencimiento_suscripcion is not null
        and c.vencimiento_suscripcion + make_interval(days => coalesce(
          (select a.dias_gracia_conductor from public.taxi_plataforma_ajustes a where a.id = 1), 0
        )) > now()
      )
    );

revoke all on public.conductores_publicos from public;
grant select on public.conductores_publicos to anon, authenticated;
