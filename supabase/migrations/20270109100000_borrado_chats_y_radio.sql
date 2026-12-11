-- =========================================================================
-- Ajustes nuevos de la plataforma (Taxi PE), en "Ajustes" del superadmin
-- (Caja, por el puente) y del admin:
--
--   borrado_chats  'mensual' (por defecto) | 'diario'. Antes los chats se
--     borraban cada hora todo lo que pasaba las 24 h y una conversación en
--     plena atención podía perder sus primeros mensajes. Ahora se borran
--     una sola vez, a las 12 am (hora de Lima): el día 1 de cada mes
--     ('mensual') o todos los días ('diario'). Lo de las últimas 24 h y los
--     viajes en curso se guardan siempre. Las fotos/audios de los chats
--     siguen la misma regla.
--   radio_busqueda_activo / radio_busqueda_km  (12 km por defecto): el
--     pasajero solo ve y solo puede pedirle viaje a conductores a esa
--     distancia de él (de su punto de recojo).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.taxi_plataforma_ajustes add column if not exists borrado_chats text not null default 'mensual';
alter table public.taxi_plataforma_ajustes add column if not exists radio_busqueda_activo boolean not null default true;
alter table public.taxi_plataforma_ajustes add column if not exists radio_busqueda_km integer not null default 12;
alter table public.taxi_plataforma_ajustes drop constraint if exists taxi_plataforma_ajustes_borrado_chk;
alter table public.taxi_plataforma_ajustes add constraint taxi_plataforma_ajustes_borrado_chk
  check (borrado_chats in ('diario', 'mensual'));
alter table public.taxi_plataforma_ajustes drop constraint if exists taxi_plataforma_ajustes_radio_chk;
alter table public.taxi_plataforma_ajustes add constraint taxi_plataforma_ajustes_radio_chk
  check (radio_busqueda_km between 1 and 200);

-- Misma función que 20261227100000 + los tres ajustes nuevos.
create or replace function public.taxi_guardar_ajustes_plataforma(p jsonb)
returns public.taxi_plataforma_ajustes
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.taxi_plataforma_ajustes;
  ia jsonb := p -> 'donpeje_ia';
begin
  if not public.taxi__admin_o_puente() then
    raise exception 'Solo el administrador puede cambiar los ajustes de la plataforma.' using errcode = '42501';
  end if;
  update public.taxi_plataforma_ajustes a set
    mantenimiento = coalesce((p ->> 'mantenimiento')::boolean, mantenimiento),
    mantenimiento_mensaje = case when p ? 'mantenimiento_mensaje'
      then nullif(left(trim(p ->> 'mantenimiento_mensaje'), 300), '') else mantenimiento_mensaje end,
    umbral_reportes = coalesce((p ->> 'umbral_reportes')::int, umbral_reportes),
    dias_gracia_conductor = coalesce((p ->> 'dias_gracia_conductor')::int, dias_gracia_conductor),
    dias_gracia_recolector = coalesce((p ->> 'dias_gracia_recolector')::int, dias_gracia_recolector),
    dias_aviso_vence = coalesce((p ->> 'dias_aviso_vence')::int, dias_aviso_vence),
    borrado_chats = case when p ->> 'borrado_chats' in ('diario', 'mensual') then p ->> 'borrado_chats' else borrado_chats end,
    radio_busqueda_activo = coalesce((p ->> 'radio_busqueda_activo')::boolean, radio_busqueda_activo),
    radio_busqueda_km = coalesce(least(greatest((p ->> 'radio_busqueda_km')::int, 1), 200), radio_busqueda_km),
    donpeje_ia = case when ia is null then a.donpeje_ia else jsonb_build_object(
      'activa', coalesce((ia ->> 'activa')::boolean, (a.donpeje_ia ->> 'activa')::boolean, false),
      'tokens', jsonb_build_object(
        'admin', least(greatest(coalesce((ia -> 'tokens' ->> 'admin')::bigint, (a.donpeje_ia -> 'tokens' ->> 'admin')::bigint, 0), 0), 1000000000),
        'pasajero', least(greatest(coalesce((ia -> 'tokens' ->> 'pasajero')::bigint, (a.donpeje_ia -> 'tokens' ->> 'pasajero')::bigint, 0), 0), 1000000000)),
      'nivel', jsonb_build_object(
        'pasajero', case when coalesce(ia -> 'nivel' ->> 'pasajero', a.donpeje_ia -> 'nivel' ->> 'pasajero') in ('breve', 'normal', 'detallado')
                         then coalesce(ia -> 'nivel' ->> 'pasajero', a.donpeje_ia -> 'nivel' ->> 'pasajero') else 'breve' end)
    ) end,
    updated_at = now()
  where id = 1
  returning * into v;
  return v;
