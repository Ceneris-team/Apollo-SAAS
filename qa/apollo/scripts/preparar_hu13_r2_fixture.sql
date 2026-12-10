-- Fixture QA HU-13 ronda 2 (APO-63). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu13_r2_fixture.sql
-- Los usuarios reutilizan el hash del superadmin QA. Prefijo de ids: 13130000-0000-4000-8000-…
BEGIN;
DELETE FROM sesiones WHERE empresa_id::text LIKE '13130000-%';
ALTER TABLE historial_puestos DISABLE TRIGGER historial_puestos_sin_cambios;
DELETE FROM historial_puestos WHERE empresa_id::text LIKE '13130000-%';
ALTER TABLE historial_puestos ENABLE TRIGGER historial_puestos_sin_cambios;
DELETE FROM usuarios WHERE empresa_id::text LIKE '13130000-%';
DELETE FROM puestos WHERE empresa_id::text LIKE '13130000-%';
DELETE FROM areas WHERE empresa_id::text LIKE '13130000-%';
DELETE FROM sedes WHERE empresa_id::text LIKE '13130000-%';
DELETE FROM empresas WHERE id::text LIKE '13130000-%';
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('13130000-0000-4000-8000-000000000001', 'QA HU13 Empresa A SAC', '20131300001', 'qa-hu13-a', now()),
 ('13130000-0000-4000-8000-000000000002', 'QA HU13 Empresa B SAC', '20131300002', 'qa-hu13-b', now());
INSERT INTO sedes (id, empresa_id, nombre) VALUES
 ('13130000-0000-4000-8000-000000000031', '13130000-0000-4000-8000-000000000001', 'Sede Lima QA'),
 ('13130000-0000-4000-8000-000000000032', '13130000-0000-4000-8000-000000000001', 'Sede Callao QA');
INSERT INTO areas (id, empresa_id, nombre) VALUES ('13130000-0000-4000-8000-000000000011', '13130000-0000-4000-8000-000000000001', 'Operaciones');
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES
 ('13130000-0000-4000-8000-000000000021', '13130000-0000-4000-8000-000000000001', '13130000-0000-4000-8000-000000000011', 'Operario QA'),
 ('13130000-0000-4000-8000-000000000022', '13130000-0000-4000-8000-000000000001', '13130000-0000-4000-8000-000000000011', 'Electricista QA');
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario, tipo_documento, numero_documento, sede_id, area_id, puesto_id)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU13', s.password_hash, v.rol::"Rol", false, v.usuario, 'DNI', v.dni, v.sede::uuid, v.area::uuid, v.puesto::uuid
FROM (VALUES
 ('13130000-0000-4000-8000-000000000101', '13130000-0000-4000-8000-000000000001', 'Admin',      'ADMINISTRADOR_EMPRESA', 'hu13.admin.a', '70000001', NULL, NULL, NULL),
 ('13130000-0000-4000-8000-000000000102', '13130000-0000-4000-8000-000000000001', 'Supervisor', 'SUPERVISOR', 'hu13.sup.a', '70000002', NULL, NULL, NULL),
 ('13130000-0000-4000-8000-000000000103', '13130000-0000-4000-8000-000000000001', 'Rosa',  'TRABAJADOR', 'hu13.trab',  '70000003', '13130000-0000-4000-8000-000000000031', '13130000-0000-4000-8000-000000000011', '13130000-0000-4000-8000-000000000021'),
 ('13130000-0000-4000-8000-000000000104', '13130000-0000-4000-8000-000000000001', 'Luis',  'TRABAJADOR', 'hu13.otro',  '70000004', '13130000-0000-4000-8000-000000000031', '13130000-0000-4000-8000-000000000011', '13130000-0000-4000-8000-000000000021'),
 ('13130000-0000-4000-8000-000000000105', '13130000-0000-4000-8000-000000000001', 'Carla', 'TRABAJADOR', 'hu13.clave', '70000005', '13130000-0000-4000-8000-000000000031', '13130000-0000-4000-8000-000000000011', '13130000-0000-4000-8000-000000000021'),
 ('13130000-0000-4000-8000-000000000108', '13130000-0000-4000-8000-000000000002', 'AdminB', 'ADMINISTRADOR_EMPRESA', 'hu13.admin.b', '70000008', NULL, NULL, NULL)
) AS v(id, empresa, nombres, rol, usuario, dni, sede, area, puesto)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;
COMMIT;
