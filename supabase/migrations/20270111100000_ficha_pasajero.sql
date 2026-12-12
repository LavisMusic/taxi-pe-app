-- =========================================================================
-- Ficha del pasajero (como la ficha del cliente en Caja Tonazo).
--
--   Al tocar el nombre de un pasajero, el conductor ve su reputación
--   (estrellas, barras y etiquetas) y su historia de viajes: cuántos hizo
--   con él, en total, cuándo fue el último, cuánto le pagó y cuántas veces
--   canceló un viaje ya aceptado.
--
--   * taxi_viajes_cancelados: guarda quién canceló un viaje aceptado (los
--     chats se borran con el cierre de turno; esto no).
--   * taxi_cancelar_viaje: igual que antes, y además lo anota ahí.
--   * taxi_ficha_pasajero(p_pasajero_id): solo para el conductor que tiene
--     o tuvo un chat con él, su amigo, el propio pasajero o el admin. Sin
--     teléfono (privacidad: el conductor ve su @usuario).
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

create table if not exists public.taxi_viajes_cancelados (
  oferta_id    uuid primary key,
  pasajero_id  uuid not null,
  conductor_id uuid not null,
  quien        text not null check (quien in ('pasajero', 'conductor')),
  created_at   timestamptz not null default now()
);
create index if not exists taxi_viajes_cancelados_pasajero_idx on public.taxi_viajes_cancelados (pasajero_id, created_at desc);
alter table public.taxi_viajes_cancelados enable row level security;
revoke all on public.taxi_viajes_cancelados from anon, authenticated;

create or replace function public.taxi_cancelar_viaje(p_mensaje_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_m public.chat_mensajes;
  v_cond uuid := public.taxi_mi_conductor_id();
  v_quien text;
begin
  select * into v_m from public.chat_mensajes where id = p_mensaje_id for update;
  if not found or v_m.tipo <> 'oferta' then
    return jsonb_build_object('status', 'no_existe');
  end if;
  if v_m.pasajero_id = auth.uid() then
    v_quien := 'pasajero';
  elsif v_cond is not null and v_m.conductor_id = v_cond then
    v_quien := 'conductor';
  else
    return jsonb_build_object('status', 'sin_permiso');
  end if;
  if v_m.estado_oferta not in ('aceptada', 'en_transito') then
    return jsonb_build_object('status', 'ya_resuelta', 'estado', v_m.estado_oferta);
  end if;

  update public.chat_mensajes set estado_oferta = 'cancelada' where id = p_mensaje_id;
  insert into public.chat_mensajes (conductor_id, pasajero_id, remitente, mensaje, tipo)
  values (v_m.conductor_id, v_m.pasajero_id, 'sistema',
          case when v_quien = 'pasajero' then '⚠️ El pasajero ha cancelado el viaje'
               else '⚠️ El conductor ha cancelado el viaje' end,
          'sistema');
  insert into public.taxi_viajes_cancelados (oferta_id, pasajero_id, conductor_id, quien)
  values (v_m.id, v_m.pasajero_id, v_m.conductor_id, v_quien)
  on conflict (oferta_id) do nothing;
  perform public.taxi_sincronizar_asientos(v_m.conductor_id);
  return jsonb_build_object('status', 'ok', 'quien', v_quien);
end;
$$;
revoke execute on function public.taxi_cancelar_viaje(uuid) from public, anon;
grant execute on function public.taxi_cancelar_viaje(uuid) to authenticated;

create or replace function public.taxi_ficha_pasajero(p_pasajero_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cond uuid := public.taxi_mi_conductor_id();
  v_u public.usuarios;
  v_rep jsonb;
  v_etq jsonb;
  v_hist jsonb;
begin
  if p_pasajero_id is null then
    return null;
  end if;
  if not (
    public.taxi_es_admin()
    or p_pasajero_id = auth.uid()
    or (v_cond is not null and (
      exists (select 1 from public.chat_mensajes m where m.pasajero_id = p_pasajero_id and m.conductor_id = v_cond)
      or exists (select 1 from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id and h.conductor_id = v_cond)
      or exists (select 1 from public.taxi_amistades a where a.pasajero_id = p_pasajero_id and a.conductor_id = v_cond)
    ))
  ) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;

  select * into v_u from public.usuarios where id = p_pasajero_id;
  if not found then
    return null;
  end if;

  select jsonb_build_object('total', r.total, 'promedio', r.promedio, 'distribucion', r.distribucion, 'etiqueta', r.etiqueta)
    into v_rep
    from public.taxi_reputacion r
   where r.calificado_tipo = 'pasajero' and r.calificado_id = p_pasajero_id;

  select coalesce(jsonb_agg(jsonb_build_object('etiqueta', e.etiqueta, 'color', e.color) order by e.created_at), '[]'::jsonb)
    into v_etq
    from public.taxi_etiquetas e
   where e.calificado_tipo = 'pasajero' and e.calificado_id = p_pasajero_id;

  select jsonb_build_object(
           'viajes_total', (select count(*) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id),
           'viajes_contigo', case when v_cond is null then null
                                  else (select count(*) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id and h.conductor_id = v_cond) end,
           'pagado_contigo', case when v_cond is null then null
                                  else (select coalesce(sum(h.monto), 0) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id and h.conductor_id = v_cond) end,
           'ultimo_viaje', (select max(h.finalizado_at) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id),
           'cancelados', (select count(*) from public.taxi_viajes_cancelados c where c.pasajero_id = p_pasajero_id and c.quien = 'pasajero'),
           'desde', v_u.created_at
         )
    into v_hist;

  return jsonb_build_object(
    'id', v_u.id,
    'nombre', v_u.nombre,
    'nombre_usuario', v_u.nombre_usuario,
    'foto_url', v_u.foto_url,
    'reputacion', coalesce(v_rep, jsonb_build_object('total', 0, 'promedio', 0, 'distribucion', '{"1":0,"2":0,"3":0,"4":0,"5":0}'::jsonb, 'etiqueta', 'nuevo')),
    'etiquetas', v_etq,
    'historia', v_hist
  );
end;
$$;
revoke execute on function public.taxi_ficha_pasajero(uuid) from public, anon;
grant execute on function public.taxi_ficha_pasajero(uuid) to authenticated;

notify pgrst, 'reload schema';
