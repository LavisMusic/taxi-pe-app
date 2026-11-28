-- =========================================================================
-- Gemas, nueva economía (fase 1b) — Taxi-PE: varias gemas verdes por viaje
-- y los límites del pasajero (reglas.pasajero, vienen de Caja):
-- por viaje, por día y soles por día.
--
--   * chat_mensajes.gemas_cantidad: cuántas pidió el pasajero al aceptar la
--     oferta (en el mismo UPDATE que gema_usada); la base usa como mucho las
--     que permiten su saldo, el límite por viaje, lo que le queda del día,
--     el cupo del conductor y la tarifa. Si no queda ninguna, el viaje se
--     acepta sin gema (como antes).
--   * gema_valor = el total pagado con gemas. Al terminar, el conductor
--     cobra n; al cancelar o borrar la conversación, vuelven las n.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261213100000.
-- =========================================================================

alter table public.chat_mensajes add column if not exists gemas_cantidad integer;

-- Cobradas + apartadas (cada viaje con sus n).
create or replace function public.taxi__gemas_conductor_ocupadas(p_conductor uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select recolectadas from public.taxi_gemas_conductores where conductor_id = p_conductor), 0)
       + coalesce((select sum(coalesce(gemas_cantidad, 1))::integer from public.chat_mensajes
           where conductor_id = p_conductor and gema_estado = 'apartada'), 0);
$$;
revoke execute on function public.taxi__gemas_conductor_ocupadas(uuid) from public, anon, authenticated;

