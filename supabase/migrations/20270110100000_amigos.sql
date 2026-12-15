-- =========================================================================
-- Amigos (pasajero ↔ conductor).
--
--   * Solicitud de amistad: la manda quien YA calificó al otro (al calificar
--     o desde su perfil). Si el otro ya le había mandado una, se aceptan las
--     dos al toque. Rechazar o eliminar borra la fila.
--   * Amigos: punto verde en la foto cuando el otro está activo, sus chats
--     siempre en la bandeja (los mensajes se siguen borrando según
--     "borrado_chats") y un botón para avisarles a todos por push:
--       pasajero → "Necesito movilidad ahora, ¿alguien disponible?"
--       conductor (en Activo) → "Estoy activo"
--     una vez cada 30 minutos.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create table if not exists public.taxi_amistades (
  id uuid primary key default gen_random_uuid(),
  pasajero_id uuid not null references public.usuarios(id) on delete cascade,
  conductor_id uuid not null references public.conductores(id) on delete cascade,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada')),
  enviada_por text not null check (enviada_por in ('pasajero', 'conductor')),
  created_at timestamptz not null default now(),
  aceptada_at timestamptz,
  unique (pasajero_id, conductor_id)
);
create index if not exists taxi_amistades_conductor_idx on public.taxi_amistades (conductor_id);
alter table public.taxi_amistades enable row level security;
revoke all on public.taxi_amistades from anon, authenticated;
grant select on public.taxi_amistades to authenticated;
drop policy if exists taxi_amistades_mias on public.taxi_amistades;
create policy taxi_amistades_mias on public.taxi_amistades for select to authenticated
  using (pasajero_id = auth.uid() or conductor_id = public.taxi_mi_conductor_id());

-- En vivo (la lista de amigos y las solicitudes se actualizan solas).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'taxi_amistades'
  ) then
    alter publication supabase_realtime add table public.taxi_amistades;
  end if;
exception when undefined_object then
  null;
end $$;
alter table public.taxi_amistades replica identity full;

-- Último aviso a los amigos (límite de 30 minutos).
create table if not exists public.taxi_avisos_amigos (
  usuario_id uuid primary key,
  ultimo_at timestamptz not null default now()
);
alter table public.taxi_avisos_amigos enable row level security;
revoke all on public.taxi_avisos_amigos from anon, authenticated;

