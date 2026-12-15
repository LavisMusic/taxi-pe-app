-- =========================================================================
-- 20270120100000 — Punto P (recolector): sin los 50 créditos de bienvenida
-- =========================================================================
-- Desde 20261110100000 la recarga del Punto P es su membresía con un cupo
-- de conductores: los créditos no le sirven para nada. Al registrarse ya no
-- recibe los 50 de bienvenida, y a los que los tienen se les ponen en 0.
-- (Los nuevos bonos de bienvenida se configurarán aparte.)
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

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
    -- Sin créditos de bienvenida (ya no sirven: su recarga es la membresía
    -- con cupo de conductores, 20261110100000).
    insert into public.usuarios (nombre, telefono, pin, dni, rol, estado_cuenta, estado_verificacion, expira_en, creditos_disponibles)
    values (p_nombre, v_tel, null, null, 'recolector', 'activo', 'temporal', v_vence, 0)
    returning * into v_u;
  end if;

  perform public.taxi_guardar_pin(v_u.id, p_pin);
  select * into v_u from public.usuarios where id = v_u.id;

  return jsonb_build_object('estado', 'ok', 'usuario', to_jsonb(v_u), 'ticket', public.taxi_emitir_ticket(v_u.id, v_u.rol));
end;
$$;
grant execute on function public.taxi_registrar_temporal(text, text, text, text, timestamptz, text, text, text) to anon, authenticated;


update public.usuarios
   set creditos_disponibles = 0
 where rol = 'recolector' and coalesce(creditos_disponibles, 0) <> 0;
