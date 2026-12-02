-- =========================================================================
-- Mejorar membresía (igual que "Mejorar plan" de Caja, 0182/0184/0185):
-- con la membresía vigente, el conductor o el recolector pasa a una mayor y
-- paga la nueva menos el crédito de lo que no usó de la actual.
--
--   crédito = lo pagado x días que le quedan / días del período pagado
--   (lo pagado = dinero + gemas canjeadas + crédito usado, si fue mejora;
--   nunca se devuelve más de lo pagado). Monto hacia arriba a 10 céntimos.
--   La nueva empieza el día que se aprueba, con sus días completos.
--   En la mejora NO se canjean gemas (se guardan para la renovación).
--
--   peticiones_recarga_conductor / _recolector: tipo 'renovacion' | 'mejora'
--     y el crédito con el que se cotizó.
--   ventas: credito_mejora, vence_anterior, paquete_anterior (anular una
--     mejora devuelve la membresía y el vencimiento de antes).
--   taxi_cotizar_mejora(rol, paquete): la cotización para su cuenta.
--   taxi_aprobar_mejora_conductor(peticion, voucher): el admin aprueba.
--   (La del recolector la aprueba taxi_aprobar_peticion_recolector, que ya
--   empieza la membresía nueva desde hoy.)
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261219100000.
-- =========================================================================

