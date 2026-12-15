-- =========================================================================
-- Cobros del conductor y métodos de pago en viajes y repartos.
--
--   * conductores.plin_numero y conductores.cci (yape_numero ya existe,
--     20270116100000): «Mis cobros» en Configuraciones (taxi_mis_cobros /
--     taxi_guardar_mis_cobros). Nadie más ve los números: solo se copian.
--   * Viajes: el pasajero elige cómo pagar entre los métodos de ESE
--     conductor (taxi_metodos_conductor) al enviar la solicitud
--     (chat_mensajes.metodo_pago, taxi_solicitar_viaje con p_metodo). Al
--     terminar, taxi_cobro_de_conductor le da el número de ese método.
--   * Repartos: el pedido solo se ofrece a quien recibe el método del
--     cliente (taxi__acepta_metodo en rpc_entrega_ofertar; Caja filtra con
--     taxi_metodos_conductores). rpc_entrega_yape_repartidor devuelve el
--     número del método del cliente.
--   * El repartidor paga la tienda también por Plin o transferencia:
--     entregas.negocio_pago_yape / negocio_pago_cci (los manda
--     entrega-crear) y rpc_entrega_pago_negocio para copiarlos.
--
-- Métodos: EFECTIVO, YAPE, PLIN y OTROS (= transferencia a la CCI).
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.conductores add column if not exists plin_numero text;
alter table public.conductores add column if not exists cci text;
do $$
begin
  alter table public.conductores add constraint conductores_plin_numero_chk
    check (plin_numero is null or plin_numero ~ '^9[0-9]{8}$');
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.conductores add constraint conductores_cci_chk check (cci is null or cci ~ '^[0-9]{20}$');
exception when duplicate_object then null;
end $$;

alter table public.chat_mensajes add column if not exists metodo_pago text;
alter table public.entregas add column if not exists negocio_pago_yape text;
alter table public.entregas add column if not exists negocio_pago_cci text;

-- ---------- Mis cobros ---------------------------------------------------------
create or replace function public.taxi_mis_cobros()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('yape', yape_numero, 'plin', plin_numero, 'cci', cci)
    from public.conductores where id = public.taxi_mi_conductor_id();
$$;
revoke execute on function public.taxi_mis_cobros() from public, anon;
grant execute on function public.taxi_mis_cobros() to authenticated;

create or replace function public.taxi__celular(p text)
returns text
language plpgsql
immutable
as $$
declare
  v text := nullif(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '');
begin
  if v is not null and length(v) = 11 and left(v, 2) = '51' then v := substr(v, 3); end if;
  return v;
end;
$$;

