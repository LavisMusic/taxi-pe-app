-- =========================================================================
-- La membresía que compra un RECOLECTOR también es una venta.
--
-- Antes, al aprobar su petición (taxi_aprobar_peticion_recolector) solo se
-- le activaba la membresía: no quedaba en el Historial de ventas ni en la
-- caja del admin (que es quien cobra). Ahora:
--   * ventas.tipo_item = 'membresia_recolector', vendida por el admin
--     (recolector_id null, como las ventas del admin) y con el comprador en
--     ventas.recolector_comprador; ventas.peticion_recolector_id la enlaza
--     con su petición (una venta por petición).
--   * Guarda el canje de gemas (gemas_usadas / gemas_monto) y la mejora
--     (credito_mejora), y la membresía de antes (vence_anterior,
--     paquete_anterior).
--   * Las peticiones ya aprobadas sin venta se registran con la fecha en que
--     se aprobaron.
--   * No se anula desde el historial (se corrige con "Corregir membresía").
-- No cambia: el dashboard del admin sigue contando estas membresías desde
-- las peticiones aprobadas (y las de conductores con tipo_item 'membresia'),
-- así que no se cuentan dos veces.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261222100000.
-- =========================================================================

alter table public.ventas add column if not exists recolector_comprador uuid;
alter table public.ventas add column if not exists peticion_recolector_id uuid;
create unique index if not exists ventas_peticion_recolector_uidx
  on public.ventas (peticion_recolector_id) where peticion_recolector_id is not null;

-- Si ventas.tipo_item tiene una regla de valores, que acepte el nuevo.
do $$
declare
  r record;
begin
  for r in
    select c.conname from pg_constraint c
     where c.conrelid = 'public.ventas'::regclass and c.contype = 'c'
       and pg_get_constraintdef(c.oid) ilike '%tipo_item%'
  loop
    execute format('alter table public.ventas drop constraint %I', r.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = 'public.ventas'::regclass and conname = 'ventas_tipo_item_check') then
    alter table public.ventas add constraint ventas_tipo_item_check
      check (tipo_item in ('creditos', 'membresia', 'membresia_recolector'));
  end if;
end $$;

-- La venta de una petición de recolector (aprobada).
create or replace function public.taxi__venta_membresia_recolector(
  p_pet public.peticiones_recarga_recolector,
  p_vence_ant timestamptz,
  p_paquete_ant text,
  p_fecha timestamptz default now()
)
returns public.ventas
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dias integer := coalesce(p_pet.dias_membresia, 30);
  v_detalle text;
  v_venta public.ventas;
begin
  v_detalle := 'Membresía de recolector · ' || coalesce(p_pet.paquete_nombre, 'Membresía') || ' · ' || v_dias || ' días';
  if coalesce(p_pet.gemas_usadas, 0) > 0 then
    v_detalle := v_detalle || ' · ' || p_pet.gemas_usadas || ' gemas (−S/ ' || to_char(coalesce(p_pet.gemas_monto, 0), 'FM999990.00') || ')';
  end if;
  if p_pet.tipo = 'mejora' then
    v_detalle := v_detalle || ' · Mejora (crédito S/ ' || to_char(coalesce(p_pet.credito, 0), 'FM999990.00') || ')';
  end if;
  insert into public.ventas (
    conductor_id, cliente_id, recolector_id, tipo_item, detalle, monto, metodo_pago, voucher_url, created_at,
    creditos_otorgados, dias_otorgados, creditos_descontados, gemas_usadas, gemas_monto, gemas_recolector,
    credito_mejora, vence_anterior, paquete_anterior, recolector_comprador, peticion_recolector_id
  ) values (
    null, null, null, 'membresia_recolector', v_detalle, coalesce(p_pet.monto, 0), coalesce(p_pet.metodo_pago, 'efectivo'),
    p_pet.comprobante_url, coalesce(p_fecha, now()),
    null, v_dias, 0, coalesce(p_pet.gemas_usadas, 0), coalesce(p_pet.gemas_monto, 0), null,
    case when p_pet.tipo = 'mejora' then p_pet.credito end, p_vence_ant, p_paquete_ant, p_pet.recolector_id, p_pet.id
  )
  on conflict (peticion_recolector_id) where peticion_recolector_id is not null do nothing
  returning * into v_venta;
  return v_venta;
end;
$$;
revoke execute on function public.taxi__venta_membresia_recolector(public.peticiones_recarga_recolector, timestamptz, text, timestamptz) from public, anon, authenticated;

