-- =========================================================================
-- Fase 11: dashboard del conductor y del recolector.
--
--   paquetes_recolectores.dashboard (como paquetes.dashboard, fase 7).
--   taxi__paquete_actual(rol, id): la membresía que tiene hoy.
--   taxi_mi_dashboard(rol): lo que da esa membresía.
--   taxi_dashboard_conductor(desde, hasta): Resumen (ganado, viajes,
--     repartos, tiempo conectado, S/ por hora, ganancia por día, horas pico,
--     meta del día) + módulos que dé su membresía: ganancias, calificaciones,
--     gemas.
--   taxi_dashboard_recolector(desde, hasta): Resumen (cobrado, ventas,
--     conductores atendidos, por método y por tipo, por día, horas pico,
--     conductores que más le compran) + gemas.
--   taxi_dashboard_detalle(rol, desde, hasta): líneas para el Excel.
-- Todo: solo la propia cuenta, solo si su membresía da dashboard (y el
-- módulo), y nunca más atrás de su historial (30 días / 6 meses / todo).
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261218100000.
-- =========================================================================

alter table public.paquetes_recolectores add column if not exists dashboard jsonb not null
  default '{"activo": false, "modulos": [], "historial": "30d", "donpeje": 0}'::jsonb;
drop trigger if exists trg_paquetes_recolectores_dashboard_limpio on public.paquetes_recolectores;
create trigger trg_paquetes_recolectores_dashboard_limpio
  before insert or update of dashboard on public.paquetes_recolectores
  for each row execute function public.fn_paquetes_dashboard_limpio();

