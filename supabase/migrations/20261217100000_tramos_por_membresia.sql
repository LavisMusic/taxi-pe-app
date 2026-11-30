-- =========================================================================
-- Tramos de gemas por membresía: cada paquete con los suyos.
--
-- Caja manda reglas.tramos_paquete = { conductor: { "<id>": [...] },
-- recolector: { "<id>": [...] } } (Caja 0203). Orden para elegir los
-- tramos de una membresía:
--   1. los de ese paquete (tramos_paquete),
--   2. los de su tipo, mensual o anual (tramos_tipo, 20261216100000),
--   3. los de siempre (tramos).
-- El canje busca el paquete que se compra por su precio (y precio de
-- lista); la meta y el tope, el paquete de la membresía que tiene hoy (por
-- los días de la última membresía del conductor, o del periodo del
-- recolector).
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261216100000.
-- =========================================================================

create or replace function public.taxi__tramos_para(p_rol text, p_paquete text, p_dias integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(t order by (t->>'gemas')::integer)
      from jsonb_array_elements(
        case
          when p_paquete is not null
           and jsonb_typeof(c.reglas->'tramos_paquete'->p_rol->p_paquete) = 'array'
           and jsonb_array_length(c.reglas->'tramos_paquete'->p_rol->p_paquete) > 0
          then c.reglas->'tramos_paquete'->p_rol->p_paquete
          when jsonb_typeof(c.reglas->'tramos_tipo'->p_rol->(case when coalesce(p_dias, 0) >= 360 then 'anual' else 'mensual' end)) = 'array'
           and jsonb_array_length(c.reglas->'tramos_tipo'->p_rol->(case when coalesce(p_dias, 0) >= 360 then 'anual' else 'mensual' end)) > 0
          then c.reglas->'tramos_tipo'->p_rol->(case when coalesce(p_dias, 0) >= 360 then 'anual' else 'mensual' end)
          else coalesce(c.reglas->'tramos'->p_rol, '[{"gemas": 10, "valor": 0.50}]'::jsonb)
        end) t
  ), '[]'::jsonb)
  from public.taxi_gemas_config c where c.id;
$$;
revoke execute on function public.taxi__tramos_para(text, text, integer) from public, anon, authenticated;

