-- =========================================================================
-- Gemas, nueva economía (fase 1a) — lado Taxi-PE: las reglas nuevas que
-- vienen de Caja con 'caja.gemas_config' (tramos de canje por rol, precio
-- mínimo, beneficio mínimo y límites del cliente y del pasajero). En esta
-- fase solo se guardan; se aplican en las fases 1b y 2.
--
-- Proyecto: Taxi-PE. Idempotente.
-- =========================================================================

alter table public.taxi_gemas_config add column if not exists reglas jsonb not null default '{
  "tramos": {
    "negocio":    [{"gemas": 10, "valor": 0.50}, {"gemas": 30, "valor": 0.30}],
    "conductor":  [{"gemas": 10, "valor": 0.50}, {"gemas": 30, "valor": 0.30}],
    "recolector": [{"gemas": 10, "valor": 0.50}, {"gemas": 30, "valor": 0.30}]
  },
  "precio_minimo_pct": 30,
  "beneficio_minimo": 5,
  "cliente":  {"max_compra": 1, "max_dia": 0, "tope_dia": 0},
  "pasajero": {"max_viaje": 1, "max_dia": 0, "tope_dia": 0}
}'::jsonb;

-- La misma función de 20261203100000, que ahora también copia las reglas.
create or replace function public.rpc_webhook_caja_gemas(p_event_id uuid, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tipo text := p_payload->>'event_type';
  v_data jsonb := p_payload->'data';
  v_tel text := nullif(trim(coalesce(v_data->>'telefono', '')), '');
  v_delta integer;
  v_id uuid;
  v_version timestamptz;
  v_dev integer := nullif(v_data->>'devueltas', '')::integer;
begin
  if v_tipo = 'caja.gemas_config' then
    v_version := (v_data->>'version')::timestamptz;
    update public.taxi_gemas_config
       set valor = coalesce((v_data->>'valor')::numeric, valor),
           tope_tipo = coalesce(v_data->>'tope_tipo', tope_tipo),
           tope_valor = coalesce((v_data->>'tope_valor')::numeric, tope_valor),
           tope_conductor_tipo = coalesce(v_data->>'tope_conductor_tipo', tope_conductor_tipo),
           tope_conductor_valor = coalesce((v_data->>'tope_conductor_valor')::numeric, tope_conductor_valor),
           tope_recolector_tipo = coalesce(v_data->>'tope_recolector_tipo', tope_recolector_tipo),
           tope_recolector_valor = coalesce((v_data->>'tope_recolector_valor')::numeric, tope_recolector_valor),
           reglas = coalesce(v_data->'reglas', reglas),
           activo = coalesce((v_data->>'activo')::boolean, activo),
           version = v_version
     where id and (version is null or v_version is null or v_version > version);
    return jsonb_build_object('status', 'ok');
  end if;

  if v_tel is null then
    return jsonb_build_object('status', 'invalido');
  end if;

  if v_tipo = 'caja.gema_verde' then
    v_delta := coalesce((v_data->>'delta')::integer, 0);
    if v_delta not in (1, -1) or coalesce(v_data->>'ref', '') = '' then
      return jsonb_build_object('status', 'invalido');
    end if;
    insert into public.taxi_gemas_movimientos (telefono, color, delta, motivo, ref)
    values (v_tel, 'verde', v_delta, 'compra', v_data->>'ref')
    on conflict (ref) do nothing
    returning id into v_id;
    if v_id is null then
      return jsonb_build_object('status', 'duplicado');
    end if;
    insert into public.taxi_gemas_saldos (telefono, verdes)
    values (v_tel, greatest(v_delta, 0))
    on conflict (telefono) do update
      set verdes = greatest(public.taxi_gemas_saldos.verdes + v_delta, 0),
          actualizado = now();
    return jsonb_build_object('status', 'ok');
  end if;

  if v_tipo = 'caja.gemas_celestes' then
    v_version := (v_data->>'version')::timestamptz;
    insert into public.taxi_gemas_saldos (telefono, celestes, celestes_version, celestes_devueltas)
    values (v_tel, greatest(coalesce((v_data->>'celestes')::integer, 0), 0), v_version, greatest(coalesce(v_dev, 0), 0))
    on conflict (telefono) do update
      set celestes = excluded.celestes,
          celestes_version = excluded.celestes_version,
          celestes_devueltas = case when v_dev is null then public.taxi_gemas_saldos.celestes_devueltas else excluded.celestes_devueltas end,
          actualizado = now()
      where public.taxi_gemas_saldos.celestes_version is null
         or excluded.celestes_version is null
         or excluded.celestes_version > public.taxi_gemas_saldos.celestes_version;
    return jsonb_build_object('status', 'ok');
  end if;

  return jsonb_build_object('status', 'invalido');
end;
$$;
revoke execute on function public.rpc_webhook_caja_gemas(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.rpc_webhook_caja_gemas(uuid, jsonb) to service_role;

notify pgrst, 'reload schema';
