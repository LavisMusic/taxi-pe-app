-- =========================================================================
-- Gemas, nueva economía (fase 2) — Taxi-PE: canje por tramos con precio
-- mínimo para conductores y recolectores (reglas de 0190, copiadas desde
-- Caja a taxi_gemas_config.reglas).
--
--   * Cada uno elige un tramo al pedir su membresía (petición propia:
--     gemas_tramo). Sin tramo (venta del admin o del recolector, o la
--     versión anterior de la app): el tramo más grande que le alcance.
--   * Precio mínimo: la membresía no baja de ese % de su precio de lista;
--     solo se gastan las gemas necesarias para llegar a él.
--   * El tope de acumulación pasa a ser el tramo más grande.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261213110000.
-- =========================================================================

alter table public.peticiones_recarga_conductor add column if not exists gemas_tramo integer;
alter table public.peticiones_recarga_recolector add column if not exists gemas_tramo integer;

create or replace function public.taxi__tramos(p_rol text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_agg(t order by (t->>'gemas')::integer)
      from jsonb_array_elements(coalesce(c.reglas->'tramos'->p_rol, '[{"gemas": 10, "valor": 0.50}]'::jsonb)) t
  ), '[]'::jsonb)
  from public.taxi_gemas_config c where c.id;
$$;
revoke execute on function public.taxi__tramos(text) from public, anon, authenticated;

-- Topes de acumulación: el tramo más grande de cada rol.
create or replace function public.taxi__tope_gemas_conductor()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(max((t->>'gemas')::integer), 10) from jsonb_array_elements(public.taxi__tramos('conductor')) t;
$$;
revoke execute on function public.taxi__tope_gemas_conductor() from public, anon, authenticated;

create or replace function public.taxi__tope_gemas_recolector(p_uid uuid default auth.uid())
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(max((t->>'gemas')::integer), 10) from jsonb_array_elements(public.taxi__tramos('recolector')) t;
$$;
revoke execute on function public.taxi__tope_gemas_recolector(uuid) from public, anon, authenticated;

-- Canje de un tramo con lo que tiene (genérico para los dos roles).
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
  v_tramos jsonb := public.taxi__tramos(p_rol);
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

-- Conductor. p_espacio: lugar del que las recibe (recolector); null = sin límite.
drop function if exists public.taxi__canje_conductor(uuid, numeric, integer);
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
  select coalesce(max(recolectadas), 0) into v_tiene from public.taxi_gemas_conductores where conductor_id = p_conductor;
  select c.n, c.monto, c.tramo into n, monto, tramo from public.taxi__canje_tramo('conductor', v_tiene, p_precio, p_tramo, p_lista) c;
  if p_espacio is not null and n > greatest(p_espacio, 0) then
    v_v := case when n > 0 then monto / n else 0 end;
    n := greatest(p_espacio, 0);
    monto := round(n * v_v, 2);
  end if;
end;
$$;
revoke execute on function public.taxi__canje_conductor(uuid, numeric, integer, integer, numeric) from public, anon, authenticated;

drop function if exists public.taxi__canje_recolector(uuid, numeric);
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
  select coalesce(max(recolectadas), 0) into v_tiene from public.taxi_gemas_recolectores where recolector_id = p_uid;
  select c.n, c.monto, c.tramo into n, monto, tramo from public.taxi__canje_tramo('recolector', v_tiene, p_precio, p_tramo, p_lista) c;
end;
$$;
revoke execute on function public.taxi__canje_recolector(uuid, numeric, integer, numeric) from public, anon, authenticated;

