-- =========================================================================
-- Avisos que, con «Entendido», no vuelven a salir para esa cuenta (en
-- ningún dispositivo): p. ej. la meta de gemas del conductor y del
-- recolector. Cerrar el aviso sin «Entendido» no lo guarda.
-- MISMA tabla en Caja (0223_avisos_vistos.sql). Lib: src/lib/avisoVisto.js.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create table if not exists public.avisos_vistos (
  usuario_id uuid not null default auth.uid(),
  aviso      text not null check (char_length(aviso) between 1 and 60),
  visto_at   timestamptz not null default now(),
  primary key (usuario_id, aviso)
);
alter table public.avisos_vistos enable row level security;
revoke all on public.avisos_vistos from anon, authenticated;
grant select on public.avisos_vistos to authenticated;

drop policy if exists avisos_vistos_leer on public.avisos_vistos;
create policy avisos_vistos_leer on public.avisos_vistos for select to authenticated
  using (usuario_id = auth.uid());

create or replace function public.marcar_aviso_visto(p_aviso text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.avisos_vistos (usuario_id, aviso)
  select auth.uid(), left(p_aviso, 60)
  where auth.uid() is not null and char_length(coalesce(p_aviso, '')) > 0
  on conflict (usuario_id, aviso) do nothing;
$$;
revoke all on function public.marcar_aviso_visto(text) from public, anon;
grant execute on function public.marcar_aviso_visto(text) to authenticated;

notify pgrst, 'reload schema';
