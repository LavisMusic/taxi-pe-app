-- =========================================================================
-- Anular la membresía de un recolector: sin días de gracia.
--
-- Bug: al anular una membresía sin la anterior guardada, vencía "ahora",
-- pero con los días de gracia del recolector (taxi__vigente_con_gracia)
-- todavía podía vender. Una membresía anulada no se pagó: ahora termina
-- ya, pasada su gracia.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261224100000.
-- =========================================================================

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
    -- La de antes vuelve tal cual (si ya estaba vencida, con la gracia que
    -- le quede de ESA membresía).
    if v_venta.vence_anterior is not null or v_venta.inicio_anterior is not null then
      update public.usuarios
         set membresia_inicio = v_venta.inicio_anterior,
             membresia_vencimiento = v_venta.vence_anterior,
             membresia_cupo = coalesce(v_venta.cupo_anterior, membresia_cupo),
             membresia_paquete_id = case when v_venta.paquete_anterior ~* '^[0-9a-f-]{36}$'
                                         then v_venta.paquete_anterior::uuid else membresia_paquete_id end
       where id = v_venta.recolector_comprador;
    else
      -- Sin la membresía de antes guardada (ventas registradas después):
      -- termina ya, SIN días de gracia (una membresía anulada no se pagó).
      update public.usuarios
         set membresia_vencimiento = least(coalesce(membresia_vencimiento, now()), now())
                                     - public.taxi__gracia('recolector') - interval '1 second'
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
