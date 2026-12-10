-- Departamento › Provincia › Distrito (fase 2 de Google Maps, parte 2).
--
-- Cada conductor y cada localidad guardan su distrito como código de ubigeo
-- del INEI (6 dígitos: "120305" = Junín › Chanchamayo › San Ramón). El
-- filtro del pasajero trabaja por prefijo ("12" = todo Junín) y solo
-- muestra los lugares donde hay cuentas (taxi_ubigeos_con_cuentas).
--
--   - Los formularios de registro eligen el distrito de la lista oficial
--     (taxi_crear_conductor lee `ubigeo` de p_conductor; taxi_registrar_
--     temporal recibe p_ubigeo).
--   - Las localidades del admin reciben su distrito desde sus coordenadas
--     (lo completa el panel del admin con la dirección de Google).
--   - Un conductor sin distrito propio usa el de su localidad (por nombre).

alter table public.conductores add column if not exists ubigeo text;
alter table public.localidades add column if not exists ubigeo text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'conductores_ubigeo_formato') then
    alter table public.conductores add constraint conductores_ubigeo_formato check (ubigeo is null or ubigeo ~ '^\d{6}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'localidades_ubigeo_formato') then
    alter table public.localidades add constraint localidades_ubigeo_formato check (ubigeo is null or ubigeo ~ '^\d{6}$');
  end if;
end $$;

create index if not exists conductores_ubigeo_idx on public.conductores (ubigeo);

-- Conductor sin distrito: toma el de su localidad (si ya lo tiene).
create or replace function public.taxi__conductor_ubigeo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.ubigeo is null and nullif(trim(coalesce(new.localidad, '')), '') is not null then
    select l.ubigeo into new.ubigeo
      from public.localidades l
     where l.nombre = new.localidad and l.ubigeo is not null
     limit 1;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_conductor_ubigeo on public.conductores;
create trigger trg_conductor_ubigeo
  before insert or update of localidad, ubigeo on public.conductores
  for each row execute function public.taxi__conductor_ubigeo();

-- Localidad que recibe su distrito: se lo pasa a sus conductores sin uno.
create or replace function public.taxi__localidad_ubigeo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.ubigeo is not null and new.ubigeo is distinct from old.ubigeo then
    update public.conductores set ubigeo = new.ubigeo
     where localidad = new.nombre and ubigeo is null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_localidad_ubigeo on public.localidades;
create trigger trg_localidad_ubigeo
  after update of ubigeo on public.localidades
  for each row execute function public.taxi__localidad_ubigeo();

-- Vista pública: misma definición (20261228100000) + `ubigeo` al final.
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
    coalesce(
      c.ubigeo,
      (select l.ubigeo from public.localidades l where l.nombre = c.localidad and l.ubigeo is not null limit 1)
    ) as ubigeo
  from public.conductores c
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

-- Lugares con cuentas (para el filtro): distritos de conductores no
-- rechazados y de las localidades del admin. Solo códigos, nada personal.
create or replace function public.taxi_ubigeos_con_cuentas()
returns table (ubigeo text)
language sql
stable
security definer
set search_path = public
as $$
  select distinct u.ubigeo
    from (
      select coalesce(c.ubigeo, l.ubigeo) as ubigeo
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

-- Admin o recolector crean un conductor: igual que antes + su distrito.
create or replace function public.taxi_crear_conductor(p_dni text, p_telefono text, p_nombre text, p_conductor jsonb, p_aprobado boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin    boolean := public.taxi_es_admin();
  v_aprobado boolean := public.taxi_es_admin() and coalesce(p_aprobado, false);
  v_u        public.usuarios;
  v_c        public.conductores;
  v_datos    public.conductores;
begin
  if not v_admin and coalesce(public.taxi_rol(), '') <> 'recolector' then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;
  if public.taxi_existe_cuenta(p_dni, p_telefono) then
    return jsonb_build_object('estado', 'duplicado');
  end if;

  insert into public.usuarios (dni, telefono, pin, nombre, rol, estado_cuenta)
  values (trim(p_dni), trim(p_telefono), null, p_nombre, 'conductor', 'activo')
  returning * into v_u;

  v_datos := jsonb_populate_record(null::public.conductores, coalesce(p_conductor, '{}'::jsonb));
  insert into public.conductores (
    nombre, placa, telefono, dni, localidad, ubigeo, categoria_id, subgrupo_id, nivel_servicio, asientos_totales,
    foto_url, foto_general_url, foto_interior_url, foto_conductor_dni_url, aprobado, estado
  ) values (
    p_nombre, v_datos.placa, trim(p_telefono), trim(p_dni), v_datos.localidad,
    case when v_datos.ubigeo ~ '^\d{6}$' then v_datos.ubigeo end,
    v_datos.categoria_id, v_datos.subgrupo_id,
    coalesce(v_datos.nivel_servicio, 'economico'), coalesce(nullif(v_datos.asientos_totales, 0), 4),
    v_datos.foto_url, v_datos.foto_general_url, v_datos.foto_interior_url, v_datos.foto_conductor_dni_url,
    v_aprobado, case when v_aprobado then 'desconectado' else null end
  )
  returning * into v_c;

  return jsonb_build_object('estado', 'ok', 'usuario', to_jsonb(v_u), 'conductor', to_jsonb(v_c));
end;
$$;
revoke execute on function public.taxi_crear_conductor(text, text, text, jsonb, boolean) from public, anon;
grant execute on function public.taxi_crear_conductor(text, text, text, jsonb, boolean) to authenticated;

-- Registro temporal: misma función (20261230100000) + p_ubigeo.
drop function if exists public.taxi_registrar_temporal(text, text, text, text, timestamptz, text, text);
create or replace function public.taxi_registrar_temporal(
  p_rol text,
  p_telefono text,
  p_nombre text default null,
  p_nombre_usuario text default null,
  p_expira_en timestamptz default null,
  p_pin text default null,
  p_localidad text default null,
  p_ubigeo text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_u public.usuarios;
  v_existe public.usuarios;
  v_tel text := public.taxi__tel9(p_telefono);
  v_cond_id uuid;
  v_creditos integer := 0;
  v_completo boolean := nullif(trim(p_nombre), '') is not null;
  v_vence timestamptz := now() + interval '7 days';
begin
  if p_rol not in ('pasajero', 'conductor', 'recolector') then
    return jsonb_build_object('estado', 'rol_invalido');
  end if;
  if p_pin is null or p_pin !~ '^\d{6}$' then
    return jsonb_build_object('estado', 'pin_invalido');
  end if;
  if v_tel !~ '^9\d{8}$' then
    return jsonb_build_object('estado', 'telefono_invalido');
  end if;

  -- ¿Ya hay una cuenta con este número? (cualquier rol; la del mismo rol primero)
  select * into v_existe
    from public.usuarios
   where public.taxi__tel9(telefono) = v_tel
   order by (rol = p_rol) desc, created_at
   limit 1;
  if found then
    select id into v_cond_id from public.conductores where public.taxi__tel9(telefono) = v_tel limit 1;
    if exists (select 1 from public.taxi_bloqueos b
                 join public.usuarios u on u.id = b.usuario_id
                where public.taxi__tel9(u.telefono) = v_tel)
       or coalesce(public.taxi__sancion_activa('pasajero', v_existe.id) ->> 'accion', '') = 'bloqueo'
       or coalesce(public.taxi__sancion_activa('conductor', v_cond_id) ->> 'accion', '') = 'bloqueo' then
      return jsonb_build_object('estado', 'bloqueado');
    end if;
    return jsonb_build_object('estado', 'duplicado', 'rol', v_existe.rol);
  end if;
  if p_nombre_usuario is not null and exists (select 1 from public.usuarios where nombre_usuario = p_nombre_usuario) then
    return jsonb_build_object('estado', 'duplicado');
  end if;
  -- Ficha de conductor de este número sin cuenta para entrar: no se
  -- engancha a una cuenta nueva (se recupera).
  if exists (select 1 from public.conductores where public.taxi__tel9(telefono) = v_tel) then
    return jsonb_build_object('estado', 'cuenta_previa');
  end if;

  if p_rol = 'pasajero' then
    if v_completo then
      insert into public.usuarios (nombre, nombre_usuario, telefono, pin, dni, rol, estado_verificacion, expira_en)
      values (trim(p_nombre), coalesce(p_nombre_usuario, v_tel), v_tel, null, null,
              'pasajero', 'permanente', null)
      returning * into v_u;
    else
      insert into public.usuarios (nombre_usuario, telefono, pin, dni, rol, estado_verificacion, expira_en)
      values (p_nombre_usuario, v_tel, null, null, 'pasajero', 'temporal', v_vence)
      returning * into v_u;
    end if;
  elsif p_rol = 'conductor' then
    insert into public.usuarios (nombre, telefono, pin, dni, rol, estado_cuenta, estado_verificacion, expira_en)
    values (p_nombre, v_tel, null, null, 'conductor', 'activo', 'temporal', v_vence)
    returning * into v_u;
    insert into public.conductores (nombre, placa, telefono, localidad, ubigeo, aprobado, estado, nivel_servicio)
    values (p_nombre, '', v_tel, nullif(trim(p_localidad), ''),
            case when p_ubigeo ~ '^\d{6}$' then p_ubigeo end,
            false, 'desconectado', 'economico');
  else
    if not public.taxi_ya_tuvo_bienvenida('recolector', v_tel, null) then
      v_creditos := 50;
      insert into public.taxi_bienvenidas (rol, telefono) values ('recolector', v_tel);
    end if;
    insert into public.usuarios (nombre, telefono, pin, dni, rol, estado_cuenta, estado_verificacion, expira_en, creditos_disponibles)
    values (p_nombre, v_tel, null, null, 'recolector', 'activo', 'temporal', v_vence, v_creditos)
    returning * into v_u;
  end if;

  perform public.taxi_guardar_pin(v_u.id, p_pin);
  select * into v_u from public.usuarios where id = v_u.id;

  return jsonb_build_object('estado', 'ok', 'usuario', to_jsonb(v_u), 'ticket', public.taxi_emitir_ticket(v_u.id, v_u.rol));
end;
$$;
grant execute on function public.taxi_registrar_temporal(text, text, text, text, timestamptz, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
