-- =========================================================================
-- Viajes concretados que no se pierden.
--
--   El dashboard del conductor (y su detalle) leía los viajes finalizados de
--   chat_mensajes, pero la limpieza de cada hora (taxi_limpiar_chats_24h)
--   borra esas filas apenas el conductor cierra su turno: los viajes de días
--   anteriores desaparecían de "semana" / "mes". Ahora cada viaje terminado
--   guarda también su monto y sus gemas en taxi_viajes_hechos (que no se
--   borra con los chats) y los dashboards leen de ahí. Los repartos ya
--   salían de `entregas`, que no se borra así.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.taxi_viajes_hechos add column if not exists monto numeric(10,2);
alter table public.taxi_viajes_hechos add column if not exists gemas integer not null default 0;

create or replace function public.fn_taxi_viaje_hecho()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_monto numeric := coalesce(substring(new.mensaje from '([0-9]+(?:\.[0-9]+)?)')::numeric, 0);
  v_gemas integer := case when new.gema_estado = 'cobrada' then coalesce(new.gemas_cantidad, 1) else 0 end;
begin
  if new.tipo = 'oferta' and new.estado_oferta = 'finalizado'
     and new.pasajero_id is not null and new.conductor_id is not null then
    insert into public.taxi_viajes_hechos (oferta_id, pasajero_id, conductor_id, finalizado_at, monto, gemas)
    values (new.id, new.pasajero_id, new.conductor_id, coalesce(new.finalizado_at, now()), v_monto, v_gemas)
    on conflict (oferta_id) do update
      set finalizado_at = coalesce(new.finalizado_at, public.taxi_viajes_hechos.finalizado_at),
          monto = excluded.monto,
          gemas = excluded.gemas;
  end if;
  return null;
end;
$$;
drop trigger if exists trg_taxi_viaje_hecho on public.chat_mensajes;
create trigger trg_taxi_viaje_hecho
  after insert or update of estado_oferta, finalizado_at, gema_estado on public.chat_mensajes
  for each row execute function public.fn_taxi_viaje_hecho();

-- Lo que todavía está en los chats: monto y gemas; y los que faltaran.
insert into public.taxi_viajes_hechos (oferta_id, pasajero_id, conductor_id, finalizado_at, monto, gemas)
select m.id, m.pasajero_id, m.conductor_id, coalesce(m.finalizado_at, m.created_at),
       coalesce(substring(m.mensaje from '([0-9]+(?:\.[0-9]+)?)')::numeric, 0),
       case when m.gema_estado = 'cobrada' then coalesce(m.gemas_cantidad, 1) else 0 end
  from public.chat_mensajes m
 where m.tipo = 'oferta' and m.estado_oferta = 'finalizado'
   and m.pasajero_id is not null and m.conductor_id is not null
on conflict (oferta_id) do update set monto = excluded.monto, gemas = excluded.gemas;

-- Los que ya se borraron del chat siguen contando como viaje, con monto 0
-- (su ganancia quedó en el cierre de turno de ese día).