-- Cuenta de usuario (para el push) de un conductor.
create or replace function public.taxi__usuario_de_conductor(p_conductor uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id from public.usuarios u
    join public.conductores c on c.telefono = u.telefono
   where c.id = p_conductor and u.rol = 'conductor'
   limit 1;
$$;
revoke execute on function public.taxi__usuario_de_conductor(uuid) from public, anon, authenticated;

create or replace function public.taxi__nombre_pasajero(p_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif('@' || u.nombre_usuario, '@'), nullif(trim(u.nombre), ''), 'Un pasajero')
    from public.usuarios u where u.id = p_id;
$$;
revoke execute on function public.taxi__nombre_pasajero(uuid) from public, anon, authenticated;

-- Push a un usuario (misma cola que los chats, 20261206100000).
create or replace function public.taxi__push_amigos(p_dest uuid, p_titulo text, p_cuerpo text, p_canal text, p_ruta text, p_tag text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_dest is null then
    return;
  end if;
  insert into public.push_chat_pendientes (destinatario_id, titulo, cuerpo, canal, ruta, tag)
  values (p_dest, left(p_titulo, 80), left(p_cuerpo, 160), p_canal, p_ruta, p_tag);
exception when others then
  raise warning 'taxi__push_amigos: %', sqlerrm;
end;
$$;
revoke execute on function public.taxi__push_amigos(uuid, text, text, text, text, text) from public, anon, authenticated;

-- ---------- Enviar solicitud ----------------------------------------------
-- p_otro: el conductor (si llama un pasajero) o el pasajero (si llama un
-- conductor). Devuelve { status: enviada | aceptada | ya_enviada | ya_amigos
-- | sin_calificar | invalido }.
create or replace function public.taxi_amistad_enviar(p_otro uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cond uuid := public.taxi_mi_conductor_id();
  v_pas uuid;
  v_con uuid;
  v_soy text;
  v_fila public.taxi_amistades;
  v_nombre text;
begin
  if v_uid is null or p_otro is null then
    return jsonb_build_object('status', 'invalido');
  end if;
  if v_cond is not null then
    v_soy := 'conductor'; v_pas := p_otro; v_con := v_cond;
    if not exists (select 1 from public.usuarios where id = p_otro) then
      return jsonb_build_object('status', 'invalido');
    end if;
    if not exists (
      select 1 from public.taxi_calificaciones k
       where k.autor_tipo = 'conductor' and k.autor_id = v_cond::text
         and k.calificado_tipo = 'pasajero' and k.calificado_id = p_otro
    ) then
      return jsonb_build_object('status', 'sin_calificar');
    end if;
  else
    v_soy := 'pasajero'; v_pas := v_uid; v_con := p_otro;
    if not exists (select 1 from public.conductores where id = p_otro) then
      return jsonb_build_object('status', 'invalido');
    end if;
    if not exists (
      select 1 from public.taxi_calificaciones k
       where k.autor_tipo = 'pasajero' and k.autor_id = v_uid::text
         and k.calificado_tipo = 'conductor' and k.calificado_id = p_otro
    ) then
      return jsonb_build_object('status', 'sin_calificar');
    end if;
  end if;

  select * into v_fila from public.taxi_amistades where pasajero_id = v_pas and conductor_id = v_con for update;
  if v_fila.id is not null then
    if v_fila.estado = 'aceptada' then
      return jsonb_build_object('status', 'ya_amigos');
    end if;
    if v_fila.enviada_por = v_soy then
      return jsonb_build_object('status', 'ya_enviada');
    end if;
    -- El otro ya me la había mandado: quedamos como amigos.
    update public.taxi_amistades set estado = 'aceptada', aceptada_at = now() where id = v_fila.id;
    v_soy := 'acepta_' || v_soy;
  else
    insert into public.taxi_amistades (pasajero_id, conductor_id, enviada_por) values (v_pas, v_con, v_soy);
  end if;

  if v_soy in ('pasajero', 'acepta_pasajero') then
    v_nombre := public.taxi__nombre_pasajero(v_pas);
    perform public.taxi__push_amigos(
      public.taxi__usuario_de_conductor(v_con),
      case when v_soy = 'pasajero' then 'Solicitud de amistad' else '¡Ahora son amigos!' end,
      v_nombre || case when v_soy = 'pasajero' then ' quiere agregarte a sus amigos.' else ' aceptó tu solicitud de amistad.' end,
      'amigos', '/conductor?mensajes=amigos', 'amistad-' || v_con::text || '-' || v_pas::text);
  else
    select coalesce(nullif(trim(nombre), ''), 'Un conductor') into v_nombre from public.conductores where id = v_con;
    perform public.taxi__push_amigos(
      v_pas,
      case when v_soy = 'conductor' then 'Solicitud de amistad' else '¡Ahora son amigos!' end,
      v_nombre || case when v_soy = 'conductor' then ' quiere agregarte a sus amigos.' else ' aceptó tu solicitud de amistad.' end,
      'amigos', '/?mensajes=amigos', 'amistad-' || v_con::text || '-' || v_pas::text);
  end if;
  perform public.taxi_push_disparar();
  return jsonb_build_object('status', case when v_soy like 'acepta_%' then 'aceptada' else 'enviada' end);
end;
$$;
revoke execute on function public.taxi_amistad_enviar(uuid) from public, anon;
grant execute on function public.taxi_amistad_enviar(uuid) to authenticated;

-- ---------- Responder (quien la recibió) ----------------------------------
create or replace function public.taxi_amistad_responder(p_id uuid, p_aceptar boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cond uuid := public.taxi_mi_conductor_id();
  v_fila public.taxi_amistades;
  v_nombre text;
begin
  select * into v_fila from public.taxi_amistades where id = p_id for update;
  if v_fila.id is null or v_fila.estado <> 'pendiente' then
    return jsonb_build_object('status', 'no_existe');
  end if;
  -- Responde el que NO la mandó.
  if not ((v_fila.enviada_por = 'pasajero' and v_fila.conductor_id = v_cond)
       or (v_fila.enviada_por = 'conductor' and v_fila.pasajero_id = v_uid)) then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if not coalesce(p_aceptar, false) then
    delete from public.taxi_amistades where id = p_id;
    return jsonb_build_object('status', 'rechazada');
  end if;
  update public.taxi_amistades set estado = 'aceptada', aceptada_at = now() where id = p_id;
  if v_fila.enviada_por = 'pasajero' then
    select coalesce(nullif(trim(nombre), ''), 'Tu conductor') into v_nombre from public.conductores where id = v_fila.conductor_id;
    perform public.taxi__push_amigos(v_fila.pasajero_id, '¡Ahora son amigos!', v_nombre || ' aceptó tu solicitud de amistad.',
      'amigos', '/?mensajes=amigos', 'amistad-' || v_fila.conductor_id::text || '-' || v_fila.pasajero_id::text);
  else
    perform public.taxi__push_amigos(public.taxi__usuario_de_conductor(v_fila.conductor_id), '¡Ahora son amigos!',
      public.taxi__nombre_pasajero(v_fila.pasajero_id) || ' aceptó tu solicitud de amistad.',
      'amigos', '/conductor?mensajes=amigos', 'amistad-' || v_fila.conductor_id::text || '-' || v_fila.pasajero_id::text);
  end if;
  perform public.taxi_push_disparar();
  return jsonb_build_object('status', 'aceptada');
end;
$$;
revoke execute on function public.taxi_amistad_responder(uuid, boolean) from public, anon;
grant execute on function public.taxi_amistad_responder(uuid, boolean) to authenticated;

-- ---------- Eliminar (amigo, o retirar/rechazar una solicitud) ------------
create or replace function public.taxi_amistad_eliminar(p_otro uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cond uuid := public.taxi_mi_conductor_id();
  n integer;
begin
  if v_cond is not null then
    delete from public.taxi_amistades where conductor_id = v_cond and pasajero_id = p_otro;
  else
    delete from public.taxi_amistades where pasajero_id = v_uid and conductor_id = p_otro;
  end if;
  get diagnostics n = row_count;
  return jsonb_build_object('status', case when n > 0 then 'eliminada' else 'no_existe' end);
end;
$$;
revoke execute on function public.taxi_amistad_eliminar(uuid) from public, anon;
grant execute on function public.taxi_amistad_eliminar(uuid) to authenticated;

-- ---------- Mis amigos y solicitudes ---------------------------------------
-- [{ id, estado, yo_envie, otro_id, nombre, nombre_usuario, foto_url,
--    activo (conductor en Activo; del pasajero lo dice la presencia) }]
create or replace function public.taxi_mis_amigos()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cond uuid := public.taxi_mi_conductor_id();
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;
  if v_cond is not null then
    return coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'estado', a.estado, 'yo_envie', a.enviada_por = 'conductor', 'otro_id', a.pasajero_id,
        'nombre', coalesce(nullif(trim(u.nombre), ''), 'Pasajero'), 'nombre_usuario', u.nombre_usuario,
        'foto_url', u.foto_url, 'activo', null, 'desde', coalesce(a.aceptada_at, a.created_at)
      ) order by a.estado desc, coalesce(a.aceptada_at, a.created_at) desc)
      from public.taxi_amistades a join public.usuarios u on u.id = a.pasajero_id
      where a.conductor_id = v_cond), '[]'::jsonb);
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'estado', a.estado, 'yo_envie', a.enviada_por = 'pasajero', 'otro_id', a.conductor_id,
      'nombre', coalesce(nullif(trim(c.nombre), ''), 'Conductor'), 'nombre_usuario', null,
      'foto_url', c.foto_url, 'activo', c.estado = 'activo', 'desde', coalesce(a.aceptada_at, a.created_at)
    ) order by a.estado desc, coalesce(a.aceptada_at, a.created_at) desc)
    from public.taxi_amistades a join public.conductores c on c.id = a.conductor_id
    where a.pasajero_id = v_uid), '[]'::jsonb);
