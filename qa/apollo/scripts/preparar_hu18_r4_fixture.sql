-- Fixture QA HU-18 (APO-88) ronda 4. Se aplica DESPUÉS de preparar_hu18_r2_fixture.sql. Idempotente.
-- Da sede, área y puesto a los supervisores y al trabajador, como los exige el alta de usuarios (HU-08, HU-09).
-- Sin ellos, GET /capacitaciones/:id/paquete-ia (HU-23, alcance SEDE_AREA) responde 403 y la página de Materiales no carga (OBS-101).
--   docker exec -i apollo-qa-db psql -U apollo -d apo88_hu18_r4 -v ON_ERROR_STOP=1 < preparar_hu18_r4_fixture.sql
BEGIN;
INSERT INTO sedes (id, empresa_id, nombre) VALUES ('18180000-0000-4000-8000-000000000501', '18180000-0000-4000-8000-000000000001', 'Sede QA HU18') ON CONFLICT DO NOTHING;
INSERT INTO areas (id, empresa_id, nombre) VALUES ('18180000-0000-4000-8000-000000000601', '18180000-0000-4000-8000-000000000001', 'Área QA HU18') ON CONFLICT DO NOTHING;
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES ('18180000-0000-4000-8000-000000000701', '18180000-0000-4000-8000-000000000001', '18180000-0000-4000-8000-000000000601', 'Puesto QA HU18') ON CONFLICT DO NOTHING;
UPDATE usuarios SET sede_id = '18180000-0000-4000-8000-000000000501', area_id = '18180000-0000-4000-8000-000000000601', puesto_id = '18180000-0000-4000-8000-000000000701'
 WHERE empresa_id = '18180000-0000-4000-8000-000000000001' AND rol IN ('SUPERVISOR', 'TRABAJADOR');
COMMIT;
SELECT usuario, rol, sede_id IS NOT NULL AS sede, area_id IS NOT NULL AS area FROM usuarios WHERE empresa_id = '18180000-0000-4000-8000-000000000001' ORDER BY 1;
