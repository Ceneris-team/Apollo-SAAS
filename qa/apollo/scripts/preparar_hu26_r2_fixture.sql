-- Fixture QA HU-26 (APO-124) · RONDA 2: materiales, cápsulas y preguntas con empresa_id (RLS, migración ht05_rls_tenants). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu26_fixture.sql
-- Los usuarios reutilizan el hash de contraseña del superadmin QA (no se crean secretos nuevos).
-- Los videos se siembran LISTO con su duración; subir_hu26_fixture.mjs sube los archivos a las mismas claves del S3 local.
BEGIN;
DELETE FROM preguntas WHERE capacitacion_id::text LIKE '26260000-0000-4000-8000-0000000002%';
DELETE FROM capsulas WHERE capacitacion_id::text LIKE '26260000-0000-4000-8000-0000000002%';
DELETE FROM materiales_capacitacion WHERE capacitacion_id::text LIKE '26260000-0000-4000-8000-0000000002%';
DELETE FROM capacitaciones WHERE id::text LIKE '26260000-0000-4000-8000-0000000002%';
DELETE FROM usuarios WHERE id::text LIKE '26260000-0000-4000-8000-0000000001%';
DELETE FROM empresas WHERE id::text LIKE '26260000-0000-4000-8000-0000000000%';

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('26260000-0000-4000-8000-000000000001', 'QA HU26 Empresa A SAC', '20262600001', 'qa-hu26-a', now()),
 ('26260000-0000-4000-8000-000000000002', 'QA HU26 Empresa B SAC', '20262600002', 'qa-hu26-b', now());

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU26', v.email, s.password_hash, v.rol::"Rol", false, v.usuario
FROM (VALUES
 ('26260000-0000-4000-8000-000000000101', '26260000-0000-4000-8000-000000000001', 'Admin A',       'admin.a@qa-hu26.test', 'ADMINISTRADOR_EMPRESA', 'hu26.admin.a'),
 ('26260000-0000-4000-8000-000000000102', '26260000-0000-4000-8000-000000000001', 'Supervisor A1', 'sup1.a@qa-hu26.test',  'SUPERVISOR',            'hu26.sup1.a'),
 ('26260000-0000-4000-8000-000000000103', '26260000-0000-4000-8000-000000000001', 'Supervisor A2', 'sup2.a@qa-hu26.test',  'SUPERVISOR',            'hu26.sup2.a'),
 ('26260000-0000-4000-8000-000000000104', '26260000-0000-4000-8000-000000000001', 'Trabajador A',  'trab.a@qa-hu26.test',  'TRABAJADOR',            'hu26.trab.a'),
 ('26260000-0000-4000-8000-000000000105', '26260000-0000-4000-8000-000000000002', 'Admin B',       'admin.b@qa-hu26.test', 'ADMINISTRADOR_EMPRESA', 'hu26.admin.b')
) AS v(id, empresa, nombres, email, rol, usuario)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;

