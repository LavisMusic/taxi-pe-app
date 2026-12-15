-- =========================================================================
-- «El repartidor no llegó»: cerrar un pedido sin devolución.
-- Pareja de caja-app/supabase/migrations/0225_pedido_repartidor_no_llego.sql.
--
--   * La tienda lo marca cuando el repartidor ya pagó y salió con el pedido
--     (en_ruta) pero nunca lo entregó: rpc_entrega_repartidor_no_llego.
--     No hay devolución (él pagó los productos: la tienda se queda con ese
--     pago) y se le registra un reclamo «pedido no entregado» en el centro
--     de reportes (dos confirmados suspenden, 20261128100000).
--   * La entrega queda en 'no_llego' esperando al cliente (pantallazo en
--     Caja): ¿otro repartidor? (rpc_entrega_no_llego_responder).
--       - Sí: vuelve a 'buscando' sin repartidor y sin el pago anterior; la
--         tienda le asigna otro, que paga de nuevo (venta nueva en Caja).
--       - No, o no responde en 15 minutos: 'cerrado_no_llego'.
--   * Si la tienda cierra (su hora de cierre de hoy, la manda Caja) antes de
--     que el nuevo repartidor recoja el pedido, la reasignación se cancela
--     sola: 'cerrado_no_llego' (cron cada minuto).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.entregas add column if not exists no_llego_at timestamptz;
alter table public.entregas add column if not exists no_llego_conductor_id uuid;
alter table public.entregas add column if not exists no_llego_vence_at timestamptz;
alter table public.entregas add column if not exists negocio_cierra_at timestamptz;
alter table public.entregas add column if not exists no_llego_respuesta text;
alter table public.entregas add column if not exists reasignada_no_llego boolean not null default false;

alter table public.entregas drop constraint if exists entregas_estado_check;
alter table public.entregas add constraint entregas_estado_check check (estado in (
  'buscando', 'aceptado', 'en_ruta', 'entregado', 'cancelado', 'no_entregado', 'no_llego', 'cerrado_no_llego'
));

-- ---------- Cerrar (el cliente no quiso otro, no respondió o la tienda cerró)
create or replace function public.taxi__entrega_cerrar_no_llego(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_e public.entregas;
begin
  select * into v_e from public.entregas where id = p_id for update;
  if v_e.id is null or v_e.estado in ('entregado', 'cancelado', 'no_entregado', 'cerrado_no_llego') then
    return;
  end if;
  -- Un repartidor nuevo que iba a recogerlo: se le avisa que ya no vaya.
  if v_e.conductor_id is not null then
    begin
      perform public.taxi__mensaje_a(public.taxi__usuario_de_conductor(v_e.conductor_id), 'Pedido cerrado',
        coalesce(nullif(trim(v_e.caja_sucursal), ''), 'La tienda') || ' cerró este pedido: ya no tienes que recogerlo.');
    exception when others then
      raise warning 'taxi__entrega_cerrar_no_llego (aviso): %', sqlerrm;
    end;
  end if;
  update public.entregas
     set estado = 'cerrado_no_llego', no_llego_respuesta = p_motivo, conductor_id = null,
         repartidor_lat = null, repartidor_lng = null, repartidor_pos_at = null,
         cerrado_at = now(), actualizado_at = now()
   where id = p_id;
  update public.entrega_ofertas set estado = 'cerrada', resuelta_at = now()
   where entrega_id = p_id and estado in ('aceptada', 'pendiente');
  insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
  values (p_id, 'cliente_cajero', 'sistema',
          case p_motivo
            when 'vencido' then 'Se cerró el pedido: no hubo respuesta para enviar otro repartidor.'
            when 'negocio_cerrado' then 'Se cerró el pedido: la tienda ya cerró y no se pudo enviar otro repartidor.'
            else 'Se cerró el pedido a pedido del cliente: el repartidor no llegó.'
          end);
  perform public.fn_entrega_avisar_caja(p_id, 'cerrado_no_llego');
end;
$$;
revoke execute on function public.taxi__entrega_cerrar_no_llego(uuid, text) from public, anon, authenticated;

-- ---------- La tienda: «El repartidor no llegó» (con el token) -------------
-- p_cierra_at: la hora de cierre de hoy de la sucursal (null = sin horario).
create or replace function public.rpc_entrega_repartidor_no_llego(p_session_token uuid, p_cierra_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.fn_entrega_por_token(p_session_token);
  v_e public.entregas;
  v_vence timestamptz := now() + interval '15 minutes';
begin
  if v_id is null then
    return jsonb_build_object('status', 'token_invalido');
  end if;
  select * into v_e from public.entregas where id = v_id for update;
  if v_e.estado <> 'en_ruta' or v_e.conductor_id is null then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_e.estado);
  end if;
  if p_cierra_at is not null and p_cierra_at > now() then
    v_vence := least(v_vence, p_cierra_at);
  end if;

  insert into public.entrega_reasignaciones (entrega_id, conductor_id, motivo)
  values (v_id, v_e.conductor_id, 'no_llego');

  -- Reclamo al repartidor (lo revisa el Admin en el centro de reportes).
  begin
    insert into public.taxi_reportes (servicio, ref, servicio_fecha, autor_tipo, autor_id, autor_nombre,
                                      reportado_tipo, reportado_id, motivo, descripcion)
    values ('entrega', 'entrega:' || v_id, coalesce(v_e.retirado_at, now()), 'negocio',
            coalesce(v_e.negocio_id::text, 'negocio'), left(coalesce(nullif(trim(v_e.caja_sucursal), ''), 'La tienda'), 120),
            'conductor', v_e.conductor_id, 'pedido_no_entregado',
            'La tienda marcó «El repartidor no llegó»: pagó y salió con el pedido, pero no lo entregó al cliente.')
    on conflict do nothing;
  exception when others then
    raise warning 'rpc_entrega_repartidor_no_llego (reclamo): %', sqlerrm;
  end;

  begin
    perform public.taxi__mensaje_a(public.taxi__usuario_de_conductor(v_e.conductor_id), 'Pedido no entregado',
      coalesce(nullif(trim(v_e.caja_sucursal), ''), 'La tienda') || ' marcó que no entregaste su pedido. Se registró un reclamo; '
      || 'si es un error, explícaselo a la tienda o al administrador.');
  exception when others then
    raise warning 'rpc_entrega_repartidor_no_llego (aviso): %', sqlerrm;
  end;

  update public.entregas
     set estado = 'no_llego', no_llego_at = now(), no_llego_conductor_id = v_e.conductor_id,
         no_llego_vence_at = v_vence, negocio_cierra_at = p_cierra_at, no_llego_respuesta = null,
         conductor_id = null, repartidor_lat = null, repartidor_lng = null, repartidor_pos_at = null,
         actualizado_at = now()
   where id = v_id;
  update public.entrega_ofertas set estado = 'cerrada', resuelta_at = now()
   where entrega_id = v_id and estado in ('aceptada', 'pendiente');

  insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje) values
    (v_id, 'cajero_conductor', 'sistema', '⚠️ La tienda marcó que no entregaste este pedido. Se registró un reclamo.'),
    (v_id, 'cliente_cajero', 'sistema', '⚠️ El repartidor no llegó con tu pedido. Dinos si quieres que te enviemos otro repartidor.');

  perform public.fn_entrega_avisar_caja(v_id, 'no_llego');
  return jsonb_build_object('status', 'ok', 'vence_at', v_vence);