create or replace function public.taxi_dashboard_conductor(p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w jsonb := public.taxi__dash_ventana('conductor', null, p_desde, p_hasta);
  v_id uuid := (w->>'id')::uuid;
  v_desde timestamptz := (w->>'desde')::timestamptz;
  v_hasta timestamptz := (w->>'hasta')::timestamptz;
  v_ant timestamptz := (w->>'ant')::timestamptz;
  v_mods jsonb := coalesce(w->'plan'->'modulos', '[]'::jsonb);
  v_meta numeric;
  v_dias numeric := greatest(1, extract(epoch from ((w->>'hasta')::timestamptz - (w->>'desde')::timestamptz)) / 86400);
  v_out jsonb;
begin
  select coalesce(meta_diaria, 0) into v_meta from public.conductores where id = v_id;

  with mov as (
    -- taxi_viajes_hechos: la fila del chat se borra al cerrar el turno.
    select 'viaje' as tipo, h.finalizado_at as fecha, coalesce(h.monto, 0) as monto, coalesce(h.gemas, 0) as gemas
      from public.taxi_viajes_hechos h
     where h.conductor_id = v_id
       and h.finalizado_at >= v_ant and h.finalizado_at < v_hasta
    union all
    select 'reparto', e.entregado_at, coalesce(e.tarifa, 0), 0
      from public.entregas e
     where e.conductor_id = v_id and e.estado = 'entregado'
       and e.entregado_at >= v_ant and e.entregado_at < v_hasta
  ),
  act as (select *, (fecha at time zone 'America/Lima') as lima from mov where fecha >= v_desde),
  ant as (select * from mov where fecha < v_desde),
  por_dia as (select lima::date as dia, sum(monto) as monto from act group by 1)
  select jsonb_build_object(
    'desde', v_desde, 'hasta', v_hasta, 'desde_min', w->'desde_min', 'plan', w->'plan',
    'ganado', coalesce((select sum(monto) from act), 0),
    'ganado_ant', coalesce((select sum(monto) from ant), 0),
    'viajes', (select count(*) from act where tipo = 'viaje'),
    'viajes_ant', (select count(*) from ant where tipo = 'viaje'),
    'repartos', (select count(*) from act where tipo = 'reparto'),
    'repartos_ant', (select count(*) from ant where tipo = 'reparto'),
    'min_taxi', public.taxi__minutos_conectado(v_id, v_desde, v_hasta, 'taxi'),
    'min_delivery', public.taxi__minutos_conectado(v_id, v_desde, v_hasta, 'delivery'),
    'min_ant', public.taxi__minutos_conectado(v_id, v_ant, v_desde, 'taxi') + public.taxi__minutos_conectado(v_id, v_ant, v_desde, 'delivery'),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'viajes', d.v, 'repartos', d.r) order by d.dia) from (
        select to_char(lima, 'YYYY-MM-DD') as dia, sum(monto) filter (where tipo = 'viaje') as v,
               sum(monto) filter (where tipo = 'reparto') as r
          from act group by 1) d), '[]'::jsonb),
    'horas_pico', coalesce((select jsonb_agg(jsonb_build_object('dow', q.dow, 'hora', q.hora, 'valor',
               round(q.n::numeric / greatest(1, (
                 select count(*) from generate_series(date_trunc('day', v_desde at time zone 'America/Lima'),
                                                      date_trunc('day', v_hasta at time zone 'America/Lima'), interval '1 day') g
                  where extract(dow from g)::int = q.dow)), 2)))
        from (select extract(dow from lima)::int as dow, extract(hour from lima)::int as hora, count(*) as n
                from act group by 1, 2) q), '[]'::jsonb),
    'meta', jsonb_build_object('diaria', v_meta,
        'dias_activos', (select count(*) from por_dia where monto > 0),
        'dias_cumplidos', case when v_meta > 0 then (select count(*) from por_dia where monto >= v_meta) else 0 end),
    'ganancias', case when v_mods ? 'ganancias' then jsonb_build_object(
        'viajes_monto', coalesce((select sum(monto) from act where tipo = 'viaje'), 0),
        'repartos_monto', coalesce((select sum(monto) from act where tipo = 'reparto'), 0),
        'viajes_monto_ant', coalesce((select sum(monto) from ant where tipo = 'viaje'), 0),
        'repartos_monto_ant', coalesce((select sum(monto) from ant where tipo = 'reparto'), 0),
        'por_dow', coalesce((select jsonb_agg(jsonb_build_object('dow', x.dow, 'monto', x.monto, 'n', x.n) order by x.dow) from (
            select extract(dow from lima)::int as dow, sum(monto) as monto, count(*) as n from act group by 1) x), '[]'::jsonb),
        'por_hora', coalesce((select jsonb_agg(jsonb_build_object('hora', x.hora, 'monto', x.monto, 'n', x.n) order by x.monto desc) from (
            select extract(hour from lima)::int as hora, sum(monto) as monto, count(*) as n from act group by 1
             order by sum(monto) desc limit 5) x), '[]'::jsonb),
        'membresia', (select jsonb_build_object(
            'precio', vv.monto, 'dias', vv.dias_otorgados,
            'por_dia', case when coalesce(vv.dias_otorgados, 0) > 0 then round(vv.monto / vv.dias_otorgados, 2) else 0 end,
            'costo_periodo', case when coalesce(vv.dias_otorgados, 0) > 0 then round(vv.monto / vv.dias_otorgados * v_dias, 2) else 0 end,
            'pagado_periodo', coalesce((select sum(v2.monto) from public.ventas v2
                                         where v2.conductor_id = v_id and v2.tipo_item = 'membresia' and not coalesce(v2.anulado, false)
                                           and v2.created_at >= v_desde and v2.created_at < v_hasta), 0))
          from (select v.monto, v.dias_otorgados from public.ventas v
                 where v.conductor_id = v_id and v.tipo_item = 'membresia' and not coalesce(v.anulado, false)
                 order by v.created_at desc limit 1) vv)
      ) else null end,
    'calificaciones', case when v_mods ? 'calificaciones' then (
      select jsonb_build_object(
        'n', count(*) filter (where c.created_at >= v_desde),
        'promedio', round(avg(c.estrellas) filter (where c.created_at >= v_desde), 2),
        'promedio_ant', round(avg(c.estrellas) filter (where c.created_at < v_desde), 2),
        'distribucion', jsonb_build_object(
          '1', count(*) filter (where c.created_at >= v_desde and c.estrellas = 1),
          '2', count(*) filter (where c.created_at >= v_desde and c.estrellas = 2),
          '3', count(*) filter (where c.created_at >= v_desde and c.estrellas = 3),
          '4', count(*) filter (where c.created_at >= v_desde and c.estrellas = 4),
          '5', count(*) filter (where c.created_at >= v_desde and c.estrellas = 5)),
        'reputacion', (select jsonb_build_object('promedio', r.promedio, 'total', r.total, 'etiqueta', r.etiqueta)
                         from public.taxi_reputacion r where r.calificado_tipo = 'conductor' and r.calificado_id = v_id),
        'comentarios', coalesce((select jsonb_agg(y order by y.fecha desc) from (
            select c2.estrellas, c2.comentario, c2.created_at as fecha, c2.servicio
              from public.taxi_calificaciones c2
             where c2.calificado_tipo = 'conductor' and c2.calificado_id = v_id and not c2.oculto
               and c2.created_at >= v_desde and c2.created_at < v_hasta and coalesce(trim(c2.comentario), '') <> ''
             order by c2.created_at desc limit 8) y), '[]'::jsonb),
        'reportes', (select jsonb_build_object(
            'n', count(*), 'resueltos', count(*) filter (where rp.estado in ('resuelto', 'descartado')),
            'con_accion', count(*) filter (where rp.accion in ('advertencia', 'suspension', 'bloqueo')))
          from public.taxi_reportes rp
         where rp.reportado_tipo = 'conductor' and rp.reportado_id = v_id
           and rp.created_at >= v_desde and rp.created_at < v_hasta))
        from public.taxi_calificaciones c
       where c.calificado_tipo = 'conductor' and c.calificado_id = v_id and not c.oculto
         and c.created_at >= v_ant and c.created_at < v_hasta
      ) else null end,
    'gemas', case when v_mods ? 'gemas' then jsonb_build_object(
        'cobradas', coalesce((select sum(gemas) from act), 0),
        'cobradas_ant', coalesce((select sum(gemas) from ant), 0),
        'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'gemas', d.g) order by d.dia) from (
            select to_char(lima, 'YYYY-MM-DD') as dia, sum(gemas) as g from act where gemas > 0 group by 1) d), '[]'::jsonb),
        'canjes', (select jsonb_build_object('n', count(*), 'gemas', coalesce(sum(v.gemas_usadas), 0), 'monto', coalesce(sum(v.gemas_monto), 0))
                     from public.ventas v
                    where v.conductor_id = v_id and coalesce(v.gemas_usadas, 0) > 0 and not coalesce(v.anulado, false)
                      and v.created_at >= v_desde and v.created_at < v_hasta),
        'ahorro_total', coalesce((select sum(v.gemas_monto) from public.ventas v
                                   where v.conductor_id = v_id and coalesce(v.gemas_usadas, 0) > 0 and not coalesce(v.anulado, false)), 0)
      ) else null end
  ) into v_out;
  return v_out;
