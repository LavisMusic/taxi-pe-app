-- =========================================================================
-- Fase 7 (dashboards): qué dashboard da cada membresía de CONDUCTOR.
--
-- paquetes.dashboard = {
--   activo:   el conductor tiene dashboard (incluye Resumen y viajes),
--   modulos:  módulos extra: ganancias | calificaciones | gemas | exportar,
--   historial:'30d' | '6m' | 'todo',
--   donpeje:  preguntas al día a Don Peje sobre su dashboard (0 = no)
-- }
-- Un trigger lo deja siempre limpio. (El dashboard del conductor se arma en
-- la fase 11.)
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261217100000.
-- =========================================================================

alter table public.paquetes add column if not exists dashboard jsonb not null
  default '{"activo": false, "modulos": [], "historial": "30d", "donpeje": 0}'::jsonb;

create or replace function public.taxi__dashboard_limpio(p jsonb)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'activo', coalesce((p->>'activo')::boolean, false),
    'modulos', coalesce((
      select jsonb_agg(distinct m)
        from jsonb_array_elements_text(case when jsonb_typeof(p->'modulos') = 'array' then p->'modulos' else '[]'::jsonb end) m
       where m in ('ganancias', 'calificaciones', 'gemas', 'exportar')), '[]'::jsonb),
    'historial', case when p->>'historial' in ('30d', '6m', 'todo') then p->>'historial' else '30d' end,
    'donpeje', least(200, greatest(0, coalesce((p->>'donpeje')::integer, 0)))
  );
$$;

create or replace function public.fn_paquetes_dashboard_limpio()
returns trigger
language plpgsql
as $$
begin
  new.dashboard := public.taxi__dashboard_limpio(coalesce(new.dashboard, '{}'::jsonb));
  return new;
end;
$$;
drop trigger if exists trg_paquetes_dashboard_limpio on public.paquetes;
create trigger trg_paquetes_dashboard_limpio
  before insert or update of dashboard on public.paquetes
  for each row execute function public.fn_paquetes_dashboard_limpio();

notify pgrst, 'reload schema';
