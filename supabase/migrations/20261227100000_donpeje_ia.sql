-- =========================================================================
-- IA de Don Peje en Taxi PE (DeepSeek, por la Edge Function 'donpeje-ia'
-- de ESTE proyecto). La clave vive SOLO como secreto de Supabase
-- (DEEPSEEK_API_KEY); nunca llega al navegador.
--
-- Se mide en TOKENS al mes (igual que Caja, 0215): cada consulta descuenta
-- los tokens reales que cobró DeepSeek (entrada + salida).
--
--   taxi_plataforma_ajustes.donpeje_ia   (lo cambia el admin en Ajustes)
--     { activa, tokens: { admin, pasajero }, nivel: { pasajero } }
--     Los pasajeros no tienen membresía: todos tienen el mismo cupo.
--   paquetes / paquetes_recolectores .donpeje_tokens / .donpeje_nivel
--     tokens al mes y nivel de respuesta de cada membresía. Lo que ya había
--     ("Don Peje N preguntas al día" del dashboard) se convierte:
--     N × 30 días × 2.000 tokens (nivel breve).
--   taxi_donpeje_ia_uso / taxi_donpeje_ia_log   lo gastado (mes / detalle).
--
--   donpeje_ia_mi_uso()        mi cupo del mes (chat, Detalles, dashboard).
--   donpeje_ia_resumen()       el mes por rol y tokens por nivel (admin).
--   taxi_donpeje_ia_anotar()   suma una consulta (solo la Edge Function).
--
-- El cupo DIARIO de preguntas sobre el dashboard (20261221100000) queda sin
-- uso: ahora es esta misma bolsa de tokens al mes.
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261226100000.
-- =========================================================================

-- ---------- 1) Ajustes ------------------------------------------------------
alter table public.taxi_plataforma_ajustes
  add column if not exists donpeje_ia jsonb not null default jsonb_build_object(
    'activa', false,
    'tokens', jsonb_build_object('admin', 1000000, 'pasajero', 0),
    'nivel', jsonb_build_object('pasajero', 'breve')
  );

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

-- ---------- 2) Tokens y nivel en cada membresía -----------------------------
alter table public.paquetes add column if not exists donpeje_tokens bigint not null default 0;
alter table public.paquetes add column if not exists donpeje_nivel text not null default 'breve';
alter table public.paquetes_recolectores add column if not exists donpeje_tokens bigint not null default 0;
alter table public.paquetes_recolectores add column if not exists donpeje_nivel text not null default 'breve';

alter table public.paquetes drop constraint if exists paquetes_donpeje_chk;
alter table public.paquetes add constraint paquetes_donpeje_chk
  check (donpeje_tokens between 0 and 1000000000 and donpeje_nivel in ('breve', 'normal', 'detallado'));
alter table public.paquetes_recolectores drop constraint if exists paquetes_recolectores_donpeje_chk;
alter table public.paquetes_recolectores add constraint paquetes_recolectores_donpeje_chk
  check (donpeje_tokens between 0 and 1000000000 and donpeje_nivel in ('breve', 'normal', 'detallado'));

-- Lo de antes (preguntas al día del dashboard) → tokens al mes.
update public.paquetes
   set donpeje_tokens = coalesce((dashboard ->> 'donpeje')::bigint, 0) * 30 * 2000
 where donpeje_tokens = 0 and coalesce((dashboard ->> 'activo')::boolean, false)
   and coalesce((dashboard ->> 'donpeje')::int, 0) > 0;
update public.paquetes_recolectores
   set donpeje_tokens = coalesce((dashboard ->> 'donpeje')::bigint, 0) * 30 * 2000
 where donpeje_tokens = 0 and coalesce((dashboard ->> 'activo')::boolean, false)
   and coalesce((dashboard ->> 'donpeje')::int, 0) > 0;

-- ---------- 3) Lo gastado ---------------------------------------------------
create table if not exists public.taxi_donpeje_ia_uso (
  usuario_id     uuid not null references auth.users(id) on delete cascade,
  mes            date not null,
  rol            text not null,
  consultas      integer not null default 0,
  por_voz        integer not null default 0,
  fotos          integer not null default 0,
  tokens_entrada bigint not null default 0,
  tokens_salida  bigint not null default 0,
  tokens_cache   bigint not null default 0,
  actualizado    timestamptz not null default now(),
  primary key (usuario_id, mes)
);
alter table public.taxi_donpeje_ia_uso enable row level security;
revoke all on public.taxi_donpeje_ia_uso from anon, authenticated;

create table if not exists public.taxi_donpeje_ia_log (
  id             bigint generated always as identity primary key,
  usuario_id     uuid not null references auth.users(id) on delete cascade,
  rol            text not null,
  nivel          text not null default 'breve',
  tokens_entrada integer not null default 0,
  tokens_salida  integer not null default 0,
  tokens_cache   integer not null default 0,
  herramientas   integer not null default 0,
  voz            boolean not null default false,
  foto           boolean not null default false,
  creado         timestamptz not null default now()
);
create index if not exists taxi_donpeje_ia_log_creado on public.taxi_donpeje_ia_log (creado);
alter table public.taxi_donpeje_ia_log enable row level security;
revoke all on public.taxi_donpeje_ia_log from anon, authenticated;