-- Verdes que el pasajero ya usó hoy (hora de Lima), menos las devueltas hoy.
create or replace function public.taxi__gemas_verdes_usadas_hoy(p_telefono text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(0, -coalesce(sum(m.delta), 0))::integer
    from public.taxi_gemas_movimientos m
   where m.telefono = p_telefono and m.color = 'verde' and m.motivo = 'viaje'
     and m.created_at >= (date_trunc('day', now() at time zone 'America/Lima') at time zone 'America/Lima');
$$;
revoke execute on function public.taxi__gemas_verdes_usadas_hoy(text) from public, anon, authenticated;

-- Cuántas verdes puede usar ahora el pasajero con este conductor.
create or replace function public.taxi__cupo_gemas_pasajero(p_telefono text, p_conductor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg public.taxi_gemas_config;
  v_saldo integer;
  v_por_viaje integer;
  v_max_dia integer;
  v_tope_dia numeric;
  v_hoy integer;
  v_resta_dia integer := 1000000;
  v_resta_soles integer := 1000000;
  v_conductor integer := 1000000;
begin
  select * into v_cfg from public.taxi_gemas_config where id;
  select coalesce(max(verdes), 0) into v_saldo from public.taxi_gemas_saldos where telefono = p_telefono;
  v_por_viaje := greatest(1, coalesce((v_cfg.reglas->'pasajero'->>'max_viaje')::integer, 1));
  v_max_dia := coalesce((v_cfg.reglas->'pasajero'->>'max_dia')::integer, 0);
  v_tope_dia := coalesce((v_cfg.reglas->'pasajero'->>'tope_dia')::numeric, 0);
  v_hoy := public.taxi__gemas_verdes_usadas_hoy(p_telefono);
  if v_max_dia > 0 then
    v_resta_dia := greatest(0, v_max_dia - v_hoy);
  end if;
  if v_tope_dia > 0 and coalesce(v_cfg.valor, 0) > 0 then
    v_resta_soles := greatest(0, floor(v_tope_dia / v_cfg.valor + 1e-9)::integer - v_hoy);
  end if;
  if p_conductor is not null then
    v_conductor := greatest(0, public.taxi__tope_gemas_conductor() - public.taxi__gemas_conductor_ocupadas(p_conductor));
  end if;
  return jsonb_build_object(
    'saldo', v_saldo,
    'por_viaje', v_por_viaje,
    'hoy', v_hoy,
    'resta_dia', least(v_resta_dia, v_resta_soles),
    'cupo_conductor', v_conductor,
    'max', greatest(0, least(v_saldo, v_por_viaje, v_resta_dia, v_resta_soles, v_conductor))
  );
end;
$$;
revoke execute on function public.taxi__cupo_gemas_pasajero(text, uuid) from public, anon, authenticated;

-- ---------- Apartar / devolver / cobrar (igual que 20261203100000, con n) --
create or replace function public.fn_chat_oferta_gema_verde()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.taxi_gemas_config;
  v_tel text;
  v_tarifa numeric;
  v_cupo jsonb;
  v_n integer;
begin
  if new.tipo is distinct from 'oferta' then
    return new;
  end if;
  -- Estas columnas solo las mueve esta función.
  new.gema_estado := old.gema_estado;
  new.gema_valor := old.gema_valor;

  -- Aceptar: el pasajero pidió usar sus gemas.
  if old.estado_oferta = 'pendiente' and new.estado_oferta = 'aceptada' then
    v_n := greatest(1, coalesce(new.gemas_cantidad, 1));
    new.gemas_cantidad := null;
    if not coalesce(new.gema_usada, false) then
      new.gema_usada := false;
      return new;
    end if;
    new.gema_usada := false;
    select * into v_cfg from public.taxi_gemas_config where id;
    v_tarifa := public.taxi__tarifa_oferta(new.mensaje);
    if not coalesce(v_cfg.activo, false) or coalesce(v_tarifa, 0) < 1 or coalesce(v_cfg.valor, 0) <= 0 then
      return new;
    end if;
    select telefono into v_tel from public.usuarios where id = new.pasajero_id and rol = 'pasajero';
    if v_tel is null then
      return new;
    end if;
    perform pg_advisory_xact_lock(hashtext('gema-conductor:' || new.conductor_id::text));
    perform 1 from public.taxi_gemas_saldos where telefono = v_tel for update;
    v_cupo := public.taxi__cupo_gemas_pasajero(v_tel, new.conductor_id);
    -- Como mucho lo permitido y sin pagar más que la tarifa.
    v_n := least(v_n, (v_cupo->>'max')::integer, floor(v_tarifa / v_cfg.valor + 1e-9)::integer);
    if v_n < 1 then
      return new;
    end if;
    insert into public.taxi_gemas_movimientos (telefono, color, delta, motivo, ref, conductor_id)
    values (v_tel, 'verde', -v_n, 'viaje', 'uso:oferta:' || new.id::text, new.conductor_id)
    on conflict (ref) do nothing;
    if not found then
      return new;
    end if;
    update public.taxi_gemas_saldos set verdes = verdes - v_n, actualizado = now() where telefono = v_tel;
    new.gema_usada := true;
    new.gemas_cantidad := v_n;
    new.gema_estado := 'apartada';
    new.gema_valor := round(v_cfg.valor * v_n, 2);
    return new;
  end if;

  -- Fuera de la aceptación nadie cambia si se usó la gema ni cuántas.
  new.gema_usada := old.gema_usada;
  new.gemas_cantidad := old.gemas_cantidad;
  v_n := coalesce(old.gemas_cantidad, 1);

  if old.gema_estado = 'apartada' and new.estado_oferta in ('cancelada', 'rechazada') then
    select telefono into v_tel from public.usuarios where id = new.pasajero_id and rol = 'pasajero';
    if v_tel is not null then
      insert into public.taxi_gemas_movimientos (telefono, color, delta, motivo, ref, conductor_id)
      values (v_tel, 'verde', v_n, 'viaje', 'devolucion:oferta:' || new.id::text, new.conductor_id)
      on conflict (ref) do nothing;
      if found then
        insert into public.taxi_gemas_saldos (telefono, verdes, verdes_devueltas) values (v_tel, v_n, v_n)
        on conflict (telefono) do update
          set verdes = public.taxi_gemas_saldos.verdes + v_n,
              verdes_devueltas = public.taxi_gemas_saldos.verdes_devueltas + v_n,
              actualizado = now();
      end if;
    end if;
    new.gema_estado := 'devuelta';
  elsif old.gema_estado = 'apartada' and new.estado_oferta = 'finalizado' then
    insert into public.taxi_gemas_conductores (conductor_id, recolectadas) values (new.conductor_id, v_n)
    on conflict (conductor_id) do update
      set recolectadas = public.taxi_gemas_conductores.recolectadas + v_n, actualizado = now();
    new.gema_estado := 'cobrada';
  end if;
  return new;
end;
$$;

-- Conversación borrada con las gemas apartadas: vuelven las n al pasajero.
create or replace function public.fn_chat_oferta_gema_borrada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tel text;
  v_n integer := coalesce(old.gemas_cantidad, 1);
begin
  if old.gema_estado is distinct from 'apartada' then
    return old;
  end if;
  select telefono into v_tel from public.usuarios where id = old.pasajero_id and rol = 'pasajero';
  if v_tel is null then
    return old;
  end if;
  insert into public.taxi_gemas_movimientos (telefono, color, delta, motivo, ref, conductor_id)
  values (v_tel, 'verde', v_n, 'viaje', 'devolucion:oferta:' || old.id::text, old.conductor_id)
  on conflict (ref) do nothing;
  if found then
    insert into public.taxi_gemas_saldos (telefono, verdes, verdes_devueltas) values (v_tel, v_n, v_n)
    on conflict (telefono) do update
      set verdes = public.taxi_gemas_saldos.verdes + v_n,
          verdes_devueltas = public.taxi_gemas_saldos.verdes_devueltas + v_n,
          actualizado = now();
  end if;
  return old;
end;
$$;

-- Pasajero, al ver una oferta: ¿cuántas gemas puede usar con este conductor?
create or replace function public.taxi_gema_para_oferta(p_conductor_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cfg public.taxi_gemas_config;
  v_tel text;
  v_cupo jsonb;
begin
  select * into v_cfg from public.taxi_gemas_config where id;
  select telefono into v_tel from public.usuarios where id = auth.uid() and rol = 'pasajero';
  v_cupo := public.taxi__cupo_gemas_pasajero(v_tel, p_conductor_id);
  return jsonb_build_object(
    'activo', coalesce(v_cfg.activo, false),
    'valor', coalesce(v_cfg.valor, 0.10),
    'saldo', (v_cupo->>'saldo')::integer,
    'max', (v_cupo->>'max')::integer,
    'por_viaje', (v_cupo->>'por_viaje')::integer,
    'resta_dia', (v_cupo->>'resta_dia')::integer,
    'lleno', p_conductor_id is not null and (v_cupo->>'cupo_conductor')::integer < 1
  );
end;
$$;
revoke execute on function public.taxi_gema_para_oferta(uuid) from public, anon;
grant execute on function public.taxi_gema_para_oferta(uuid) to authenticated;

notify pgrst, 'reload schema';
