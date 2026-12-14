-- Fixture QA HU-03 (APO-12). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu03_fixture.sql
-- Los usuarios reutilizan el hash de contraseña del superadmin QA (no se crean secretos nuevos).
-- Prefijo de ids: 03030000-0000-4000-8000-…  (00x empresa · 01x sede · 02x área · 03x puesto · 1xx usuarios · 2xx capacitaciones · 3xx materiales)
--   A qa-hu03-a  Estándar + excepción 10 usuarios · 7 activos (70 %) + 1 inactivo → aviso 80 %, 100 % y bloqueo (crear/reactivar)
--   B qa-hu03-b  Básico sin excepciones · 2 activos → aislamiento y bajar el límite por debajo del uso
--   C qa-hu03-c  Estándar + excepción 100 MB · material LISTO de 75 MB (75 %) → aviso 80 % y bloqueo de subida
--   D qa-hu03-d  Estándar + excepción 150 créditos de IA · billetera vacía → consumo a nivel servicio
--   E qa-hu03-e  Estándar + excepción 5 usuarios · 2 activos → carga masiva que no cabe, concurrencia y CA1
BEGIN;
DELETE FROM notificaciones WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM avisos_limite WHERE empresa_id::text LIKE '03030000-%';
-- Las tablas de movimientos y del historial son de solo inserción (trigger): se desactiva el trigger solo para limpiar el fixture.
ALTER TABLE movimientos_creditos_ia DISABLE TRIGGER USER;
DELETE FROM movimientos_creditos_ia WHERE empresa_id::text LIKE '03030000-%';
ALTER TABLE movimientos_creditos_ia ENABLE TRIGGER USER;
ALTER TABLE cambios_limites_empresa DISABLE TRIGGER USER;
DELETE FROM cambios_limites_empresa WHERE empresa_id::text LIKE '03030000-%';
ALTER TABLE cambios_limites_empresa ENABLE TRIGGER USER;
DELETE FROM materiales_capacitacion WHERE capacitacion_id IN (SELECT id FROM capacitaciones WHERE empresa_id::text LIKE '03030000-%');
DELETE FROM capacitaciones WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM historial_puestos WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM usuarios WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM puestos WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM areas WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM sedes WHERE empresa_id::text LIKE '03030000-%';
DELETE FROM empresas WHERE id::text LIKE '03030000-%';

INSERT INTO empresas (id, razon_social, ruc, subdominio, plan_id, limite_usuarios, limite_almacenamiento_bytes, limite_creditos_ia, actualizado_en) VALUES
 ('03030000-0000-4000-8000-000000000001', 'QA HU03 Usuarios SAC',       '20303000001', 'qa-hu03-a', 'ESTANDAR', 10,   NULL,      NULL, now()),
 ('03030000-0000-4000-8000-000000000002', 'QA HU03 Básico SAC',         '20303000002', 'qa-hu03-b', 'BASICO',   NULL, NULL,      NULL, now()),
 ('03030000-0000-4000-8000-000000000003', 'QA HU03 Almacenamiento SAC', '20303000003', 'qa-hu03-c', 'ESTANDAR', NULL, 100000000, NULL, now()),
 ('03030000-0000-4000-8000-000000000004', 'QA HU03 Créditos IA SAC',    '20303000004', 'qa-hu03-d', 'ESTANDAR', NULL, NULL,      150,  now()),
 ('03030000-0000-4000-8000-000000000005', 'QA HU03 Carga y concurrencia SAC', '20303000005', 'qa-hu03-e', 'ESTANDAR', 5, NULL,  NULL, now());

INSERT INTO sedes (id, empresa_id, nombre)
SELECT ('03030000-0000-4000-8000-00000000001' || n)::uuid, ('03030000-0000-4000-8000-00000000000' || n)::uuid, 'Sede Lima' FROM generate_series(1, 5) n;
INSERT INTO areas (id, empresa_id, nombre)
SELECT ('03030000-0000-4000-8000-00000000002' || n)::uuid, ('03030000-0000-4000-8000-00000000000' || n)::uuid, 'Operaciones' FROM generate_series(1, 5) n;
INSERT INTO puestos (id, empresa_id, area_id, nombre)
SELECT ('03030000-0000-4000-8000-00000000003' || n)::uuid, ('03030000-0000-4000-8000-00000000000' || n)::uuid,
       ('03030000-0000-4000-8000-00000000002' || n)::uuid, 'Operario' FROM generate_series(1, 5) n;

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario, activo, sede_id, area_id, puesto_id)
SELECT v.id::uuid, ('03030000-0000-4000-8000-00000000000' || v.e)::uuid, v.nombres, 'QA HU03', NULL, s.password_hash, v.rol::"Rol", false, v.usuario, v.activo,
       ('03030000-0000-4000-8000-00000000001' || v.e)::uuid, ('03030000-0000-4000-8000-00000000002' || v.e)::uuid, ('03030000-0000-4000-8000-00000000003' || v.e)::uuid