create or replace function public.taxi_guardar_mis_cobros(p_yape text, p_plin text, p_cci text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_yape text := public.taxi__celular(p_yape);
  v_plin text := public.taxi__celular(p_plin);
  v_cci text := nullif(regexp_replace(coalesce(p_cci, ''), '\D', '', 'g'), '');
begin
  if v_id is null then return jsonb_build_object('status', 'sin_permiso'); end if;
  if v_yape is not null and v_yape !~ '^9[0-9]{8}$' then return jsonb_build_object('status', 'yape_invalido'); end if;
  if v_plin is not null and v_plin !~ '^9[0-9]{8}$' then return jsonb_build_object('status', 'plin_invalido'); end if;
  if v_cci is not null and v_cci !~ '^[0-9]{20}$' then return jsonb_build_object('status', 'cci_invalida'); end if;
  update public.conductores set yape_numero = v_yape, plin_numero = v_plin, cci = v_cci where id = v_id;
  return jsonb_build_object('status', 'ok', 'yape', v_yape, 'plin', v_plin, 'cci', v_cci);
end;
$$;
revoke execute on function public.taxi_guardar_mis_cobros(text, text, text) from public, anon;
grant execute on function public.taxi_guardar_mis_cobros(text, text, text) to authenticated;

-- ¿Recibe ese método? (EFECTIVO siempre; OTROS = transferencia a su CCI).
create or replace function public.taxi__acepta_metodo(p_conductor_id uuid, p_metodo text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case upper(coalesce(p_metodo, 'EFECTIVO'))
           when 'EFECTIVO' then true
           when 'YAPE' then c.yape_numero is not null
           when 'PLIN' then c.plin_numero is not null
           when 'OTROS' then c.cci is not null
           when 'TRANSFERENCIA' then c.cci is not null
           else false end
    from public.conductores c where c.id = p_conductor_id;
$$;

-- Qué métodos recibe (sin los números): para elegir al pedir el viaje.
create or replace function public.taxi_metodos_conductor(p_conductor_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('yape', c.yape_numero is not null, 'plin', c.plin_numero is not null, 'transferencia', c.cci is not null)
    from public.conductores c where c.id = p_conductor_id;
$$;
revoke execute on function public.taxi_metodos_conductor(uuid) from public, anon;
grant execute on function public.taxi_metodos_conductor(uuid) to authenticated;

-- Lo mismo para la lista de repartidores de Caja (sin sesión de Taxi).
create or replace function public.taxi_metodos_conductores(p_ids uuid[])
returns table (id uuid, yape boolean, plin boolean, transferencia boolean)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.yape_numero is not null, c.plin_numero is not null, c.cci is not null
    from public.conductores c where c.id = any(coalesce(p_ids, '{}'::uuid[]))
    limit 200;
$$;
grant execute on function public.taxi_metodos_conductores(uuid[]) to anon, authenticated;

-- ---------- Solicitud de viaje con método de pago -------------------------------
-- La versión de 8 parámetros se cambia por esta (p_metodo con valor por
-- defecto: la web anterior sigue funcionando, en efectivo).
drop function if exists public.taxi_solicitar_viaje(uuid, double precision, double precision, double precision, double precision, text, numeric, integer);
create or replace function public.taxi_solicitar_viaje(
  p_conductor_id uuid,
  p_origen_lat double precision,
  p_origen_lng double precision,
  p_destino_lat double precision,
  p_destino_lng double precision,
  p_destino_nombre text,
  p_km numeric,
  p_gemas integer default 0,
  p_metodo text default 'EFECTIVO'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_c record;
  v_recta numeric;
  v_km numeric;
  v_precio jsonb;
  v_gemas integer := least(greatest(coalesce(p_gemas, 0), 0), 50);
  v_id uuid;
  v_pend uuid;
  v_metodo text := upper(coalesce(nullif(trim(p_metodo), ''), 'EFECTIVO'));
begin
  if v_uid is null or not exists (select 1 from public.usuarios where id = v_uid and rol = 'pasajero') then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if p_origen_lat is null or p_origen_lng is null or p_destino_lat is null or p_destino_lng is null
     or p_origen_lat not between -19.5 and 0.5 or p_destino_lat not between -19.5 and 0.5
     or p_origen_lng not between -82.5 and -68 or p_destino_lng not between -82.5 and -68 then
    return jsonb_build_object('status', 'puntos_invalidos');
  end if;

  perform pg_advisory_xact_lock(hashtext('viaje-pasajero:' || v_uid::text));
  perform public.taxi__vencer_solicitudes(v_uid, null);

  -- Ya viaja con alguien: primero termina ese viaje.
  if exists (
    select 1 from public.chat_mensajes
    where pasajero_id = v_uid and tipo = 'oferta' and estado_oferta in ('aceptada', 'en_transito')
  ) then
    return jsonb_build_object('status', 'en_viaje');
  end if;

  select c.id, c.estado, coalesce(c.asientos_totales, 4) as totales, coalesce(c.asientos_ocupados, 0) as ocupados
    into v_c
  from public.conductores c where c.id = p_conductor_id;
  if not found or v_c.estado not in ('activo', 'ocupado') then
    return jsonb_build_object('status', 'no_disponible');
  end if;
  if v_c.ocupados >= v_c.totales then
    return jsonb_build_object('status', 'sin_asientos');
  end if;
  if v_metodo = 'TRANSFERENCIA' then v_metodo := 'OTROS'; end if;
  if v_metodo not in ('EFECTIVO', 'YAPE', 'PLIN', 'OTROS') or not public.taxi__acepta_metodo(p_conductor_id, v_metodo) then
    return jsonb_build_object('status', 'metodo_no_disponible');
  end if;

  select id into v_pend from public.chat_mensajes
  where pasajero_id = v_uid and conductor_id = p_conductor_id and tipo = 'oferta' and estado_oferta = 'pendiente'
  limit 1;
  if v_pend is not null then
    return jsonb_build_object('status', 'ya_pendiente', 'id', v_pend);
  end if;
  if (select count(*) from public.chat_mensajes
      where pasajero_id = v_uid and tipo = 'oferta' and estado_oferta = 'pendiente') >= 3 then
    return jsonb_build_object('status', 'max_solicitudes');
  end if;

  v_recta := public.taxi__km_recta(p_origen_lat, p_origen_lng, p_destino_lat, p_destino_lng);
  if v_recta > 150 then
    return jsonb_build_object('status', 'muy_lejos');
  end if;
  v_km := coalesce(p_km, v_recta * 1.3);
  v_km := least(greatest(v_km, v_recta), v_recta * 3 + 0.5);

  v_precio := public.taxi__precio_viaje(p_conductor_id, v_km);
  if v_precio->>'status' <> 'ok' then
    return v_precio;
  end if;

  insert into public.chat_mensajes (
    conductor_id, pasajero_id, remitente, mensaje, tipo, estado_oferta,
    origen_lat, origen_lng, destino_lat, destino_lng, destino_nombre, viaje_km,
    gema_usada, gemas_cantidad, metodo_pago
  ) values (
    p_conductor_id, v_uid, 'pasajero',
    'S/ ' || to_char((v_precio->>'precio')::numeric, 'FM9990.00'),
    'oferta', 'pendiente',
    p_origen_lat, p_origen_lng, p_destino_lat, p_destino_lng,
    nullif(left(trim(coalesce(p_destino_nombre, '')), 160), ''), round(v_km, 2),
    v_gemas > 0, nullif(v_gemas, 0), v_metodo
  )
  returning id into v_id;

  return jsonb_build_object('status', 'ok', 'id', v_id, 'precio', (v_precio->>'precio')::numeric, 'km', round(v_km, 2));
end;
$$;
revoke execute on function public.taxi_solicitar_viaje(uuid, double precision, double precision, double precision, double precision, text, numeric, integer, text) from public, anon;
grant execute on function public.taxi_solicitar_viaje(uuid, double precision, double precision, double precision, double precision, text, numeric, integer, text) to authenticated;

-- ---------- Al terminar el viaje: el número del método elegido ----------------
create or replace function public.taxi_cobro_de_conductor(p_conductor_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'metodo', m.metodo_pago,
           'numero', case m.metodo_pago when 'YAPE' then c.yape_numero when 'PLIN' then c.plin_numero when 'OTROS' then c.cci end,
           'nombre', c.nombre)
    from public.taxi_viajes_hechos h
    join public.chat_mensajes m on m.id = h.oferta_id
    join public.conductores c on c.id = h.conductor_id
   where h.conductor_id = p_conductor_id and h.pasajero_id = auth.uid()
     and h.finalizado_at > now() - interval '24 hours'
     and m.metodo_pago in ('YAPE', 'PLIN', 'OTROS')
     and case m.metodo_pago when 'YAPE' then c.yape_numero when 'PLIN' then c.plin_numero when 'OTROS' then c.cci end is not null
   order by h.finalizado_at desc
   limit 1;
$$;
revoke execute on function public.taxi_cobro_de_conductor(uuid) from public, anon;
grant execute on function public.taxi_cobro_de_conductor(uuid) to authenticated;

-- ---------- Repartos ---------------------------------------------------------------
-- El cliente de Caja: el número del método que eligió (no en efectivo).
create or replace function public.rpc_entrega_yape_repartidor(p_session_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
           'metodo', e.cliente_metodo_pago,
           'numero', case e.cliente_metodo_pago when 'YAPE' then c.yape_numero when 'PLIN' then c.plin_numero when 'OTROS' then c.cci end,
           'nombre', c.nombre)
    from public.entregas e
    join public.conductores c on c.id = e.conductor_id
   where e.session_token = p_session_token
     and e.cliente_metodo_pago in ('YAPE', 'PLIN', 'OTROS')
     and case e.cliente_metodo_pago when 'YAPE' then c.yape_numero when 'PLIN' then c.plin_numero when 'OTROS' then c.cci end is not null
     and (e.estado = 'en_ruta' or (e.estado = 'entregado' and e.entregado_at > now() - interval '24 hours'));
$$;
grant execute on function public.rpc_entrega_yape_repartidor(uuid) to anon, authenticated;

-- El repartidor asignado: los números de la tienda para pagarle.
create or replace function public.rpc_entrega_pago_negocio(p_entrega_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('yape_plin', e.negocio_pago_yape, 'cci', e.negocio_pago_cci)
    from public.entregas e
   where e.id = p_entrega_id and e.conductor_id = public.taxi_mi_conductor_id();
$$;
revoke execute on function public.rpc_entrega_pago_negocio(uuid) from public, anon;
grant execute on function public.rpc_entrega_pago_negocio(uuid) to authenticated;

create or replace function public.rpc_entrega_pague_producto(p_entrega_id uuid, p_metodo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_e public.entregas;
  v_metodo text := upper(coalesce(p_metodo, ''));
begin
  if v_metodo not in ('YAPE', 'PLIN', 'OTROS', 'EFECTIVO') then
    return jsonb_build_object('status', 'metodo_invalido');
  end if;
  select * into v_e from public.entregas where id = p_entrega_id for update;
  if v_e.id is null or v_e.conductor_id is distinct from public.taxi_mi_conductor_id() then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if v_e.estado <> 'aceptado' or not v_e.pago_producto_requerido then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_e.estado);
  end if;
  if v_e.producto_recibido_at is not null then
    return jsonb_build_object('status', 'ok');
  end if;
  update public.entregas
     set producto_pago_metodo = v_metodo, producto_monto = coalesce(v_e.total, 0),
         producto_pagado_at = now(), producto_no_recibido_at = null, actualizado_at = now()
   where id = v_e.id;
  insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
  values (v_e.id, 'cajero_conductor', 'sistema',
          format('💵 El repartidor dice que te pagó S/ %s por los productos %s. Confirma que lo recibiste.',
                 trim(to_char(coalesce(v_e.total, 0), '999999990.00')),
                 case v_metodo when 'EFECTIVO' then 'en efectivo' when 'PLIN' then 'por Plin' when 'OTROS' then 'por transferencia' else 'por Yape' end));
  return jsonb_build_object('status', 'ok');
end;
$$;
revoke execute on function public.rpc_entrega_pague_producto(uuid, text) from public, anon;
grant execute on function public.rpc_entrega_pague_producto(uuid, text) to authenticated;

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
  v_paga boolean; v_libre numeric; v_metodo_cliente text;
  v_prev_estado text; v_prev_resuelta timestamptz; v_prev_intentos int;
begin
  v_id := public.fn_entrega_por_token(p_session_token);
  if v_id is null then return jsonb_build_object('status', 'token_invalido'); end if;

  select estado, tarifa, direccion_entrega, caja_sucursal, total, pago_producto_requerido, cliente_metodo_pago
    into v_estado, v_tarifa_previa, v_direccion, v_sucursal, v_total, v_paga, v_metodo_cliente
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
  -- El cliente le paga al repartidor con el método que eligió: tiene que
  -- recibirlo (Yape, Plin o transferencia con su CCI).
  if not public.taxi__acepta_metodo(p_conductor_id, v_metodo_cliente) then
    return jsonb_build_object('status', 'sin_metodo', 'metodo', v_metodo_cliente);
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
