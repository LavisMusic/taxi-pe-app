-- Directorio de Conductores del admin vacío (403 en /rest/v1/conductores).
-- La tabla `conductores` se lee con permisos POR COLUMNA (ver
-- 20261013100000_permisos_tanda3b_conductores.sql): cada columna nueva
-- necesita su propio GRANT. `ubigeo` (20270101100000) y `zonas` /
-- `zonas_varias` (20270102100000) se crearon sin él, y como useConductores
-- pide `ubigeo`, PostgREST rechazaba la consulta entera.
-- Son datos públicos (ya salen en la vista conductores_publicos).
grant select (ubigeo, zonas, zonas_varias) on public.conductores to anon, authenticated;

notify pgrst, 'reload schema';
