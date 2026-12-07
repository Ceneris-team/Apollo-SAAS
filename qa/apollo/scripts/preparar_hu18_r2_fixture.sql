-- Fixture QA HU-18 (APO-88). Idempotente. Uso: Ronda 2: materiales con empresa_id (RLS).
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu18_fixture.sql
-- Los usuarios reutilizan el hash de contraseña del superadmin QA (no se crean secretos nuevos).
BEGIN;
DELETE FROM materiales_capacitacion WHERE capacitacion_id::text LIKE '18180000-0000-4000-8000-0000000002%';
DELETE FROM capacitaciones WHERE id::text LIKE '18180000-0000-4000-8000-0000000002%';
DELETE FROM usuarios WHERE id::text LIKE '18180000-0000-4000-8000-0000000001%';
DELETE FROM empresas WHERE id::text LIKE '18180000-0000-4000-8000-0000000000%';

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('18180000-0000-4000-8000-000000000001', 'QA HU18 Empresa A SAC', '20181800001', 'qa-hu18-a', now()),
 ('18180000-0000-4000-8000-000000000002', 'QA HU18 Empresa B SAC', '20181800002', 'qa-hu18-b', now());

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU18', v.email, s.password_hash, v.rol::"Rol", false, v.usuario
FROM (VALUES
 ('18180000-0000-4000-8000-000000000101', '18180000-0000-4000-8000-000000000001', 'Admin A',      'admin.a@qa-hu18.test', 'ADMINISTRADOR_EMPRESA', 'hu18.admin.a'),
 ('18180000-0000-4000-8000-000000000102', '18180000-0000-4000-8000-000000000001', 'Supervisor A1','sup1.a@qa-hu18.test',  'SUPERVISOR',            'hu18.sup1.a'),
 ('18180000-0000-4000-8000-000000000103', '18180000-0000-4000-8000-000000000001', 'Supervisor A2','sup2.a@qa-hu18.test',  'SUPERVISOR',            'hu18.sup2.a'),
 ('18180000-0000-4000-8000-000000000104', '18180000-0000-4000-8000-000000000001', 'Trabajador A', 'trab.a@qa-hu18.test',  'TRABAJADOR',            'hu18.trab.a'),
 ('18180000-0000-4000-8000-000000000105', '18180000-0000-4000-8000-000000000002', 'Admin B',      'admin.b@qa-hu18.test', 'ADMINISTRADOR_EMPRESA', 'hu18.admin.b')
) AS v(id, empresa, nombres, email, rol, usuario)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;

INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos, estado) VALUES
 ('18180000-0000-4000-8000-000000000201', '18180000-0000-4000-8000-000000000001', '18180000-0000-4000-8000-000000000102', 'HU18 Borrador Sup A1', 'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('18180000-0000-4000-8000-000000000202', '18180000-0000-4000-8000-000000000001', '18180000-0000-4000-8000-000000000103', 'HU18 Borrador Sup A2', 'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('18180000-0000-4000-8000-000000000203', '18180000-0000-4000-8000-000000000001', '18180000-0000-4000-8000-000000000101', 'HU18 En revisión A',   'Curso QA', 'Seguridad', 30, 3, 'IN_REVIEW'),
 ('18180000-0000-4000-8000-000000000204', '18180000-0000-4000-8000-000000000002', '18180000-0000-4000-8000-000000000105', 'HU18 Borrador B',      'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('18180000-0000-4000-8000-000000000205', '18180000-0000-4000-8000-000000000001', '18180000-0000-4000-8000-000000000101', 'HU18 Observada A',     'Curso QA', 'Seguridad', 30, 3, 'OBSERVED');

-- Material sembrado (SUBIENDO) para probar acceso cruzado y que la respuesta no expone clave S3 ni uploadId.
INSERT INTO materiales_capacitacion (empresa_id, id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, upload_id, estado, actualizado_en) VALUES
 ('18180000-0000-4000-8000-000000000001', '18180000-0000-4000-8000-000000000301', '18180000-0000-4000-8000-000000000201', '18180000-0000-4000-8000-000000000102', '18180000-0000-4000-8000-000000000401',
  'sembrado.pdf', 'pdf', 1000, '["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',
  'empresas/18180000-0000-4000-8000-000000000001/capacitaciones/18180000-0000-4000-8000-000000000201/18180000-0000-4000-8000-000000000301.pdf',
  'upload-sembrado-qa', 'SUBIENDO', now());
COMMIT;
SELECT u.usuario, u.rol, e.subdominio FROM usuarios u JOIN empresas e ON e.id = u.empresa_id WHERE u.id::text LIKE '18180000-%' ORDER BY 1;
