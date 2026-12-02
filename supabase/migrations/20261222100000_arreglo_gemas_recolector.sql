-- =========================================================================
-- Arreglo: gemas del recolector.
--
-- ventas.gemas_recolector NO es una cantidad: es el id (uuid) del recolector
-- que recibio las gemas del canje; la cantidad esta en ventas.gemas_usadas.
-- Se usaba como numero y fallaba:
--   * taxi_gemas_meta('recolector')  -> "function sum(uuid) does not exist"
--     (la curva de la meta del recolector).
--   * taxi_dashboard_recolector / taxi_dashboard_detalle ->
--     "COALESCE types uuid and integer cannot be matched".
-- Ahora: gemas = gemas_usadas de las ventas cuyo gemas_recolector es el.
--
-- Proyecto: Taxi-PE. Idempotente. Va despues de 20261221100000.
-- =========================================================================

create or replace function public.taxi_gemas_meta(p_rol text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_tramos jsonb;
  v_meta integer;
  v_tiene integer;
  v_ref timestamptz;
  v_vence timestamptz;
  v_desde timestamptz;
  v_serie jsonb;
  v_suma integer;
  v_cfg public.taxi_gemas_config;
begin
  if p_rol = 'conductor' then
    v_id := public.taxi_mi_conductor_id();
    if v_id is null then
      raise exception 'Solo conductores.' using errcode = '42501';
    end if;
    select recolectadas, meta_ref into v_tiene, v_ref from public.taxi_gemas_conductores where conductor_id = v_id;
    select vencimiento_suscripcion into v_vence from public.conductores where id = v_id;
    v_meta := public.taxi__meta_conductor(v_id);
    select max(v.created_at) into v_desde
      from public.ventas v
     where v.conductor_id = v_id and v.tipo_item = 'membresia' and not coalesce(v.anulado, false);
  elsif p_rol = 'recolector' then
    v_id := auth.uid();
    if public.taxi_rol() is distinct from 'recolector' then
      raise exception 'Solo recolectores.' using errcode = '42501';
    end if;
    select recolectadas, meta_ref into v_tiene, v_ref from public.taxi_gemas_recolectores where recolector_id = v_id;
    select membresia_vencimiento, membresia_inicio into v_vence, v_desde from public.usuarios where id = v_id;
    v_meta := public.taxi__meta_recolector(v_id);
  else
    raise exception 'Rol inválido.' using errcode = '22023';
  end if;
  v_tiene := coalesce(v_tiene, 0);
  if v_desde is null or (v_vence is not null and v_desde >= v_vence) then
    v_desde := coalesce(v_vence, now() + interval '30 days') - interval '30 days';
  end if;
  if v_desde > now() then
    v_desde := now() - interval '1 day';
  end if;

  if p_rol = 'conductor' then
    select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]'::jsonb), coalesce(sum(n), 0)
      into v_serie, v_suma
      from (select (m.created_at at time zone 'America/Lima')::date as d, sum(-m.delta)::integer as n
              from public.taxi_gemas_movimientos m
             where m.conductor_id = v_id and m.motivo = 'viaje' and m.created_at >= v_desde
             group by 1) x;
  else
    select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]'::jsonb), coalesce(sum(n), 0)
      into v_serie, v_suma
      from (select (v.created_at at time zone 'America/Lima')::date as d, sum(v.gemas_usadas)::integer as n
              from public.ventas v
             where v.gemas_recolector = v_id and coalesce(v.gemas_usadas, 0) > 0
               and not coalesce(v.anulado, false) and v.created_at >= v_desde
             group by 1) x;
  end if;

  v_tramos := public.taxi__tramos_actual(p_rol, v_id);
  select * into v_cfg from public.taxi_gemas_config where id;
  return jsonb_build_object(
    'meta', v_meta,
    'tiene', v_tiene,
    'valor', coalesce(v_cfg.valor, 0.10),
    'activo', coalesce(v_cfg.activo, false),
    'tramos', (select coalesce(jsonb_agg(jsonb_build_object(
                  'indice', i, 'gemas', (t->>'gemas')::integer, 'valor', (t->>'valor')::numeric,
                  'monto', round((t->>'gemas')::integer * (t->>'valor')::numeric, 2)) order by i), '[]'::jsonb)
                 from jsonb_array_elements(v_tramos) with ordinality as x(t, i)),
    'puede_cambiar', (v_ref is null or v_ref is distinct from coalesce(v_vence, 'infinity'::timestamptz))
                     and exists (select 1 from jsonb_array_elements(v_tramos) t where (t->>'gemas')::integer > v_meta),
    'vence', v_vence,
    'desde', v_desde,
    'inicio', greatest(0, v_tiene - v_suma),
    'serie', v_serie
  );
end;
$$;
revoke execute on function public.taxi_gemas_meta(text) from public, anon;
grant execute on function public.taxi_gemas_meta(text) to authenticated;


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
           case when v.gemas_recolector = v_id then coalesce(v.gemas_usadas, 0) else 0 end as gemas, (v.created_at at time zone 'America/Lima') as lima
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
               'gemas', case when v.gemas_recolector = v_id then coalesce(v.gemas_usadas, 0) else 0 end, 'anulada', coalesce(v.anulado, false)) order by v.created_at)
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
