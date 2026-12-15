-- =========================================================================
-- 20270122100000 — Bonos de bienvenida (conductor y Punto P)
-- =========================================================================
-- El Admin arma «bonos» desde su pie de página (aparte de las membresías):
--   * rol (conductor | recolector), nombre, días, PLAN BASE (una membresía
--     de ese rol, con sus herramientas), meta de gemas para canjear el MES
--     SIGUIENTE GRATIS (opcional) y fechas de la campaña (desde / hasta).
--   * Al registrarse, la cuenta nueva recibe el bono vigente de su rol
--     (el más nuevo dentro de su campaña) UNA sola vez por teléfono y DNI
--     (taxi_bienvenidas, la misma regla de antes).
--   * Reemplaza los 30 días de bienvenida del conductor: esos 30 días
--     quedan como el primer bono («Bienvenida», sin plan base ni meta) para
--     que nada cambie hasta que el Admin lo edite.
--   * Mes gratis: si junta la meta de gemas antes de su primera compra, la
--     canjea una vez (se descuentan esas gemas; los tramos no se tocan).
--   * La tarjeta del bono sale primero en su lista de membresías hasta que
--     compra su primera membresía.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create table if not exists public.taxi_bonos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  rol         text not null check (rol in ('conductor', 'recolector')),
  paquete_id  text,
  dias        integer not null check (dias between 1 and 365),
  meta_gemas  integer check (meta_gemas is null or meta_gemas > 0),
  desde       date,
  hasta       date,
  activo      boolean not null default true,
  created_at  timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.taxi_bonos enable row level security;
revoke all on public.taxi_bonos from anon;
grant select, insert, update, delete on public.taxi_bonos to authenticated;
drop policy if exists taxi_bonos_admin on public.taxi_bonos;
create policy taxi_bonos_admin on public.taxi_bonos for all to authenticated
  using (public.taxi_es_admin()) with check (public.taxi_es_admin());

create table if not exists public.taxi_bonos_canjes (
  id            uuid primary key default gen_random_uuid(),
  bono_id       uuid references public.taxi_bonos(id) on delete set null,
  rol           text not null,
  cuenta_id     uuid not null,          -- conductores.id | usuarios.id (recolector)
  telefono      text,
  dni           text,
  bono_nombre   text,
  paquete_id    text,
  dias          integer,
  meta_gemas    integer,
  mes_gratis_at timestamptz,
  gemas_usadas  integer,
  created_at    timestamptz not null default now()
);
create unique index if not exists taxi_bonos_canjes_cuenta on public.taxi_bonos_canjes (rol, cuenta_id);
create index if not exists taxi_bonos_canjes_bono on public.taxi_bonos_canjes (bono_id);
alter table public.taxi_bonos_canjes enable row level security;
revoke all on public.taxi_bonos_canjes from anon;
grant select on public.taxi_bonos_canjes to authenticated;
drop policy if exists taxi_bonos_canjes_admin on public.taxi_bonos_canjes;
create policy taxi_bonos_canjes_admin on public.taxi_bonos_canjes for select to authenticated
  using (public.taxi_es_admin());