create or replace function public.taxi_donpeje_ia_mes()
returns date
language sql
stable
as $$
  select date_trunc('month', now() at time zone 'America/Lima')::date;
$$;

-- Tokens por consulta de un nivel: el promedio real de los últimos 30 días
-- cuando ya hay 20 consultas de ese nivel; si no, el estimado.
create or replace function public.taxi_donpeje_ia_tokens_nivel(p_nivel text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when count(*) >= 20 then round(avg(tokens_entrada + tokens_salida))::int
              else case p_nivel when 'detallado' then 7000 when 'normal' then 3500 else 2000 end end
    from public.taxi_donpeje_ia_log
   where nivel = coalesce(p_nivel, 'breve') and creado > now() - interval '30 days';
$$;
revoke execute on function public.taxi_donpeje_ia_tokens_nivel(text) from public, anon;
grant execute on function public.taxi_donpeje_ia_tokens_nivel(text) to authenticated, service_role;

-- ---------- 4) Mi cupo del mes ----------------------------------------------
-- Con la sesión del propio usuario (la Edge Function lo llama con su JWT).
-- Mismo formato que en Caja: el chat y sus Detalles lo leen igual.
create or replace function public.donpeje_ia_mi_uso()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rol text := public.taxi_rol();
  v_ia jsonb;
  v_activa boolean;
  v_lim bigint := 0;
  v_nivel text := 'breve';
  v_plan text;
  v_mejorar text;
  v_id uuid;
  v_paq text;
  v_vence timestamptz;
  v_tok bigint := 0;
  v_cons integer := 0;
  v_tpc integer;
  v_rest bigint;
  u public.taxi_donpeje_ia_uso;
begin
  if v_uid is null then
    raise exception 'Sin sesión.' using errcode = '42501';
  end if;
  select donpeje_ia into v_ia from public.taxi_plataforma_ajustes where id = 1;
  v_activa := coalesce((v_ia ->> 'activa')::boolean, false);

  if v_rol = 'admin' then
    v_lim := coalesce((v_ia -> 'tokens' ->> 'admin')::bigint, 0);
    v_nivel := 'detallado';
  elsif v_rol = 'pasajero' then
    v_lim := coalesce((v_ia -> 'tokens' ->> 'pasajero')::bigint, 0);
    v_nivel := coalesce(v_ia -> 'nivel' ->> 'pasajero', 'breve');
  elsif v_rol in ('conductor', 'recolector') then
    v_mejorar := 'membresia';
    v_id := public.taxi__mi_id(v_rol);
    if v_id is not null then
      v_paq := public.taxi__paquete_actual(v_rol, v_id);
      if v_rol = 'recolector' then
        select membresia_vencimiento into v_vence from public.usuarios where id = v_id;
        select r.nombre, r.donpeje_tokens, r.donpeje_nivel into v_plan, v_lim, v_nivel
          from public.paquetes_recolectores r where r.id::text = v_paq;
      else
        select vencimiento_suscripcion into v_vence from public.conductores where id = v_id;
        select p.nombre, p.donpeje_tokens, p.donpeje_nivel into v_plan, v_lim, v_nivel
          from public.paquetes p where p.id::text = v_paq;
      end if;
      -- Membresía vencida (pasados sus días de gracia): sin tokens.
      if v_vence is null or now() >= v_vence + public.taxi__gracia(v_rol) then
        v_lim := 0;
      end if;
    end if;
  end if;

  v_lim := coalesce(v_lim, 0);
  v_nivel := case when v_nivel in ('breve', 'normal', 'detallado') then v_nivel else 'breve' end;
  if not v_activa then
    v_lim := 0;
  end if;

  select * into u from public.taxi_donpeje_ia_uso where usuario_id = v_uid and mes = public.taxi_donpeje_ia_mes();
  v_tok := coalesce(u.tokens_entrada + u.tokens_salida, 0);
  v_cons := coalesce(u.consultas, 0);
  v_tpc := greatest(public.taxi_donpeje_ia_tokens_nivel(v_nivel), 1);
  v_rest := greatest(v_lim - v_tok, 0);

  return jsonb_build_object(
    'uid', v_uid,
    'activa', v_activa and v_lim > 0,
    'ia_global', v_activa,
    'unidad', 'tokens',
    'rol', v_rol,
    'bolsa', 'persona',
    'plan', v_plan,
    'nivel', v_nivel,
    'mejorar', v_mejorar,
    'mes', public.taxi_donpeje_ia_mes(),
    'limite', v_lim,
    'tokens', v_tok,
    'restantes', v_rest,
    'consultas', v_cons,
    'mias', v_cons,
    'por_voz', coalesce(u.por_voz, 0),
    'fotos', coalesce(u.fotos, 0),
    'tokens_por_consulta', v_tpc,
    'tokens_limite', v_lim,
    'consultas_aprox', floor(v_rest::numeric / v_tpc)::int,
    'consultas_limite_aprox', floor(v_lim::numeric / v_tpc)::int
  );