end;
$$;
grant execute on function public.rpc_entrega_repartidor_no_llego(uuid, timestamptz) to anon, authenticated;

-- ---------- El cliente responde (con el token de su pedido) ----------------
create or replace function public.rpc_entrega_no_llego_responder(p_session_token uuid, p_reasignar boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.fn_entrega_por_token(p_session_token);
  v_e public.entregas;
begin
  if v_id is null then
    return jsonb_build_object('status', 'token_invalido');
  end if;
  select * into v_e from public.entregas where id = v_id for update;
  if v_e.estado <> 'no_llego' then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_e.estado);
  end if;
  if v_e.no_llego_vence_at is not null and v_e.no_llego_vence_at <= now() then
    perform public.taxi__entrega_cerrar_no_llego(v_id, case when v_e.negocio_cierra_at <= now() then 'negocio_cerrado' else 'vencido' end);
    return jsonb_build_object('status', 'vencido');
  end if;
  if not p_reasignar then
    perform public.taxi__entrega_cerrar_no_llego(v_id, 'cerrar');
    return jsonb_build_object('status', 'ok', 'cerrado', true);
  end if;

  -- Otro repartidor: de nuevo a buscar, sin el pago del anterior (el nuevo
  -- paga los productos otra vez).
  update public.entregas
     set estado = 'buscando', no_llego_respuesta = 'reasignar', reasignada_no_llego = true,
         aceptado_at = null, retirado_at = null,
         producto_pago_metodo = null, producto_monto = null, producto_pagado_at = null,
         producto_recibido_at = null, producto_no_recibido_at = null,
         actualizado_at = now()
   where id = v_id;
  insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
  values (v_id, 'cliente_cajero', 'sistema', 'El cliente pidió otro repartidor: la tienda le asignará uno nuevo.');
  perform public.fn_entrega_avisar_caja(v_id, 'buscando');
  return jsonb_build_object('status', 'ok', 'reasignar', true);
end;
$$;
grant execute on function public.rpc_entrega_no_llego_responder(uuid, boolean) to anon, authenticated;

-- ---------- Lo que leen la tienda y el cliente (cuenta regresiva) ----------
create or replace function public.rpc_entrega_no_llego_info(p_session_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('estado', e.estado, 'no_llego_at', e.no_llego_at, 'vence_at', e.no_llego_vence_at,
                            'negocio_cierra_at', e.negocio_cierra_at, 'respuesta', e.no_llego_respuesta,
                            'reasignada', e.reasignada_no_llego, 'tienda', e.caja_sucursal)
    from public.entregas e
   where e.session_token = p_session_token;
$$;
grant execute on function public.rpc_entrega_no_llego_info(uuid) to anon, authenticated;

-- ---------- Vencimientos (cada minuto) --------------------------------------
create or replace function public.taxi_entregas_no_llego_vencer()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n integer := 0;
begin
  -- Sin respuesta del cliente a tiempo.
  for r in select id, negocio_cierra_at from public.entregas where estado = 'no_llego' and no_llego_vence_at <= now() loop
    perform public.taxi__entrega_cerrar_no_llego(r.id, case when r.negocio_cierra_at <= now() then 'negocio_cerrado' else 'vencido' end);
    n := n + 1;
  end loop;
  -- Reasignada y la tienda ya cerró sin que el nuevo repartidor la recogiera.
  for r in select id from public.entregas
            where reasignada_no_llego and estado in ('buscando', 'aceptado') and producto_recibido_at is null
              and negocio_cierra_at is not null and negocio_cierra_at <= now() loop
    perform public.taxi__entrega_cerrar_no_llego(r.id, 'negocio_cerrado');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.taxi_entregas_no_llego_vencer() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'taxi-entregas-no-llego';
    perform cron.schedule('taxi-entregas-no-llego', '* * * * *', $c$select public.taxi_entregas_no_llego_vencer()$c$);
  end if;
end $$;

notify pgrst, 'reload schema';
