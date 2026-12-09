-- =========================================================================
-- «Reasignar repartidor» (Caja, 2026-12-09).
--
-- Si el repartidor no llega, la tienda ya no tiene que cancelar el pedido
-- y pedirle al cliente que lo haga de nuevo: lo quita y vuelve a buscar
-- (sus repartidores o los del mapa).
--   * Solo ANTES de que recoja el pedido (estado 'aceptado' y la tienda
--     todavía no le pagó el envío): después ya lleva el producto, y ahí
--     corresponde reportarlo.
--   * Motivo opcional (no_llego | demora | otro): queda SOLO como registro
--     (entrega_reasignaciones); no toca la reputación del repartidor.
--   * El repartidor recibe el aviso (notificación y, al abrir la app,
--     «La tienda reasignó este pedido»); el pedido vuelve a 'buscando'.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create table if not exists public.entrega_reasignaciones (
  id           uuid primary key default gen_random_uuid(),
  entrega_id   uuid not null references public.entregas(id) on delete cascade,
  conductor_id uuid not null references public.conductores(id) on delete cascade,
  motivo       text check (motivo is null or motivo in ('no_llego', 'demora', 'otro')),
  created_at   timestamptz not null default now()
);
create index if not exists entrega_reasignaciones_conductor_idx on public.entrega_reasignaciones (conductor_id, created_at desc);
alter table public.entrega_reasignaciones enable row level security;
revoke all on public.entrega_reasignaciones from anon, authenticated;

create or replace function public.rpc_entrega_reasignar(p_session_token uuid, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_e public.entregas;
  v_dest uuid;
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  v_id := public.fn_entrega_por_token(p_session_token);
  if v_id is null then
    return jsonb_build_object('status', 'token_invalido');
  end if;
  if v_motivo is not null and v_motivo not in ('no_llego', 'demora', 'otro') then
    v_motivo := 'otro';
  end if;

  select * into v_e from public.entregas where id = v_id for update;
  if v_e.estado <> 'aceptado' or v_e.conductor_id is null then
    return jsonb_build_object('status', 'no_reasignable', 'estado', v_e.estado);
  end if;
  if v_e.envio_pagado_at is not null then
    -- Ya le pagaron el envío: está en la tienda recogiendo.
    return jsonb_build_object('status', 'ya_recogiendo');
  end if;

  insert into public.entrega_reasignaciones (entrega_id, conductor_id, motivo)
  values (v_id, v_e.conductor_id, v_motivo);

  update public.entregas
     set conductor_id = null, estado = 'buscando', aceptado_at = null, actualizado_at = now(),
         repartidor_lat = null, repartidor_lng = null, repartidor_pos_at = null
   where id = v_id;
  update public.entrega_ofertas
     set estado = 'cerrada', resuelta_at = now()
   where entrega_id = v_id and conductor_id = v_e.conductor_id and estado in ('aceptada', 'pendiente');

  insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje) values
    (v_id, 'cajero_conductor', 'sistema', 'La tienda reasignó este pedido a otro repartidor.'),
    (v_id, 'cliente_cajero', 'sistema', 'La tienda está buscando otro repartidor para tu pedido.');

  -- Aviso al repartidor (su cuenta, por teléfono).
  begin
    select u.id into v_dest
      from public.conductores c
      join public.usuarios u on u.telefono = c.telefono and u.rol = 'conductor'
     where c.id = v_e.conductor_id
     limit 1;
    if v_dest is not null then
      insert into public.push_chat_pendientes (destinatario_id, titulo, cuerpo, canal, ruta, tag)
      values (v_dest, coalesce(nullif(trim(v_e.caja_sucursal), ''), 'La tienda'),
              'Reasignó el pedido a otro repartidor: ya no tienes que recogerlo.',
              'entrega:' || v_id::text, '/conductor', 'entrega-reasignada-' || v_id::text);
      perform public.taxi_push_disparar();
    end if;
  exception when others then
    raise warning 'rpc_entrega_reasignar (push): %', sqlerrm;
  end;

  return jsonb_build_object('status', 'ok');
end;
$$;
grant execute on function public.rpc_entrega_reasignar(uuid, text) to anon, authenticated;

-- Las reasignaciones recientes de un repartidor (para avisarle en la app
-- cuando el pedido desaparece de su lista).
create or replace function public.rpc_entrega_reasignadas_conductor(p_conductor_id uuid)
returns table (entrega_id uuid, caja_sucursal text, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select r.entrega_id, e.caja_sucursal, r.created_at
    from public.entrega_reasignaciones r
    join public.entregas e on e.id = r.entrega_id
   where r.conductor_id = p_conductor_id
     and r.created_at > now() - interval '30 minutes'
   order by r.created_at desc
   limit 10;
$$;
grant execute on function public.rpc_entrega_reasignadas_conductor(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