end;
$$;
revoke execute on function public.taxi_dashboard_conductor(timestamptz, timestamptz) from public, anon;
grant execute on function public.taxi_dashboard_conductor(timestamptz, timestamptz) to authenticated;

create or replace function public.taxi_dashboard_detalle(p_rol text, p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w jsonb := public.taxi__dash_ventana(p_rol, 'exportar', p_desde, p_hasta);
  v_id uuid := (w->>'id')::uuid;
  v_desde timestamptz := (w->>'desde')::timestamptz;
  v_hasta timestamptz := (w->>'hasta')::timestamptz;
begin
  if p_rol = 'recolector' then
    return jsonb_build_object('desde', v_desde, 'hasta', v_hasta, 'lineas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'fecha', to_char(v.created_at at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI'),
               'codigo', v.codigo_venta, 'conductor', coalesce(c.nombre, 'Conductor'), 'tipo', v.tipo_item,
               'detalle', v.detalle, 'monto', v.monto, 'metodo', coalesce(v.metodo_pago, 'EFECTIVO'),
               'gemas', coalesce(v.gemas_recolector, 0), 'anulada', coalesce(v.anulado, false)) order by v.created_at)
        from public.ventas v left join public.conductores c on c.id = v.conductor_id
       where v.recolector_id = v_id and v.created_at >= v_desde and v.created_at < v_hasta), '[]'::jsonb));
  end if;
  return jsonb_build_object('desde', v_desde, 'hasta', v_hasta, 'lineas', coalesce((
    select jsonb_agg(x order by x->>'fecha') from (
      select jsonb_build_object(
               'fecha', to_char(h.finalizado_at at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI'),
               'tipo', 'Viaje', 'detalle', coalesce(u.nombre, 'Pasajero'),
               'monto', coalesce(h.monto, 0),
               'gemas', coalesce(h.gemas, 0)) as x
        from public.taxi_viajes_hechos h left join public.usuarios u on u.id = h.pasajero_id
       where h.conductor_id = v_id
         and h.finalizado_at >= v_desde and h.finalizado_at < v_hasta
      union all
      select jsonb_build_object(
               'fecha', to_char(e.entregado_at at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI'),
               'tipo', 'Reparto', 'detalle', trim(coalesce(e.caja_sucursal, 'Tienda') || ' → ' || coalesce(e.cliente_nombre, 'Cliente')),
               'monto', coalesce(e.tarifa, 0), 'gemas', 0)
        from public.entregas e
       where e.conductor_id = v_id and e.estado = 'entregado' and e.entregado_at >= v_desde and e.entregado_at < v_hasta
    ) s), '[]'::jsonb));
end;
$$;
revoke execute on function public.taxi_dashboard_detalle(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.taxi_dashboard_detalle(text, timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