-- 201 API (Sup A1) · 202 de Sup A2 · 203 IN_REVIEW · 204 empresa B · 205 OBSERVED · 206 PUBLISHED
-- 207 con 100 preguntas · 208 con 10 preguntas en una cápsula · 209 UI (Sup A1)
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos, estado) VALUES
 ('26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'HU26 API Sup A1',      'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('26260000-0000-4000-8000-000000000202', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000103', 'HU26 Curso Sup A2',    'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('26260000-0000-4000-8000-000000000203', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'HU26 En revisión A',   'Curso QA', 'Seguridad', 30, 3, 'IN_REVIEW'),
 ('26260000-0000-4000-8000-000000000204', '26260000-0000-4000-8000-000000000002', '26260000-0000-4000-8000-000000000105', 'HU26 Curso B',         'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('26260000-0000-4000-8000-000000000205', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'HU26 Observada A',     'Curso QA', 'Seguridad', 30, 3, 'OBSERVED'),
 ('26260000-0000-4000-8000-000000000206', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'HU26 Publicada A',     'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED'),
 ('26260000-0000-4000-8000-000000000207', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'HU26 Banco lleno A',   'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('26260000-0000-4000-8000-000000000208', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'HU26 Cápsula llena A', 'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('26260000-0000-4000-8000-000000000209', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'Inducción con preguntas (QA HU26)', 'Curso QA UI', 'Seguridad', 30, 3, 'DRAFT');

-- Materiales 3xx: el último dígito de la decena indica el curso (30N → 201, 31N → 202 …, 39N → 209).
INSERT INTO materiales_capacitacion (empresa_id, id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, render_estado, actualizado_en)
SELECT v.empresa::uuid, v.id::uuid, v.curso::uuid, v.autor::uuid, gen_random_uuid(), v.nombre, v.ext, v.bytes, '["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',
       'empresas/' || v.empresa || '/capacitaciones/' || v.curso || '/' || v.id || '.' || v.ext,
       'LISTO', v.meta::jsonb, 'NO_APLICA', now()
FROM (VALUES
 ('26260000-0000-4000-8000-000000000301', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'Reloj 120 s.mp4', 'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000302', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'Reloj 30 s.mov',  'mov', 372704,  '{"duracionSegundos": 30}'),
 ('26260000-0000-4000-8000-000000000303', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'Manual.pdf',      'pdf', 1000,    '{"paginas": 12}'),
 ('26260000-0000-4000-8000-000000000311', '26260000-0000-4000-8000-000000000202', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000103', 'Ajeno.mp4',       'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000321', '26260000-0000-4000-8000-000000000203', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'Revisión.mp4',    'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000341', '26260000-0000-4000-8000-000000000204', '26260000-0000-4000-8000-000000000002', '26260000-0000-4000-8000-000000000105', 'Empresa B.mp4',   'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000351', '26260000-0000-4000-8000-000000000205', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'Observada.mp4',   'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000381', '26260000-0000-4000-8000-000000000208', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000101', 'Lleno.mp4',       'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000391', '26260000-0000-4000-8000-000000000209', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'Inducción.mp4',   'mp4', 1439055, '{"duracionSegundos": 120}'),
 ('26260000-0000-4000-8000-000000000392', '26260000-0000-4000-8000-000000000209', '26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000102', 'Corto.mov',       'mov', 372704,  '{"duracionSegundos": 30}')
) AS v(id, curso, empresa, autor, nombre, ext, bytes, meta);

INSERT INTO capsulas (empresa_id, id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en) VALUES
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000501', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000301', '26260000-0000-4000-8000-000000000102', 'VIDEO',        'Video 0:30–2:00', 1, '{"inicioSeg":30,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000502', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000301', '26260000-0000-4000-8000-000000000102', 'VIDEO',        'Video completo',  2, '{"inicioSeg":0,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000503', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000303', '26260000-0000-4000-8000-000000000102', 'DIAPOSITIVAS', 'Manual 1–5',      3, '{"desde":1,"hasta":5}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000504', '26260000-0000-4000-8000-000000000201', '26260000-0000-4000-8000-000000000302', '26260000-0000-4000-8000-000000000102', 'VIDEO',        'MOV 0:00–0:30',   4, '{"inicioSeg":0,"finSeg":30}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000511', '26260000-0000-4000-8000-000000000202', '26260000-0000-4000-8000-000000000311', '26260000-0000-4000-8000-000000000103', 'VIDEO',        'Video ajeno',     1, '{"inicioSeg":0,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000521', '26260000-0000-4000-8000-000000000203', '26260000-0000-4000-8000-000000000321', '26260000-0000-4000-8000-000000000101', 'VIDEO',        'Video revisión',  1, '{"inicioSeg":0,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000002', '26260000-0000-4000-8000-000000000541', '26260000-0000-4000-8000-000000000204', '26260000-0000-4000-8000-000000000341', '26260000-0000-4000-8000-000000000105', 'VIDEO',        'Video B',         1, '{"inicioSeg":0,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000551', '26260000-0000-4000-8000-000000000205', '26260000-0000-4000-8000-000000000351', '26260000-0000-4000-8000-000000000101', 'VIDEO',        'Video observada', 1, '{"inicioSeg":0,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000581', '26260000-0000-4000-8000-000000000208', '26260000-0000-4000-8000-000000000381', '26260000-0000-4000-8000-000000000101', 'VIDEO',        'Video lleno',     1, '{"inicioSeg":0,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000591', '26260000-0000-4000-8000-000000000209', '26260000-0000-4000-8000-000000000391', '26260000-0000-4000-8000-000000000102', 'VIDEO',        'Inducción en planta', 1, '{"inicioSeg":30,"finSeg":120}', now()),
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000592', '26260000-0000-4000-8000-000000000209', '26260000-0000-4000-8000-000000000392', '26260000-0000-4000-8000-000000000102', 'VIDEO',        'Uso de EPP (MOV)',    2, '{"inicioSeg":0,"finSeg":30}', now());

-- Preguntas sembradas: una en IN_REVIEW, una en empresa B, 100 en el banco lleno y 10 ancladas (cada 10 s) en la cápsula llena.
INSERT INTO preguntas (empresa_id, id, capacitacion_id, capsula_id, creado_por_id, tipo, origen, enunciado, opciones, explicacion, segundo, orden, actualizado_en) VALUES
 ('26260000-0000-4000-8000-000000000001', '26260000-0000-4000-8000-000000000621', '26260000-0000-4000-8000-000000000203', NULL, '26260000-0000-4000-8000-000000000101', 'VERDADERO_FALSO', 'MANUAL', 'Pregunta en revisión', '[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]', 'Explicación', NULL, 1, now()),
 ('26260000-0000-4000-8000-000000000002', '26260000-0000-4000-8000-000000000641', '26260000-0000-4000-8000-000000000204', '26260000-0000-4000-8000-000000000541', '26260000-0000-4000-8000-000000000105', 'VERDADERO_FALSO', 'MANUAL', 'Pregunta de la empresa B', '[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]', 'Explicación B', 20, 1, now());
INSERT INTO preguntas (empresa_id, id, capacitacion_id, capsula_id, creado_por_id, tipo, origen, enunciado, opciones, explicacion, segundo, orden, actualizado_en)
SELECT '26260000-0000-4000-8000-000000000001', gen_random_uuid(), '26260000-0000-4000-8000-000000000207', NULL, '26260000-0000-4000-8000-000000000101', 'VERDADERO_FALSO', 'MANUAL', 'Pregunta ' || n, '[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]', 'Explicación ' || n, NULL, n, now()
FROM generate_series(1, 100) n;
INSERT INTO preguntas (empresa_id, id, capacitacion_id, capsula_id, creado_por_id, tipo, origen, enunciado, opciones, explicacion, segundo, orden, actualizado_en)
SELECT '26260000-0000-4000-8000-000000000001', gen_random_uuid(), '26260000-0000-4000-8000-000000000208', '26260000-0000-4000-8000-000000000581', '26260000-0000-4000-8000-000000000101', 'VERDADERO_FALSO', 'MANUAL', 'Anclada ' || n, '[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]', 'Explicación ' || n, n * 10, n, now()
FROM generate_series(1, 10) n;
COMMIT;
SELECT u.usuario, u.rol, e.subdominio FROM usuarios u JOIN empresas e ON e.id = u.empresa_id WHERE u.id::text LIKE '26260000-%' ORDER BY 1;
