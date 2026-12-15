-- =========================================================================
-- Viaje con precio fijo por km (Taxi-PE).
--
-- Antes el pasajero escribía y el conductor proponía una tarifa (oferta) que
-- el pasajero aceptaba o rechazaba. Ahora:
--   * El precio lo calcula la app: el mayor entre la tarifa mínima y
--     km × precio por km, redondeado a S/ 0,50. El admin configura las
--     tarifas por categoría, nivel de servicio y localidad (ubigeo); se usa
--     la regla más específica (categoría > nivel > localidad más precisa).
--   * El pasajero envía la SOLICITUD (taxi_solicitar_viaje) con el precio ya
--     puesto, y si quiere usa sus gemas ahí mismo. La fila es la misma
--     'oferta' de siempre, pero con remitente 'pasajero'.
--   * El conductor solo acepta o rechaza (taxi_responder_solicitud). La
--     solicitud vence a los 60 s sin respuesta.
--   * Gana el primero que acepta: a las demás solicitudes pendientes del
--     pasajero les llega «❌ El pasajero rechazó la oferta» y su chat queda
--     cerrado mientras dure el viaje con el elegido.
--   * Los km los manda la app (ruta por calles de Google); la base los
--     acota entre la línea recta y 3 veces la línea recta.
--
-- Las gemas siguen el mismo camino de siempre (fn_chat_oferta_gema_verde):
-- se apartan al aceptarse, se devuelven si se cancela, se cobran al final.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

-- ---------- Tarifas ---------------------------------------------------------
do $$
declare
  v_tipo text;
begin
  select format_type(a.atttypid, a.atttypmod) into v_tipo
  from pg_attribute a
  where a.attrelid = 'public.categorias'::regclass and a.attname = 'id';
  execute format($f$
    create table if not exists public.taxi_tarifas (
      id             uuid primary key default gen_random_uuid(),
      categoria_id   %s references public.categorias(id) on delete cascade,
      nivel_servicio text,
      ubigeo         text,
      tarifa_minima  numeric(6,2) not null,
      precio_km      numeric(6,2) not null,
      actualizado    timestamptz not null default now(),
      constraint taxi_tarifas_nivel check (nivel_servicio is null or nivel_servicio in ('economico', 'ejecutivo', 'premium', 'vip')),
      constraint taxi_tarifas_ubigeo check (ubigeo is null or ubigeo ~ '^(\d{2}|\d{4}|\d{6})$'),
      constraint taxi_tarifas_minima check (tarifa_minima between 0.5 and 500),
      constraint taxi_tarifas_km check (precio_km between 0 and 100)
    )
  $f$, v_tipo);
end $$;

create unique index if not exists taxi_tarifas_unica
  on public.taxi_tarifas (coalesce(categoria_id::text, ''), coalesce(nivel_servicio, ''), coalesce(ubigeo, ''));

alter table public.taxi_tarifas enable row level security;
drop policy if exists taxi_tarifas_leer on public.taxi_tarifas;
create policy taxi_tarifas_leer on public.taxi_tarifas for select to anon, authenticated using (true);
drop policy if exists taxi_tarifas_admin on public.taxi_tarifas;
create policy taxi_tarifas_admin on public.taxi_tarifas for all to authenticated
  using (public.taxi_es_admin()) with check (public.taxi_es_admin());
revoke all on public.taxi_tarifas from anon, authenticated;
grant select on public.taxi_tarifas to anon, authenticated;
grant insert, update, delete on public.taxi_tarifas to authenticated;

-- Una tarifa general de arranque (el admin la ajusta en Tarifas).
insert into public.taxi_tarifas (categoria_id, nivel_servicio, ubigeo, tarifa_minima, precio_km)
select null, null, null, 3.00, 1.50
where not exists (select 1 from public.taxi_tarifas);

