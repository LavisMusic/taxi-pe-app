-- =========================================================================
-- Días de gracia y aviso de vencimiento: conductores y recolectores.
--
--   * Ajustes de la plataforma (admin de Taxi PE → Ajustes):
--       dias_gracia_conductor, dias_gracia_recolector (0 = sin gracia) y
--       dias_aviso_vence (cuántos días antes se avisa que vence).
--   * En gracia (vencida, pero dentro de los días de gracia) sigue
--     trabajando: el conductor aparece en el radar y recibe repartos; el
--     recolector sigue vendiendo. Ya puede renovar.
--   * Al renovar en gracia, el conductor cuenta desde su vencimiento (los
--     días de gracia que usó se descuentan del periodo nuevo).
--
-- Proyecto: Taxi-PE. Idempotente. Va después de 20261214100000.
-- =========================================================================

alter table public.taxi_plataforma_ajustes
  add column if not exists dias_gracia_conductor int not null default 0;
alter table public.taxi_plataforma_ajustes
  add column if not exists dias_gracia_recolector int not null default 0;
alter table public.taxi_plataforma_ajustes
  add column if not exists dias_aviso_vence int not null default 3;
alter table public.taxi_plataforma_ajustes drop constraint if exists taxi_plataforma_ajustes_gracia_check;
alter table public.taxi_plataforma_ajustes add constraint taxi_plataforma_ajustes_gracia_check
  check (dias_gracia_conductor between 0 and 30 and dias_gracia_recolector between 0 and 30 and dias_aviso_vence between 0 and 15);

create or replace function public.taxi_guardar_ajustes_plataforma(p jsonb)
returns public.taxi_plataforma_ajustes
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.taxi_plataforma_ajustes;
begin
  if not public.taxi__admin_o_puente() then
    raise exception 'Solo el administrador puede cambiar los ajustes de la plataforma.' using errcode = '42501';
  end if;
  update public.taxi_plataforma_ajustes set
    mantenimiento = coalesce((p ->> 'mantenimiento')::boolean, mantenimiento),
    mantenimiento_mensaje = case when p ? 'mantenimiento_mensaje'
      then nullif(left(trim(p ->> 'mantenimiento_mensaje'), 300), '') else mantenimiento_mensaje end,
    umbral_reportes = coalesce((p ->> 'umbral_reportes')::int, umbral_reportes),
    dias_gracia_conductor = coalesce((p ->> 'dias_gracia_conductor')::int, dias_gracia_conductor),
    dias_gracia_recolector = coalesce((p ->> 'dias_gracia_recolector')::int, dias_gracia_recolector),
    dias_aviso_vence = coalesce((p ->> 'dias_aviso_vence')::int, dias_aviso_vence),
    updated_at = now()
  where id = 1
  returning * into v;
  return v;
end;
$$;
revoke execute on function public.taxi_guardar_ajustes_plataforma(jsonb) from public, anon;
grant execute on function public.taxi_guardar_ajustes_plataforma(jsonb) to authenticated, service_role;

-- Días de gracia de un rol, como intervalo.
create or replace function public.taxi__gracia(p_rol text)
returns interval
language sql
stable
security definer
set search_path = public
as $$
  select make_interval(days => coalesce((
    select case when p_rol = 'recolector' then dias_gracia_recolector else dias_gracia_conductor end
      from public.taxi_plataforma_ajustes where id = 1), 0));
$$;
revoke execute on function public.taxi__gracia(text) from public, anon, authenticated;

