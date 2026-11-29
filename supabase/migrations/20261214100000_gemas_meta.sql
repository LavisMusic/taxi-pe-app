-- =========================================================================
-- Meta de gemas del conductor y del recolector (igual que la del negocio,
-- 0198 en Caja).
--
--   * Cada uno tiene una META: uno de los tramos de su rol. Empieza en el
--     primero (no se elige al crear la cuenta).
--   * Las gemas se juntan hasta la meta (el tope de acumulación ES la meta).
--   * Al renovar solo canjea si llegó a su meta; entonces usa cualquier tramo
--     que alcance. Si no llegó, paga la membresía completa (con su descuento
--     propio, si tiene) y sus gemas se quedan.
--   * Puede SUBIR la meta una vez por periodo de membresía (nunca bajarla);
--     la meta se queda para los periodos siguientes.
--
-- meta: gemas de la meta (null = el primer tramo).
-- meta_ref: vencimiento de la membresía del periodo en que la cambió.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261213120000.
-- =========================================================================

alter table public.taxi_gemas_conductores add column if not exists meta integer;
alter table public.taxi_gemas_conductores add column if not exists meta_ref timestamptz;
alter table public.taxi_gemas_recolectores add column if not exists meta integer;
alter table public.taxi_gemas_recolectores add column if not exists meta_ref timestamptz;

create or replace function public.taxi__meta_de(p_tramos jsonb, p_meta integer)
returns integer
language sql
immutable
as $$
  select coalesce(
    (select min((t->>'gemas')::integer) from jsonb_array_elements(p_tramos) t
      where (t->>'gemas')::integer >= coalesce(p_meta, 0)),
    (select max((t->>'gemas')::integer) from jsonb_array_elements(p_tramos) t),
    10
  );
$$;