-- ---------- Columnas del viaje en el chat -----------------------------------
alter table public.chat_mensajes add column if not exists viaje_km numeric(6,2);
alter table public.chat_mensajes add column if not exists destino_nombre text;
-- Cómo se cerró una solicitud sin viaje: 'vencida', 'cancelada_pasajero',
-- 'rechazada_conductor', 'otro_conductor'.
alter table public.chat_mensajes add column if not exists cierre text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chat_mensajes_cierre_check') then
    alter table public.chat_mensajes add constraint chat_mensajes_cierre_check
      check (cierre is null or cierre in ('vencida', 'cancelada_pasajero', 'rechazada_conductor', 'otro_conductor'));
  end if;
end $$;
create index if not exists chat_mensajes_solicitudes_pend_idx
  on public.chat_mensajes (pasajero_id) where tipo = 'oferta' and estado_oferta = 'pendiente';

-- ---------- Cálculo ---------------------------------------------------------
create or replace function public.taxi__km_recta(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns numeric
language sql
immutable
as $$
  select (2 * 6371 * asin(sqrt(
    power(sin(radians(b_lat - a_lat) / 2), 2)
    + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)
  )))::numeric;
$$;

-- La regla que le toca a un conductor (la más específica).
create or replace function public.taxi__tarifa_de(p_conductor uuid)
returns public.taxi_tarifas
language sql
stable
security definer
set search_path = public
as $$
  select t.*
  from public.conductores c
  cross join lateral (
    select coalesce(
      c.ubigeo,
      (select l.ubigeo from public.localidades l where l.nombre = c.localidad and l.ubigeo is not null limit 1)
    ) as ubigeo
  ) u
  join public.taxi_tarifas t
    on (t.categoria_id is null or t.categoria_id = c.categoria_id)
   and (t.nivel_servicio is null or t.nivel_servicio = coalesce(c.nivel_servicio, 'economico'))
   and (t.ubigeo is null or (u.ubigeo is not null and u.ubigeo like t.ubigeo || '%'))
  where c.id = p_conductor
  order by (t.categoria_id is not null) desc, (t.nivel_servicio is not null) desc, length(coalesce(t.ubigeo, '')) desc
  limit 1;
$$;
revoke execute on function public.taxi__tarifa_de(uuid) from public, anon, authenticated;

