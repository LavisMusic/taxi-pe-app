-- Rechazos del reparto (Caja «Ofrecer»): tras un rechazo, 1 minuto de
-- espera antes de volver a ofrecerle el mismo pedido al mismo repartidor,
-- y como mucho 3 ofertas al mismo repartidor por pedido. Se mantiene el
-- tope de 3 peticiones a la vez por pedido (20261229100000).
-- Las ofertas de la entrega devuelven también `intentos` (para la tarjeta).

alter table public.entrega_ofertas add column if not exists intentos int not null default 1;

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
  v_nivel jsonb;
  v_prev_estado text; v_prev_resuelta timestamptz; v_prev_intentos int;
begin
  v_id := public.fn_entrega_por_token(p_session_token);
  if v_id is null then return jsonb_build_object('status', 'token_invalido'); end if;

  select estado, tarifa, direccion_entrega, caja_sucursal, total
    into v_estado, v_tarifa_previa, v_direccion, v_sucursal, v_total
  from public.entregas where id = v_id;
  if v_estado is distinct from 'buscando' then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_estado);
  end if;

  -- Solo a quien está en la lista de repartidores ahora mismo (modo
  -- delivery encendido, aprobado, con membresía y GPS reciente): si lo
  -- apagó mientras el cajero miraba la lista, no se le puede ofrecer.
  if not exists (select 1 from public.rpc_conductores_para_reparto() r where r.id = p_conductor_id) then
    return jsonb_build_object('status', 'conductor_no_disponible');
  end if;

  -- Hasta 3 peticiones a la vez por pedido (el primero que acepta se lo
  -- lleva; las demás se cierran como siempre). Reenviar a quien ya tiene
  -- una pendiente no cuenta como otra.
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
  -- Nivel de confianza: el pedido no puede superar su límite, salvo que el
  -- negocio lo haya autorizado para este pedido.
  v_nivel := public.taxi__nivel_repartidor(p_conductor_id);
  if coalesce(v_total, 0) > (v_nivel->>'limite')::numeric
     and not exists (select 1 from public.taxi_entrega_autorizaciones a
                      where a.entrega_id = v_id and a.conductor_id = p_conductor_id) then
    return jsonb_build_object('status', 'limite_nivel', 'nivel', v_nivel->>'nivel', 'limite', (v_nivel->>'limite')::numeric);
  end if;

  -- Tras un rechazo: 1 minuto de espera antes de volver a ofrecerle el
  -- mismo pedido; y como mucho 3 veces al mismo repartidor por pedido.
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

-- Lista de ofertas de la entrega (la lee la Caja): con `intentos`.
drop function if exists public.rpc_entrega_ofertas_de_entrega(uuid);
create function public.rpc_entrega_ofertas_de_entrega(p_session_token uuid)
returns table (
  oferta_id        uuid,
  conductor_id     uuid,
  conductor_nombre text,
  estado           text,
  created_at       timestamptz,
  resuelta_at      timestamptz,
  intentos         int
)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.conductor_id, c.nombre, o.estado, o.created_at, o.resuelta_at, o.intentos
  from public.entrega_ofertas o
  join public.entregas e on e.id = o.entrega_id
  left join public.conductores c on c.id = o.conductor_id
  where e.session_token = p_session_token
  order by o.created_at;
$$;
grant execute on function public.rpc_entrega_ofertas_de_entrega(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