end;
$$;
revoke execute on function public.taxi_guardar_ajustes_plataforma(jsonb) from public, anon;
grant execute on function public.taxi_guardar_ajustes_plataforma(jsonb) to authenticated, service_role;

-- ---------- ¿Toca borrar los chats ahora? (12 am de Lima) -----------------
create or replace function public.taxi__toca_borrar_chats()
returns boolean
language sql
stable
set search_path = public
as $$
  select extract(hour from (now() at time zone 'America/Lima')) = 0
     and (coalesce((select borrado_chats from public.taxi_plataforma_ajustes where id = 1), 'mensual') = 'diario'
          or extract(day from (now() at time zone 'America/Lima')) = 1);
$$;

-- Misma limpieza que 20261027140000, pero solo cuando toca (el cron sigue
-- corriendo cada hora: a las 12:07 am de Lima es cuando borra).
create or replace function public.taxi_limpiar_chats_24h()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_corte    timestamptz := now() - interval '24 hours';
  v_chat     integer;
  v_entrega  integer;
  v_fijados  integer;
begin
  if not public.taxi__toca_borrar_chats() then
    return jsonb_build_object('omitido', true);
  end if;

  delete from public.chat_mensajes m
  where m.created_at < v_corte
    and not (m.tipo = 'oferta' and m.estado_oferta in ('pendiente', 'aceptada', 'en_transito'))
    and not (
      m.tipo = 'oferta'
      and m.estado_oferta = 'finalizado'
      and not exists (
        select 1 from public.taxi_conductor_turnos t
        where t.conductor_id = m.conductor_id
          and t.hasta >= coalesce(m.finalizado_at, m.created_at)
      )
    );
  get diagnostics v_chat = row_count;

  delete from public.entrega_mensajes where created_at < v_corte;
  get diagnostics v_entrega = row_count;

  delete from public.mensajes_plataforma where programado_para < v_corte;
  get diagnostics v_fijados = row_count;

  return jsonb_build_object('chat_mensajes', v_chat, 'entrega_mensajes', v_entrega, 'mensajes_plataforma', v_fijados);
end;
$$;
revoke execute on function public.taxi_limpiar_chats_24h() from public, anon, authenticated;

-- Fotos y audios de los chats: la misma regla (la función limpiar-adjuntos
-- borra lo de más de 24 h; ahora se la llama solo cuando toca).
create or replace function public.taxi_limpiar_adjuntos_disparar()
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.taxi__toca_borrar_chats() then
    return;
  end if;
  perform net.http_post(
    url := 'https://silfhbdmfdryjdzpwzvh.supabase.co/functions/v1/limpiar-adjuntos',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
exception when others then
  raise warning 'taxi_limpiar_adjuntos_disparar: %', sqlerrm;
end;
$$;
revoke execute on function public.taxi_limpiar_adjuntos_disparar() from public, anon, authenticated;

-- ---------- Radio de búsqueda en la solicitud -----------------------------
-- El conductor (su última posición conocida) tiene que estar dentro del
-- radio del punto de recojo. Sin posición conocida, no se bloquea.
create or replace function public.fn_taxi_solicitud_en_radio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_aj public.taxi_plataforma_ajustes;
  v_c record;
  v_km numeric;
begin
  if new.tipo is distinct from 'oferta' or new.remitente is distinct from 'pasajero'
     or new.origen_lat is null or new.origen_lng is null then
    return new;
  end if;
  select * into v_aj from public.taxi_plataforma_ajustes where id = 1;
  if not coalesce(v_aj.radio_busqueda_activo, false) then
    return new;
  end if;
  select ultima_lat, ultima_lng into v_c from public.conductores where id = new.conductor_id;
  if v_c.ultima_lat is null or v_c.ultima_lng is null then
    return new;
  end if;
  v_km := public.taxi__km_recta(new.origen_lat, new.origen_lng, v_c.ultima_lat, v_c.ultima_lng);
  if v_km > v_aj.radio_busqueda_km then
    raise exception 'fuera_de_radio: el conductor está a más de % km de tu punto de recojo.', v_aj.radio_busqueda_km
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_taxi_solicitud_en_radio on public.chat_mensajes;
create trigger trg_taxi_solicitud_en_radio
  before insert on public.chat_mensajes
  for each row execute function public.fn_taxi_solicitud_en_radio();

notify pgrst, 'reload schema';