-- Los tramos para la píldora: alcanzables o cuántas faltan, descuento y final.
create or replace function public.taxi__lista_tramos(p_rol text, p_tiene integer, p_precio numeric, p_lista numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tramos jsonb := public.taxi__tramos(p_rol);
  v_out jsonb := '[]'::jsonb;
  v_c record;
  v_i integer;
  v_g integer;
begin
  if coalesce(p_precio, 0) <= 0 then
    return v_out;
  end if;
  for v_i in 1..jsonb_array_length(v_tramos) loop
    v_g := (v_tramos->(v_i - 1)->>'gemas')::integer;
    select * into v_c from public.taxi__canje_tramo(p_rol, p_tiene, p_precio, v_i, p_lista);
    v_out := v_out || jsonb_build_object(
      'indice', v_i, 'gemas', v_g, 'valor', (v_tramos->(v_i - 1)->>'valor')::numeric,
      'alcanzable', coalesce(v_c.n, 0) > 0, 'falta', greatest(0, v_g - p_tiene),
      'n', coalesce(v_c.n, 0), 'monto', coalesce(v_c.monto, 0),
      'final', round(p_precio - coalesce(v_c.monto, 0), 2),
      'topado', coalesce(v_c.n, 0) > 0 and v_c.n < v_g
    );
  end loop;
  return v_out;
end;
$$;
revoke execute on function public.taxi__lista_tramos(text, integer, numeric, numeric) from public, anon, authenticated;

-- Para la app (conductor: lo suyo; admin y recolector: el conductor que
-- atienden). { tiene, n, monto, tramo, valor, precio, lista, tramos }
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
begin
  if not (v_rol in ('admin', 'recolector') or p_conductor_id = public.taxi_mi_conductor_id()) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select * into v_cfg from public.taxi_gemas_config where id;
  select * into v_paq from public.paquetes where id::text = p_paquete_id;
  v_tiene := coalesce((select recolectadas from public.taxi_gemas_conductores where conductor_id = p_conductor_id), 0);
  if v_rol = 'recolector' then
    v_espacio := public.taxi__tope_gemas_recolector(auth.uid())
                 - coalesce((select recolectadas from public.taxi_gemas_recolectores where recolector_id = auth.uid()), 0);
  end if;
  -- Admin y recolector venden con el precio vigente como base del mínimo
  -- (como su venta); el conductor, con el de lista (su petición).
  v_lista := case when v_rol in ('admin', 'recolector') then v_paq.precio else coalesce(v_paq.precio_base, v_paq.precio) end;
  if v_paq.id is not null and v_paq.tipo_item = 'membresia' then
    select * into v_auto from public.taxi__canje_conductor(p_conductor_id, v_paq.precio, v_espacio, null, v_lista);
  end if;
  return jsonb_build_object(
    'tiene', v_tiene,
    'n', coalesce(v_auto.n, 0),
    'monto', coalesce(v_auto.monto, 0),
    'tramo', v_auto.tramo,
    'valor', coalesce(v_cfg.valor, 0.10),
    'precio', v_paq.precio,
    'lista', v_lista,
    'tramos', case when v_paq.tipo_item = 'membresia' then public.taxi__lista_tramos('conductor', v_tiene, v_paq.precio, v_lista) else '[]'::jsonb end,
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
begin
  if not (public.taxi_es_admin() or (public.taxi_rol() = 'recolector' and p_recolector_id = auth.uid())) then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select precio into v_precio from public.paquetes_recolectores
   where id::text = p_paquete_id and tipo_item = 'membresia' and coalesce(activo, true);
  v_tiene := coalesce((select recolectadas from public.taxi_gemas_recolectores where recolector_id = p_recolector_id), 0);
  if v_precio is not null then
    select * into v_auto from public.taxi__canje_recolector(p_recolector_id, v_precio);
  end if;
  return jsonb_build_object(
    'tiene', v_tiene,
    'n', coalesce(v_auto.n, 0),
    'monto', coalesce(v_auto.monto, 0),
    'tramo', v_auto.tramo,
    'valor', coalesce((select valor from public.taxi_gemas_config where id), 0.10),
    'precio', v_precio,
    'lista', v_precio,
    'tramos', public.taxi__lista_tramos('recolector', v_tiene, v_precio, v_precio),
    'puede', public.taxi__recolector_puede_renovar(p_recolector_id)
  );
end;
$$;
revoke execute on function public.taxi_gemas_canje_recolector(uuid, text) from public, anon;
grant execute on function public.taxi_gemas_canje_recolector(uuid, text) to authenticated;

-- Peticiones propias: canjean el tramo elegido (igual que 20261110100000 + tramo).
create or replace function public.fn_peticion_recarga_conductor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p     public.paquetes;
  v_vence timestamptz;
  v_c     record;
begin
  select * into v_p from public.paquetes
   where id::text = new.paquete_id and coalesce(activo, true) and tipo_item = 'membresia';
  if not found then
    raise exception 'Ese paquete ya no existe. Elige otro.' using errcode = '22023';
  end if;
  select vencimiento_suscripcion into v_vence from public.conductores where id = new.conductor_id;
  if v_vence is not null and v_vence > now() then
    raise exception 'Tienes una membresía vigente: podrás recargar cuando termine.' using errcode = '22023';
  end if;
  if new.metodo_pago not in ('yape', 'plin', 'otros') or nullif(trim(new.comprobante_url), '') is null then
    raise exception 'Elige Yape, Plin u Otros y adjunta tu comprobante.' using errcode = '22023';
  end if;
  new.paquete_nombre      := v_p.nombre;
  new.paquete_descripcion := v_p.descripcion;
  new.tipo_item           := 'membresia';
  new.creditos            := null;
  new.dias_membresia      := v_p.dias_membresia;
  new.monto               := v_p.precio;
  new.estado              := 'pendiente';
  new.venta_id            := null;
  new.resuelto_at         := null;
  new.created_at          := now();
  new.gemas_usadas        := 0;
  new.gemas_monto         := 0;

  if coalesce(new.usar_gemas, false) then
    perform pg_advisory_xact_lock(hashtext('gema-conductor:' || new.conductor_id::text));
    select * into v_c from public.taxi__canje_conductor(new.conductor_id, v_p.precio, null, new.gemas_tramo, coalesce(v_p.precio_base, v_p.precio));
    if coalesce(v_c.n, 0) > 0 then
      update public.taxi_gemas_conductores
         set recolectadas = recolectadas - v_c.n, actualizado = now()
       where conductor_id = new.conductor_id;
      new.gemas_usadas := v_c.n;
      new.gemas_monto := v_c.monto;
      new.monto := greatest(v_p.precio - v_c.monto, 0);
    end if;
  end if;
  new.usar_gemas := new.gemas_usadas > 0;
  return new;
end;
$$;

create or replace function public.fn_peticion_recarga_recolector()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.paquetes_recolectores;
  v_n integer := 0;
  v_monto numeric := 0;
begin
  select * into v_p from public.paquetes_recolectores
   where id::text = new.paquete_id::text and tipo_item = 'membresia' and coalesce(activo, true);
  if v_p.id is null then
    raise exception 'Ese paquete ya no está disponible. Elige otro.' using errcode = '22023';
  end if;
  if not coalesce(public.taxi__recolector_puede_renovar(new.recolector_id), true) then
    raise exception 'Tu membresía sigue vigente y con cupo: podrás comprar otra cuando se te acabe el cupo o venza.' using errcode = '22023';
  end if;
  new.paquete_nombre := v_p.nombre;
  new.tipo_item := 'membresia';
  new.creditos := null;
  new.dias_membresia := v_p.dias_membresia;
  new.cupo_conductores := v_p.cupo_conductores;
  new.monto := v_p.precio;
  new.estado := 'pendiente';
  new.resuelto_at := null;
  new.gemas_usadas := 0;
  new.gemas_monto := 0;
  if coalesce(new.usar_gemas, false) then
    perform pg_advisory_xact_lock(hashtext('gema-recolector:' || new.recolector_id::text));
    select c.n, c.monto into v_n, v_monto from public.taxi__canje_recolector(new.recolector_id, v_p.precio, new.gemas_tramo) c;
    if coalesce(v_n, 0) > 0 then
      update public.taxi_gemas_recolectores
         set recolectadas = recolectadas - v_n, actualizado = now()
       where recolector_id = new.recolector_id;
      new.gemas_usadas := v_n;
      new.gemas_monto := v_monto;
      new.monto := greatest(v_p.precio - v_monto, 0);
    end if;
  end if;
  new.usar_gemas := new.gemas_usadas > 0;
  return new;
end;
$$;

notify pgrst, 'reload schema';
