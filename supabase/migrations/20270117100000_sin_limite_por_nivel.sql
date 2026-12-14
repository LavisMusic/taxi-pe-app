-- =========================================================================
-- Sin límite por nivel de confianza.
--
-- Desde 20270115100000 el repartidor paga el pedido en la tienda antes de
-- llevárselo: el negocio ya no arriesga su mercadería y el tope real es el
-- saldo para repartos (saldo_insuficiente). Los niveles (Nuevo, Confiable,
-- Destacado, Certificado) quedan solo como insignia de confianza.
--
-- rpc_entrega_ofertar: igual que en 20270115100000, sin 'limite_nivel'.
-- (rpc_entrega_autorizar_mayor y taxi_entrega_autorizaciones quedan sin
-- uso; no se borran para no romper la Caja publicada.)
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create or replace function public.rpc_entrega_ofertar(
  p_session_token uuid,
  p_conductor_id  uuid,
  p_tarifa        numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid; v_estado text;
  v_tarifa_previa numeric; v_direccion text; v_sucursal text; v_total numeric;
  v_paga boolean; v_libre numeric;
  v_prev_estado text; v_prev_resuelta timestamptz; v_prev_intentos int;
begin
  v_id := public.fn_entrega_por_token(p_session_token);
  if v_id is null then return jsonb_build_object('status', 'token_invalido'); end if;

  select estado, tarifa, direccion_entrega, caja_sucursal, total, pago_producto_requerido
    into v_estado, v_tarifa_previa, v_direccion, v_sucursal, v_total, v_paga
  from public.entregas where id = v_id;
  if v_estado is distinct from 'buscando' then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_estado);
  end if;

  if not exists (select 1 from public.rpc_conductores_para_reparto() r where r.id = p_conductor_id) then
    return jsonb_build_object('status', 'conductor_no_disponible');
  end if;

  if (select count(*) from public.entrega_ofertas o
       where o.entrega_id = v_id and o.estado = 'pendiente' and o.conductor_id <> p_conductor_id) >= 3 then
    return jsonb_build_object('status', 'limite_peticiones');
  end if;

  if public.taxi_conductor_en_carrera(p_conductor_id) then
    return jsonb_build_object('status', 'conductor_en_carrera');
  end if;
  if public.taxi_conductor_repartos_activos(p_conductor_id) >= public.taxi_max_repartos() then
    return jsonb_build_object('status', 'limite_repartos');
  end if;
  -- Saldo: el repartidor paga el pedido en la tienda; tiene que alcanzarle.
  if v_paga then
    v_libre := public.taxi__saldo_libre(p_conductor_id);
    if coalesce(v_total, 0) > v_libre then
      return jsonb_build_object('status', 'saldo_insuficiente', 'saldo', v_libre);
    end if;
  end if;

  select o.estado, o.resuelta_at, o.intentos into v_prev_estado, v_prev_resuelta, v_prev_intentos
    from public.entrega_ofertas o
   where o.entrega_id = v_id and o.conductor_id = p_conductor_id;
  if v_prev_estado in ('rechazada', 'cerrada', 'expirada') then
    if coalesce(v_prev_intentos, 1) >= 3 then
      return jsonb_build_object('status', 'limite_intentos', 'intentos', v_prev_intentos);
    end if;
    if v_prev_estado = 'rechazada' and v_prev_resuelta > now() - interval '60 seconds' then
      return jsonb_build_object('status', 'espera_rechazo',
        'segundos', ceil(extract(epoch from (v_prev_resuelta + interval '60 seconds' - now())))::int);
    end if;
  end if;

  if p_tarifa is not null and p_tarifa is distinct from v_tarifa_previa then
    update public.entregas set tarifa = p_tarifa, actualizado_at = now() where id = v_id;
    insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
    values (
      v_id, 'cajero_conductor', 'sistema',
      format(
        '📦 Nueva oferta de reparto: %s · Sucursal %s · Monto del pedido S/ %s · Tarifa de envío S/ %s',
        coalesce(v_direccion, 'sin dirección'),
        coalesce(v_sucursal, '-'),
        trim(to_char(coalesce(v_total, 0), '999999990.00')),
        trim(to_char(p_tarifa, '999999990.00'))
      )
    );
  end if;

  insert into public.entrega_ofertas (entrega_id, conductor_id)
  values (v_id, p_conductor_id)
  on conflict (entrega_id, conductor_id) do update
    set estado = 'pendiente', resuelta_at = null, created_at = now(),
        intentos = public.entrega_ofertas.intentos + 1
    where public.entrega_ofertas.estado in ('rechazada', 'cerrada', 'expirada');

  return jsonb_build_object('status', 'ok');
end;
$$;
grant execute on function public.rpc_entrega_ofertar(uuid, uuid, numeric) to anon, authenticated;

notify pgrst, 'reload schema';