-- Paquetes de membresía de un rol: { id, dias, precio, lista, activo }.
create or replace function public.taxi__membresias(p_rol text)
returns table (id text, dias integer, precio numeric, lista numeric, activo boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.id::text, p.dias_membresia, p.precio, coalesce(p.precio_base, p.precio), coalesce(p.activo, true)
    from public.paquetes p
   where p_rol = 'conductor' and p.tipo_item = 'membresia' and p.dias_membresia is not null
  union all
  select r.id::text, r.dias_membresia, r.precio, coalesce(r.precio_base, r.precio), coalesce(r.activo, true)
    from public.paquetes_recolectores r
   where p_rol = 'recolector' and r.tipo_item = 'membresia' and r.dias_membresia is not null;
$$;
revoke execute on function public.taxi__membresias(text) from public, anon, authenticated;

-- Tramos del paquete que se compra (buscado por su precio).
create or replace function public.taxi__tramos_precio(p_rol text, p_precio numeric, p_lista numeric default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__tramos_para(p_rol, m.id, m.dias)
    from (select null::text as id, null::integer as dias) vacio
    left join lateral (
      select x.id, x.dias from public.taxi__membresias(p_rol) x
       where x.precio = p_precio
       order by x.activo desc, (p_lista is not null and x.lista = p_lista) desc
       limit 1) m on true;
$$;
revoke execute on function public.taxi__tramos_precio(text, numeric, numeric) from public, anon, authenticated;

-- Tramos de la membresía que tiene hoy (por sus días).
create or replace function public.taxi__tramos_actual(p_rol text, p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with d as (
    select case
      when p_rol = 'conductor' then
        (select v.dias_otorgados from public.ventas v
          where v.conductor_id = p_id and v.tipo_item = 'membresia' and not coalesce(v.anulado, false)
          order by v.created_at desc limit 1)
      else
        (select round(extract(epoch from (u.membresia_vencimiento - u.membresia_inicio)) / 86400)::integer
           from public.usuarios u where u.id = p_id)
    end as dias
  )
  select public.taxi__tramos_para(p_rol,
           (select x.id from public.taxi__membresias(p_rol) x, d
             where x.dias = d.dias order by x.activo desc limit 1),
           (select dias from d));
$$;
revoke execute on function public.taxi__tramos_actual(text, uuid) from public, anon, authenticated;

create or replace function public.taxi__meta_conductor(p_conductor uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__meta_de(public.taxi__tramos_actual('conductor', p_conductor),
                              (select meta from public.taxi_gemas_conductores where conductor_id = p_conductor));
$$;
revoke execute on function public.taxi__meta_conductor(uuid) from public, anon, authenticated;

create or replace function public.taxi__meta_recolector(p_uid uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__meta_de(public.taxi__tramos_actual('recolector', p_uid),
                              (select meta from public.taxi_gemas_recolectores where recolector_id = p_uid));
$$;
revoke execute on function public.taxi__meta_recolector(uuid) from public, anon, authenticated;

-- Canje de un tramo: con los tramos del paquete que se compra.
create or replace function public.taxi__canje_tramo(
  p_rol text, p_tiene integer, p_precio numeric, p_tramo integer, p_lista numeric,
  out n integer, out monto numeric, out tramo integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg public.taxi_gemas_config;
  v_tramos jsonb := public.taxi__tramos_precio(p_rol, p_precio, p_lista);
  v_i integer;
  v_g integer;
  v_v numeric;
  v_max_desc numeric;
begin
  n := 0;
  monto := 0;
  tramo := null;
  select * into v_cfg from public.taxi_gemas_config where id;
  if not coalesce(v_cfg.activo, false) or coalesce(p_precio, 0) <= 0 or jsonb_array_length(v_tramos) = 0 then
    return;
  end if;
  if p_tramo is null then
    for v_i in reverse jsonb_array_length(v_tramos)..1 loop
      if p_tiene >= (v_tramos->(v_i - 1)->>'gemas')::integer then
        tramo := v_i;
        exit;
      end if;
    end loop;
  elsif p_tramo between 1 and jsonb_array_length(v_tramos)
        and p_tiene >= (v_tramos->(p_tramo - 1)->>'gemas')::integer then
    tramo := p_tramo;
  end if;
  if tramo is null then
    return;
  end if;
  v_g := (v_tramos->(tramo - 1)->>'gemas')::integer;
  v_v := (v_tramos->(tramo - 1)->>'valor')::numeric;
  v_max_desc := greatest(0, p_precio - coalesce(p_lista, p_precio) * coalesce((v_cfg.reglas->>'precio_minimo_pct')::numeric, 0) / 100);
  if v_g * v_v <= v_max_desc + 0.009 then
    n := v_g;
    monto := round(v_g * v_v, 2);
  elsif v_max_desc > 0 and v_v > 0 then
    n := least(v_g, ceil(v_max_desc / v_v - 1e-9)::integer);
    monto := round(v_max_desc, 2);
  end if;
end;
$$;
revoke execute on function public.taxi__canje_tramo(text, integer, numeric, integer, numeric) from public, anon, authenticated;

-- Tramos para las tarjetas al renovar: los del paquete.
create or replace function public.taxi__lista_tramos(p_rol text, p_tiene integer, p_precio numeric, p_lista numeric, p_meta integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tramos jsonb := public.taxi__tramos_precio(p_rol, p_precio, p_lista);
  v_out jsonb := '[]'::jsonb;
  v_n integer;
  v_monto numeric;
  v_i integer;
  v_g integer;
  v_llego boolean := p_tiene >= coalesce(p_meta, 0);
begin
  if coalesce(p_precio, 0) <= 0 then
    return v_out;
  end if;
  for v_i in 1..jsonb_array_length(v_tramos) loop
    v_g := (v_tramos->(v_i - 1)->>'gemas')::integer;
    v_n := 0;
    v_monto := 0;
    if v_llego then
      select c.n, c.monto into v_n, v_monto from public.taxi__canje_tramo(p_rol, p_tiene, p_precio, v_i, p_lista) c;
    end if;
    v_out := v_out || jsonb_build_object(
      'indice', v_i, 'gemas', v_g, 'valor', (v_tramos->(v_i - 1)->>'valor')::numeric,
      'alcanzable', coalesce(v_n, 0) > 0, 'falta', greatest(0, greatest(v_g, coalesce(p_meta, 0)) - p_tiene),
      'n', coalesce(v_n, 0), 'monto', coalesce(v_monto, 0),
      'final', round(p_precio - coalesce(v_monto, 0), 2),
      'topado', coalesce(v_n, 0) > 0 and v_n < v_g
    );
  end loop;
  return v_out;
end;
$$;
revoke execute on function public.taxi__lista_tramos(text, integer, numeric, numeric, integer) from public, anon, authenticated;

-- La meta propia (ver y subir) con los tramos de su membresía.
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

create or replace function public.taxi_gemas_subir_meta(p_rol text, p_gemas integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_tramos jsonb;
  v_meta integer;
  v_ref timestamptz;
  v_vence timestamptz;
begin
  if p_rol = 'conductor' then
    v_id := public.taxi_mi_conductor_id();
    if v_id is null then
      raise exception 'Solo conductores.' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(hashtext('gema-conductor:' || v_id::text));
    select meta_ref into v_ref from public.taxi_gemas_conductores where conductor_id = v_id;
    select vencimiento_suscripcion into v_vence from public.conductores where id = v_id;
    v_meta := public.taxi__meta_conductor(v_id);
  elsif p_rol = 'recolector' then
    v_id := auth.uid();
    if public.taxi_rol() is distinct from 'recolector' then
      raise exception 'Solo recolectores.' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(hashtext('gema-recolector:' || v_id::text));
    select meta_ref into v_ref from public.taxi_gemas_recolectores where recolector_id = v_id;
    select membresia_vencimiento into v_vence from public.usuarios where id = v_id;
    v_meta := public.taxi__meta_recolector(v_id);
  else
    raise exception 'Rol inválido.' using errcode = '22023';
  end if;
  v_tramos := public.taxi__tramos_actual(p_rol, v_id);
  if not exists (select 1 from jsonb_array_elements(v_tramos) t where (t->>'gemas')::integer = p_gemas) then
    raise exception 'Esa meta no es uno de los tramos.' using errcode = '22023';
  end if;
  if p_gemas <= v_meta then
    raise exception 'La meta solo se puede subir.' using errcode = '22023';
  end if;
  if v_ref is not null and v_ref = coalesce(v_vence, 'infinity'::timestamptz) then
    raise exception 'Ya cambiaste tu meta en este periodo: podrás subirla otra vez cuando renueves tu membresía.' using errcode = '22023';
  end if;
  if p_rol = 'conductor' then
    insert into public.taxi_gemas_conductores (conductor_id, recolectadas, meta, meta_ref)
    values (v_id, 0, p_gemas, coalesce(v_vence, 'infinity'::timestamptz))
    on conflict (conductor_id) do update set meta = excluded.meta, meta_ref = excluded.meta_ref, actualizado = now();
  else
    insert into public.taxi_gemas_recolectores (recolector_id, recolectadas, meta, meta_ref)
    values (v_id, 0, p_gemas, coalesce(v_vence, 'infinity'::timestamptz))
    on conflict (recolector_id) do update set meta = excluded.meta, meta_ref = excluded.meta_ref, actualizado = now();
  end if;
  return jsonb_build_object('meta', p_gemas);
end;
$$;
revoke execute on function public.taxi_gemas_subir_meta(text, integer) from public, anon;
grant execute on function public.taxi_gemas_subir_meta(text, integer) to authenticated;

notify pgrst, 'reload schema';
