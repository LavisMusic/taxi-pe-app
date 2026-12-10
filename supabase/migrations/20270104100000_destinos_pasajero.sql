-- Destinos del pasajero (Google Maps, fase 2 parte 3): «🏠 Casa»,
-- «💼 Trabajo» y los destinos frecuentes que salen como chips debajo del
-- buscador del radar. Se guardan en la CUENTA (auth.uid(), el mismo id que
-- chat_mensajes.pasajero_id), así se ven en cualquier teléfono.
-- La tabla no se lee directo: solo por estas funciones, cada una limitada
-- a los destinos de quien la llama.

create table if not exists public.destinos_pasajero (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null,
  tipo text not null default 'frecuente' check (tipo in ('frecuente', 'casa', 'trabajo')),
  nombre text not null check (char_length(nombre) between 1 and 160),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  usos integer not null default 1 check (usos >= 0),
  ultimo_uso timestamptz not null default now(),
  created_at timestamptz not null default now()
);
-- Una sola Casa y un solo Trabajo por cuenta.
create unique index if not exists destinos_pasajero_fijo_uk
  on public.destinos_pasajero (usuario_id, tipo) where tipo <> 'frecuente';
create index if not exists destinos_pasajero_usuario_idx
  on public.destinos_pasajero (usuario_id, tipo, usos desc, ultimo_uso desc);

alter table public.destinos_pasajero enable row level security;
revoke all on public.destinos_pasajero from public, anon, authenticated;

-- Distancia aproximada en metros (equirectangular: sobra para < 1 km).
create or replace function public.taxi__metros_aprox(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision
language sql
immutable
as $$
  select 111320.0 * sqrt(power(b_lat - a_lat, 2) + power((b_lng - a_lng) * cos(radians((a_lat + b_lat) / 2)), 2));
$$;

-- Lo que ve el radar: Casa, Trabajo y hasta 5 frecuentes (los más usados
-- y recientes, sin repetir los que caen junto a Casa o Trabajo).
create or replace function public.taxi_mis_destinos()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_casa public.destinos_pasajero;
  v_trabajo public.destinos_pasajero;
begin
  if v_uid is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select * into v_casa from public.destinos_pasajero where usuario_id = v_uid and tipo = 'casa';
  select * into v_trabajo from public.destinos_pasajero where usuario_id = v_uid and tipo = 'trabajo';
  return jsonb_build_object(
    'casa', case when v_casa.id is null then null else jsonb_build_object('id', v_casa.id, 'nombre', v_casa.nombre, 'lat', v_casa.lat, 'lng', v_casa.lng) end,
    'trabajo', case when v_trabajo.id is null then null else jsonb_build_object('id', v_trabajo.id, 'nombre', v_trabajo.nombre, 'lat', v_trabajo.lat, 'lng', v_trabajo.lng) end,
    'frecuentes', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'lat', f.lat, 'lng', f.lng, 'usos', f.usos) order by f.usos desc, f.ultimo_uso desc)
        from (
          select d.*
            from public.destinos_pasajero d
           where d.usuario_id = v_uid
             and d.tipo = 'frecuente'
             and (v_casa.id is null or public.taxi__metros_aprox(d.lat, d.lng, v_casa.lat, v_casa.lng) > 80)
             and (v_trabajo.id is null or public.taxi__metros_aprox(d.lat, d.lng, v_trabajo.lat, v_trabajo.lng) > 80)
           order by d.usos desc, d.ultimo_uso desc
           limit 5
        ) f
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.taxi_mis_destinos() from public, anon;
grant execute on function public.taxi_mis_destinos() to authenticated;

-- Cada viaje pedido suma un uso al destino (o lo crea). Un destino a menos
-- de 80 m de otro ya guardado cuenta como el mismo. Se guardan hasta 30.
create or replace function public.taxi_registrar_destino(p_nombre text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_nombre text := left(btrim(coalesce(p_nombre, '')), 160);
begin
  if v_uid is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Ubicación inválida.' using errcode = '22023';
  end if;
  if v_nombre = '' then
    v_nombre := 'Destino';
  end if;
  select d.id into v_id
    from public.destinos_pasajero d
   where d.usuario_id = v_uid
     and d.tipo = 'frecuente'
     and public.taxi__metros_aprox(d.lat, d.lng, p_lat, p_lng) <= 80
   order by public.taxi__metros_aprox(d.lat, d.lng, p_lat, p_lng)
   limit 1;
  if v_id is not null then
    update public.destinos_pasajero
       set usos = usos + 1, ultimo_uso = now(), nombre = v_nombre
     where id = v_id;
  else
    insert into public.destinos_pasajero (usuario_id, tipo, nombre, lat, lng)
    values (v_uid, 'frecuente', v_nombre, p_lat, p_lng);
    delete from public.destinos_pasajero
     where id in (
       select d.id from public.destinos_pasajero d
        where d.usuario_id = v_uid and d.tipo = 'frecuente'
        order by d.ultimo_uso desc
        offset 30
     );
  end if;
end;
$$;
revoke execute on function public.taxi_registrar_destino(text, double precision, double precision) from public, anon;
grant execute on function public.taxi_registrar_destino(text, double precision, double precision) to authenticated;

-- Guardar (o mover) Casa o Trabajo.
create or replace function public.taxi_fijar_destino(p_tipo text, p_nombre text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_nombre text := left(btrim(coalesce(p_nombre, '')), 160);
begin
  if v_uid is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  if p_tipo not in ('casa', 'trabajo') then
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Ubicación inválida.' using errcode = '22023';
  end if;
  if v_nombre = '' then
    v_nombre := case p_tipo when 'casa' then 'Casa' else 'Trabajo' end;
  end if;
  insert into public.destinos_pasajero (usuario_id, tipo, nombre, lat, lng)
  values (v_uid, p_tipo, v_nombre, p_lat, p_lng)
  on conflict (usuario_id, tipo) where tipo <> 'frecuente'
  do update set nombre = excluded.nombre, lat = excluded.lat, lng = excluded.lng, ultimo_uso = now();
end;
$$;
revoke execute on function public.taxi_fijar_destino(text, text, double precision, double precision) from public, anon;
grant execute on function public.taxi_fijar_destino(text, text, double precision, double precision) to authenticated;

-- Borrar un destino propio (la ✕ del chip).
create or replace function public.taxi_borrar_destino(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  delete from public.destinos_pasajero where id = p_id and usuario_id = auth.uid();
end;
$$;
revoke execute on function public.taxi_borrar_destino(uuid) from public, anon;
grant execute on function public.taxi_borrar_destino(uuid) to authenticated;

notify pgrst, 'reload schema';
