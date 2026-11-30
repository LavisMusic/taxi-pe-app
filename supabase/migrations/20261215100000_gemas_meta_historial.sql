-- =========================================================================
-- Meta de gemas: historial del periodo para la curva del gráfico.
--
-- taxi_gemas_meta devuelve además:
--   desde:  inicio del periodo (última membresía del conductor, o
--           membresia_inicio del recolector; sin dato, 30 días antes del
--           vencimiento).
--   inicio: gemas que ya tenía al empezar el periodo.
--   serie:  [{ d: fecha, n: gemas cobradas ese día }].
--     Conductor: las verdes que gastaron sus pasajeros (menos devueltas).
--     Recolector: las que le pasaron los conductores al renovar con él.
--
-- Los valores de cada tramo llegan ya calculados desde Caja (un valor por
-- rol), así que taxi__tramos no cambia.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261214110000.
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
      from (select (v.created_at at time zone 'America/Lima')::date as d, sum(v.gemas_recolector)::integer as n
              from public.ventas v
             where v.recolector_id = v_id and coalesce(v.gemas_recolector, 0) > 0
               and not coalesce(v.anulado, false) and v.created_at >= v_desde
             group by 1) x;
  end if;

  v_tramos := public.taxi__tramos(p_rol);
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

notify pgrst, 'reload schema';
