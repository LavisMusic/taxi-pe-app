-- =========================================================================
-- Yape del conductor / repartidor.
--
--   * conductores.yape_numero: lo pone el conductor en Configuraciones
--     (taxi_guardar_mi_yape / taxi_mi_yape).
--   * Al terminar el viaje, su pasajero lo ve centrado en el chat para
--     copiarlo (taxi_yape_de_conductor): solo quien hizo un viaje con él en
--     las últimas 24 h.
--   * Al confirmar la entrega con el PIN o el QR, el cliente de Caja lo ve
--     igual en su chat con el repartidor (rpc_entrega_yape_repartidor, con
--     el token de la entrega): solo en ruta o recién entregada (24 h).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.conductores add column if not exists yape_numero text;
do $$
begin
  alter table public.conductores add constraint conductores_yape_numero_chk
    check (yape_numero is null or yape_numero ~ '^9[0-9]{8}$');
exception when duplicate_object then
  null;
end $$;

create or replace function public.taxi_mi_yape()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select yape_numero from public.conductores where id = public.taxi_mi_conductor_id();
$$;
revoke execute on function public.taxi_mi_yape() from public, anon;
grant execute on function public.taxi_mi_yape() to authenticated;

create or replace function public.taxi_guardar_mi_yape(p_numero text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_n text := nullif(regexp_replace(coalesce(p_numero, ''), '\D', '', 'g'), '');
begin
  if v_id is null then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if v_n is not null and length(v_n) = 11 and left(v_n, 2) = '51' then
    v_n := substr(v_n, 3);
  end if;
  if v_n is not null and v_n !~ '^9[0-9]{8}$' then
    return jsonb_build_object('status', 'numero_invalido');
  end if;
  update public.conductores set yape_numero = v_n where id = v_id;
  return jsonb_build_object('status', 'ok', 'numero', v_n);
end;
$$;
revoke execute on function public.taxi_guardar_mi_yape(text) from public, anon;
grant execute on function public.taxi_guardar_mi_yape(text) to authenticated;

-- El pasajero de un viaje terminado con ese conductor (24 h).
create or replace function public.taxi_yape_de_conductor(p_conductor_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('numero', c.yape_numero, 'nombre', c.nombre)
    from public.conductores c
   where c.id = p_conductor_id and c.yape_numero is not null
     and exists (
       select 1 from public.taxi_viajes_hechos h
        where h.conductor_id = p_conductor_id and h.pasajero_id = auth.uid()
          and h.finalizado_at > now() - interval '24 hours'
     );
$$;
revoke execute on function public.taxi_yape_de_conductor(uuid) from public, anon;
grant execute on function public.taxi_yape_de_conductor(uuid) to authenticated;

-- El cliente de Caja (token de la entrega): en ruta o recién entregada.
create or replace function public.rpc_entrega_yape_repartidor(p_session_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('numero', c.yape_numero, 'nombre', c.nombre)
    from public.entregas e
    join public.conductores c on c.id = e.conductor_id
   where e.session_token = p_session_token and c.yape_numero is not null
     and (e.estado = 'en_ruta' or (e.estado = 'entregado' and e.entregado_at > now() - interval '24 hours'));
$$;
grant execute on function public.rpc_entrega_yape_repartidor(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
