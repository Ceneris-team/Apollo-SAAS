-- Fixture QA HU-14 (APO-68). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d <base> -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu14_fixture.sql
-- Los usuarios reutilizan el hash del superadmin QA (no se crean secretos). Vigencias relativas a hoy en Lima.
-- Prefijo de ids: 68680000-0000-4000-8000-…  (0xx empresa/área/puesto · 1xx usuarios · 2xx sedes)
BEGIN;
DELETE FROM historial_puestos WHERE empresa_id::text LIKE '68680000-%';
DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE empresa_id::text LIKE '68680000-%');
DELETE FROM usuarios WHERE empresa_id::text LIKE '68680000-%';
DELETE FROM puestos WHERE empresa_id::text LIKE '68680000-%';
DELETE FROM areas WHERE empresa_id::text LIKE '68680000-%';
DELETE FROM sedes WHERE empresa_id::text LIKE '68680000-%';
DELETE FROM empresas WHERE id::text LIKE '68680000-%';

CREATE TEMP TABLE h AS SELECT (now() AT TIME ZONE 'America/Lima')::date AS d;

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('68680000-0000-4000-8000-000000000001', 'QA HU14 Empresa A SAC', '20686800001', 'qa-hu14-a', now()),
 ('68680000-0000-4000-8000-000000000002', 'QA HU14 Empresa B SAC', '20686800002', 'qa-hu14-b', now());
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('68680000-0000-4000-8000-000000000011', '68680000-0000-4000-8000-000000000001', 'Operaciones'),
 ('68680000-0000-4000-8000-000000000012', '68680000-0000-4000-8000-000000000002', 'Operaciones B');
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES
 ('68680000-0000-4000-8000-000000000021', '68680000-0000-4000-8000-000000000001', '68680000-0000-4000-8000-000000000011', 'Operario'),
 ('68680000-0000-4000-8000-000000000022', '68680000-0000-4000-8000-000000000002', '68680000-0000-4000-8000-000000000012', 'Operario B');

INSERT INTO sedes (id, empresa_id, nombre, ubicacion, vigencia_desde, vigencia_hasta, activa)
SELECT ('68680000-0000-4000-8000-000000000' || v.n)::uuid, ('68680000-0000-4000-8000-00000000000' || v.e)::uuid, v.nombre, v.ubi,
       h.d + v.desde, h.d + v.hasta, v.activa
FROM h, (VALUES
 ('201', '1', 'Sede Central',         'Av. Argentina 100, Lima', NULL::int, NULL::int, true),
 ('202', '1', 'Almacén Inactivo',     'Callao',                  NULL,      NULL,      false),
 ('203', '1', 'Obra Programada',      'Arequipa',                1,         NULL,      true),
 ('204', '1', 'Obra Vencida',         'Cusco',                   NULL,      -1,        true),
 ('205', '1', 'Sede Solo Hoy',        'Piura',                   0,         0,         true),
 ('206', '2', 'Sede de la Empresa B', 'Trujillo',                NULL,      NULL,      true)
) AS v(n, e, nombre, ubi, desde, hasta, activa);

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario, sede_id, area_id, puesto_id)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU14', s.password_hash, v.rol::"Rol", false, v.usuario, v.sede::uuid, v.area::uuid, v.puesto::uuid
FROM (VALUES
 ('68680000-0000-4000-8000-000000000101', '68680000-0000-4000-8000-000000000001', 'Admin A', 'ADMINISTRADOR_EMPRESA', 'hu14.admin.a', NULL, NULL, NULL),
 ('68680000-0000-4000-8000-000000000102', '68680000-0000-4000-8000-000000000001', 'Supervisor A', 'SUPERVISOR', 'hu14.sup.a', '68680000-0000-4000-8000-000000000201', '68680000-0000-4000-8000-000000000011', '68680000-0000-4000-8000-000000000021'),
 ('68680000-0000-4000-8000-000000000103', '68680000-0000-4000-8000-000000000001', 'Rosa', 'TRABAJADOR', 'hu14.trab.a', '68680000-0000-4000-8000-000000000201', '68680000-0000-4000-8000-000000000011', '68680000-0000-4000-8000-000000000021'),
 ('68680000-0000-4000-8000-000000000104', '68680000-0000-4000-8000-000000000001', 'Antiguo', 'TRABAJADOR', 'hu14.trab.inactiva', '68680000-0000-4000-8000-000000000202', '68680000-0000-4000-8000-000000000011', '68680000-0000-4000-8000-000000000021'),
 ('68680000-0000-4000-8000-000000000105', '68680000-0000-4000-8000-000000000002', 'Admin B', 'ADMINISTRADOR_EMPRESA', 'hu14.admin.b', NULL, NULL, NULL)
) AS v(id, empresa, nombres, rol, usuario, sede, area, puesto)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;
COMMIT;
SELECT nombre, activa, vigencia_desde, vigencia_hasta FROM sedes WHERE empresa_id::text LIKE '68680000-%' ORDER BY id;
