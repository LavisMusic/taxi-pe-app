-- =========================================================================
-- Zonas de trabajo del conductor según su membresía.
--
--   paquetes.zonas_max      cuántos distritos puede guardar (1–10, por
--                           defecto 2).
--   paquetes.zonas_varias   si puede aparecer en varios a la vez.
--   conductores.zonas       los distritos guardados (ubigeo del INEI).
--   conductores.zonas_varias el switch del conductor.
--   conductores.ubigeo      la zona activa (la de siempre).
--
-- Sale en todas sus zonas solo si su plan lo permite y tiene el switch
-- encendido; si no, solo en la activa. La vista conductores_publicos
-- suma la columna `zonas` (al final) con las zonas en las que sale.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20270101100000.
-- =========================================================================

alter table public.paquetes add column if not exists zonas_max int not null default 2;
alter table public.paquetes add column if not exists zonas_varias boolean not null default false;
do $$ begin
  alter table public.paquetes add constraint paquetes_zonas_max_check check (zonas_max between 1 and 10);
exception when duplicate_object then null; end $$;

alter table public.conductores add column if not exists zonas text[] not null default '{}';
alter table public.conductores add column if not exists zonas_varias boolean not null default false;
do $$ begin
  alter table public.conductores add constraint conductores_zonas_formato
    check (array_to_string(zonas, ',') ~ '^(\d{6}(,\d{6})*)?$' and cardinality(zonas) <= 10);
exception when duplicate_object then null; end $$;

-- Límites del plan de un conductor (sin membresía: 2 zonas, una a la vez).
create or replace function public.taxi__zonas_plan(p_conductor uuid)
returns table (zonas_max int, zonas_varias boolean)
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p.zonas_max, 2), coalesce(p.zonas_varias, false)
    from public.conductores c
    left join public.paquetes p on p.id::text = c.membresia_paquete_id::text
   where c.id = p_conductor;
$$;
revoke execute on function public.taxi__zonas_plan(uuid) from public, anon, authenticated;

-- Zonas en las que sale un conductor (para la vista y el filtro).
create or replace function public.taxi__zonas_visibles(p_conductor uuid, p_ubigeo text)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select case
    when c.zonas_varias and coalesce(p.zonas_varias, false) then
      array(select distinct z from unnest(c.zonas || p_ubigeo) z where z is not null order by z)
    when p_ubigeo is not null then array[p_ubigeo]
    else '{}'::text[]
  end
    from public.conductores c
    left join public.paquetes p on p.id::text = c.membresia_paquete_id::text
   where c.id = p_conductor;
$$;
revoke execute on function public.taxi__zonas_visibles(uuid, text) from public;
grant execute on function public.taxi__zonas_visibles(uuid, text) to anon, authenticated;

-- La vista pública: igual que en 20270101100000 + `zonas` al final.
create or replace view public.conductores_publicos
with (security_invoker = false) as
  select
    c.id,
    c.nombre,
    c.placa,
    c.foto_url,
    c.foto_portada_url,
    c.descripcion,
    c.estado,
    c.categoria_id,
    c.subgrupo_id,
    c.localidad,
    c.nivel_servicio,
    c.asientos_totales,
    c.asientos_ocupados,
    c.aprobado,
    c.modo_delivery,
    c.ultima_actualizacion,
    case when c.ultima_actualizacion > now() - interval '20 minutes' then c.ultima_lat end as ultima_lat,
    case when c.ultima_actualizacion > now() - interval '20 minutes' then c.ultima_lng end as ultima_lng,
    u.ubigeo,
    public.taxi__zonas_visibles(c.id, u.ubigeo) as zonas
  from public.conductores c
  cross join lateral (
    select coalesce(
      c.ubigeo,
      (select l.ubigeo from public.localidades l where l.nombre = c.localidad and l.ubigeo is not null limit 1)
    ) as ubigeo
  ) u
  where c.estado in ('activo', 'ocupado')
    and (
      coalesce(c.creditos, 0) > 0
      or (
        c.vencimiento_suscripcion is not null
        and c.vencimiento_suscripcion + make_interval(days => coalesce(
          (select a.dias_gracia_conductor from public.taxi_plataforma_ajustes a where a.id = 1), 0
        )) > now()
      )
    );