end;
$$;
revoke execute on function public.donpeje_ia_mi_uso() from public, anon;
grant execute on function public.donpeje_ia_mi_uso() to authenticated;

-- ---------- 5) Anotar una consulta (solo la Edge Function) -------------------
create or replace function public.taxi_donpeje_ia_anotar(
  p_usuario uuid, p_rol text, p_nivel text, p_voz boolean, p_foto boolean,
  p_entrada integer, p_salida integer, p_cache integer, p_herramientas integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v integer;
begin
  insert into public.taxi_donpeje_ia_log (usuario_id, rol, nivel, tokens_entrada, tokens_salida, tokens_cache, herramientas, voz, foto)
  values (p_usuario, p_rol, coalesce(p_nivel, 'breve'), greatest(coalesce(p_entrada, 0), 0), greatest(coalesce(p_salida, 0), 0),
          greatest(coalesce(p_cache, 0), 0), greatest(coalesce(p_herramientas, 0), 0), coalesce(p_voz, false), coalesce(p_foto, false));
  insert into public.taxi_donpeje_ia_uso as u (usuario_id, mes, rol, consultas, por_voz, fotos, tokens_entrada, tokens_salida, tokens_cache)
  values (p_usuario, public.taxi_donpeje_ia_mes(), p_rol, 1,
          case when p_voz then 1 else 0 end, case when p_foto then 1 else 0 end,
          greatest(coalesce(p_entrada, 0), 0), greatest(coalesce(p_salida, 0), 0), greatest(coalesce(p_cache, 0), 0))
  on conflict (usuario_id, mes) do update set
    rol = excluded.rol,
    consultas = u.consultas + 1,
    por_voz = u.por_voz + excluded.por_voz,
    fotos = u.fotos + excluded.fotos,
    tokens_entrada = u.tokens_entrada + excluded.tokens_entrada,
    tokens_salida = u.tokens_salida + excluded.tokens_salida,
    tokens_cache = u.tokens_cache + excluded.tokens_cache,
    actualizado = now()
  returning consultas into v;
  return v;
end;
$$;
revoke execute on function public.taxi_donpeje_ia_anotar(uuid, text, text, boolean, boolean, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.taxi_donpeje_ia_anotar(uuid, text, text, boolean, boolean, integer, integer, integer, integer) to service_role;

-- ---------- 6) Resumen del mes (admin) --------------------------------------
-- Por rol, tokens por nivel y las cuentas que más gastan (con su nombre).
create or replace function public.donpeje_ia_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mes date := public.taxi_donpeje_ia_mes();
begin
  if not public.taxi_es_admin() then
    raise exception 'Solo el administrador.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'mes', v_mes,
    'niveles', jsonb_build_object(
      'breve', public.taxi_donpeje_ia_tokens_nivel('breve'),
      'normal', public.taxi_donpeje_ia_tokens_nivel('normal'),
      'detallado', public.taxi_donpeje_ia_tokens_nivel('detallado')),
    'roles', coalesce((
      select jsonb_object_agg(rol, jsonb_build_object(
               'personas', personas, 'consultas', consultas,
               'tokens_entrada', te, 'tokens_salida', ts, 'tokens_cache', tc))
        from (select rol, count(*) as personas, sum(consultas) as consultas,
                     sum(tokens_entrada) as te, sum(tokens_salida) as ts, sum(tokens_cache) as tc
                from public.taxi_donpeje_ia_uso
               where mes = v_mes
               group by rol) x
    ), '{}'::jsonb),
    'cuentas', coalesce((
      select jsonb_agg(c order by (c ->> 'tokens')::bigint desc)
        from (
          select jsonb_build_object(
                   'id', d.usuario_id,
                   'rol', d.rol,
                   'nombre', coalesce(us.nombre, case when d.rol = 'admin' then 'Administrador' else '—' end),
                   'consultas', d.consultas,
                   'tokens', d.tokens_entrada + d.tokens_salida,
                   'tokens_entrada', d.tokens_entrada,
                   'tokens_salida', d.tokens_salida,
                   'tokens_cache', d.tokens_cache) as c
            from public.taxi_donpeje_ia_uso d
            left join public.usuarios us on us.id = d.usuario_id
           where d.mes = v_mes
           order by d.tokens_entrada + d.tokens_salida desc
           limit 50
        ) t
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.donpeje_ia_resumen() from public, anon;
grant execute on function public.donpeje_ia_resumen() to authenticated;

notify pgrst, 'reload schema';