-- ¿Puede trabajar? Vigente o dentro de sus días de gracia.
create or replace function public.taxi__vigente_con_gracia(p_vence timestamptz, p_rol text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_vence is not null and p_vence + public.taxi__gracia(p_rol) > now();
$$;
revoke execute on function public.taxi__vigente_con_gracia(timestamptz, text) from public, anon, authenticated;

-- ---------- Conductor: radar, repartos y desconexión con gracia ---------------
create or replace function public.taxi_aplicar_saldos()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conductores c
    set creditos = greatest(c.creditos - d.dias, 0),
        ultimo_descuento_creditos = c.ultimo_descuento_creditos + d.dias * interval '1 day'
  from (
    select id, floor(extract(epoch from now() - ultimo_descuento_creditos) / 86400)::integer as dias
    from public.conductores
    where coalesce(creditos, 0) > 0 and ultimo_descuento_creditos is not null
      and ultimo_descuento_creditos <= now() - interval '1 day'
  ) d
  where c.id = d.id and d.dias > 0;

  update public.conductores
    set ultimo_descuento_creditos = now()
    where coalesce(creditos, 0) > 0 and ultimo_descuento_creditos is null
      and (vencimiento_suscripcion is null or vencimiento_suscripcion <= now());

  update public.conductores
    set estado = 'desconectado'
    where estado in ('activo', 'ocupado')
      and coalesce(creditos, 0) <= 0
      and not public.taxi__vigente_con_gracia(vencimiento_suscripcion, 'conductor');

  update public.conductores
    set modo_delivery = false
    where modo_delivery
      and not public.taxi__vigente_con_gracia(vencimiento_suscripcion, 'conductor')
      and public.taxi_conductor_repartos_activos(id) = 0;
end;
$$;
revoke execute on function public.taxi_aplicar_saldos() from public, anon, authenticated;

create or replace function public.rpc_conductores_para_reparto()
returns table (
  id               uuid,
  nombre           text,
  placa            text,
  foto_url         text,
  estado           text,
  ultima_lat       numeric,
  ultima_lng       numeric,
  en_carrera       boolean,
  repartos_activos integer
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.nombre, c.placa, c.foto_url, c.estado, c.ultima_lat, c.ultima_lng,
         public.taxi_conductor_en_carrera(c.id),
         public.taxi_conductor_repartos_activos(c.id)
  from public.conductores c
  join public.usuarios u
    on u.telefono = c.telefono
   and u.rol = 'conductor'
   and coalesce(u.estado_verificacion, 'permanente') = 'permanente'
  where coalesce(c.aprobado, false)
    and coalesce(c.modo_delivery, false)
    and public.taxi__vigente_con_gracia(c.vencimiento_suscripcion, 'conductor')
    and c.ultima_lat is not null
    and c.ultima_lng is not null
    and c.ultima_actualizacion > now() - interval '2 minutes';
$$;
grant execute on function public.rpc_conductores_para_reparto() to anon, authenticated;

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
    case when c.ultima_actualizacion > now() - interval '20 minutes' then c.ultima_lng end as ultima_lng
  from public.conductores c
  where c.estado in ('activo', 'ocupado')
    and (coalesce(c.creditos, 0) > 0 or public.taxi__vigente_con_gracia(c.vencimiento_suscripcion, 'conductor'));

-- ---------- Recolector: su membresía con gracia ------------------------------
create or replace function public.taxi_mi_membresia_recolector()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_u public.usuarios;
  v_gracia interval := public.taxi__gracia('recolector');
begin
  if public.taxi_rol() is distinct from 'recolector' then
    raise exception 'Solo recolectores.' using errcode = '42501';
  end if;
  select * into v_u from public.usuarios where id = auth.uid();
  return jsonb_build_object(
    'activa', public.taxi__vigente_con_gracia(v_u.membresia_vencimiento, 'recolector'),
    'en_gracia', v_u.membresia_vencimiento is not null and v_u.membresia_vencimiento <= now()
                 and v_u.membresia_vencimiento + v_gracia > now(),
    'gracia_hasta', case when v_u.membresia_vencimiento is not null then v_u.membresia_vencimiento + v_gracia end,
    'vence', v_u.membresia_vencimiento,
    'inicio', v_u.membresia_inicio,
    'cupo', coalesce(v_u.membresia_cupo, 0),
    'usado', public.taxi__cupo_usado_recolector(v_u.id),
    'paquete', (select nombre from public.paquetes_recolectores where id::text = v_u.membresia_paquete_id::text)
  );
end;
$$;
revoke execute on function public.taxi_mi_membresia_recolector() from public, anon;
grant execute on function public.taxi_mi_membresia_recolector() to authenticated;

create or replace function public.taxi_cupo_recolector(p_recolector_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_u public.usuarios;
begin
  if not public.taxi_es_admin() then
    raise exception 'Solo el admin.' using errcode = '42501';
  end if;
  select * into v_u from public.usuarios where id = p_recolector_id;
  return jsonb_build_object(
    'activa', public.taxi__vigente_con_gracia(v_u.membresia_vencimiento, 'recolector'),
    'vence', v_u.membresia_vencimiento,
    'cupo', coalesce(v_u.membresia_cupo, 0),
    'usado', public.taxi__cupo_usado_recolector(v_u.id)
  );
end;
$$;
revoke execute on function public.taxi_cupo_recolector(uuid) from public, anon;
grant execute on function public.taxi_cupo_recolector(uuid) to authenticated;

-- ---------- Venta de membresía al conductor (igual que 20261110100000) -------
-- Cambios: el recolector vende también en gracia, y el conductor que renueva
-- en gracia cuenta desde su vencimiento.
create or replace function public.taxi_registrar_recarga(
  p_conductor_id uuid,
  p_paquete_id text,
  p_metodo_pago text,
  p_voucher_url text default null,
  p_detalle text default null,
  p_usar_gemas boolean default false,
  p_peticion_id bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rol      text := public.taxi_rol();
  v_uid      uuid := auth.uid();
  v_paq      public.paquetes;
  v_cond     public.conductores;
  v_rec      public.usuarios;
  v_venta    public.ventas;
  v_dias     integer;
  v_detalle  text;
  v_pet      public.peticiones_recarga_conductor;
  v_c        record;
  v_espacio  integer;
  v_gemas_n  integer := 0;
  v_gemas_m  numeric := 0;
  v_gemas_rec uuid := null;
  v_monto    numeric;
  v_usado    integer;
  v_desde    timestamptz;
begin
  if v_rol is null or v_rol not in ('admin', 'recolector') then
    return jsonb_build_object('estado', 'sin_permiso');
  end if;

  select * into v_paq from public.paquetes where id::text = p_paquete_id and tipo_item = 'membresia';
  if v_paq.id is null then
    return jsonb_build_object('estado', 'paquete_invalido');
  end if;
  v_dias := coalesce(v_paq.dias_membresia, 30);

  select * into v_cond from public.conductores where id = p_conductor_id for update;
  if v_cond.id is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  if v_cond.aprobado is false then
    return jsonb_build_object('estado', 'no_aprobado');
  end if;
  if v_cond.vencimiento_suscripcion is not null and v_cond.vencimiento_suscripcion > now() then
    return jsonb_build_object('estado', 'membresia_activa', 'vence', v_cond.vencimiento_suscripcion);
  end if;

  if v_rol = 'recolector' then
    select * into v_rec from public.usuarios where id = v_uid for update;
    if v_rec.id is null then
      return jsonb_build_object('estado', 'sin_permiso');
    end if;
    if not public.taxi__vigente_con_gracia(v_rec.membresia_vencimiento, 'recolector') then
      return jsonb_build_object('estado', 'recolector_sin_membresia');
    end if;
    if not exists (
      select 1 from public.ventas v
       where v.recolector_id = v_uid and v.conductor_id = v_cond.id and v.tipo_item = 'membresia'
         and not coalesce(v.anulado, false) and v.created_at >= v_rec.membresia_inicio
    ) then
      v_usado := public.taxi__cupo_usado_recolector(v_uid);
      if v_usado >= coalesce(v_rec.membresia_cupo, 0) then
        return jsonb_build_object('estado', 'recolector_sin_cupo', 'cupo', coalesce(v_rec.membresia_cupo, 0), 'usado', v_usado);
      end if;
    end if;
  end if;

  if p_peticion_id is not null then
    select * into v_pet from public.peticiones_recarga_conductor
     where id = p_peticion_id and conductor_id = v_cond.id and estado = 'pendiente';
    v_gemas_n := coalesce(v_pet.gemas_usadas, 0);
    v_gemas_m := coalesce(v_pet.gemas_monto, 0);
  elsif coalesce(p_usar_gemas, false) then
    perform pg_advisory_xact_lock(hashtext('gema-conductor:' || v_cond.id::text));
    if v_rol = 'recolector' then
      v_espacio := public.taxi__tope_gemas_recolector(v_uid)
                   - coalesce((select recolectadas from public.taxi_gemas_recolectores where recolector_id = v_uid), 0);
    end if;
    select * into v_c from public.taxi__canje_conductor(v_cond.id, v_paq.precio, v_espacio);
    if coalesce(v_c.n, 0) > 0 then
      v_gemas_n := v_c.n;
      v_gemas_m := v_c.monto;
      update public.taxi_gemas_conductores
         set recolectadas = recolectadas - v_gemas_n, actualizado = now()
       where conductor_id = v_cond.id;
      if v_rol = 'recolector' then
        v_gemas_rec := v_uid;
        insert into public.taxi_gemas_recolectores (recolector_id, recolectadas) values (v_uid, v_gemas_n)
        on conflict (recolector_id) do update
          set recolectadas = public.taxi_gemas_recolectores.recolectadas + excluded.recolectadas, actualizado = now();
      end if;
    end if;
  end if;
  v_monto := greatest(coalesce(v_paq.precio, 0) - v_gemas_m, 0);

  v_detalle := coalesce(nullif(trim(p_detalle), ''), 'Membresía · ' || v_dias || ' días');
  if v_gemas_n > 0 then
    v_detalle := v_detalle || ' · ' || v_gemas_n || ' gemas (−S/ ' || to_char(v_gemas_m, 'FM999990.00') || ')';
  end if;

  insert into public.ventas (
    conductor_id, cliente_id, recolector_id, tipo_item, detalle, monto, metodo_pago, voucher_url,
    creditos_otorgados, dias_otorgados, creditos_descontados, gemas_usadas, gemas_monto, gemas_recolector
  )
  values (
    v_cond.id, null, case when v_rol = 'recolector' then v_uid else null end, 'membresia', v_detalle, v_monto, p_metodo_pago, p_voucher_url,
    null, v_dias, 0, v_gemas_n, v_gemas_m, v_gemas_rec
  )
  returning * into v_venta;

  -- En gracia: el periodo nuevo cuenta desde el vencimiento.
  v_desde := case when public.taxi__vigente_con_gracia(v_cond.vencimiento_suscripcion, 'conductor')
                  then v_cond.vencimiento_suscripcion else now() end;
  update public.conductores
    set vencimiento_suscripcion = v_desde + v_dias * interval '1 day',
        membresia_paquete_id = v_paq.id
    where id = v_cond.id
    returning * into v_cond;

  if p_metodo_pago = 'fiado' then
    insert into public.fiados_conductores (conductor_id, venta_id, concepto, monto, fecha_fiado)
    values (v_cond.id, v_venta.id, v_detalle, v_monto, now());
  end if;

  return jsonb_build_object('estado', 'ok', 'venta', to_jsonb(v_venta), 'conductor', to_jsonb(v_cond));
end;
$$;
revoke execute on function public.taxi_registrar_recarga(uuid, text, text, text, text, boolean, bigint) from public, anon;
grant execute on function public.taxi_registrar_recarga(uuid, text, text, text, text, boolean, bigint) to authenticated;

notify pgrst, 'reload schema';