create or replace function public.taxi__precio_viaje(p_conductor uuid, p_km numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_t public.taxi_tarifas;
  v_km numeric := greatest(coalesce(p_km, 0), 0);
begin
  v_t := public.taxi__tarifa_de(p_conductor);
  if v_t.id is null then
    return jsonb_build_object('status', 'sin_tarifa');
  end if;
  return jsonb_build_object(
    'status', 'ok',
    'precio', round(greatest(v_t.tarifa_minima, v_km * v_t.precio_km) * 2) / 2.0,
    'km', round(v_km, 2),
    'minima', v_t.tarifa_minima,
    'precio_km', v_t.precio_km
  );
end;
$$;
revoke execute on function public.taxi__precio_viaje(uuid, numeric) from public, anon, authenticated;

-- Precio para mostrar antes de enviar (el de verdad se recalcula al enviar).
create or replace function public.taxi_cotizar_viaje(p_conductor_id uuid, p_km numeric)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select public.taxi__precio_viaje(p_conductor_id, least(greatest(coalesce(p_km, 0), 0), 400));
$$;
revoke execute on function public.taxi_cotizar_viaje(uuid, numeric) from public;
grant execute on function public.taxi_cotizar_viaje(uuid, numeric) to anon, authenticated;

-- ---------- Solicitudes -----------------------------------------------------
-- Las que pasaron 60 s sin respuesta se cierran como vencidas.
create or replace function public.taxi__vencer_solicitudes(p_pasajero uuid, p_conductor uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  update public.chat_mensajes
     set estado_oferta = 'cancelada', cierre = 'vencida'
   where tipo = 'oferta'
     and remitente = 'pasajero'
     and estado_oferta = 'pendiente'
     and created_at < now() - interval '60 seconds'
     and (p_pasajero is null or pasajero_id = p_pasajero)
     and (p_conductor is null or conductor_id = p_conductor);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.taxi__vencer_solicitudes(uuid, uuid) from public, anon, authenticated;

-- Lo llama la app de cualquiera de los dos al terminar la cuenta atrás.
create or replace function public.taxi_vencer_solicitudes()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cond uuid := public.taxi_mi_conductor_id();
  v_n integer := 0;
begin
  if auth.uid() is null then
    return 0;
  end if;
  v_n := public.taxi__vencer_solicitudes(auth.uid(), null);
  if v_cond is not null then
    v_n := v_n + public.taxi__vencer_solicitudes(null, v_cond);
  end if;
  return v_n;
end;
$$;
revoke execute on function public.taxi_vencer_solicitudes() from public, anon;
grant execute on function public.taxi_vencer_solicitudes() to authenticated;

create or replace function public.taxi_solicitar_viaje(
  p_conductor_id uuid,
  p_origen_lat double precision,
  p_origen_lng double precision,
  p_destino_lat double precision,
  p_destino_lng double precision,
  p_destino_nombre text,
  p_km numeric,
  p_gemas integer default 0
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
    gema_usada, gemas_cantidad
  ) values (
    p_conductor_id, v_uid, 'pasajero',
    'S/ ' || to_char((v_precio->>'precio')::numeric, 'FM9990.00'),
    'oferta', 'pendiente',
    p_origen_lat, p_origen_lng, p_destino_lat, p_destino_lng,
    nullif(left(trim(coalesce(p_destino_nombre, '')), 160), ''), round(v_km, 2),
    v_gemas > 0, nullif(v_gemas, 0)
  )
  returning id into v_id;

  return jsonb_build_object('status', 'ok', 'id', v_id, 'precio', (v_precio->>'precio')::numeric, 'km', round(v_km, 2));
end;
$$;
revoke execute on function public.taxi_solicitar_viaje(uuid, double precision, double precision, double precision, double precision, text, numeric, integer) from public, anon;
grant execute on function public.taxi_solicitar_viaje(uuid, double precision, double precision, double precision, double precision, text, numeric, integer) to authenticated;

-- El pasajero retira una solicitud que todavía nadie respondió.
create or replace function public.taxi_cancelar_solicitud(p_mensaje_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  update public.chat_mensajes
     set estado_oferta = 'cancelada', cierre = 'cancelada_pasajero'
   where id = p_mensaje_id
     and pasajero_id = auth.uid()
     and tipo = 'oferta'
     and remitente = 'pasajero'
     and estado_oferta = 'pendiente';
  get diagnostics v_n = row_count;
  return jsonb_build_object('status', case when v_n > 0 then 'ok' else 'ya_resuelta' end);
end;
$$;
revoke execute on function public.taxi_cancelar_solicitud(uuid) from public, anon;
grant execute on function public.taxi_cancelar_solicitud(uuid) to authenticated;

-- El conductor acepta o rechaza. Gana el primero que acepta.
create or replace function public.taxi_responder_solicitud(p_mensaje_id uuid, p_aceptar boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cond uuid := public.taxi_mi_conductor_id();
  v_m public.chat_mensajes;
  v_c record;
  r record;
begin
  if v_cond is null then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  select * into v_m from public.chat_mensajes where id = p_mensaje_id;
  if not found or v_m.conductor_id <> v_cond or v_m.tipo <> 'oferta' or v_m.remitente <> 'pasajero' then
    return jsonb_build_object('status', 'no_existe');
  end if;

  perform pg_advisory_xact_lock(hashtext('viaje-pasajero:' || v_m.pasajero_id::text));
  select * into v_m from public.chat_mensajes where id = p_mensaje_id for update;
  if v_m.estado_oferta <> 'pendiente' then
    return jsonb_build_object('status', 'ya_resuelta', 'estado', v_m.estado_oferta, 'cierre', v_m.cierre);
  end if;
  -- 60 s + unos segundos de gracia por la red.
  if v_m.created_at < now() - interval '65 seconds' then
    update public.chat_mensajes set estado_oferta = 'cancelada', cierre = 'vencida' where id = p_mensaje_id;
    return jsonb_build_object('status', 'vencida');
  end if;

  if not coalesce(p_aceptar, false) then
    update public.chat_mensajes set estado_oferta = 'rechazada', cierre = 'rechazada_conductor' where id = p_mensaje_id;
    insert into public.chat_mensajes (conductor_id, pasajero_id, remitente, mensaje, tipo)
    values (v_cond, v_m.pasajero_id, 'sistema', '❌ El conductor rechazó la solicitud', 'sistema');
    return jsonb_build_object('status', 'ok', 'estado', 'rechazada');
  end if;

  if public.taxi__sancion_activa('conductor', v_cond) is not null then
    return jsonb_build_object('status', 'suspendido');
  end if;

  -- Otro conductor ya lo tomó.
  if exists (
    select 1 from public.chat_mensajes
    where pasajero_id = v_m.pasajero_id and tipo = 'oferta' and estado_oferta in ('aceptada', 'en_transito')
  ) then
    update public.chat_mensajes set estado_oferta = 'rechazada', cierre = 'otro_conductor' where id = p_mensaje_id;
    return jsonb_build_object('status', 'tomado');
  end if;

  select estado, coalesce(asientos_totales, 4) as totales, coalesce(asientos_ocupados, 0) as ocupados
    into v_c
  from public.conductores where id = v_cond for update;
  if v_c.estado not in ('activo', 'ocupado') then
    return jsonb_build_object('status', 'no_disponible');
  end if;
  if v_c.ocupados >= v_c.totales then
    return jsonb_build_object('status', 'sin_asientos');
  end if;

  -- Aceptada: las gemas (si las eligió) se apartan en fn_chat_oferta_gema_verde.
  update public.chat_mensajes set estado_oferta = 'aceptada' where id = p_mensaje_id;

  -- A los demás conductores con su solicitud pendiente: no fue con ellos.
  for r in
    select id, conductor_id from public.chat_mensajes
    where pasajero_id = v_m.pasajero_id and tipo = 'oferta' and estado_oferta = 'pendiente' and id <> p_mensaje_id
    for update
  loop
    update public.chat_mensajes set estado_oferta = 'rechazada', cierre = 'otro_conductor' where id = r.id;
    insert into public.chat_mensajes (conductor_id, pasajero_id, remitente, mensaje, tipo)
    values (r.conductor_id, v_m.pasajero_id, 'sistema', '❌ El pasajero rechazó la oferta', 'sistema');
  end loop;

  perform public.taxi_sincronizar_asientos(v_cond);
  return jsonb_build_object('status', 'ok', 'estado', 'aceptada');
end;
$$;
revoke execute on function public.taxi_responder_solicitud(uuid, boolean) from public, anon;
grant execute on function public.taxi_responder_solicitud(uuid, boolean) to authenticated;

-- ---------- Quién escribe (misma función de 20261130100000 + reglas nuevas) --
create or replace function public.fn_chat_mensajes_remitente()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_tipo text := coalesce(new.tipo, 'texto');
  v_conductor uuid;
  v_es_pasajero boolean;
  v_es_conductor boolean;
begin
  if current_user not in ('anon', 'authenticated') or public.taxi_es_admin() then
    return new;
  end if;

  v_conductor := public.taxi_mi_conductor_id();
  v_es_pasajero := new.pasajero_id = auth.uid();
  v_es_conductor := v_conductor is not null and new.conductor_id = v_conductor;

  if v_tipo not in ('texto', 'oferta', 'senas', 'sistema', 'sistema_viaje') then
    raise exception 'Tipo de mensaje no permitido.' using errcode = '42501';
  end if;

  -- El precio lo pone la app: nadie manda tarifas a mano.
  if v_tipo = 'oferta' then
    raise exception 'El precio del viaje lo calcula la app: el pasajero envía la solicitud y tú la aceptas o rechazas.' using errcode = '42501';
  end if;

  -- Avisos del sistema: solo los fijos de la app, cada lado los suyos.
  if new.remitente = 'sistema' or v_tipo in ('sistema', 'sistema_viaje') then
    if not (
      new.remitente = 'sistema'
      and (
        (v_es_pasajero and v_tipo = 'sistema'
          and new.mensaje ~ '^\S{1,3} El pasajero (rechazó la oferta|ha cancelado el viaje)$')
        or (v_es_conductor and v_tipo = 'sistema'
          and new.mensaje ~ '^\S{1,3} (El conductor ha cancelado el viaje|Estás cerca de tu destino)$')
        or (v_es_conductor and v_tipo = 'sistema_viaje'
          and new.mensaje ~ '^\S{1,3} Viaje Iniciado$')
      )
    ) then
      raise exception 'Aviso del sistema no permitido.' using errcode = '42501';
    end if;
  end if;

  -- El conductor no abre conversaciones: el pasajero tiene que haber escrito.
  if v_es_conductor and not v_es_pasajero and not exists (
    select 1 from public.chat_mensajes c
    where c.conductor_id = new.conductor_id
      and c.pasajero_id = new.pasajero_id
      and c.remitente = 'pasajero'
  ) then
    raise exception 'El pasajero todavía no te ha escrito.' using errcode = '42501';
  end if;

  -- Con un viaje en curso, solo sigue abierto el chat de ese conductor.
  if exists (
    select 1 from public.chat_mensajes c
    where c.pasajero_id = new.pasajero_id
      and c.tipo = 'oferta'
      and c.estado_oferta in ('aceptada', 'en_transito')
      and c.conductor_id is distinct from new.conductor_id
  ) then
    if v_es_pasajero then
      raise exception 'Tienes un viaje en curso con otro conductor: este chat se abre de nuevo cuando termine.' using errcode = '42501';
    end if;
    raise exception 'El pasajero eligió a otro conductor: este chat se abre de nuevo cuando termine su viaje.' using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------- Un mensaje enviado no se edita (20261013160000 + solicitudes) ---
create or replace function public.fn_chat_mensajes_protegidos()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.taxi_es_admin() then
    return new;
  end if;
  if new.conductor_id is distinct from old.conductor_id
     or new.pasajero_id is distinct from old.pasajero_id
     or new.remitente is distinct from old.remitente
     or new.mensaje is distinct from old.mensaje
     or new.tipo is distinct from old.tipo
     or new.destino_lat is distinct from old.destino_lat
     or new.destino_lng is distinct from old.destino_lng
     or new.origen_lat is distinct from old.origen_lat
     or new.origen_lng is distinct from old.origen_lng
     or new.destino_nombre is distinct from old.destino_nombre
     or new.viaje_km is distinct from old.viaje_km
     or new.cierre is distinct from old.cierre
     or new.created_at is distinct from old.created_at then
    raise exception 'Un mensaje enviado no se puede editar.' using errcode = '42501';
  end if;
  -- Solicitud del pasajero sin responder: se acepta, rechaza o retira solo
  -- con los botones (taxi_responder_solicitud / taxi_cancelar_solicitud).
  if old.tipo = 'oferta' and old.remitente = 'pasajero' and old.estado_oferta = 'pendiente'
     and new.estado_oferta is distinct from old.estado_oferta then
    raise exception 'Responde la solicitud con sus botones.' using errcode = '42501';
  end if;
  -- Oferta de un conductor (las de antes): solo el pasajero la acepta o rechaza.
  if old.estado_oferta = 'pendiente'
     and new.estado_oferta in ('aceptada', 'rechazada')
     and new.pasajero_id is distinct from auth.uid() then
    raise exception 'Solo el pasajero puede aceptar o rechazar la oferta.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------- Aviso push de la solicitud --------------------------------------
create or replace function public.taxi__previa_chat(p_tipo text, p_texto text)
returns text
language sql
immutable
as $$
  select case
    when p_tipo = 'oferta' then '🚕 Solicitud de viaje · ' || left(coalesce(p_texto, ''), 120)
    when p_tipo = 'senas' then '👋 ' || left(coalesce(p_texto, 'Te hicieron señas'), 150)
    when p_texto like '⟦foto⟧%' then '📷 Foto'
    when p_texto like '⟦audio:%' then '🎤 Nota de voz'
    else left(coalesce(p_texto, ''), 160)
  end;
$$;

notify pgrst, 'reload schema';