revoke all on public.conductores_publicos from public;
grant select on public.conductores_publicos to anon, authenticated;

-- Lugares con cuentas: también las zonas en las que sale cada conductor.
create or replace function public.taxi_ubigeos_con_cuentas()
returns table (ubigeo text)
language sql
stable
security definer
set search_path = public
as $$
  select distinct u.ubigeo
    from (
      select unnest(public.taxi__zonas_visibles(c.id, coalesce(c.ubigeo, l.ubigeo))) as ubigeo
        from public.conductores c
        left join public.localidades l on l.nombre = c.localidad and l.ubigeo is not null
       where coalesce(c.estado, '') <> 'rechazado'
      union all
      select l2.ubigeo from public.localidades l2
    ) u
   where u.ubigeo is not null;
$$;
revoke execute on function public.taxi_ubigeos_con_cuentas() from public;
grant execute on function public.taxi_ubigeos_con_cuentas() to anon, authenticated;

-- Mis zonas (el conductor con sesión).
create or replace function public.taxi_mis_zonas()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_res jsonb;
begin
  if v_id is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'zonas', to_jsonb(c.zonas),
           'activa', coalesce(c.ubigeo, (select l.ubigeo from public.localidades l where l.nombre = c.localidad and l.ubigeo is not null limit 1)),
           'varias', c.zonas_varias,
           'max', pl.zonas_max,
           'permite_varias', pl.zonas_varias
         )
    into v_res
    from public.conductores c
    cross join lateral public.taxi__zonas_plan(c.id) pl
   where c.id = v_id;
  return v_res;
end;
$$;
revoke execute on function public.taxi_mis_zonas() from public, anon;
grant execute on function public.taxi_mis_zonas() to authenticated;

-- Guardar mis zonas: la activa debe estar entre ellas; el plan pone el tope
-- y si puede salir en varias a la vez. p_localidad: el nombre que se
-- muestra (la localidad del admin de ese distrito o el nombre del distrito).
create or replace function public.taxi_fijar_mis_zonas(p_zonas text[], p_activa text, p_varias boolean, p_localidad text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi_mi_conductor_id();
  v_max int;
  v_permite boolean;
  v_zonas text[];
begin
  if v_id is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  select pl.zonas_max, pl.zonas_varias into v_max, v_permite from public.taxi__zonas_plan(v_id) pl;
  v_zonas := array(select distinct z from unnest(coalesce(p_zonas, '{}'::text[])) z where z is not null order by z);
  if exists (select 1 from unnest(v_zonas) z where z !~ '^\d{6}$') then
    raise exception 'Distrito no válido.' using errcode = '22023';
  end if;
  if cardinality(v_zonas) = 0 then
    raise exception 'Guarda al menos una zona.' using errcode = '22023';
  end if;
  if cardinality(v_zonas) > v_max then
    raise exception 'Tu membresía permite % zonas.', v_max using errcode = '22023';
  end if;
  if p_activa is null or not (p_activa = any (v_zonas)) then
    raise exception 'Elige cuál es tu zona activa.' using errcode = '22023';
  end if;
  if coalesce(p_varias, false) and not v_permite then
    raise exception 'Tu membresía no permite aparecer en varias zonas a la vez.' using errcode = '22023';
  end if;
  update public.conductores
     set zonas = v_zonas,
         ubigeo = p_activa,
         zonas_varias = coalesce(p_varias, false),
         localidad = coalesce(nullif(trim(p_localidad), ''), localidad)
   where id = v_id;
  return public.taxi_mis_zonas();
end;
$$;
revoke execute on function public.taxi_fijar_mis_zonas(text[], text, boolean, text) from public, anon;
grant execute on function public.taxi_fijar_mis_zonas(text[], text, boolean, text) to authenticated;

notify pgrst, 'reload schema';
