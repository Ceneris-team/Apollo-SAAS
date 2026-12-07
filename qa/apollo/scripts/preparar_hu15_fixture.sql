-- Fixture QA HU-15 (APO-73). Requiere base recién clonada: historial_puestos es de solo inserción. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d <base> -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu15_fixture.sql
-- Los usuarios reutilizan el hash del superadmin QA (no se crean secretos).
-- Prefijo de ids: 73730000-0000-4000-8000-…  (0xx empresa/área/puesto · 1xx usuarios · 2xx sedes)
BEGIN;
DELETE FROM historial_puestos WHERE empresa_id::text LIKE '73730000-%';
DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE empresa_id::text LIKE '73730000-%');
DELETE FROM usuarios WHERE empresa_id::text LIKE '73730000-%';
DELETE FROM puestos WHERE empresa_id::text LIKE '73730000-%';
DELETE FROM areas WHERE empresa_id::text LIKE '73730000-%';
DELETE FROM sedes WHERE empresa_id::text LIKE '73730000-%';
DELETE FROM empresas WHERE id::text LIKE '73730000-%';

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('73730000-0000-4000-8000-000000000001', 'QA HU15 Empresa A SAC', '20737300001', 'qa-hu15-a', now()),
 ('73730000-0000-4000-8000-000000000002', 'QA HU15 Empresa B SAC', '20737300002', 'qa-hu15-b', now());
INSERT INTO areas (id, empresa_id, nombre, activa) VALUES
 ('73730000-0000-4000-8000-000000000011', '73730000-0000-4000-8000-000000000001', 'Operaciones', true),
 ('73730000-0000-4000-8000-000000000012', '73730000-0000-4000-8000-000000000001', 'Mantenimiento', true),
 ('73730000-0000-4000-8000-000000000013', '73730000-0000-4000-8000-000000000001', 'Archivo Inactivo', false),
 ('73730000-0000-4000-8000-000000000031', '73730000-0000-4000-8000-000000000002', 'Operaciones B', true);
INSERT INTO puestos (id, empresa_id, area_id, nombre, activo) VALUES
 ('73730000-0000-4000-8000-000000000021', '73730000-0000-4000-8000-000000000001', '73730000-0000-4000-8000-000000000011', 'Operario', true),
 ('73730000-0000-4000-8000-000000000022', '73730000-0000-4000-8000-000000000001', '73730000-0000-4000-8000-000000000012', 'Soldador', true),
 ('73730000-0000-4000-8000-000000000023', '73730000-0000-4000-8000-000000000001', NULL, 'Puesto Antiguo', true),
 ('73730000-0000-4000-8000-000000000024', '73730000-0000-4000-8000-000000000001', '73730000-0000-4000-8000-000000000011', 'Vigilante', true),
 ('73730000-0000-4000-8000-000000000032', '73730000-0000-4000-8000-000000000002', '73730000-0000-4000-8000-000000000031', 'Operario B', true);
INSERT INTO sedes (id, empresa_id, nombre, activa) VALUES
 ('73730000-0000-4000-8000-000000000201', '73730000-0000-4000-8000-000000000001', 'Sede Central', true),
 ('73730000-0000-4000-8000-000000000202', '73730000-0000-4000-8000-000000000002', 'Sede B', true);

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario, sede_id, area_id, puesto_id, activo)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU15', s.password_hash, v.rol::"Rol", false, v.usuario, v.sede::uuid, v.area::uuid, v.puesto::uuid, v.activo
FROM (VALUES
 ('73730000-0000-4000-8000-000000000101', '73730000-0000-4000-8000-000000000001', 'Admin A', 'ADMINISTRADOR_EMPRESA', 'hu15.admin.a', NULL, NULL, NULL, true),
 ('73730000-0000-4000-8000-000000000102', '73730000-0000-4000-8000-000000000001', 'Supervisor A', 'SUPERVISOR', 'hu15.sup.a', '73730000-0000-4000-8000-000000000201', '73730000-0000-4000-8000-000000000011', '73730000-0000-4000-8000-000000000021', true),
 ('73730000-0000-4000-8000-000000000103', '73730000-0000-4000-8000-000000000001', 'Rosa', 'TRABAJADOR', 'hu15.trab.a', '73730000-0000-4000-8000-000000000201', '73730000-0000-4000-8000-000000000011', '73730000-0000-4000-8000-000000000021', true),
 ('73730000-0000-4000-8000-000000000104', '73730000-0000-4000-8000-000000000001', 'Antiguo', 'TRABAJADOR', 'hu15.trab.baja', '73730000-0000-4000-8000-000000000201', '73730000-0000-4000-8000-000000000011', '73730000-0000-4000-8000-000000000024', false),
 ('73730000-0000-4000-8000-000000000105', '73730000-0000-4000-8000-000000000002', 'Admin B', 'ADMINISTRADOR_EMPRESA', 'hu15.admin.b', NULL, NULL, NULL, true)
) AS v(id, empresa, nombres, rol, usuario, sede, area, puesto, activo)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;
COMMIT;
SELECT p.nombre, a.nombre AS area, p.activo, (SELECT count(*) FROM usuarios u WHERE u.puesto_id = p.id) AS trabajadores FROM puestos p LEFT JOIN areas a ON a.id = p.area_id WHERE p.empresa_id::text LIKE '73730000-%' ORDER BY p.id;