-- Aprobar: igual que antes (20261110100000) + la venta.
create or replace function public.taxi_aprobar_peticion_recolector(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pet public.peticiones_recarga_recolector;
  v_vence timestamptz;
  v_ant public.usuarios;
  v_venta public.ventas;
begin
  if not public.taxi_es_admin() then
    raise exception 'Solo el admin aprueba recargas.' using errcode = '42501';
  end if;
  select * into v_pet from public.peticiones_recarga_recolector where id::text = p_id for update;
  if v_pet.id is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  if v_pet.estado <> 'pendiente' then
    return jsonb_build_object('estado', 'ya_resuelta');
  end if;
  select * into v_ant from public.usuarios where id = v_pet.recolector_id for update;
  v_vence := now() + coalesce(v_pet.dias_membresia, 30) * interval '1 day';
  update public.usuarios
     set membresia_inicio = now(),
         membresia_vencimiento = v_vence,
         membresia_cupo = coalesce(v_pet.cupo_conductores, 0),
         membresia_paquete_id = v_pet.paquete_id::text::uuid
   where id = v_pet.recolector_id;
  update public.peticiones_recarga_recolector
     set estado = 'aprobado', resuelto_at = now()
   where id = v_pet.id
  returning * into v_pet;
  v_venta := public.taxi__venta_membresia_recolector(v_pet, v_ant.membresia_vencimiento, v_ant.membresia_paquete_id::text, now());
  return jsonb_build_object('estado', 'ok', 'vence', v_vence, 'cupo', coalesce(v_pet.cupo_conductores, 0),
                            'venta', case when v_venta.id is null then null else to_jsonb(v_venta) end);
end;
$$;
revoke execute on function public.taxi_aprobar_peticion_recolector(text) from public, anon;
grant execute on function public.taxi_aprobar_peticion_recolector(text) to authenticated;

-- Las ya aprobadas que quedaron sin venta (en orden, con su fecha).
do $$
declare
  r public.peticiones_recarga_recolector;
begin
  for r in
    select p.* from public.peticiones_recarga_recolector p
     where p.estado = 'aprobado'
       and not exists (select 1 from public.ventas v where v.peticion_recolector_id = p.id)
     order by coalesce(p.resuelto_at, p.created_at)
  loop
    perform public.taxi__venta_membresia_recolector(r, null, null, coalesce(r.resuelto_at, r.created_at));
  end loop;
end $$;

-- Anular: igual que antes (20261109100000), salvo estas ventas.
create or replace function public.taxi_anular_venta(p_venta_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rol    text := public.taxi_rol();
  v_uid    uuid := auth.uid();
  v_venta  public.ventas;
  v_cred   integer;
  v_dias   integer;
  v_fiados integer := 0;
begin
  if v_rol is null or v_rol not in ('admin', 'recolector') then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;

  select * into v_venta from public.ventas where id::text = p_venta_id for update;
  if v_venta.id is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  if v_rol = 'recolector' and v_venta.recolector_id is distinct from v_uid then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;
  if coalesce(v_venta.anulado, false) then
    return jsonb_build_object('estado', 'ya_anulada');
  end if;
  -- La membresía de un recolector se corrige desde su tarjeta (Corregir
  -- membresía), no anulando la venta.
  if v_venta.tipo_item = 'membresia_recolector' then
    return jsonb_build_object('estado', 'membresia_recolector');
  end if;
  if v_rol = 'recolector' and v_venta.created_at <= (
    select max(hasta) from public.cierres_caja where recolector_id = v_uid
  ) then
    return jsonb_build_object('estado', 'ya_cerrada');
  end if;

  v_cred := coalesce(v_venta.creditos_otorgados, nullif(substring(coalesce(v_venta.detalle, '') from '^(\d+)'), '')::integer, 0);
  v_dias := coalesce(v_venta.dias_otorgados, nullif(substring(coalesce(v_venta.detalle, '') from '·\s*(\d+)\s*días'), '')::integer, 30);

  if v_venta.conductor_id is not null then
    if v_venta.tipo_item = 'membresia' then
      update public.conductores
        set vencimiento_suscripcion = vencimiento_suscripcion - v_dias * interval '1 day'
        where id = v_venta.conductor_id and vencimiento_suscripcion is not null;
    else
      update public.conductores
        set creditos = greatest(coalesce(creditos, 0) - v_cred, 0)
        where id = v_venta.conductor_id;
    end if;
  elsif v_venta.cliente_id is not null and v_venta.tipo_item = 'creditos' then
    update public.usuarios
      set creditos_disponibles = greatest(coalesce(creditos_disponibles, 0) - v_cred, 0)
      where id = v_venta.cliente_id;
  end if;

  if v_venta.recolector_id is not null and v_venta.creditos_descontados > 0 then
    update public.usuarios
      set creditos_disponibles = coalesce(creditos_disponibles, 0) + v_venta.creditos_descontados
      where id = v_venta.recolector_id;
  end if;

  -- Gemas canjeadas: vuelven al conductor y salen de la caja del recolector.
  if coalesce(v_venta.gemas_usadas, 0) > 0 and v_venta.conductor_id is not null then
    insert into public.taxi_gemas_conductores (conductor_id, recolectadas) values (v_venta.conductor_id, v_venta.gemas_usadas)
    on conflict (conductor_id) do update
      set recolectadas = public.taxi_gemas_conductores.recolectadas + excluded.recolectadas, actualizado = now();
    if v_venta.gemas_recolector is not null then
      update public.taxi_gemas_recolectores
         set recolectadas = greatest(recolectadas - v_venta.gemas_usadas, 0), actualizado = now()
       where recolector_id = v_venta.gemas_recolector;
    end if;
  end if;

  update public.ventas set anulado = true where id = v_venta.id;

  if v_venta.metodo_pago = 'fiado' then
    update public.fiados_conductores set estado = 'anulado' where venta_id = v_venta.id;
    get diagnostics v_fiados = row_count;
  end if;

  return jsonb_build_object(
    'estado', 'ok',
    'era_fiado', v_venta.metodo_pago = 'fiado',
    'fiado_encontrado', v_venta.metodo_pago <> 'fiado' or v_fiados > 0
  );
end;
$$;
revoke execute on function public.taxi_anular_venta(text) from public, anon;
grant execute on function public.taxi_anular_venta(text) to authenticated;

notify pgrst, 'reload schema';
