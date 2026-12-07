-- Fixture QA HU-19 (APO-93) · RONDA 2: materiales y cápsulas con empresa_id (RLS, 66bc444). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu19_fixture.sql
-- Los usuarios reutilizan el hash de contraseña del superadmin QA (no se crean secretos nuevos).
-- Los materiales se siembran ya en LISTO con sus metadatos (duración / páginas), así HU-19 no depende de S3.
BEGIN;
DELETE FROM capsulas WHERE capacitacion_id::text LIKE '19190000-0000-4000-8000-0000000002%';
DELETE FROM materiales_capacitacion WHERE capacitacion_id::text LIKE '19190000-0000-4000-8000-0000000002%';
DELETE FROM capacitaciones WHERE id::text LIKE '19190000-0000-4000-8000-0000000002%';
DELETE FROM usuarios WHERE id::text LIKE '19190000-0000-4000-8000-0000000001%';
DELETE FROM empresas WHERE id::text LIKE '19190000-0000-4000-8000-0000000000%';

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('19190000-0000-4000-8000-000000000001', 'QA HU19 Empresa A SAC', '20191900001', 'qa-hu19-a', now()),
 ('19190000-0000-4000-8000-000000000002', 'QA HU19 Empresa B SAC', '20191900002', 'qa-hu19-b', now());

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU19', v.email, s.password_hash, v.rol::"Rol", false, v.usuario
FROM (VALUES
 ('19190000-0000-4000-8000-000000000101', '19190000-0000-4000-8000-000000000001', 'Admin A',       'admin.a@qa-hu19.test', 'ADMINISTRADOR_EMPRESA', 'hu19.admin.a'),
 ('19190000-0000-4000-8000-000000000102', '19190000-0000-4000-8000-000000000001', 'Supervisor A1', 'sup1.a@qa-hu19.test',  'SUPERVISOR',            'hu19.sup1.a'),
 ('19190000-0000-4000-8000-000000000103', '19190000-0000-4000-8000-000000000001', 'Supervisor A2', 'sup2.a@qa-hu19.test',  'SUPERVISOR',            'hu19.sup2.a'),
 ('19190000-0000-4000-8000-000000000104', '19190000-0000-4000-8000-000000000001', 'Trabajador A',  'trab.a@qa-hu19.test',  'TRABAJADOR',            'hu19.trab.a'),
 ('19190000-0000-4000-8000-000000000105', '19190000-0000-4000-8000-000000000002', 'Admin B',       'admin.b@qa-hu19.test', 'ADMINISTRADOR_EMPRESA', 'hu19.admin.b')
) AS v(id, empresa, nombres, email, rol, usuario)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;