alter table public.peticiones_recarga_conductor add column if not exists tipo text not null default 'renovacion';
alter table public.peticiones_recarga_conductor add column if not exists credito numeric(10, 2);
alter table public.peticiones_recarga_recolector add column if not exists tipo text not null default 'renovacion';
alter table public.peticiones_recarga_recolector add column if not exists credito numeric(10, 2);
do $$ begin
  alter table public.peticiones_recarga_conductor add constraint peticiones_recarga_conductor_tipo_check check (tipo in ('renovacion', 'mejora'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.peticiones_recarga_recolector add constraint peticiones_recarga_recolector_tipo_check check (tipo in ('renovacion', 'mejora'));
exception when duplicate_object then null; end $$;
alter table public.ventas add column if not exists credito_mejora numeric(10, 2);
alter table public.ventas add column if not exists vence_anterior timestamptz;
alter table public.ventas add column if not exists paquete_anterior text;

-- taxi_mi_dashboard también dice qué membresía tiene (para recomendar la mejora).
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
  if p_rol = 'conductor' then
    v_paq := coalesce((select c.membresia_paquete_id::text from public.conductores c where c.id = v_id),
                      public.taxi__paquete_actual(p_rol, v_id));
  else
    v_paq := public.taxi__paquete_actual(p_rol, v_id);
  end if;
  if p_rol = 'recolector' then
    select r.dashboard, r.nombre into v_dash, v_nombre from public.paquetes_recolectores r where r.id::text = v_paq;
  else
    select p.dashboard, p.nombre into v_dash, v_nombre from public.paquetes p where p.id::text = v_paq;
  end if;
  return public.taxi__dashboard_limpio(coalesce(v_dash, '{}'::jsonb))
         || jsonb_build_object('paquete', v_nombre, 'paquete_id', v_paq);
end;
$$;
revoke execute on function public.taxi_mi_dashboard(text) from public, anon;
grant execute on function public.taxi_mi_dashboard(text) to authenticated;

-- ------------------------------------------------------------- Cotización
create or replace function public.taxi__cotizar_mejora(p_rol text, p_id uuid, p_paquete text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_vence timestamptz;
  v_actual text;
  v_nombre text;
  v_precio numeric;
  v_dias_nuevo integer;
  v_cupo integer;
  v_pagado numeric := 0;
  v_dias_periodo integer := 0;
  v_dias integer;
  v_credito numeric := 0;
  v_monto numeric;
  v_sin_pago boolean := true;
begin
  if p_rol = 'recolector' then
    select u.membresia_vencimiento, u.membresia_paquete_id::text into v_vence, v_actual from public.usuarios u where u.id = p_id;
    select r.nombre, r.precio, r.dias_membresia, r.cupo_conductores into v_nombre, v_precio, v_dias_nuevo, v_cupo
      from public.paquetes_recolectores r
     where r.id::text = p_paquete and r.tipo_item = 'membresia' and coalesce(r.activo, true);
  else
    select c.vencimiento_suscripcion, c.membresia_paquete_id::text into v_vence, v_actual from public.conductores c where c.id = p_id;
    select p.nombre, p.precio, p.dias_membresia into v_nombre, v_precio, v_dias_nuevo
      from public.paquetes p
     where p.id::text = p_paquete and p.tipo_item = 'membresia' and coalesce(p.activo, true);
  end if;
  if v_vence is null or v_vence <= now() then
    raise exception 'Tu membresía no está vigente: renuévala eligiendo la que quieras.' using errcode = '22023', hint = 'RENOVAR';
  end if;
  if v_nombre is null then
    raise exception 'Esa membresía no está disponible.' using errcode = '22023';
  end if;
  if p_paquete = v_actual then
    raise exception 'Ya tienes esa membresía.' using errcode = '22023';
  end if;

  v_dias := greatest(ceil(extract(epoch from (v_vence - now())) / 86400)::int, 1);
  if p_rol = 'recolector' then
    select coalesce(pr.monto, 0) + coalesce(pr.gemas_monto, 0) + coalesce(pr.credito, 0),
           greatest(ceil(extract(epoch from (u.membresia_vencimiento - u.membresia_inicio)) / 86400)::int, 1)
      into v_pagado, v_dias_periodo
      from public.peticiones_recarga_recolector pr join public.usuarios u on u.id = pr.recolector_id
     where pr.recolector_id = p_id and pr.estado = 'aprobado' and pr.tipo_item = 'membresia'
     order by pr.resuelto_at desc nulls last, pr.created_at desc limit 1;
  else
    select coalesce(v.monto, 0) + coalesce(v.gemas_monto, 0) + coalesce(v.credito_mejora, 0), greatest(coalesce(v.dias_otorgados, 30), 1)
      into v_pagado, v_dias_periodo
      from public.ventas v
     where v.conductor_id = p_id and v.tipo_item = 'membresia' and not coalesce(v.anulado, false)
     order by v.created_at desc limit 1;
  end if;
  if coalesce(v_dias_periodo, 0) > 0 then
    v_sin_pago := false;
    v_credito := round(least(coalesce(v_pagado, 0) * v_dias / v_dias_periodo, coalesce(v_pagado, 0)), 2);
  end if;

  v_monto := ceil(greatest(coalesce(v_precio, 0) - v_credito, 0) * 10) / 10;
  if v_monto <= 0 then
    raise exception 'Lo que te queda de tu membresía cubre esa: elige una de mayor valor.' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'monto', v_monto, 'credito', v_credito, 'pagado', coalesce(v_pagado, 0), 'dias', v_dias,
    'dias_periodo', coalesce(v_dias_periodo, 0), 'sin_pago', v_sin_pago, 'precio_nuevo', v_precio,
    'dias_nuevo', v_dias_nuevo, 'cupo_nuevo', v_cupo, 'nombre', v_nombre, 'vence', v_vence,
    'vence_nuevo', now() + coalesce(v_dias_nuevo, 30) * interval '1 day'
  );
end;
$$;
revoke execute on function public.taxi__cotizar_mejora(text, uuid, text) from public, anon, authenticated;

create or replace function public.taxi_cotizar_mejora(p_rol text, p_paquete_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi__mi_id(p_rol);
begin
  if v_id is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  return public.taxi__cotizar_mejora(p_rol, v_id, p_paquete_id);
end;
$$;
revoke execute on function public.taxi_cotizar_mejora(text, text) from public, anon;
grant execute on function public.taxi_cotizar_mejora(text, text) to authenticated;

-- ------------------------------------------------ Petición del conductor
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
  v_cot   jsonb;
begin
  select * into v_p from public.paquetes
   where id::text = new.paquete_id and coalesce(activo, true) and tipo_item = 'membresia';
  if not found then
    raise exception 'Ese paquete ya no existe. Elige otro.' using errcode = '22023';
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
  new.credito             := null;
  new.tipo                := coalesce(new.tipo, 'renovacion');

  -- Mejora: con la membresía vigente, paga la nueva menos su crédito.
  if new.tipo = 'mejora' then
    v_cot := public.taxi__cotizar_mejora('conductor', new.conductor_id, new.paquete_id);
    new.monto := (v_cot->>'monto')::numeric;
    new.credito := (v_cot->>'credito')::numeric;
    new.usar_gemas := false;
    return new;
  end if;

  select vencimiento_suscripcion into v_vence from public.conductores where id = new.conductor_id;
  if v_vence is not null and v_vence > now() then
    raise exception 'Tienes una membresía vigente: podrás renovar cuando termine (o mejorarla a una mayor).' using errcode = '22023';
  end if;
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

-- El admin aprueba una mejora del conductor: venta + membresía nueva desde hoy.
create or replace function public.taxi_aprobar_mejora_conductor(p_peticion_id bigint, p_voucher_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pet   public.peticiones_recarga_conductor;
  v_paq   public.paquetes;
  v_cond  public.conductores;
  v_venta public.ventas;
  v_dias  integer;
  v_det   text;
begin
  if not public.taxi_es_admin() then
    raise exception 'Solo el admin aprueba recargas.' using errcode = '42501';
  end if;
  select * into v_pet from public.peticiones_recarga_conductor where id = p_peticion_id for update;
  if v_pet.id is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  if v_pet.estado <> 'pendiente' then
    return jsonb_build_object('estado', 'ya_resuelta');
  end if;
  if v_pet.tipo <> 'mejora' then
    return jsonb_build_object('estado', 'no_es_mejora');
  end if;
  select * into v_paq from public.paquetes where id::text = v_pet.paquete_id;
  select * into v_cond from public.conductores where id = v_pet.conductor_id for update;
  if v_paq.id is null or v_cond.id is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  v_dias := coalesce(v_paq.dias_membresia, v_pet.dias_membresia, 30);
  v_det := 'Mejora a ' || v_paq.nombre || ' · ' || v_dias || ' días'
           || case when coalesce(v_pet.credito, 0) > 0 then ' (crédito −S/ ' || to_char(v_pet.credito, 'FM999990.00') || ')' else '' end;

  insert into public.ventas (
    conductor_id, cliente_id, recolector_id, tipo_item, detalle, monto, metodo_pago, voucher_url,
    creditos_otorgados, dias_otorgados, creditos_descontados, gemas_usadas, gemas_monto, gemas_recolector,
    credito_mejora, vence_anterior, paquete_anterior
  )
  values (
    v_cond.id, null, null, 'membresia', v_det, v_pet.monto, v_pet.metodo_pago, p_voucher_url,
    null, v_dias, 0, 0, 0, null,
    coalesce(v_pet.credito, 0), v_cond.vencimiento_suscripcion, v_cond.membresia_paquete_id::text
  )
  returning * into v_venta;

  update public.conductores
     set vencimiento_suscripcion = now() + v_dias * interval '1 day',
         membresia_paquete_id = v_paq.id
   where id = v_cond.id
   returning * into v_cond;
  update public.peticiones_recarga_conductor
     set estado = 'aprobado', resuelto_at = now(), venta_id = v_venta.id::text
   where id = v_pet.id;
  return jsonb_build_object('estado', 'ok', 'venta', to_jsonb(v_venta), 'conductor', to_jsonb(v_cond));
end;
$$;
revoke execute on function public.taxi_aprobar_mejora_conductor(bigint, text) from public, anon;
grant execute on function public.taxi_aprobar_mejora_conductor(bigint, text) to authenticated;

-- Anular una mejora: vuelve la membresía y el vencimiento de antes (corre
-- después de lo que hace taxi_anular_venta con los días).
create or replace function public.fn_ventas_anular_mejora()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.anulado, false) and not coalesce(old.anulado, false)
     and new.conductor_id is not null and new.tipo_item = 'membresia' and new.credito_mejora is not null then
    update public.conductores
       set vencimiento_suscripcion = new.vence_anterior,
           membresia_paquete_id = coalesce((select p.id from public.paquetes p where p.id::text = new.paquete_anterior), membresia_paquete_id)
     where id = new.conductor_id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ventas_anular_mejora on public.ventas;
create trigger trg_ventas_anular_mejora
  after update of anulado on public.ventas
  for each row execute function public.fn_ventas_anular_mejora();

-- ----------------------------------------------- Petición del recolector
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
  v_cot jsonb;
begin
  select * into v_p from public.paquetes_recolectores
   where id::text = new.paquete_id::text and tipo_item = 'membresia' and coalesce(activo, true);
  if v_p.id is null then
    raise exception 'Ese paquete ya no está disponible. Elige otro.' using errcode = '22023';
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
  new.credito := null;
  new.tipo := coalesce(new.tipo, 'renovacion');

  if new.tipo = 'mejora' then
    v_cot := public.taxi__cotizar_mejora('recolector', new.recolector_id, new.paquete_id::text);
    new.monto := (v_cot->>'monto')::numeric;
    new.credito := (v_cot->>'credito')::numeric;
    new.usar_gemas := false;
    return new;
  end if;

  if not coalesce(public.taxi__recolector_puede_renovar(new.recolector_id), true) then
    raise exception 'Tu membresía sigue vigente y con cupo: podrás comprar otra cuando se te acabe el cupo o venza (o mejorarla a una mayor).' using errcode = '22023';
  end if;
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