FROM (VALUES
 ('03030000-0000-4000-8000-000000000101', '1', 'Admin A',      'ADMINISTRADOR_EMPRESA', 'hu03.admin.a', true),
 ('03030000-0000-4000-8000-000000000102', '1', 'Supervisor A', 'SUPERVISOR',            'hu03.sup.a',   true),
 ('03030000-0000-4000-8000-000000000103', '1', 'Rosa',         'TRABAJADOR', 'hu03.t1.a', true),
 ('03030000-0000-4000-8000-000000000104', '1', 'Luis',         'TRABAJADOR', 'hu03.t2.a', true),
 ('03030000-0000-4000-8000-000000000105', '1', 'Ana',          'TRABAJADOR', 'hu03.t3.a', true),
 ('03030000-0000-4000-8000-000000000106', '1', 'Pedro',        'TRABAJADOR', 'hu03.t4.a', true),
 ('03030000-0000-4000-8000-000000000107', '1', 'Carla',        'TRABAJADOR', 'hu03.t5.a', true),
 ('03030000-0000-4000-8000-000000000108', '1', 'Inactivo',     'TRABAJADOR', 'hu03.inactivo.a', false),
 ('03030000-0000-4000-8000-000000000111', '2', 'Admin B',      'ADMINISTRADOR_EMPRESA', 'hu03.admin.b', true),
 ('03030000-0000-4000-8000-000000000112', '2', 'Jorge',        'TRABAJADOR', 'hu03.t1.b', true),
 ('03030000-0000-4000-8000-000000000121', '3', 'Admin C',      'ADMINISTRADOR_EMPRESA', 'hu03.admin.c', true),
 ('03030000-0000-4000-8000-000000000122', '3', 'Supervisor C', 'SUPERVISOR',            'hu03.sup.c',   true),
 ('03030000-0000-4000-8000-000000000123', '3', 'Elena',        'TRABAJADOR', 'hu03.t1.c', true),
 ('03030000-0000-4000-8000-000000000131', '4', 'Admin D',      'ADMINISTRADOR_EMPRESA', 'hu03.admin.d', true),
 ('03030000-0000-4000-8000-000000000132', '4', 'Supervisor D', 'SUPERVISOR',            'hu03.sup.d',   true),
 ('03030000-0000-4000-8000-000000000141', '5', 'Admin E',      'ADMINISTRADOR_EMPRESA', 'hu03.admin.e', true),
 ('03030000-0000-4000-8000-000000000142', '5', 'Mario',        'TRABAJADOR', 'hu03.t1.e', true)
) AS v(id, e, nombres, rol, usuario, activo)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;

INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, nota_minima, intentos, estado)
VALUES ('03030000-0000-4000-8000-000000000201', '03030000-0000-4000-8000-000000000003', '03030000-0000-4000-8000-000000000121',
        'HU03 Curso con material', 'Curso QA HU-03', 'Seguridad', 30, 14, 3, 'DRAFT');

-- 75 MB ya subidos (75 % de 100 MB). Hash de relleno con el formato que exige la API.
INSERT INTO materiales_capacitacion (id, capacitacion_id, creado_por_id, empresa_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, actualizado_en)
VALUES ('03030000-0000-4000-8000-000000000301', '03030000-0000-4000-8000-000000000201', '03030000-0000-4000-8000-000000000121',
        '03030000-0000-4000-8000-000000000003', '03030000-0000-4000-8000-000000000391', 'manual-base.pdf', 'pdf', 75000000,
        (SELECT jsonb_agg('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='::text) FROM generate_series(1, 5)),
        'empresas/03030000-0000-4000-8000-000000000003/capacitaciones/qa/manual-base.pdf', 'LISTO', now());
COMMIT;

SELECT e.subdominio, e.plan_id, count(u.*) FILTER (WHERE u.activo) AS activos
FROM empresas e LEFT JOIN usuarios u ON u.empresa_id = e.id
WHERE e.id::text LIKE '03030000-%' GROUP BY 1, 2 ORDER BY 1;

