-- =========================================================================
-- Anulaciones controladas en Taxi-PE (como Caja, 0136).
--
--  * taxi_anular_venta(venta, motivo, pin): siempre con MOTIVO; la venta
--    guarda quién, cuándo y por qué (anulado_at / anulado_por /
--    anulado_por_nombre / anulado_motivo). Nadie más puede tocar esos datos
--    ni des-anular: solo esta función (trigger de guardia).
--  * Recolector: anula sus ventas del turno abierto (como antes). Por
--    encima de S/ 25 con su propio PIN; 5 intentos fallidos = 15 minutos
--    sin poder. Sus ventas son su negocio: no pasan por el admin.
--  * Se quita la regla que dejaba al recolector EDITAR sus ventas directo
--    (podía marcarlas anuladas sin motivo o cambiarles el monto).
--  * Cierre de caja: anulaciones_n / anulaciones_monto del turno.
--  * Dashboards: 'anulaciones' { n, monto, n_ant, monto_ant } en el del
--    admin (sus ventas) y en el del recolector (las suyas).
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261225100000.
-- =========================================================================

alter table public.ventas add column if not exists anulado_at timestamptz;
alter table public.ventas add column if not exists anulado_por uuid;
alter table public.ventas add column if not exists anulado_por_nombre text;
alter table public.ventas add column if not exists anulado_motivo text;

alter table public.cierres_caja add column if not exists anulaciones_n integer not null default 0;
alter table public.cierres_caja add column if not exists anulaciones_monto numeric not null default 0;

create table if not exists public.taxi_pin_anular_intentos (
  usuario_id      uuid primary key,
  fallos          integer not null default 0,
  bloqueado_hasta timestamptz
);
alter table public.taxi_pin_anular_intentos enable row level security;
revoke all on public.taxi_pin_anular_intentos from anon, authenticated;

-- Hasta cuánto anula el recolector sin PIN.
create or replace function public.taxi__anular_sin_pin_hasta()
returns numeric
language sql
immutable
as $$ select 25::numeric $$;

-- El recolector ya no edita sus ventas directo (anula con la función).
drop policy if exists ventas_recolector_anular on public.ventas;

-- Guardia: la anulación y su registro solo los pone taxi_anular_venta.
create or replace function public.fn_ventas_guardia_anulacion()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(old.anulado, false) and not coalesce(new.anulado, false) then
    raise exception 'Una venta anulada no se puede volver a activar.' using errcode = '42501';
  end if;
  if (new.anulado is distinct from old.anulado
      or new.anulado_at is distinct from old.anulado_at
      or new.anulado_por is distinct from old.anulado_por
      or new.anulado_por_nombre is distinct from old.anulado_por_nombre
      or new.anulado_motivo is distinct from old.anulado_motivo)
     and coalesce(current_setting('taxi.anulando', true), '') <> '1' then
    raise exception 'Las ventas se anulan con su motivo desde el historial.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ventas_guardia_anulacion on public.ventas;
create trigger trg_ventas_guardia_anulacion
  before update on public.ventas
  for each row execute function public.fn_ventas_guardia_anulacion();

-- Cierre de caja: las anulaciones del turno (se calculan al guardarlo).
create or replace function public.fn_cierres_caja_anulaciones()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select count(*), coalesce(sum(v.monto), 0) into new.anulaciones_n, new.anulaciones_monto
    from public.ventas v
   where coalesce(v.anulado, false)
     and coalesce(v.anulado_at, v.created_at) > coalesce(new.desde, '-infinity'::timestamptz)
     and coalesce(v.anulado_at, v.created_at) <= coalesce(new.hasta, now())
     and case when new.es_admin then v.recolector_id is null else v.recolector_id = new.recolector_id end;
  return new;
end;
$$;
drop trigger if exists trg_cierres_caja_anulaciones on public.cierres_caja;
create trigger trg_cierres_caja_anulaciones
  before insert on public.cierres_caja
  for each row execute function public.fn_cierres_caja_anulaciones();

