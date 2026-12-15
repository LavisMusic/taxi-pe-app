-- =========================================================================
-- Cancelar un viaje aceptado: estado + aviso en el chat, juntos.
--
--   Antes la app cambiaba el estado y, en otra llamada, insertaba el aviso
--   «⚠️ El pasajero/conductor ha cancelado el viaje»: si la segunda fallaba
--   (red, permisos) el chat quedaba sin aviso. Ahora una sola función hace
--   las dos cosas (y libera los asientos del conductor). El chat queda
--   cerrado para los dos hasta que el pasajero vuelva a pedir un viaje.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create or replace function public.taxi_cancelar_viaje(p_mensaje_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_m public.chat_mensajes;
  v_cond uuid := public.taxi_mi_conductor_id();
  v_quien text;
begin
  select * into v_m from public.chat_mensajes where id = p_mensaje_id for update;
  if not found or v_m.tipo <> 'oferta' then
    return jsonb_build_object('status', 'no_existe');
  end if;
  if v_m.pasajero_id = auth.uid() then
    v_quien := 'pasajero';
  elsif v_cond is not null and v_m.conductor_id = v_cond then
    v_quien := 'conductor';
  else
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if v_m.estado_oferta not in ('aceptada', 'en_transito') then
    return jsonb_build_object('status', 'ya_resuelta', 'estado', v_m.estado_oferta);
  end if;

  update public.chat_mensajes set estado_oferta = 'cancelada' where id = p_mensaje_id;
  insert into public.chat_mensajes (conductor_id, pasajero_id, remitente, mensaje, tipo)
  values (v_m.conductor_id, v_m.pasajero_id, 'sistema',
          case when v_quien = 'pasajero' then '⚠️ El pasajero ha cancelado el viaje'
               else '⚠️ El conductor ha cancelado el viaje' end,
          'sistema');
  perform public.taxi_sincronizar_asientos(v_m.conductor_id);
  return jsonb_build_object('status', 'ok', 'quien', v_quien);
end;
$$;
revoke execute on function public.taxi_cancelar_viaje(uuid) from public, anon;
grant execute on function public.taxi_cancelar_viaje(uuid) to authenticated;

notify pgrst, 'reload schema';