-- La membresía que tiene hoy: el conductor, la de su última compra (por sus
-- días, como los tramos de gemas); el recolector, la de su cuenta.
create or replace function public.taxi__paquete_actual(p_rol text, p_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_rol = 'recolector' then coalesce(
      (select u.membresia_paquete_id::text from public.usuarios u where u.id = p_id),
      (select x.id from public.taxi__membresias('recolector') x
        where x.dias = (select round(extract(epoch from (u.membresia_vencimiento - u.membresia_inicio)) / 86400)::integer
                          from public.usuarios u where u.id = p_id)
        order by x.activo desc limit 1))
    else
      (select x.id from public.taxi__membresias('conductor') x
        where x.dias = (select v.dias_otorgados from public.ventas v
                         where v.conductor_id = p_id and v.tipo_item = 'membresia' and not coalesce(v.anulado, false)
                         order by v.created_at desc limit 1)
        order by x.activo desc limit 1)
  end;
$$;
revoke execute on function public.taxi__paquete_actual(text, uuid) from public, anon, authenticated;

create or replace function public.taxi__mi_id(p_rol text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_rol = 'conductor' then public.taxi_mi_conductor_id()
    when p_rol = 'recolector' and public.taxi_rol() = 'recolector' then auth.uid()
  end;
$$;
revoke execute on function public.taxi__mi_id(text) from public, anon, authenticated;

create or replace function public.taxi_mi_dashboard(p_rol text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi__mi_id(p_rol);
  v_paq text;
  v_dash jsonb;
  v_nombre text;
begin
  if v_id is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  v_paq := public.taxi__paquete_actual(p_rol, v_id);
  if p_rol = 'recolector' then
    select r.dashboard, r.nombre into v_dash, v_nombre from public.paquetes_recolectores r where r.id::text = v_paq;
  else
    select p.dashboard, p.nombre into v_dash, v_nombre from public.paquetes p where p.id::text = v_paq;
  end if;
  return public.taxi__dashboard_limpio(coalesce(v_dash, '{}'::jsonb)) || jsonb_build_object('paquete', v_nombre);
end;
$$;
revoke execute on function public.taxi_mi_dashboard(text) from public, anon;
grant execute on function public.taxi_mi_dashboard(text) to authenticated;

-- Revisa cuenta + membresía + módulo y recorta al historial.
create or replace function public.taxi__dash_ventana(p_rol text, p_modulo text, p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi__mi_id(p_rol);
  v_plan jsonb;
  v_min timestamptz;
  v_desde timestamptz;
  v_hasta timestamptz := least(p_hasta, now());
begin
  if v_id is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  v_plan := public.taxi_mi_dashboard(p_rol);
  if not coalesce((v_plan->>'activo')::boolean, false) then
    raise exception 'Tu membresía no incluye el dashboard.' using errcode = 'P0001';
  end if;
  if p_modulo is not null and not coalesce(v_plan->'modulos', '[]'::jsonb) ? p_modulo then
    raise exception 'Tu membresía no incluye este módulo del dashboard.' using errcode = 'P0001';
  end if;
  v_min := case v_plan->>'historial'
             when '30d' then now() - interval '30 days'
             when '6m' then now() - interval '6 months'
             else '-infinity'::timestamptz end;
  v_desde := greatest(p_desde, v_min);
  if v_desde >= v_hasta then
    v_desde := v_hasta - interval '1 day';
  end if;
  return jsonb_build_object('id', v_id, 'plan', v_plan, 'desde', v_desde, 'hasta', v_hasta,
                            'ant', greatest(v_desde - (v_hasta - v_desde), v_min),
                            'desde_min', case when v_min = '-infinity'::timestamptz then null else v_min end);
end;
$$;
revoke execute on function public.taxi__dash_ventana(text, text, timestamptz, timestamptz) from public, anon, authenticated;

-- Minutos conectado (taxi / delivery) en un rango.
create or replace function public.taxi__minutos_conectado(p_conductor uuid, p_desde timestamptz, p_hasta timestamptz, p_tipo text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(0, coalesce(sum(extract(epoch from least(coalesce(fin, now()), p_hasta) - greatest(inicio, p_desde)) / 60), 0))::integer
    from public.taxi_conductor_conexiones
   where conductor_id = p_conductor and tipo = p_tipo and inicio < p_hasta and coalesce(fin, now()) > p_desde;
$$;
revoke execute on function public.taxi__minutos_conectado(uuid, timestamptz, timestamptz, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- Conductor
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
    select 'viaje' as tipo, coalesce(m.finalizado_at, m.created_at) as fecha,
           coalesce(substring(m.mensaje from '([0-9]+(?:\.[0-9]+)?)')::numeric, 0) as monto,
           case when m.gema_estado = 'cobrada' then coalesce(m.gemas_cantidad, 1) else 0 end as gemas
      from public.chat_mensajes m
     where m.conductor_id = v_id and m.tipo = 'oferta' and m.estado_oferta = 'finalizado'
       and coalesce(m.finalizado_at, m.created_at) >= v_ant and coalesce(m.finalizado_at, m.created_at) < v_hasta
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

-- --------------------------------------------------------------- Recolector
create or replace function public.taxi_dashboard_recolector(p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w jsonb := public.taxi__dash_ventana('recolector', null, p_desde, p_hasta);
  v_id uuid := (w->>'id')::uuid;
  v_desde timestamptz := (w->>'desde')::timestamptz;
  v_hasta timestamptz := (w->>'hasta')::timestamptz;
  v_ant timestamptz := (w->>'ant')::timestamptz;
  v_mods jsonb := coalesce(w->'plan'->'modulos', '[]'::jsonb);
  v_out jsonb;
begin
  with ven as (
    select v.id, v.conductor_id, v.tipo_item, v.monto, coalesce(v.metodo_pago, 'EFECTIVO') as metodo, v.created_at,
           coalesce(v.gemas_recolector, 0) as gemas, (v.created_at at time zone 'America/Lima') as lima
      from public.ventas v
     where v.recolector_id = v_id and not coalesce(v.anulado, false)
       and v.created_at >= v_ant and v.created_at < v_hasta
  ),
  act as (select * from ven where created_at >= v_desde),
  ant as (select * from ven where created_at < v_desde)
  select jsonb_build_object(
    'desde', v_desde, 'hasta', v_hasta, 'desde_min', w->'desde_min', 'plan', w->'plan',
    'total', coalesce((select sum(monto) from act), 0),
    'total_ant', coalesce((select sum(monto) from ant), 0),
    'ventas', (select count(*) from act),
    'ventas_ant', (select count(*) from ant),
    'conductores', (select count(distinct conductor_id) from act),
    'conductores_ant', (select count(distinct conductor_id) from ant),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'total', d.t) order by d.dia) from (
        select to_char(lima, 'YYYY-MM-DD') as dia, sum(monto) as t from act group by 1) d), '[]'::jsonb),
    'horas_pico', coalesce((select jsonb_agg(jsonb_build_object('dow', q.dow, 'hora', q.hora, 'valor',
               round(q.n::numeric / greatest(1, (
                 select count(*) from generate_series(date_trunc('day', v_desde at time zone 'America/Lima'),
                                                      date_trunc('day', v_hasta at time zone 'America/Lima'), interval '1 day') g
                  where extract(dow from g)::int = q.dow)), 2)))
        from (select extract(dow from lima)::int as dow, extract(hour from lima)::int as hora, count(*) as n
                from act group by 1, 2) q), '[]'::jsonb),
    'metodos', coalesce((select jsonb_agg(jsonb_build_object('metodo', m.metodo, 'total', m.t, 'ventas', m.n, 'total_ant', m.ta) order by m.t desc) from (
        select metodo, coalesce(sum(monto) filter (where created_at >= v_desde), 0) as t,
               count(*) filter (where created_at >= v_desde) as n,
               coalesce(sum(monto) filter (where created_at < v_desde), 0) as ta
          from ven group by metodo) m where m.t > 0 or m.ta > 0), '[]'::jsonb),
    'tipos', coalesce((select jsonb_agg(jsonb_build_object('tipo', x.tipo_item, 'total', x.t, 'ventas', x.n) order by x.t desc) from (
        select tipo_item, sum(monto) as t, count(*) as n from act group by 1) x), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(x order by x.total desc) from (
        select coalesce(c.nombre, 'Conductor') as nombre, count(*) as ventas, sum(a.monto) as total
          from act a left join public.conductores c on c.id = a.conductor_id
         group by c.id, c.nombre order by sum(a.monto) desc limit 5) x), '[]'::jsonb),
    'gemas', case when v_mods ? 'gemas' then jsonb_build_object(
        'recibidas', coalesce((select sum(gemas) from act), 0),
        'recibidas_ant', coalesce((select sum(gemas) from ant), 0),
        'ventas_con_gemas', (select count(*) from act where gemas > 0),
        'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'gemas', d.g) order by d.dia) from (
            select to_char(lima, 'YYYY-MM-DD') as dia, sum(gemas) as g from act where gemas > 0 group by 1) d), '[]'::jsonb)
      ) else null end
  ) into v_out;
  return v_out;
end;
$$;
revoke execute on function public.taxi_dashboard_recolector(timestamptz, timestamptz) from public, anon;
grant execute on function public.taxi_dashboard_recolector(timestamptz, timestamptz) to authenticated;

-- ------------------------------------------------------------------ Excel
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
               'fecha', to_char(coalesce(m.finalizado_at, m.created_at) at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI'),
               'tipo', 'Viaje', 'detalle', coalesce(u.nombre, 'Pasajero'),
               'monto', coalesce(substring(m.mensaje from '([0-9]+(?:\.[0-9]+)?)')::numeric, 0),
               'gemas', case when m.gema_estado = 'cobrada' then coalesce(m.gemas_cantidad, 1) else 0 end) as x
        from public.chat_mensajes m left join public.usuarios u on u.id = m.pasajero_id
       where m.conductor_id = v_id and m.tipo = 'oferta' and m.estado_oferta = 'finalizado'
         and coalesce(m.finalizado_at, m.created_at) >= v_desde and coalesce(m.finalizado_at, m.created_at) < v_hasta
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