-- El bono vigente de un rol: activo, dentro de su campaña (hora de Lima),
-- el más nuevo.
create or replace function public.taxi__bono_vigente(p_rol text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select b.id from public.taxi_bonos b
   where b.rol = p_rol and b.activo
     and (b.desde is null or b.desde <= (now() at time zone 'America/Lima')::date)
     and (b.hasta is null or b.hasta >= (now() at time zone 'America/Lima')::date)
   order by b.created_at desc
   limit 1;
$$;
revoke execute on function public.taxi__bono_vigente(text) from public, anon, authenticated;

-- Los 30 días de siempre pasan a ser el primer bono del conductor.
insert into public.taxi_bonos (nombre, rol, paquete_id, dias, meta_gemas)
select 'Bienvenida', 'conductor', null, 30, null
 where not exists (select 1 from public.taxi_bonos where rol = 'conductor');

-- ---------- Conductor: el bono al crearse su ficha ---------------------------
create or replace function public.fn_membresia_gratis_conductor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.taxi_bonos;
begin
  if new.vencimiento_suscripcion is null
     and not public.taxi_ya_tuvo_bienvenida('conductor', new.telefono, new.dni) then
    select * into v_b from public.taxi_bonos where id = public.taxi__bono_vigente('conductor');
    if v_b.id is not null then
      new.vencimiento_suscripcion := now() + v_b.dias * interval '1 day';
      if v_b.paquete_id is not null then
        new.membresia_paquete_id := (select p.id from public.paquetes p where p.id::text = v_b.paquete_id);
      end if;
      insert into public.taxi_bienvenidas (rol, telefono, dni) values ('conductor', new.telefono, new.dni);
      insert into public.taxi_bonos_canjes (bono_id, rol, cuenta_id, telefono, dni, bono_nombre, paquete_id, dias, meta_gemas)
      values (v_b.id, 'conductor', new.id, new.telefono, new.dni, v_b.nombre, v_b.paquete_id, v_b.dias, v_b.meta_gemas)
      on conflict do nothing;
    end if;
  end if;
  return new;
end;
$$;

-- ---------- Punto P (recolector): el bono al crearse su cuenta --------------
create or replace function public.fn_usuarios_bono_recolector()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_b public.taxi_bonos;
begin
  if new.rol = 'recolector' and new.membresia_vencimiento is null
     and not public.taxi_ya_tuvo_bienvenida('recolector', new.telefono, new.dni) then
    select * into v_b from public.taxi_bonos where id = public.taxi__bono_vigente('recolector');
    if v_b.id is not null then
      new.membresia_inicio := now();
      new.membresia_vencimiento := now() + v_b.dias * interval '1 day';
      if v_b.paquete_id ~* '^[0-9a-f-]{36}$' then
        new.membresia_paquete_id := v_b.paquete_id::uuid;
        new.membresia_cupo := (select pr.cupo_conductores from public.paquetes_recolectores pr where pr.id::text = v_b.paquete_id);
      end if;
      insert into public.taxi_bienvenidas (rol, telefono, dni) values ('recolector', new.telefono, new.dni);
      insert into public.taxi_bonos_canjes (bono_id, rol, cuenta_id, telefono, dni, bono_nombre, paquete_id, dias, meta_gemas)
      values (v_b.id, 'recolector', new.id, new.telefono, new.dni, v_b.nombre, v_b.paquete_id, v_b.dias, v_b.meta_gemas)
      on conflict do nothing;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_zzz_usuarios_bono_recolector on public.usuarios;
create trigger trg_zzz_usuarios_bono_recolector
  before insert on public.usuarios
  for each row execute function public.fn_usuarios_bono_recolector();

-- ---------- El bono de la cuenta (su tarjeta en «Mi membresía») -------------
-- null si no recibió bono o si ya compró su primera membresía.
create or replace function public.taxi_mi_bono(p_rol text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_c public.taxi_bonos_canjes;
  v_vence timestamptz;
  v_tiene integer;
  v_plan text;
  v_compro boolean;
begin
  if p_rol = 'conductor' then
    v_id := public.taxi_mi_conductor_id();
  elsif p_rol = 'recolector' and public.taxi_rol() = 'recolector' then
    v_id := auth.uid();
  end if;
  if v_id is null then
    return null;
  end if;
  select * into v_c from public.taxi_bonos_canjes where rol = p_rol and cuenta_id = v_id;
  if v_c.id is null then
    return null;
  end if;
  if p_rol = 'conductor' then
    select exists (select 1 from public.ventas v
                    where v.conductor_id = v_id and v.tipo_item = 'membresia'
                      and not coalesce(v.anulado, false) and v.created_at >= v_c.created_at)
      into v_compro;
    select vencimiento_suscripcion into v_vence from public.conductores where id = v_id;
    v_tiene := coalesce((select recolectadas from public.taxi_gemas_conductores where conductor_id = v_id), 0);
    v_plan := (select nombre from public.paquetes where id::text = v_c.paquete_id);
  else
    select exists (select 1 from public.ventas v
                    where v.recolector_comprador = v_id and v.tipo_item = 'membresia_recolector'
                      and not coalesce(v.anulado, false) and v.created_at >= v_c.created_at)
      into v_compro;
    select membresia_vencimiento into v_vence from public.usuarios where id = v_id;
    v_tiene := coalesce((select recolectadas from public.taxi_gemas_recolectores where recolector_id = v_id), 0);
    v_plan := (select nombre from public.paquetes_recolectores where id::text = v_c.paquete_id);
  end if;
  if v_compro then
    return null;
  end if;
  return jsonb_build_object(
    'nombre', v_c.bono_nombre,
    'plan', v_plan,
    'dias', v_c.dias,
    'desde', v_c.created_at,
    'vence', v_vence,
    'meta', v_c.meta_gemas,
    'tiene', v_tiene,
    'mes_gratis_at', v_c.mes_gratis_at,
    'puede_canjear', v_c.meta_gemas is not null and v_c.mes_gratis_at is null and v_tiene >= v_c.meta_gemas
  );
end;
$$;
revoke execute on function public.taxi_mi_bono(text) from public, anon;
grant execute on function public.taxi_mi_bono(text) to authenticated;

-- ---------- Canjear el mes siguiente gratis ----------------------------------
create or replace function public.taxi_bono_mes_gratis(p_rol text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_info jsonb := public.taxi_mi_bono(p_rol);
  v_id uuid;
  v_c public.taxi_bonos_canjes;
  v_vence timestamptz;
begin
  if v_info is null then
    raise exception 'No tienes un bono de bienvenida para canjear.' using errcode = 'P0001';
  end if;
  if not coalesce((v_info ->> 'puede_canjear')::boolean, false) then
    raise exception 'Todavía no llegas a la meta de gemas del bono.' using errcode = 'P0001';
  end if;
  v_id := case when p_rol = 'conductor' then public.taxi_mi_conductor_id() else auth.uid() end;
  select * into v_c from public.taxi_bonos_canjes where rol = p_rol and cuenta_id = v_id for update;
  if v_c.mes_gratis_at is not null then
    raise exception 'Ya canjeaste tu mes gratis.' using errcode = 'P0001';
  end if;

  if p_rol = 'conductor' then
    update public.taxi_gemas_conductores
       set recolectadas = recolectadas - v_c.meta_gemas, actualizado = now()
     where conductor_id = v_id and recolectadas >= v_c.meta_gemas;
    if not found then
      raise exception 'Todavía no llegas a la meta de gemas del bono.' using errcode = 'P0001';
    end if;
    update public.conductores
       set vencimiento_suscripcion = greatest(coalesce(vencimiento_suscripcion, now()), now()) + interval '30 days'
     where id = v_id
     returning vencimiento_suscripcion into v_vence;
  else
    update public.taxi_gemas_recolectores
       set recolectadas = recolectadas - v_c.meta_gemas, actualizado = now()
     where recolector_id = v_id and recolectadas >= v_c.meta_gemas;
    if not found then
      raise exception 'Todavía no llegas a la meta de gemas del bono.' using errcode = 'P0001';
    end if;
    -- Un periodo nuevo: el cupo de conductores del plan base vuelve a empezar.
    update public.usuarios
       set membresia_inicio = now(),
           membresia_vencimiento = greatest(coalesce(membresia_vencimiento, now()), now()) + interval '30 days',
           membresia_cupo = coalesce((select pr.cupo_conductores from public.paquetes_recolectores pr
                                       where pr.id::text = v_c.paquete_id), membresia_cupo)
     where id = v_id
     returning membresia_vencimiento into v_vence;
  end if;

  update public.taxi_bonos_canjes
     set mes_gratis_at = now(), gemas_usadas = v_c.meta_gemas
   where id = v_c.id;
  return jsonb_build_object('status', 'ok', 'vence', v_vence, 'gemas', v_c.meta_gemas);
end;
$$;
revoke execute on function public.taxi_bono_mes_gratis(text) from public, anon;
grant execute on function public.taxi_bono_mes_gratis(text) to authenticated;
