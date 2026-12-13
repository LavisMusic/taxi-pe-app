-- =========================================================================
-- Delivery: el repartidor vuelve a pagarle el pedido a la tienda.
-- Pareja de caja-app/supabase/migrations/0224_delivery_paga_al_repartidor.sql.
--
--   * El cliente ya no paga por adelantado: elige Yape o efectivo y le paga
--     al repartidor al recibir (productos + envío). La tienda ya no le paga
--     el envío al repartidor (pago_envio_requerido = false en las nuevas).
--   * Al llegar a la sucursal el repartidor paga los productos («Pagué por
--     Yape / en efectivo», rpc_entrega_pague_producto). La tienda confirma
--     «Recibí el pago» (rpc_entrega_confirmar_pago_producto, con el token de
--     la entrega): recién ahí Caja registra la venta y el repartidor puede
--     salir (rpc_entrega_avanzar exige producto_recibido_at).
--   * Saldo para repartos (taxi_saldo_reparto): el repartidor indica con
--     cuánto trabaja (no deposita nada). Sin saldo fijado en el turno no
--     enciende el delivery. Queda fijo todo el turno; puede agregar más
--     cuando se le acaba (le queda menos del 20 % de lo fijado). Baja al
--     confirmar la tienda su pago y solo vuelve si la tienda cancela el
--     pedido o lo marca «No se entregó» (la devolución del dinero se hace en
--     persona: el sistema solo lleva las cuentas). Lo comprometido en
--     pedidos aceptados que todavía no pagó también se descuenta de lo que
--     puede tomar.
--   * Radar y «Ofrecer»: solo repartidores cuyo saldo libre alcanza el
--     monto del pedido (saldo_libre en rpc_conductores_para_reparto).
--   * Cierre de turno: guarda el saldo fijado, usado y devuelto; el saldo
--     del turno nuevo arranca en cero y el delivery se apaga.
--   * «No se entregó» solo con el token de la entrega (antes cualquiera con
--     sesión podía cerrarla conociendo su id).
--   * entregas.negocio_id y cliente_metodo_pago (los manda entrega-crear).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

-- ---------- Columnas de la entrega ----------------------------------------
alter table public.entregas add column if not exists negocio_id uuid;
alter table public.entregas add column if not exists cliente_metodo_pago text;
alter table public.entregas add column if not exists producto_pago_metodo text;
alter table public.entregas add column if not exists producto_monto numeric(10,2);
alter table public.entregas add column if not exists producto_pagado_at timestamptz;
alter table public.entregas add column if not exists producto_recibido_at timestamptz;
alter table public.entregas add column if not exists producto_no_recibido_at timestamptz;
-- Las que ya existen siguen como estaban; las nuevas usan el modelo nuevo.
alter table public.entregas add column if not exists pago_producto_requerido boolean not null default false;
alter table public.entregas alter column pago_producto_requerido set default true;
alter table public.entregas alter column pago_envio_requerido set default false;

-- ---------- Saldo para repartos -------------------------------------------
create table if not exists public.taxi_saldo_reparto (
  id           uuid primary key default gen_random_uuid(),
  conductor_id uuid not null references public.conductores(id) on delete cascade,
  tipo         text not null check (tipo in ('fijado', 'agregado', 'pago_producto', 'devolucion')),
  monto        numeric(10,2) not null check (monto >= 0),
  entrega_id   uuid,
  created_at   timestamptz not null default now()
);
create index if not exists taxi_saldo_reparto_conductor_idx on public.taxi_saldo_reparto (conductor_id, created_at desc);
create unique index if not exists taxi_saldo_reparto_entrega_uq on public.taxi_saldo_reparto (entrega_id, tipo) where entrega_id is not null;
alter table public.taxi_saldo_reparto enable row level security;
revoke all on public.taxi_saldo_reparto from anon, authenticated;
grant select on public.taxi_saldo_reparto to authenticated;
drop policy if exists taxi_saldo_reparto_leer on public.taxi_saldo_reparto;
create policy taxi_saldo_reparto_leer on public.taxi_saldo_reparto for select to authenticated
  using (conductor_id = public.taxi_mi_conductor_id());

