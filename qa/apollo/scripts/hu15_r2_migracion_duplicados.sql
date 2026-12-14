-- QA HU-15 (APO-73) R2 · datos creados ANTES de 20261210120000_catalogos_nombre_sin_tildes (índice viejo lower(btrim)).
-- :escenario = 'simple'  → Producción/Produccion y Técnico/Tecnico (deben renombrarse a «(duplicado 2)»)
-- :escenario = 'area'    → además existe el área «Produccion (duplicado 2)» creada por el admin
-- :escenario = 'puesto'  → además existe el puesto «Tecnico (duplicado 2)» creado por el admin
BEGIN;
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES ('73730000-0000-4000-8000-000000000601','QA HU15 Dup SAC','20737300601','qa-hu15-dup',now());
INSERT INTO areas (id, empresa_id, nombre, creado_en) VALUES
 ('73730000-0000-4000-8000-000000000611','73730000-0000-4000-8000-000000000601','Producción','2026-11-01'),
 ('73730000-0000-4000-8000-000000000612','73730000-0000-4000-8000-000000000601','Produccion','2026-11-02');
INSERT INTO puestos (id, empresa_id, area_id, nombre, creado_en) VALUES
 ('73730000-0000-4000-8000-000000000621','73730000-0000-4000-8000-000000000601','73730000-0000-4000-8000-000000000611','Técnico','2026-11-01'),
 ('73730000-0000-4000-8000-000000000622','73730000-0000-4000-8000-000000000601','73730000-0000-4000-8000-000000000612','Tecnico','2026-11-02');
INSERT INTO areas (id, empresa_id, nombre, creado_en)
 SELECT '73730000-0000-4000-8000-000000000613','73730000-0000-4000-8000-000000000601','Produccion (duplicado 2)','2026-11-03' WHERE :'escenario' = 'area';
INSERT INTO puestos (id, empresa_id, area_id, nombre, creado_en)
 SELECT '73730000-0000-4000-8000-000000000623','73730000-0000-4000-8000-000000000601','73730000-0000-4000-8000-000000000611','Tecnico (duplicado 2)','2026-11-03' WHERE :'escenario' = 'puesto';
COMMIT;
