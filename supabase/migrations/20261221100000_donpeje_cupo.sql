-- =========================================================================
-- Fase 12: candado de Don Peje (preguntas sobre el dashboard del conductor
-- y del recolector). La membresía dice cuántas al día
-- (paquetes.dashboard.donpeje / paquetes_recolectores.dashboard.donpeje);
-- aquí se cuenta lo usado por día (hora de Perú):
--
--   taxi_donpeje_cupo(rol): { activo, limite, usadas, restantes, dia }.
--   taxi_donpeje_consumir(rol): gasta una pregunta o avisa que no quedan.
--
-- La IA (otra fase) SIEMPRE: 1) llama taxi_donpeje_consumir(rol) con el JWT
-- del usuario; 2) responde solo con taxi_dashboard_conductor /
-- taxi_dashboard_recolector, que ya limitan a la cuenta propia, a los
-- módulos de su membresía y a su historial. Nunca lee tablas directo.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261220100000.
-- =========================================================================

create table if not exists public.taxi_donpeje_uso (
  rol        text not null check (rol in ('conductor', 'recolector')),
  cuenta_id  uuid not null,
  dia        date not null,
  usadas     integer not null default 0,
  actualizado timestamptz not null default now(),
  primary key (rol, cuenta_id, dia)
);
alter table public.taxi_donpeje_uso enable row level security;
revoke all on public.taxi_donpeje_uso from anon, authenticated;

create or replace function public.taxi_donpeje_cupo(p_rol text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi__mi_id(p_rol);
  v_plan jsonb;
  v_dia date := (now() at time zone 'America/Lima')::date;
  v_lim integer;
  v_us integer;
begin
  if v_id is null then
    raise exception 'Sin permiso.' using errcode = '42501';
  end if;
  v_plan := public.taxi_mi_dashboard(p_rol);
  v_lim := case when coalesce((v_plan->>'activo')::boolean, false) then coalesce((v_plan->>'donpeje')::integer, 0) else 0 end;
  select usadas into v_us from public.taxi_donpeje_uso where rol = p_rol and cuenta_id = v_id and dia = v_dia;
  v_us := coalesce(v_us, 0);
  return jsonb_build_object('activo', v_lim > 0, 'limite', v_lim, 'usadas', v_us,
                            'restantes', greatest(v_lim - v_us, 0), 'dia', v_dia);
end;
$$;
revoke execute on function public.taxi_donpeje_cupo(text) from public, anon;
grant execute on function public.taxi_donpeje_cupo(text) to authenticated;

create or replace function public.taxi_donpeje_consumir(p_rol text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := public.taxi__mi_id(p_rol);
  v_cupo jsonb := public.taxi_donpeje_cupo(p_rol);
  v_dia date := (now() at time zone 'America/Lima')::date;
  v_us integer;
begin
  if (v_cupo->>'limite')::integer <= 0 then
    raise exception 'Tu membresía no incluye preguntas a Don Peje.' using errcode = 'P0001', hint = 'MEJORAR';
  end if;
  insert into public.taxi_donpeje_uso (rol, cuenta_id, dia, usadas) values (p_rol, v_id, v_dia, 0)
  on conflict (rol, cuenta_id, dia) do nothing;
  update public.taxi_donpeje_uso set usadas = usadas + 1, actualizado = now()
   where rol = p_rol and cuenta_id = v_id and dia = v_dia and usadas < (v_cupo->>'limite')::integer
  returning usadas into v_us;
  if v_us is null then
    raise exception 'Ya usaste tus % preguntas de hoy a Don Peje.', (v_cupo->>'limite') using errcode = 'P0001', hint = 'MEJORAR';
  end if;
  return public.taxi_donpeje_cupo(p_rol);
end;
$$;
revoke execute on function public.taxi_donpeje_consumir(text) from public, anon;
grant execute on function public.taxi_donpeje_consumir(text) to authenticated;

notify pgrst, 'reload schema';
