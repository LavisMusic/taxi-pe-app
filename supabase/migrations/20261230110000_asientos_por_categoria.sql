-- =========================================================================
-- Tope de asientos por categoría de vehículo (2026-12-09).
--
-- categorias.asientos_max: cuántos pasajeros puede llevar como máximo un
-- vehículo de esa categoría (ej. Mototaxis = 2). El Admin lo fija en
-- Categorías; el formulario de verificación y el Centro de Peticiones no
-- dejan pasar de ahí, y la base lo valida al guardar la ficha del
-- conductor (solo cuando cambian los asientos o la categoría: las fichas
-- viejas no se rompen). null = sin tope (hasta 50, como antes).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.categorias add column if not exists asientos_max integer;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'categorias_asientos_max_rango') then
    alter table public.categorias
      add constraint categorias_asientos_max_rango check (asientos_max is null or asientos_max between 1 and 50);
  end if;
end $$;

create or replace function public.taxi__asientos_por_categoria()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max integer;
  v_cat text;
begin
  if new.categoria_id is null or new.asientos_totales is null then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.asientos_totales is not distinct from old.asientos_totales
     and new.categoria_id is not distinct from old.categoria_id then
    return new;
  end if;
  select asientos_max, nombre into v_max, v_cat from public.categorias where id = new.categoria_id;
  if v_max is not null and new.asientos_totales > v_max then
    raise exception 'Un vehículo de la categoría % lleva como máximo % pasajero%.', v_cat, v_max, case when v_max = 1 then '' else 's' end
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists conductores_asientos_por_categoria on public.conductores;
create trigger conductores_asientos_por_categoria
  before insert or update of asientos_totales, categoria_id on public.conductores
  for each row execute function public.taxi__asientos_por_categoria();

notify pgrst, 'reload schema';
