-- =========================================================================
-- Ficha del pasajero: más datos para el conductor.
--
--   Además de lo que ya mostraba (viajes en total = concretados, viajes
--   contigo, pasajero desde, cancelados…):
--   * tasa de cancelación: viajes aceptados que el pasajero canceló sobre
--     (concretados + cancelados por él).
--   * reportes confirmados en su contra: reportes resueltos con una acción
--     (advertencia, suspensión o bloqueo). Solo el número.
--   * distancia habitual: promedio de km de sus viajes concretados. Para
--     eso cada viaje terminado guarda también sus km (taxi_viajes_hechos.km,
--     desde chat_mensajes.viaje_km), porque el chat se borra al cerrar turno.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.taxi_viajes_hechos add column if not exists km numeric(8,2);

create or replace function public.fn_taxi_viaje_hecho()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_monto numeric := coalesce(substring(new.mensaje from '([0-9]+(?:\.[0-9]+)?)')::numeric, 0);
  v_gemas integer := case when new.gema_estado = 'cobrada' then coalesce(new.gemas_cantidad, 1) else 0 end;
begin
  if new.tipo = 'oferta' and new.estado_oferta = 'finalizado'
     and new.pasajero_id is not null and new.conductor_id is not null then
    insert into public.taxi_viajes_hechos (oferta_id, pasajero_id, conductor_id, finalizado_at, monto, gemas, km)
    values (new.id, new.pasajero_id, new.conductor_id, coalesce(new.finalizado_at, now()), v_monto, v_gemas, new.viaje_km)
    on conflict (oferta_id) do update
      set finalizado_at = coalesce(new.finalizado_at, public.taxi_viajes_hechos.finalizado_at),
          monto = excluded.monto,
          gemas = excluded.gemas,
          km = coalesce(excluded.km, public.taxi_viajes_hechos.km);
  end if;
  return null;
end;
$$;

-- Los km de los viajes que todavía están en los chats.
update public.taxi_viajes_hechos h
   set km = m.viaje_km
  from public.chat_mensajes m
 where m.id = h.oferta_id and h.km is null and m.viaje_km is not null;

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
  v_total integer;
  v_canc integer;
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

  select count(*) into v_total from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id;
  select count(*) into v_canc from public.taxi_viajes_cancelados c where c.pasajero_id = p_pasajero_id and c.quien = 'pasajero';

  select jsonb_build_object(
           'viajes_total', v_total,
           'viajes_contigo', case when v_cond is null then null
                                  else (select count(*) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id and h.conductor_id = v_cond) end,
           'pagado_contigo', case when v_cond is null then null
                                  else (select coalesce(sum(h.monto), 0) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id and h.conductor_id = v_cond) end,
           'ultimo_viaje', (select max(h.finalizado_at) from public.taxi_viajes_hechos h where h.pasajero_id = p_pasajero_id),
           'cancelados', v_canc,
           -- null sin viajes todavía (la ficha muestra «—»).
           'tasa_cancelacion', case when v_total + v_canc = 0 then null
                                    else round(v_canc::numeric * 100 / (v_total + v_canc)) end,
           'reportes_confirmados', (select count(*) from public.taxi_reportes r
                                     where r.reportado_tipo = 'pasajero' and r.reportado_id = p_pasajero_id
                                       and r.estado = 'resuelto' and r.accion in ('advertencia', 'suspension', 'bloqueo')),
           'km_habitual', (select round(avg(h.km), 1) from public.taxi_viajes_hechos h
                            where h.pasajero_id = p_pasajero_id and h.km is not null and h.km > 0),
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