create or replace function public.taxi__meta_conductor(p_conductor uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__meta_de(public.taxi__tramos('conductor'),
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
  select public.taxi__meta_de(public.taxi__tramos('recolector'),
                              (select meta from public.taxi_gemas_recolectores where recolector_id = p_uid));
$$;
revoke execute on function public.taxi__meta_recolector(uuid) from public, anon, authenticated;

-- Topes de acumulación = la meta de cada uno.
create or replace function public.taxi__tope_gemas_conductor(p_conductor uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__meta_conductor(p_conductor);
$$;
revoke execute on function public.taxi__tope_gemas_conductor(uuid) from public, anon, authenticated;

create or replace function public.taxi__tope_gemas_recolector(p_uid uuid default auth.uid())
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__meta_recolector(p_uid);
$$;
revoke execute on function public.taxi__tope_gemas_recolector(uuid) from public, anon, authenticated;

-- Cupo del pasajero con este conductor: hasta la meta del conductor.
create or replace function public.taxi__cupo_gemas_pasajero(p_telefono text, p_conductor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg public.taxi_gemas_config;
  v_saldo integer;
  v_por_viaje integer;
  v_max_dia integer;
  v_tope_dia numeric;
  v_hoy integer;
  v_resta_dia integer := 1000000;
  v_resta_soles integer := 1000000;
  v_conductor integer := 1000000;
begin
  select * into v_cfg from public.taxi_gemas_config where id;
  select coalesce(max(verdes), 0) into v_saldo from public.taxi_gemas_saldos where telefono = p_telefono;
  v_por_viaje := greatest(1, coalesce((v_cfg.reglas->'pasajero'->>'max_viaje')::integer, 1));
  v_max_dia := coalesce((v_cfg.reglas->'pasajero'->>'max_dia')::integer, 0);
  v_tope_dia := coalesce((v_cfg.reglas->'pasajero'->>'tope_dia')::numeric, 0);
  v_hoy := public.taxi__gemas_verdes_usadas_hoy(p_telefono);
  if v_max_dia > 0 then
    v_resta_dia := greatest(0, v_max_dia - v_hoy);
  end if;
  if v_tope_dia > 0 and coalesce(v_cfg.valor, 0) > 0 then
    v_resta_soles := greatest(0, floor(v_tope_dia / v_cfg.valor + 1e-9)::integer - v_hoy);
  end if;
  if p_conductor is not null then
    v_conductor := greatest(0, public.taxi__tope_gemas_conductor(p_conductor) - public.taxi__gemas_conductor_ocupadas(p_conductor));
  end if;
  return jsonb_build_object(
    'saldo', v_saldo,
    'por_viaje', v_por_viaje,
    'hoy', v_hoy,
    'resta_dia', least(v_resta_dia, v_resta_soles),
    'cupo_conductor', v_conductor,
    'max', greatest(0, least(v_saldo, v_por_viaje, v_resta_dia, v_resta_soles, v_conductor))
  );
end;
$$;
revoke execute on function public.taxi__cupo_gemas_pasajero(text, uuid) from public, anon, authenticated;

-- Conductor: su caja de gemas (tope = su meta).
create or replace function public.taxi_mis_gemas_conductor()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cond uuid := public.taxi_mi_conductor_id();
  v_cfg public.taxi_gemas_config;
begin
  if v_cond is null then
    raise exception 'Solo conductores.' using errcode = '42501';
  end if;
  select * into v_cfg from public.taxi_gemas_config where id;
  return jsonb_build_object(
    'recolectadas', coalesce((select recolectadas from public.taxi_gemas_conductores where conductor_id = v_cond), 0),
    'apartadas', (select count(*) from public.chat_mensajes where conductor_id = v_cond and gema_estado = 'apartada'),
    'tope', public.taxi__tope_gemas_conductor(v_cond),
    'valor', coalesce(v_cfg.valor, 0.10),
    'activo', coalesce(v_cfg.activo, false)
  );
end;
$$;
revoke execute on function public.taxi_mis_gemas_conductor() from public, anon;
grant execute on function public.taxi_mis_gemas_conductor() to authenticated;

-- Canje: solo si llegó a su meta.
create or replace function public.taxi__canje_conductor(
  p_conductor uuid, p_precio numeric, p_espacio integer default null, p_tramo integer default null, p_lista numeric default null,
  out n integer, out monto numeric, out tramo integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tiene integer;
  v_v numeric;
begin
  n := 0;
  monto := 0;
  tramo := null;
  select coalesce(max(recolectadas), 0) into v_tiene from public.taxi_gemas_conductores where conductor_id = p_conductor;
  if v_tiene < public.taxi__meta_conductor(p_conductor) then
    return;
  end if;
  select c.n, c.monto, c.tramo into n, monto, tramo from public.taxi__canje_tramo('conductor', v_tiene, p_precio, p_tramo, p_lista) c;
  if p_espacio is not null and n > greatest(p_espacio, 0) then
    v_v := case when n > 0 then monto / n else 0 end;
    n := greatest(p_espacio, 0);
    monto := round(n * v_v, 2);
  end if;
end;
$$;
revoke execute on function public.taxi__canje_conductor(uuid, numeric, integer, integer, numeric) from public, anon, authenticated;

create or replace function public.taxi__canje_recolector(
  p_uid uuid, p_precio numeric, p_tramo integer default null, p_lista numeric default null,
  out n integer, out monto numeric, out tramo integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tiene integer;
begin
  n := 0;
  monto := 0;
  tramo := null;
  select coalesce(max(recolectadas), 0) into v_tiene from public.taxi_gemas_recolectores where recolector_id = p_uid;
  if v_tiene < public.taxi__meta_recolector(p_uid) then
    return;
  end if;
  select c.n, c.monto, c.tramo into n, monto, tramo from public.taxi__canje_tramo('recolector', v_tiene, p_precio, p_tramo, p_lista) c;
end;
$$;
revoke execute on function public.taxi__canje_recolector(uuid, numeric, integer, numeric) from public, anon, authenticated;

-- Tramos para el gráfico, con la meta: si no llegó, nada es alcanzable.
drop function if exists public.taxi__lista_tramos(text, integer, numeric, numeric);
create or replace function public.taxi__lista_tramos(p_rol text, p_tiene integer, p_precio numeric, p_lista numeric, p_meta integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tramos jsonb := public.taxi__tramos(p_rol);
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

create or replace function public.taxi_gemas_canje_conductor(p_conductor_id uuid, p_paquete_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_rol text := public.taxi_rol();
  v_paq public.paquetes;
  v_auto record;
  v_espacio integer := null;
  v_cfg public.taxi_gemas_config;
  v_tiene integer;
  v_lista numeric;
  v_meta integer;
begin
  if not (v_rol in ('admin', 'recolector') or p_conductor_id = public.taxi_mi_conductor_id()) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select * into v_cfg from public.taxi_gemas_config where id;
  select * into v_paq from public.paquetes where id::text = p_paquete_id;
  v_tiene := coalesce((select recolectadas from public.taxi_gemas_conductores where conductor_id = p_conductor_id), 0);
  v_meta := public.taxi__meta_conductor(p_conductor_id);
  if v_rol = 'recolector' then
    v_espacio := public.taxi__tope_gemas_recolector(auth.uid())
                 - coalesce((select recolectadas from public.taxi_gemas_recolectores where recolector_id = auth.uid()), 0);
  end if;
  v_lista := case when v_rol in ('admin', 'recolector') then v_paq.precio else coalesce(v_paq.precio_base, v_paq.precio) end;
  if v_paq.id is not null and v_paq.tipo_item = 'membresia' then
    select * into v_auto from public.taxi__canje_conductor(p_conductor_id, v_paq.precio, v_espacio, null, v_lista);
  end if;
  return jsonb_build_object(
    'tiene', v_tiene,
    'meta', v_meta,
    'n', coalesce(v_auto.n, 0),
    'monto', coalesce(v_auto.monto, 0),
    'tramo', v_auto.tramo,
    'valor', coalesce(v_cfg.valor, 0.10),
    'precio', v_paq.precio,
    'lista', v_lista,
    'tramos', case when v_paq.tipo_item = 'membresia'
                   then public.taxi__lista_tramos('conductor', v_tiene, v_paq.precio, v_lista, v_meta) else '[]'::jsonb end,
    'lleno_recolector', v_espacio is not null and v_espacio <= 0
  );
end;
$$;
revoke execute on function public.taxi_gemas_canje_conductor(uuid, text) from public, anon;
grant execute on function public.taxi_gemas_canje_conductor(uuid, text) to authenticated;

create or replace function public.taxi_gemas_canje_recolector(p_recolector_id uuid, p_paquete_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_precio numeric;
  v_auto record;
  v_tiene integer;
  v_meta integer;
begin
  if not (public.taxi_es_admin() or (public.taxi_rol() = 'recolector' and p_recolector_id = auth.uid())) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select precio into v_precio from public.paquetes_recolectores
   where id::text = p_paquete_id and tipo_item = 'membresia' and coalesce(activo, true);
  v_tiene := coalesce((select recolectadas from public.taxi_gemas_recolectores where recolector_id = p_recolector_id), 0);
  v_meta := public.taxi__meta_recolector(p_recolector_id);
  if v_precio is not null then
    select * into v_auto from public.taxi__canje_recolector(p_recolector_id, v_precio);
  end if;
  return jsonb_build_object(
    'tiene', v_tiene,
    'meta', v_meta,
    'n', coalesce(v_auto.n, 0),
    'monto', coalesce(v_auto.monto, 0),
    'tramo', v_auto.tramo,
    'valor', coalesce((select valor from public.taxi_gemas_config where id), 0.10),
    'precio', v_precio,
    'lista', v_precio,
    'tramos', public.taxi__lista_tramos('recolector', v_tiene, v_precio, v_precio, v_meta),
    'puede', public.taxi__recolector_puede_renovar(p_recolector_id)
  );
end;
$$;
revoke execute on function public.taxi_gemas_canje_recolector(uuid, text) from public, anon;
grant execute on function public.taxi_gemas_canje_recolector(uuid, text) to authenticated;

-- ---------- Meta propia: ver y subir ------------------------------------------
-- p_rol: 'conductor' (el conductor de la sesión) o 'recolector' (el usuario
-- de la sesión). { meta, tiene, valor, activo, tramos, puede_cambiar, vence }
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
  elsif p_rol = 'recolector' then
    v_id := auth.uid();
    if public.taxi_rol() is distinct from 'recolector' then
      raise exception 'Solo recolectores.' using errcode = '42501';
    end if;
    select recolectadas, meta_ref into v_tiene, v_ref from public.taxi_gemas_recolectores where recolector_id = v_id;
    select membresia_vencimiento into v_vence from public.usuarios where id = v_id;
    v_meta := public.taxi__meta_recolector(v_id);
  else
    raise exception 'Rol inválido.' using errcode = '22023';
  end if;
  v_tramos := public.taxi__tramos(p_rol);
  select * into v_cfg from public.taxi_gemas_config where id;
  return jsonb_build_object(
    'meta', v_meta,
    'tiene', coalesce(v_tiene, 0),
    'valor', coalesce(v_cfg.valor, 0.10),
    'activo', coalesce(v_cfg.activo, false),
    'tramos', (select coalesce(jsonb_agg(jsonb_build_object(
                  'indice', i, 'gemas', (t->>'gemas')::integer, 'valor', (t->>'valor')::numeric,
                  'monto', round((t->>'gemas')::integer * (t->>'valor')::numeric, 2)) order by i), '[]'::jsonb)
                 from jsonb_array_elements(v_tramos) with ordinality as x(t, i)),
    'puede_cambiar', (v_ref is null or v_ref is distinct from coalesce(v_vence, 'infinity'::timestamptz))
                     and exists (select 1 from jsonb_array_elements(v_tramos) t where (t->>'gemas')::integer > v_meta),
    'vence', v_vence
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
  v_tramos := public.taxi__tramos(p_rol);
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