end;
$$;
revoke execute on function public.taxi_mis_amigos() from public, anon;
grant execute on function public.taxi_mis_amigos() to authenticated;

-- ---------- Avisar a todos mis amigos -------------------------------------
-- { status: ok | espera (min) | sin_amigos | no_activo, enviados }
create or replace function public.taxi_amigos_avisar()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_cond uuid := public.taxi_mi_conductor_id();
  v_ultimo timestamptz;
  v_n integer := 0;
  v_nombre text;
  r record;
begin
  if v_uid is null then
    return jsonb_build_object('status', 'invalido');
  end if;
  select ultimo_at into v_ultimo from public.taxi_avisos_amigos where usuario_id = v_uid;
  if v_ultimo is not null and v_ultimo > now() - interval '30 minutes' then
    return jsonb_build_object('status', 'espera',
      'min', ceil(extract(epoch from (v_ultimo + interval '30 minutes' - now())) / 60));
  end if;

  if v_cond is not null then
    if not exists (select 1 from public.conductores where id = v_cond and estado = 'activo') then
      return jsonb_build_object('status', 'no_activo');
    end if;
    select coalesce(nullif(trim(nombre), ''), 'Tu conductor') into v_nombre from public.conductores where id = v_cond;
    for r in select pasajero_id from public.taxi_amistades where conductor_id = v_cond and estado = 'aceptada' loop
      perform public.taxi__push_amigos(r.pasajero_id, v_nombre, 'Estoy activo 🚕 ¿Necesitas movilidad?',
        'conductor:' || v_cond::text, '/?mensajes=conductor:' || v_cond::text, 'amigos-activo-' || v_cond::text);
      v_n := v_n + 1;
    end loop;
  else
    v_nombre := public.taxi__nombre_pasajero(v_uid);
    for r in select conductor_id from public.taxi_amistades where pasajero_id = v_uid and estado = 'aceptada' loop
      perform public.taxi__push_amigos(public.taxi__usuario_de_conductor(r.conductor_id), v_nombre,
        'Necesito movilidad ahora, ¿alguien disponible?',
        'pasajero:' || v_uid::text, '/conductor?mensajes=pasajero:' || v_uid::text, 'amigos-movilidad-' || v_uid::text);
      v_n := v_n + 1;
    end loop;
  end if;

  if v_n = 0 then
    return jsonb_build_object('status', 'sin_amigos');
  end if;
  insert into public.taxi_avisos_amigos (usuario_id, ultimo_at) values (v_uid, now())
  on conflict (usuario_id) do update set ultimo_at = excluded.ultimo_at;
  perform public.taxi_push_disparar();
  return jsonb_build_object('status', 'ok', 'enviados', v_n);
end;
$$;
revoke execute on function public.taxi_amigos_avisar() from public, anon;
grant execute on function public.taxi_amigos_avisar() to authenticated;

notify pgrst, 'reload schema';
