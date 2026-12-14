-- =========================================================================
-- Puntos de recarga: dónde atiende cada recolector.
--
--   * usuarios.punto_lat / punto_lng / punto_referencia: el recolector lo
--     fija con su ubicación al entrar a su app (taxi_fijar_mi_punto_recarga)
--     y lo lee con taxi_mi_punto_recarga.
--   * taxi_puntos_recarga(): solo para conductores (Soporte → «Puntos de
--     recarga»): recolectores aprobados y activos con su punto fijado.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.usuarios add column if not exists punto_lat double precision;
alter table public.usuarios add column if not exists punto_lng double precision;
alter table public.usuarios add column if not exists punto_referencia text;

create or replace function public.taxi_mi_punto_recarga()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when u.punto_lat is null then null else
    jsonb_build_object('lat', u.punto_lat, 'lng', u.punto_lng, 'referencia', u.punto_referencia) end
    from public.usuarios u
   where u.id = auth.uid() and u.rol = 'recolector';
$$;
revoke execute on function public.taxi_mi_punto_recarga() from public, anon;
grant execute on function public.taxi_mi_punto_recarga() to authenticated;

create or replace function public.taxi_fijar_mi_punto_recarga(p_lat double precision, p_lng double precision, p_referencia text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.taxi_rol() is distinct from 'recolector' then
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  -- Dentro del Perú (aprox.).
  if p_lat is null or p_lng is null or p_lat not between -18.5 and 0.2 or p_lng not between -81.5 and -68.5 then
    return jsonb_build_object('status', 'punto_invalido');
  end if;
  update public.usuarios
     set punto_lat = p_lat, punto_lng = p_lng, punto_referencia = left(nullif(trim(p_referencia), ''), 120)
   where id = auth.uid() and rol = 'recolector';
  return jsonb_build_object('status', 'ok');
end;
$$;
revoke execute on function public.taxi_fijar_mi_punto_recarga(double precision, double precision, text) from public, anon;
grant execute on function public.taxi_fijar_mi_punto_recarga(double precision, double precision, text) to authenticated;

create or replace function public.taxi_puntos_recarga()
returns table (id uuid, nombre text, telefono text, foto_url text, lat double precision, lng double precision, referencia text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.taxi_rol() is distinct from 'conductor' then
    return;
  end if;
  return query
    select u.id, u.nombre, u.telefono, u.foto_url, u.punto_lat, u.punto_lng, u.punto_referencia
      from public.usuarios u
     where u.rol = 'recolector' and u.punto_lat is not null
       and u.estado_verificacion = 'permanente'
       and coalesce(u.estado_cuenta, 'activo') = 'activo';
end;
$$;
revoke execute on function public.taxi_puntos_recarga() from public, anon;
grant execute on function public.taxi_puntos_recarga() to authenticated;

notify pgrst, 'reload schema';