-- Anular: igual que 20261225100000 + motivo, PIN y registro.
drop function if exists public.taxi_anular_venta(text);
create or replace function public.taxi_anular_venta(p_venta_id text, p_motivo text, p_pin text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rol    text := public.taxi_rol();
  v_uid    uuid := auth.uid();
  v_venta  public.ventas;
  v_cred   integer;
  v_dias   integer;
  v_fiados integer := 0;
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
  v_nombre text;
  v_hash   text;
  v_int    public.taxi_pin_anular_intentos;
begin
  if v_rol is null or v_rol not in ('admin', 'recolector') then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;

  select * into v_venta from public.ventas where id::text = p_venta_id for update;
  if v_venta.id is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  if v_rol = 'recolector' and v_venta.recolector_id is distinct from v_uid then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;
  if coalesce(v_venta.anulado, false) then
    return jsonb_build_object('estado', 'ya_anulada');
  end if;
  -- Siempre con motivo (queda en la venta: quién, cuándo y por qué).
  if v_motivo is null or char_length(v_motivo) < 3 then
    return jsonb_build_object('estado', 'falta_motivo');
  end if;
  v_nombre := coalesce((select nombre from public.usuarios where id = v_uid),
                       case when v_rol = 'admin' then 'Admin' else 'Recolector' end);
  perform set_config('taxi.anulando', '1', true);
  -- Membresía que compró un recolector (solo el admin, solo la última):
  -- vuelve la de antes, sus gemas regresan y la petición queda anulada.
  if v_venta.tipo_item = 'membresia_recolector' then
    if v_rol <> 'admin' then
      return jsonb_build_object('estado', 'sin_permiso');
    end if;
    if exists (
      select 1 from public.ventas o
       where o.tipo_item = 'membresia_recolector' and o.recolector_comprador = v_venta.recolector_comprador
         and not coalesce(o.anulado, false) and o.id <> v_venta.id and o.created_at > v_venta.created_at
    ) then
      return jsonb_build_object('estado', 'no_es_ultima');
    end if;
    -- La de antes vuelve tal cual (si ya estaba vencida, con la gracia que
    -- le quede de ESA membresía).
    if v_venta.vence_anterior is not null or v_venta.inicio_anterior is not null then
      update public.usuarios
         set membresia_inicio = v_venta.inicio_anterior,
             membresia_vencimiento = v_venta.vence_anterior,
             membresia_cupo = coalesce(v_venta.cupo_anterior, membresia_cupo),
             membresia_paquete_id = case when v_venta.paquete_anterior ~* '^[0-9a-f-]{36}$'
                                         then v_venta.paquete_anterior::uuid else membresia_paquete_id end
       where id = v_venta.recolector_comprador;
    else
      -- Sin la membresía de antes guardada (ventas registradas después):
      -- termina ya, SIN días de gracia (una membresía anulada no se pagó).
      update public.usuarios
         set membresia_vencimiento = least(coalesce(membresia_vencimiento, now()), now())
                                     - public.taxi__gracia('recolector') - interval '1 second'
       where id = v_venta.recolector_comprador;
    end if;
    if coalesce(v_venta.gemas_usadas, 0) > 0 then
      insert into public.taxi_gemas_recolectores (recolector_id, recolectadas) values (v_venta.recolector_comprador, v_venta.gemas_usadas)
      on conflict (recolector_id) do update
        set recolectadas = public.taxi_gemas_recolectores.recolectadas + excluded.recolectadas, actualizado = now();
    end if;
    update public.peticiones_recarga_recolector set estado = 'anulado' where id = v_venta.peticion_recolector_id;
    update public.ventas set anulado = true, anulado_at = now(), anulado_por = v_uid,
         anulado_por_nombre = v_nombre, anulado_motivo = v_motivo where id = v_venta.id;
    return jsonb_build_object('estado', 'ok', 'era_fiado', false, 'fiado_encontrado', true);
  end if;
  if v_rol = 'recolector' and v_venta.created_at <= (
    select max(hasta) from public.cierres_caja where recolector_id = v_uid
  ) then
    return jsonb_build_object('estado', 'ya_cerrada');
  end if;

  -- Recolector: por encima del límite, con su propio PIN (por si otra
  -- persona usa su celular). 5 intentos fallidos: 15 minutos sin poder.
  if v_rol = 'recolector' and coalesce(v_venta.monto, 0) > public.taxi__anular_sin_pin_hasta() then
    if nullif(trim(coalesce(p_pin, '')), '') is null then
      return jsonb_build_object('estado', 'pide_pin', 'limite', public.taxi__anular_sin_pin_hasta());
    end if;
    select * into v_int from public.taxi_pin_anular_intentos where usuario_id = v_uid for update;
    if v_int.bloqueado_hasta is not null and v_int.bloqueado_hasta > now() then
      return jsonb_build_object('estado', 'pin_bloqueado', 'hasta', v_int.bloqueado_hasta);
    end if;
    select pin_hash into v_hash from public.usuarios_credenciales where usuario_id = v_uid;
    if v_hash is null or extensions.crypt(trim(p_pin), v_hash) <> v_hash then
      insert into public.taxi_pin_anular_intentos (usuario_id, fallos) values (v_uid, 1)
      on conflict (usuario_id) do update
        set fallos = case when public.taxi_pin_anular_intentos.bloqueado_hasta is not null
                               and public.taxi_pin_anular_intentos.bloqueado_hasta <= now()
                          then 1 else public.taxi_pin_anular_intentos.fallos + 1 end,
            bloqueado_hasta = case when (case when public.taxi_pin_anular_intentos.bloqueado_hasta is not null
                                               and public.taxi_pin_anular_intentos.bloqueado_hasta <= now()
                                          then 1 else public.taxi_pin_anular_intentos.fallos + 1 end) >= 5
                                   then now() + interval '15 minutes' else null end;
      return jsonb_build_object('estado', 'pin_incorrecto');
    end if;
    delete from public.taxi_pin_anular_intentos where usuario_id = v_uid;
  end if;

  v_cred := coalesce(v_venta.creditos_otorgados, nullif(substring(coalesce(v_venta.detalle, '') from '^(\d+)'), '')::integer, 0);
  v_dias := coalesce(v_venta.dias_otorgados, nullif(substring(coalesce(v_venta.detalle, '') from '·\s*(\d+)\s*días'), '')::integer, 30);

  if v_venta.conductor_id is not null then
    if v_venta.tipo_item = 'membresia' then
      update public.conductores
        set vencimiento_suscripcion = vencimiento_suscripcion - v_dias * interval '1 day'
        where id = v_venta.conductor_id and vencimiento_suscripcion is not null;
    else
      update public.conductores
        set creditos = greatest(coalesce(creditos, 0) - v_cred, 0)
        where id = v_venta.conductor_id;
    end if;
  elsif v_venta.cliente_id is not null and v_venta.tipo_item = 'creditos' then
    update public.usuarios
      set creditos_disponibles = greatest(coalesce(creditos_disponibles, 0) - v_cred, 0)
      where id = v_venta.cliente_id;
  end if;

  if v_venta.recolector_id is not null and v_venta.creditos_descontados > 0 then
    update public.usuarios
      set creditos_disponibles = coalesce(creditos_disponibles, 0) + v_venta.creditos_descontados
      where id = v_venta.recolector_id;
  end if;

  -- Gemas canjeadas: vuelven al conductor y salen de la caja del recolector.
  if coalesce(v_venta.gemas_usadas, 0) > 0 and v_venta.conductor_id is not null then
    insert into public.taxi_gemas_conductores (conductor_id, recolectadas) values (v_venta.conductor_id, v_venta.gemas_usadas)
    on conflict (conductor_id) do update
      set recolectadas = public.taxi_gemas_conductores.recolectadas + excluded.recolectadas, actualizado = now();
    if v_venta.gemas_recolector is not null then
      update public.taxi_gemas_recolectores
         set recolectadas = greatest(recolectadas - v_venta.gemas_usadas, 0), actualizado = now()
       where recolector_id = v_venta.gemas_recolector;
    end if;
  end if;

  update public.ventas set anulado = true, anulado_at = now(), anulado_por = v_uid,
         anulado_por_nombre = v_nombre, anulado_motivo = v_motivo where id = v_venta.id;

  if v_venta.metodo_pago = 'fiado' then
    update public.fiados_conductores set estado = 'anulado' where venta_id = v_venta.id;
    get diagnostics v_fiados = row_count;
  end if;

  return jsonb_build_object(
    'estado', 'ok',
    'era_fiado', v_venta.metodo_pago = 'fiado',
    'fiado_encontrado', v_venta.metodo_pago <> 'fiado' or v_fiados > 0
  );
end;
$$;
revoke execute on function public.taxi_anular_venta(text, text, text) from public, anon;
grant execute on function public.taxi_anular_venta(text, text, text) to authenticated;

create or replace function public.taxi_dashboard_recolector(p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w jsonb := public.taxi__dash_ventana('recolector', null, p_desde, p_hasta);
  v_id uuid := (w->>'id')::uuid;
  v_desde timestamptz := (w->>'desde')::timestamptz;
  v_hasta timestamptz := (w->>'hasta')::timestamptz;
  v_ant timestamptz := (w->>'ant')::timestamptz;
  v_mods jsonb := coalesce(w->'plan'->'modulos', '[]'::jsonb);
  v_out jsonb;
begin
  with ven as (
    select v.id, v.conductor_id, v.tipo_item, v.monto, coalesce(v.metodo_pago, 'EFECTIVO') as metodo, v.created_at,
           case when v.gemas_recolector = v_id then coalesce(v.gemas_usadas, 0) else 0 end as gemas, (v.created_at at time zone 'America/Lima') as lima
      from public.ventas v
     where v.recolector_id = v_id and not coalesce(v.anulado, false)
       and v.created_at >= v_ant and v.created_at < v_hasta
  ),
  act as (select * from ven where created_at >= v_desde),
  ant as (select * from ven where created_at < v_desde)
  select jsonb_build_object(
    'desde', v_desde, 'hasta', v_hasta, 'desde_min', w->'desde_min', 'plan', w->'plan',
    'total', coalesce((select sum(monto) from act), 0),
    'total_ant', coalesce((select sum(monto) from ant), 0),
    'ventas', (select count(*) from act),
    'ventas_ant', (select count(*) from ant),
    'conductores', (select count(distinct conductor_id) from act),
    'conductores_ant', (select count(distinct conductor_id) from ant),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'total', d.t) order by d.dia) from (
        select to_char(lima, 'YYYY-MM-DD') as dia, sum(monto) as t from act group by 1) d), '[]'::jsonb),
    'horas_pico', coalesce((select jsonb_agg(jsonb_build_object('dow', q.dow, 'hora', q.hora, 'valor',
               round(q.n::numeric / greatest(1, (
                 select count(*) from generate_series(date_trunc('day', v_desde at time zone 'America/Lima'),
                                                      date_trunc('day', v_hasta at time zone 'America/Lima'), interval '1 day') g
                  where extract(dow from g)::int = q.dow)), 2)))
        from (select extract(dow from lima)::int as dow, extract(hour from lima)::int as hora, count(*) as n
                from act group by 1, 2) q), '[]'::jsonb),
    'metodos', coalesce((select jsonb_agg(jsonb_build_object('metodo', m.metodo, 'total', m.t, 'ventas', m.n, 'total_ant', m.ta) order by m.t desc) from (
        select metodo, coalesce(sum(monto) filter (where created_at >= v_desde), 0) as t,
               count(*) filter (where created_at >= v_desde) as n,
               coalesce(sum(monto) filter (where created_at < v_desde), 0) as ta
          from ven group by metodo) m where m.t > 0 or m.ta > 0), '[]'::jsonb),
    'tipos', coalesce((select jsonb_agg(jsonb_build_object('tipo', x.tipo_item, 'total', x.t, 'ventas', x.n) order by x.t desc) from (
        select tipo_item, sum(monto) as t, count(*) as n from act group by 1) x), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(x order by x.total desc) from (
        select coalesce(c.nombre, 'Conductor') as nombre, count(*) as ventas, sum(a.monto) as total
          from act a left join public.conductores c on c.id = a.conductor_id
         group by c.id, c.nombre order by sum(a.monto) desc limit 5) x), '[]'::jsonb),
    'gemas', case when v_mods ? 'gemas' then jsonb_build_object(
        'recibidas', coalesce((select sum(gemas) from act), 0),
        'recibidas_ant', coalesce((select sum(gemas) from ant), 0),
        'ventas_con_gemas', (select count(*) from act where gemas > 0),
        'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'gemas', d.g) order by d.dia) from (
            select to_char(lima, 'YYYY-MM-DD') as dia, sum(gemas) as g from act where gemas > 0 group by 1) d), '[]'::jsonb)
      ) else null end
  ) into v_out;
  -- Ventas suyas anuladas en el periodo (y en el anterior).
  v_out := v_out || jsonb_build_object('anulaciones', (
    select jsonb_build_object(
             'n', count(*) filter (where a.f >= v_desde),
             'monto', coalesce(sum(a.monto) filter (where a.f >= v_desde), 0),
             'n_ant', count(*) filter (where a.f < v_desde),
             'monto_ant', coalesce(sum(a.monto) filter (where a.f < v_desde), 0))
      from (select v.monto, coalesce(v.anulado_at, v.created_at) as f
              from public.ventas v
             where v.recolector_id = v_id and coalesce(v.anulado, false)
               and coalesce(v.anulado_at, v.created_at) >= v_ant and coalesce(v.anulado_at, v.created_at) < v_hasta) a));
  return v_out;
