-- =========================================================================
-- Membresía de recolector: comprobante y anular.
--
--  * Aprobar recibe el comprobante ya copiado a ventas-comprobantes
--    (p_voucher_url), como las recargas de conductores, para verlo en el
--    Historial de ventas.
--  * La venta guarda la membresía completa de antes (inicio, vencimiento,
--    cupo y paquete).
--  * Anular (solo el admin, solo su última membresía): vuelve la membresía
--    de antes, le devuelve las gemas que canjeó y la petición queda
--    'anulado' (deja de contar en el dashboard del admin y en la caja del
--    recolector). Si la venta no tiene la membresía de antes guardada (las
--    registradas después, de 20261223100000), su membresía vence hoy.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261223100000.
-- =========================================================================

alter table public.ventas add column if not exists inicio_anterior timestamptz;
alter table public.ventas add column if not exists cupo_anterior integer;

-- Si peticiones_recarga_recolector.estado tiene una regla, que acepte 'anulado'.
do $$
declare
  r record;
  v_vals text[];
begin
  for r in
    select c.conname from pg_constraint c
     where c.conrelid = 'public.peticiones_recarga_recolector'::regclass and c.contype = 'c'
       and pg_get_constraintdef(c.oid) ilike '%estado%'
  loop
    execute format('alter table public.peticiones_recarga_recolector drop constraint %I', r.conname);
  end loop;
  select array_agg(distinct x) into v_vals from (
    select estado as x from public.peticiones_recarga_recolector where estado is not null
    union select unnest(array['pendiente', 'aprobado', 'rechazado', 'anulado'])
  ) s;
  execute format('alter table public.peticiones_recarga_recolector add constraint peticiones_recarga_recolector_estado_check check (estado = any (%L::text[]))', v_vals);
end $$;

-- La venta: igual que 20261223100000, más inicio y cupo de antes.
drop function if exists public.taxi__venta_membresia_recolector(public.peticiones_recarga_recolector, timestamptz, text, timestamptz);
create or replace function public.taxi__venta_membresia_recolector(
  p_pet public.peticiones_recarga_recolector,
  p_ant public.usuarios,
  p_voucher_url text default null,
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
    credito_mejora, vence_anterior, paquete_anterior, inicio_anterior, cupo_anterior, recolector_comprador, peticion_recolector_id
  ) values (
    null, null, null, 'membresia_recolector', v_detalle, coalesce(p_pet.monto, 0), coalesce(p_pet.metodo_pago, 'efectivo'),
    coalesce(nullif(p_voucher_url, ''), case when p_pet.comprobante_url like 'privado:%' then null else p_pet.comprobante_url end),
    coalesce(p_fecha, now()),
    null, v_dias, 0, coalesce(p_pet.gemas_usadas, 0), coalesce(p_pet.gemas_monto, 0), null,
    case when p_pet.tipo = 'mejora' then p_pet.credito end,
    p_ant.membresia_vencimiento, p_ant.membresia_paquete_id::text, p_ant.membresia_inicio, p_ant.membresia_cupo,
    p_pet.recolector_id, p_pet.id
  )
  on conflict (peticion_recolector_id) where peticion_recolector_id is not null do nothing
  returning * into v_venta;
  return v_venta;
end;
$$;
revoke execute on function public.taxi__venta_membresia_recolector(public.peticiones_recarga_recolector, public.usuarios, text, timestamptz) from public, anon, authenticated;

-- Aprobar: con el comprobante copiado por el admin.
drop function if exists public.taxi_aprobar_peticion_recolector(text);
create or replace function public.taxi_aprobar_peticion_recolector(p_id text, p_voucher_url text default null)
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
  v_venta := public.taxi__venta_membresia_recolector(v_pet, v_ant, p_voucher_url, now());
  return jsonb_build_object('estado', 'ok', 'vence', v_vence, 'cupo', coalesce(v_pet.cupo_conductores, 0),
                            'venta', case when v_venta.id is null then null else to_jsonb(v_venta) end);
end;
$$;
revoke execute on function public.taxi_aprobar_peticion_recolector(text, text) from public, anon;
grant execute on function public.taxi_aprobar_peticion_recolector(text, text) to authenticated;

-- Anular: igual que 20261223100000, y ahora también la membresía del recolector.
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
  -- Membresía que compró un recolector (solo el admin, solo la última):
  -- vuelve la de antes, sus gemas regresan y la petición queda anulada.
  if v_venta.tipo_item = 'membresia_recolector' then
    if v_rol <> 'admin' then
      return jsonb_build_object('estado', 'sin_permiso');
    end if;
    if exists (
      select 1 from public.ventas o
       where o.tipo_item = 'membresia_recolector' and o.recolector_comprador = v_venta.recolector_comprador
         and not coalesce(o.anulado, false) and o.id <> v_venta.id and o.created_at > v_venta.created_at
    ) then
      return jsonb_build_object('estado', 'no_es_ultima');
    end if;
    if v_venta.vence_anterior is not null or v_venta.inicio_anterior is not null then
      update public.usuarios
         set membresia_inicio = v_venta.inicio_anterior,
             membresia_vencimiento = v_venta.vence_anterior,
             membresia_cupo = coalesce(v_venta.cupo_anterior, membresia_cupo),
             membresia_paquete_id = case when v_venta.paquete_anterior ~* '^[0-9a-f-]{36}$'
                                         then v_venta.paquete_anterior::uuid else membresia_paquete_id end
       where id = v_venta.recolector_comprador;
    else
      -- Sin la membresía de antes guardada (ventas registradas después): vence hoy.
      update public.usuarios
         set membresia_vencimiento = least(coalesce(membresia_vencimiento, now()), now())
       where id = v_venta.recolector_comprador;
    end if;
    if coalesce(v_venta.gemas_usadas, 0) > 0 then
      insert into public.taxi_gemas_recolectores (recolector_id, recolectadas) values (v_venta.recolector_comprador, v_venta.gemas_usadas)
      on conflict (recolector_id) do update
        set recolectadas = public.taxi_gemas_recolectores.recolectadas + excluded.recolectadas, actualizado = now();
    end if;
    update public.peticiones_recarga_recolector set estado = 'anulado' where id = v_venta.peticion_recolector_id;
    update public.ventas set anulado = true where id = v_venta.id;
    return jsonb_build_object('estado', 'ok', 'era_fiado', false, 'fiado_encontrado', true);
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