-- 201 API (sup A1) · 202 de sup A2 · 203 IN_REVIEW · 204 empresa B · 205 OBSERVED · 206 PUBLISHED · 207 lleno (50) · 208 UI (admin A)
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos, estado) VALUES
 ('19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000102', 'HU19 API Sup A1',       'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('19190000-0000-4000-8000-000000000202', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000103', 'HU19 Borrador Sup A2',  'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('19190000-0000-4000-8000-000000000203', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000101', 'HU19 En revisión A',    'Curso QA', 'Seguridad', 30, 3, 'IN_REVIEW'),
 ('19190000-0000-4000-8000-000000000204', '19190000-0000-4000-8000-000000000002', '19190000-0000-4000-8000-000000000105', 'HU19 Borrador B',       'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('19190000-0000-4000-8000-000000000205', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000101', 'HU19 Observada A',      'Curso QA', 'Seguridad', 30, 3, 'OBSERVED'),
 ('19190000-0000-4000-8000-000000000206', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000101', 'HU19 Publicada A',      'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED'),
 ('19190000-0000-4000-8000-000000000207', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000101', 'HU19 Lleno A',          'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000101', 'Inducción en seguridad (QA HU19)', 'Curso QA UI', 'Seguridad', 30, 3, 'DRAFT');

-- Materiales: 3xx. Id 30N en curso 201, 31N en 202, 32N en 203, 34N en 204, 35N en 205, 36N en 206, 38N en 208.
INSERT INTO materiales_capacitacion (empresa_id, id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, actualizado_en)
SELECT (SELECT c.empresa_id FROM capacitaciones c WHERE c.id = v.curso::uuid), v.id::uuid, v.curso::uuid, v.autor::uuid, gen_random_uuid(), v.nombre, v.ext, 1000, '["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',
       'qa-hu19/' || v.id || '.' || v.ext, v.estado::"EstadoMaterial", v.meta::jsonb, now()
FROM (VALUES
 ('19190000-0000-4000-8000-000000000301', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'induccion.mp4',   'mp4',  'LISTO',      '{"duracionSegundos": 120}'),
 ('19190000-0000-4000-8000-000000000302', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'corto.mov',       'mov',  'LISTO',      '{"duracionSegundos": 3}'),
 ('19190000-0000-4000-8000-000000000303', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'manual.pdf',      'pdf',  'LISTO',      '{"paginas": 12}'),
 ('19190000-0000-4000-8000-000000000304', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'charla.pptx',     'pptx', 'LISTO',      '{"diapositivas": 8}'),
 ('19190000-0000-4000-8000-000000000305', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'antiguo.ppt',     'ppt',  'LISTO',      '{}'),
 ('19190000-0000-4000-8000-000000000306', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'procesando.mp4',  'mp4',  'PROCESANDO', NULL),
 ('19190000-0000-4000-8000-000000000307', '19190000-0000-4000-8000-000000000201', '19190000-0000-4000-8000-000000000102', 'segundo.mp4',     'mp4',  'LISTO',      '{"duracionSegundos": 60}'),
 ('19190000-0000-4000-8000-000000000311', '19190000-0000-4000-8000-000000000202', '19190000-0000-4000-8000-000000000103', 'ajeno.mp4',       'mp4',  'LISTO',      '{"duracionSegundos": 90}'),
 ('19190000-0000-4000-8000-000000000321', '19190000-0000-4000-8000-000000000203', '19190000-0000-4000-8000-000000000101', 'revision.pdf',    'pdf',  'LISTO',      '{"paginas": 5}'),
 ('19190000-0000-4000-8000-000000000341', '19190000-0000-4000-8000-000000000204', '19190000-0000-4000-8000-000000000105', 'empresa-b.mp4',   'mp4',  'LISTO',      '{"duracionSegundos": 100}'),
 ('19190000-0000-4000-8000-000000000351', '19190000-0000-4000-8000-000000000205', '19190000-0000-4000-8000-000000000101', 'observada.pdf',   'pdf',  'LISTO',      '{"paginas": 4}'),
 ('19190000-0000-4000-8000-000000000361', '19190000-0000-4000-8000-000000000206', '19190000-0000-4000-8000-000000000101', 'publicada.pdf',   'pdf',  'LISTO',      '{"paginas": 4}'),
 ('19190000-0000-4000-8000-000000000381', '19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000101', 'Video inducción.mp4',     'mp4',  'LISTO', '{"duracionSegundos": 300}'),
 ('19190000-0000-4000-8000-000000000382', '19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000101', 'Reglamento interno.pdf',  'pdf',  'LISTO', '{"paginas": 20}'),
 ('19190000-0000-4000-8000-000000000383', '19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000101', 'EPP obligatorio.pptx',    'pptx', 'LISTO', '{"diapositivas": 15}')
) AS v(id, curso, autor, nombre, ext, estado, meta);

-- Cápsulas sembradas: una en IN_REVIEW, una en empresa B, una en PUBLISHED, 50 en el curso lleno, 3 en el curso UI.
INSERT INTO capsulas (empresa_id, id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en) VALUES
 ('19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000521', '19190000-0000-4000-8000-000000000203', '19190000-0000-4000-8000-000000000321', '19190000-0000-4000-8000-000000000101', 'DIAPOSITIVAS', 'Revisión 1', 1, '{"desde":1,"hasta":5}', now()),
 ('19190000-0000-4000-8000-000000000002', '19190000-0000-4000-8000-000000000541', '19190000-0000-4000-8000-000000000204', '19190000-0000-4000-8000-000000000341', '19190000-0000-4000-8000-000000000105', 'VIDEO',        'Cápsula B',  1, '{"inicioSeg":0,"finSeg":100}', now()),
 ('19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000561', '19190000-0000-4000-8000-000000000206', '19190000-0000-4000-8000-000000000361', '19190000-0000-4000-8000-000000000101', 'DIAPOSITIVAS', 'Publicada 1', 1, '{"desde":1,"hasta":4}', now()),
 ('19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000581', '19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000381', '19190000-0000-4000-8000-000000000101', 'VIDEO',        'Bienvenida', 1, '{"inicioSeg":0,"finSeg":60}', now()),
 ('19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000582', '19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000382', '19190000-0000-4000-8000-000000000101', 'DIAPOSITIVAS', 'Reglamento', 2, '{"desde":1,"hasta":10}', now()),
 ('19190000-0000-4000-8000-000000000001', '19190000-0000-4000-8000-000000000583', '19190000-0000-4000-8000-000000000208', '19190000-0000-4000-8000-000000000383', '19190000-0000-4000-8000-000000000101', 'DIAPOSITIVAS', 'Uso de EPP', 3, '{"desde":1,"hasta":15}', now());
INSERT INTO capsulas (empresa_id, id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en)
SELECT '19190000-0000-4000-8000-000000000001', gen_random_uuid(), '19190000-0000-4000-8000-000000000207', NULL, '19190000-0000-4000-8000-000000000101', 'JUEGO', 'Juego ' || n, n, '{}', now()
FROM generate_series(1, 50) n;
COMMIT;
SELECT u.usuario, u.rol, e.subdominio FROM usuarios u JOIN empresas e ON e.id = u.empresa_id WHERE u.id::text LIKE '19190000-%' ORDER BY 1;