-- Cuentas del turno abierto de un repartidor.
create or replace function public.taxi__saldo_reparto(p_conductor uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_inicio timestamptz := public.taxi_inicio_turno_conductor(p_conductor);
  v_fijado numeric; v_inicial numeric; v_usado numeric; v_devuelto numeric;
  v_comprometido numeric; v_envios numeric; v_disponible numeric;
begin
  select coalesce(sum(monto) filter (where tipo in ('fijado', 'agregado')), 0),
         coalesce(sum(monto) filter (where tipo = 'fijado'), 0),
         coalesce(sum(monto) filter (where tipo = 'pago_producto'), 0),
         coalesce(sum(monto) filter (where tipo = 'devolucion'), 0)
    into v_fijado, v_inicial, v_usado, v_devuelto
    from public.taxi_saldo_reparto
   where conductor_id = p_conductor and created_at >= v_inicio;
  -- Pedidos aceptados que todavía no pagó en la tienda.
  select coalesce(sum(coalesce(e.total, 0)), 0) into v_comprometido
    from public.entregas e
   where e.conductor_id = p_conductor and e.estado = 'aceptado'
     and e.pago_producto_requerido and e.producto_recibido_at is null;
  select coalesce(sum(coalesce(e.tarifa, 0)), 0) into v_envios
    from public.entregas e
   where e.conductor_id = p_conductor and e.estado = 'entregado' and e.entregado_at >= v_inicio;
  v_disponible := v_fijado - v_usado + v_devuelto;
  return jsonb_build_object(
    'inicio', v_inicio,
    'fijado', v_fijado,
    'inicial', v_inicial,
    'usado', v_usado,
    'devuelto', v_devuelto,
    'disponible', v_disponible,
    'comprometido', v_comprometido,
    'libre', greatest(v_disponible - v_comprometido, 0),
    'envios_ganados', v_envios,
    'tiene_saldo', v_fijado > 0,
    -- Se le acabó: le queda menos del 20 % de lo fijado.
    'puede_agregar', v_fijado > 0 and (v_disponible - v_comprometido) < v_fijado * 0.2
  );
end;
$$;
revoke execute on function public.taxi__saldo_reparto(uuid) from public, anon, authenticated;

create or replace function public.taxi__saldo_libre(p_conductor uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select (public.taxi__saldo_reparto(p_conductor) ->> 'libre')::numeric;
$$;
revoke execute on function public.taxi__saldo_libre(uuid) from public, anon, authenticated;

-- El repartidor con sesión: su saldo y sus movimientos del turno.
create or replace function public.taxi_mi_saldo_reparto()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_s jsonb;
begin
  if v_id is null then
    return null;
  end if;
  v_s := public.taxi__saldo_reparto(v_id);
  return v_s || jsonb_build_object('movimientos', coalesce((
    select jsonb_agg(jsonb_build_object('tipo', s.tipo, 'monto', s.monto, 'at', s.created_at,
                                        'tienda', e.caja_sucursal) order by s.created_at desc)
      from public.taxi_saldo_reparto s
      left join public.entregas e on e.id = s.entrega_id
     where s.conductor_id = v_id and s.created_at >= (v_s ->> 'inicio')::timestamptz
  ), '[]'::jsonb));
end;
$$;
revoke execute on function public.taxi_mi_saldo_reparto() from public, anon;
grant execute on function public.taxi_mi_saldo_reparto() to authenticated;

-- Fijar el saldo del turno (una vez) o agregar cuando se le acabó.
create or replace function public.taxi_fijar_saldo_reparto(p_monto numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_m numeric := round(coalesce(p_monto, 0), 2);
  v_s jsonb;
begin
  if v_id is null then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if v_m < 1 or v_m > 5000 then
    return jsonb_build_object('status', 'monto_invalido');
  end if;
  perform 1 from public.conductores where id = v_id for update;
  v_s := public.taxi__saldo_reparto(v_id);
  if not (v_s ->> 'tiene_saldo')::boolean then
    insert into public.taxi_saldo_reparto (conductor_id, tipo, monto) values (v_id, 'fijado', v_m);
  elsif (v_s ->> 'puede_agregar')::boolean then
    insert into public.taxi_saldo_reparto (conductor_id, tipo, monto) values (v_id, 'agregado', v_m);
  else
    return jsonb_build_object('status', 'ya_fijado');
  end if;
  return jsonb_build_object('status', 'ok', 'saldo', public.taxi__saldo_reparto(v_id));
end;
$$;
revoke execute on function public.taxi_fijar_saldo_reparto(numeric) from public, anon;
grant execute on function public.taxi_fijar_saldo_reparto(numeric) to authenticated;

-- ---------- Encender el delivery: con membresía y con saldo fijado --------
-- (el disparador corre como quien actualiza: la consulta va en una función
-- aparte que solo responde sí o no)
create or replace function public.taxi__tiene_saldo_fijado(p_conductor uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.taxi_saldo_reparto s
     where s.conductor_id = p_conductor and s.tipo = 'fijado'
       and s.created_at >= public.taxi_inicio_turno_conductor(p_conductor)
  );
$$;
revoke execute on function public.taxi__tiene_saldo_fijado(uuid) from public, anon;
grant execute on function public.taxi__tiene_saldo_fijado(uuid) to authenticated;

create or replace function public.fn_conductores_modo_delivery()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.taxi_es_admin()
     and new.modo_delivery and not coalesce(old.modo_delivery, false) then
    if not (new.vencimiento_suscripcion is not null and new.vencimiento_suscripcion > now()) then
      raise exception 'El modo delivery requiere una membresía vigente (con créditos solo puedes hacer viajes).'
        using errcode = '22023';
    end if;
    if not public.taxi__tiene_saldo_fijado(new.id) then
      raise exception 'Fija tu saldo para repartos para activar el delivery.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

-- ---------- Radar: con el saldo libre de cada repartidor ------------------
drop function if exists public.rpc_conductores_para_reparto_negocio(uuid);
drop function if exists public.rpc_conductores_para_reparto();
create function public.rpc_conductores_para_reparto()
returns table (
  id               uuid,
  nombre           text,
  placa            text,
  foto_url         text,
  estado           text,
  ultima_lat       numeric,
  ultima_lng       numeric,
  en_carrera       boolean,
  repartos_activos integer,
  saldo_libre      numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.nombre, c.placa, c.foto_url, c.estado, c.ultima_lat, c.ultima_lng,
         public.taxi_conductor_en_carrera(c.id) or c.estado = 'ocupado',
         public.taxi_conductor_repartos_activos(c.id),
         public.taxi__saldo_libre(c.id)
  from public.conductores c
  join public.usuarios u
    on u.telefono = c.telefono
   and u.rol = 'conductor'
   and coalesce(u.estado_verificacion, 'permanente') = 'permanente'
  where coalesce(c.aprobado, false)
    and coalesce(c.modo_delivery, false)
    and public.taxi__vigente_con_gracia(c.vencimiento_suscripcion, 'conductor')
    and c.ultima_lat is not null
    and c.ultima_lng is not null
    and c.ultima_actualizacion > now() - interval '2 minutes';
$$;
grant execute on function public.rpc_conductores_para_reparto() to anon, authenticated;

create function public.rpc_conductores_para_reparto_negocio(p_negocio_id uuid)
returns table (
  id               uuid,
  nombre           text,
  placa            text,
  foto_url         text,
  estado           text,
  ultima_lat       numeric,
  ultima_lng       numeric,
  en_carrera       boolean,
  repartos_activos integer,
  del_negocio      boolean,
  saldo_libre      numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.nombre, r.placa, r.foto_url, r.estado, r.ultima_lat, r.ultima_lng,
         r.en_carrera, r.repartos_activos,
         exists (
           select 1 from public.taxi_contratos_reparto k
            where k.negocio_id = p_negocio_id and k.conductor_id = r.id and k.estado = 'activo'
         ),
         r.saldo_libre
  from public.rpc_conductores_para_reparto() r;
$$;
grant execute on function public.rpc_conductores_para_reparto_negocio(uuid) to anon, authenticated;

-- ---------- Ofrecer: también por saldo ------------------------------------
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
  v_nivel jsonb;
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
  v_nivel := public.taxi__nivel_repartidor(p_conductor_id);
  if coalesce(v_total, 0) > (v_nivel->>'limite')::numeric
     and not exists (select 1 from public.taxi_entrega_autorizaciones a
                      where a.entrega_id = v_id and a.conductor_id = p_conductor_id) then
    return jsonb_build_object('status', 'limite_nivel', 'nivel', v_nivel->>'nivel', 'limite', (v_nivel->>'limite')::numeric);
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

-- ---------- Aceptar: con sesión, con saldo y con el recordatorio ----------
create or replace function public.rpc_entrega_aceptar(p_oferta_id uuid, p_conductor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entrega_id uuid;
  v_taken      uuid;
  v_nombre     text;
  v_total      numeric;
  v_paga       boolean;
begin
  if p_conductor_id is distinct from public.taxi_mi_conductor_id() then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if public.taxi_conductor_en_carrera(p_conductor_id) then
    return jsonb_build_object('status', 'conductor_en_carrera');
  end if;
  perform 1 from public.conductores where id = p_conductor_id for update;
  if public.taxi_conductor_repartos_activos(p_conductor_id) >= public.taxi_max_repartos() then
    return jsonb_build_object('status', 'limite_repartos');
  end if;

  select entrega_id into v_entrega_id
  from public.entrega_ofertas
  where id = p_oferta_id and conductor_id = p_conductor_id and estado = 'pendiente';
  if v_entrega_id is null then return jsonb_build_object('status', 'oferta_invalida'); end if;

  select conductor_id, total, pago_producto_requerido into v_taken, v_total, v_paga
    from public.entregas where id = v_entrega_id for update;
  if v_taken is not null then
    update public.entrega_ofertas set estado = 'cerrada', resuelta_at = now() where id = p_oferta_id;
    return jsonb_build_object('status', 'ya_tomada');
  end if;
  if v_paga and coalesce(v_total, 0) > public.taxi__saldo_libre(p_conductor_id) then
    return jsonb_build_object('status', 'saldo_insuficiente', 'saldo', public.taxi__saldo_libre(p_conductor_id));
  end if;

  update public.entregas
    set conductor_id = p_conductor_id, estado = 'aceptado',
        aceptado_at = now(), actualizado_at = now()
    where id = v_entrega_id;

  update public.entrega_ofertas set estado = 'aceptada', resuelta_at = now() where id = p_oferta_id;
  update public.entrega_ofertas set estado = 'cerrada',  resuelta_at = now()
    where entrega_id = v_entrega_id and id <> p_oferta_id and estado = 'pendiente';

  update public.conductores set estado = 'desconectado'
    where id = p_conductor_id and estado in ('activo', 'ocupado');

  select nullif(trim(nombre), '') into v_nombre from public.conductores where id = p_conductor_id;

  insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje, created_at) values
    (v_entrega_id, 'cajero_conductor', 'conductor',
     '🛵 Hola, ' || coalesce('soy ' || v_nombre || ' y ', '') ||
     'voy en camino a la tienda a recoger el pedido. Por favor, tenlo listo.', now()),
    (v_entrega_id, 'cajero_conductor', 'cajero',
     case when v_paga
          then '🏪 ¡Perfecto! Estamos pendientes de tu llegada. Recuerda que al llegar a la sucursal debes pagar S/ '
               || trim(to_char(coalesce(v_total, 0), '999999990.00'))
               || ' por los productos para poder salir con el pedido.'
          else '🏪 ¡Perfecto! Estamos pendientes de tu llegada.' end,
     now() + interval '2 seconds'),
    (v_entrega_id, 'cliente_conductor', 'conductor',
     '🛵 Hola, ' || coalesce('soy ' || v_nombre || ', ', '') ||
     'ya voy en camino a recoger tu pedido. Mantente atento y activa tus notificaciones para saber cuándo llego.', now()),
    (v_entrega_id, 'cliente_cajero', 'cajero',
     '🏪 El conductor está en camino a recoger tu pedido. Activa tus notificaciones y mantente atento.', now());

  return jsonb_build_object('status', 'ok', 'entrega_id', v_entrega_id);
end;
$$;
revoke execute on function public.rpc_entrega_aceptar(uuid, uuid) from public, anon;
grant execute on function public.rpc_entrega_aceptar(uuid, uuid) to authenticated;

-- ---------- El repartidor pagó los productos en la tienda -----------------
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
  if v_metodo not in ('YAPE', 'EFECTIVO') then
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
                 case when v_metodo = 'EFECTIVO' then 'en efectivo' else 'por Yape' end));
  return jsonb_build_object('status', 'ok');
end;
$$;
revoke execute on function public.rpc_entrega_pague_producto(uuid, text) from public, anon;
grant execute on function public.rpc_entrega_pague_producto(uuid, text) to authenticated;

-- ---------- La tienda confirma (o no) el pago del repartidor --------------
-- Con el token de la entrega (Caja no tiene sesión de Taxi-PE).
create or replace function public.rpc_entrega_confirmar_pago_producto(p_session_token uuid, p_recibido boolean)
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
  if v_e.producto_pagado_at is null then
    return jsonb_build_object('status', 'sin_pago');
  end if;
  if v_e.producto_recibido_at is not null then
    return jsonb_build_object('status', 'ok');
  end if;
  if v_e.estado <> 'aceptado' then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_e.estado);
  end if;
  if p_recibido then
    update public.entregas
       set producto_recibido_at = now(), producto_no_recibido_at = null, actualizado_at = now()
     where id = v_id;
    insert into public.taxi_saldo_reparto (conductor_id, tipo, monto, entrega_id)
    values (v_e.conductor_id, 'pago_producto', coalesce(v_e.producto_monto, v_e.total, 0), v_id)
    on conflict do nothing;
    insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
    values (v_id, 'cajero_conductor', 'sistema',
            '✅ La tienda confirmó tu pago. Ya puedes salir con el pedido.');
  else
    update public.entregas set producto_no_recibido_at = now(), actualizado_at = now() where id = v_id;
    insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
    values (v_id, 'cajero_conductor', 'sistema',
            '⚠️ La tienda dice que todavía no recibió tu pago. Revísalo con ella.');
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;
grant execute on function public.rpc_entrega_confirmar_pago_producto(uuid, boolean) to anon, authenticated;

-- ---------- Salir con el pedido: con el pago confirmado -------------------
create or replace function public.rpc_entrega_avanzar(p_entrega_id uuid, p_conductor_id uuid, p_nuevo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_e public.entregas;
begin
  if p_conductor_id is distinct from public.taxi_mi_conductor_id() then
    return jsonb_build_object('status', 'sin_permiso');
  end if;

  select * into v_e from public.entregas
  where id = p_entrega_id and conductor_id = p_conductor_id;
  if v_e.id is null then return jsonb_build_object('status', 'no_encontrada'); end if;

  if not (v_e.estado = 'aceptado' and p_nuevo = 'en_ruta') then
    return jsonb_build_object('status', 'transicion_invalida', 'de', v_e.estado, 'a', p_nuevo);
  end if;
  if v_e.pago_producto_requerido and v_e.producto_recibido_at is null then
    return jsonb_build_object('status', 'falta_pago_producto');
  end if;
  if v_e.pago_envio_requerido and coalesce(v_e.tarifa, 0) > 0 and v_e.envio_recibido_at is null then
    return jsonb_build_object('status', 'falta_pago_envio');
  end if;

  update public.entregas
    set estado = 'en_ruta', retirado_at = now(), actualizado_at = now()
    where id = p_entrega_id;

  perform public.fn_entrega_avisar_caja(p_entrega_id, 'en_ruta');
  return jsonb_build_object('status', 'ok');
end;
$$;
revoke execute on function public.rpc_entrega_avanzar(uuid, uuid, text) from public, anon;
grant execute on function public.rpc_entrega_avanzar(uuid, uuid, text) to authenticated;

-- ---------- Cancelado o no entregado con el pago hecho: se le devuelve -----
create or replace function public.fn_entrega_devolver_saldo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado in ('cancelado', 'no_entregado') and old.estado not in ('cancelado', 'no_entregado')
     and new.producto_recibido_at is not null and new.conductor_id is not null then
    insert into public.taxi_saldo_reparto (conductor_id, tipo, monto, entrega_id)
    values (new.conductor_id, 'devolucion', coalesce(new.producto_monto, new.total, 0), new.id)
    on conflict do nothing;
    insert into public.entrega_mensajes (entrega_id, hilo, emisor_rol, mensaje)
    values (new.id, 'cajero_conductor', 'sistema',
            format('↩️ %s: la tienda debe devolverte S/ %s por los productos (en persona). Ya volvió a tu saldo.',
                   case when new.estado = 'cancelado' then 'Pedido cancelado' else 'No se entregó' end,
                   trim(to_char(coalesce(new.producto_monto, new.total, 0), '999999990.00'))));
  end if;
  return null;
end;
$$;
drop trigger if exists trg_entrega_devolver_saldo on public.entregas;
create trigger trg_entrega_devolver_saldo
  after update of estado on public.entregas
  for each row execute function public.fn_entrega_devolver_saldo();

-- ---------- Reasignar: no si ya está pagando en la tienda ------------------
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
  if v_e.envio_pagado_at is not null or v_e.producto_pagado_at is not null then
    -- Ya pagó (o le pagaron): está en la tienda recogiendo.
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

-- ---------- «No se entregó»: solo con el token de la entrega ---------------
create or replace function public.rpc_entrega_no_entregado_token(p_session_token uuid, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.fn_entrega_por_token(p_session_token);
  v_estado text;
begin
  if v_id is null then
    return jsonb_build_object('status', 'token_invalido');
  end if;
  select estado into v_estado from public.entregas where id = v_id for update;
  if v_estado <> 'en_ruta' then
    return jsonb_build_object('status', 'estado_invalido', 'estado', v_estado);
  end if;
  update public.entregas
     set estado = 'no_entregado', cerrado_at = now(), actualizado_at = now()
   where id = v_id;
  perform public.fn_entrega_avisar_caja(v_id, 'no_entregado');
  return jsonb_build_object('status', 'ok');
end;
$$;
grant execute on function public.rpc_entrega_no_entregado_token(uuid, text) to anon, authenticated;
revoke execute on function public.rpc_entrega_no_entregado(uuid, text) from public, anon, authenticated;

-- ---------- Lo que lee Caja: con el pago de los productos ------------------
drop function if exists public.rpc_entrega_estado(uuid);
create function public.rpc_entrega_estado(p_session_token uuid)
returns table (
  id uuid, estado text, conductor_id uuid, conductor_nombre text, conductor_placa text,
  cliente_nombre text, direccion_entrega text, caja_sucursal text,
  items jsonb, total numeric, tarifa numeric, pin text,
  entrega_lat numeric, entrega_lng numeric,
  origen_lat numeric, origen_lng numeric,
  repartidor_lat numeric, repartidor_lng numeric, repartidor_pos_at timestamptz,
  aceptado_at timestamptz, retirado_at timestamptz, entregado_at timestamptz, actualizado_at timestamptz,
  envio_pago_metodo text, envio_pagado_at timestamptz, envio_monto_pagado numeric,
  envio_recibido_at timestamptz, envio_no_recibido_at timestamptz, pago_envio_requerido boolean,
  pago_producto_requerido boolean, cliente_metodo_pago text, producto_pago_metodo text,
  producto_monto numeric, producto_pagado_at timestamptz, producto_recibido_at timestamptz,
  producto_no_recibido_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select e.id, e.estado, e.conductor_id, c.nombre, c.placa,
         e.cliente_nombre, e.direccion_entrega, e.caja_sucursal,
         e.items, e.total, e.tarifa, e.pin,
         e.entrega_lat, e.entrega_lng,
         e.origen_lat, e.origen_lng,
         e.repartidor_lat, e.repartidor_lng, e.repartidor_pos_at,
         e.aceptado_at, e.retirado_at, e.entregado_at, e.actualizado_at,
         e.envio_pago_metodo, e.envio_pagado_at, e.envio_monto_pagado,
         e.envio_recibido_at, e.envio_no_recibido_at, e.pago_envio_requerido,
         e.pago_producto_requerido, e.cliente_metodo_pago, e.producto_pago_metodo,
         e.producto_monto, e.producto_pagado_at, e.producto_recibido_at,
         e.producto_no_recibido_at
  from public.entregas e
  left join public.conductores c on c.id = e.conductor_id
  where e.session_token = p_session_token;
$$;
grant execute on function public.rpc_entrega_estado(uuid) to anon, authenticated;

-- ---------- Etiquetas «Repartes para»: el chat con cada negocio ------------
-- La última entrega del repartidor con cada negocio con contrato (por su id
-- o, en las de antes, por su logo): la etiqueta abre ese chat aunque no
-- haya un pedido en curso.
create or replace function public.taxi_ultimas_entregas_contratos()
returns table (contrato_id uuid, entrega_id uuid, entrega_estado text)
language sql
stable
security definer
set search_path = public
as $$
  select k.id, u.id, u.estado
    from public.taxi_contratos_reparto k
    left join lateral (
      select e.id, e.estado
        from public.entregas e
       where e.conductor_id = k.conductor_id
         and (e.negocio_id = k.negocio_id
              or (e.negocio_id is null and k.negocio_logo is not null and e.caja_logo_url = k.negocio_logo))
       order by coalesce(e.aceptado_at, e.creado_at) desc
       limit 1
    ) u on true
   where k.conductor_id = public.taxi_mi_conductor_id() and k.estado = 'activo';
$$;
revoke execute on function public.taxi_ultimas_entregas_contratos() from public, anon;
grant execute on function public.taxi_ultimas_entregas_contratos() to authenticated;

-- ---------- Turno: con el saldo; al cerrarlo se apaga el delivery ----------
alter table public.taxi_conductor_turnos add column if not exists saldo_fijado numeric(10,2);
alter table public.taxi_conductor_turnos add column if not exists saldo_usado numeric(10,2);
alter table public.taxi_conductor_turnos add column if not exists saldo_devuelto numeric(10,2);

create or replace function public.taxi_turno_actual_conductor()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_s jsonb;
begin
  if v_id is null then
    return null;
  end if;
  v_s := public.taxi__saldo_reparto(v_id);
  return public.taxi_resumen_conductor(v_id, public.taxi_inicio_turno_conductor(v_id), now(), true)
    || jsonb_build_object('meta', (select meta_diaria from public.conductores where id = v_id),
                          'saldo_fijado', v_s -> 'fijado', 'saldo_usado', v_s -> 'usado',
                          'saldo_devuelto', v_s -> 'devuelto');
end;
$$;
grant execute on function public.taxi_turno_actual_conductor() to authenticated;

create or replace function public.taxi_cerrar_turno_conductor()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id  uuid := public.taxi_mi_conductor_id();
  v_r   jsonb;
  v_s   jsonb;
  v_row public.taxi_conductor_turnos;
begin
  if v_id is null then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;
  v_r := public.taxi_resumen_conductor(v_id, public.taxi_inicio_turno_conductor(v_id), now(), true);
  v_s := public.taxi__saldo_reparto(v_id);
  insert into public.taxi_conductor_turnos
    (conductor_id, desde, hasta, viajes, ganado_viajes, entregas, ganado_envios, minutos_taxi, minutos_delivery,
     detalle, meta, saldo_fijado, saldo_usado, saldo_devuelto)
  values (
    v_id, (v_r ->> 'desde')::timestamptz, (v_r ->> 'hasta')::timestamptz,
    (v_r ->> 'viajes')::integer, (v_r ->> 'ganado_viajes')::numeric,
    (v_r ->> 'entregas')::integer, (v_r ->> 'ganado_envios')::numeric,
    (v_r ->> 'minutos_taxi')::integer, (v_r ->> 'minutos_delivery')::integer,
    v_r -> 'detalle',
    (select meta_diaria from public.conductores where id = v_id),
    (v_s ->> 'fijado')::numeric, (v_s ->> 'usado')::numeric, (v_s ->> 'devuelto')::numeric
  )
  returning * into v_row;
  -- El saldo del turno nuevo arranca en cero: sin pedidos en curso, el
  -- delivery se apaga hasta que fije otro.
  if public.taxi_conductor_repartos_activos(v_id) = 0 then
    update public.conductores set modo_delivery = false where id = v_id and modo_delivery;
  end if;
  return jsonb_build_object('estado', 'ok', 'turno', to_jsonb(v_row));
end;
$$;
grant execute on function public.taxi_cerrar_turno_conductor() to authenticated;

notify pgrst, 'reload schema';