end;
$$;
revoke execute on function public.taxi_dashboard_recolector(timestamptz, timestamptz) from public, anon;
grant execute on function public.taxi_dashboard_recolector(timestamptz, timestamptz) to authenticated;

create or replace function public.taxi_dashboard_admin(p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ant timestamptz := p_desde - (p_hasta - p_desde);
  v_hoy timestamptz := date_trunc('day', now() at time zone 'America/Lima') at time zone 'America/Lima';
begin
  if not public.taxi__puede_ver_metricas() then
    raise exception 'Solo el admin.' using errcode = '42501';
  end if;

  return public.taxi__dashboard_admin_base(p_desde, p_hasta) || jsonb_build_object(
    'pasajeros_activos', (select count(distinct pasajero_id) from public.taxi_viajes_hechos
                           where finalizado_at >= p_desde and finalizado_at < p_hasta),
    'pasajeros_activos_ant', (select count(distinct pasajero_id) from public.taxi_viajes_hechos
                               where finalizado_at >= v_ant and finalizado_at < p_desde),
    'pasajeros_hoy', (select count(distinct pasajero_id) from public.taxi_viajes_hechos
                       where finalizado_at >= v_hoy),
    'pasajeros_total', (select count(*) from public.usuarios where rol = 'pasajero'),
    'pasajeros_nuevos', (select count(*) from public.usuarios
                          where rol = 'pasajero' and created_at >= p_desde and created_at < p_hasta),
    -- Ventas del admin anuladas (las de los recolectores son de su negocio).
    'anulaciones', (
      select jsonb_build_object(
               'n', count(*) filter (where a.f >= p_desde),
               'monto', coalesce(sum(a.monto) filter (where a.f >= p_desde), 0),
               'n_ant', count(*) filter (where a.f < p_desde),
               'monto_ant', coalesce(sum(a.monto) filter (where a.f < p_desde), 0))
        from (select v.monto, coalesce(v.anulado_at, v.created_at) as f
                from public.ventas v
               where v.recolector_id is null and coalesce(v.anulado, false)
                 and coalesce(v.anulado_at, v.created_at) >= v_ant and coalesce(v.anulado_at, v.created_at) < p_hasta) a)
  );
end;
$$;
revoke execute on function public.taxi_dashboard_admin(timestamptz, timestamptz) from public, anon;
grant execute on function public.taxi_dashboard_admin(timestamptz, timestamptz) to authenticated, service_role;

notify pgrst, 'reload schema';
