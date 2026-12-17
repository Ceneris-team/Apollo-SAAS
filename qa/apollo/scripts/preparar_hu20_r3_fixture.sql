-- Fixture QA HU-20 (APO-97). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu20_fixture.sql
-- Los usuarios reutilizan el hash de contraseña del superadmin QA (no se crean secretos nuevos).
-- Los materiales se siembran en LISTO con render PENDIENTE: el RenderWorker de la API los convierte
-- desde el S3 local (subir_hu20_fixture.mjs sube los archivos a las mismas claves antes de arrancar la API).
BEGIN;
DELETE FROM capsulas WHERE capacitacion_id::text LIKE '20200000-0000-4000-8000-0000000002%';
DELETE FROM materiales_capacitacion WHERE capacitacion_id::text LIKE '20200000-0000-4000-8000-0000000002%';
DELETE FROM capacitaciones WHERE id::text LIKE '20200000-0000-4000-8000-0000000002%';
DELETE FROM usuarios WHERE id::text LIKE '20200000-0000-4000-8000-0000000001%';
DELETE FROM empresas WHERE id::text LIKE '20200000-0000-4000-8000-0000000000%';

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('20200000-0000-4000-8000-000000000001', 'QA HU20 Empresa A SAC', '20202000001', 'qa-hu20-a', now()),
 ('20200000-0000-4000-8000-000000000002', 'QA HU20 Empresa B SAC', '20202000002', 'qa-hu20-b', now());

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU20', v.email, s.password_hash, v.rol::"Rol", false, v.usuario
FROM (VALUES
 ('20200000-0000-4000-8000-000000000101', '20200000-0000-4000-8000-000000000001', 'Admin A',       'admin.a@qa-hu20.test', 'ADMINISTRADOR_EMPRESA', 'hu20.admin.a'),
 ('20200000-0000-4000-8000-000000000102', '20200000-0000-4000-8000-000000000001', 'Supervisor A1', 'sup1.a@qa-hu20.test',  'SUPERVISOR',            'hu20.sup1.a'),
 ('20200000-0000-4000-8000-000000000103', '20200000-0000-4000-8000-000000000001', 'Supervisor A2', 'sup2.a@qa-hu20.test',  'SUPERVISOR',            'hu20.sup2.a'),
 ('20200000-0000-4000-8000-000000000104', '20200000-0000-4000-8000-000000000001', 'Trabajador A',  'trab.a@qa-hu20.test',  'TRABAJADOR',            'hu20.trab.a'),
 ('20200000-0000-4000-8000-000000000105', '20200000-0000-4000-8000-000000000002', 'Admin B',       'admin.b@qa-hu20.test', 'ADMINISTRADOR_EMPRESA', 'hu20.admin.b')
) AS v(id, empresa, nombres, email, rol, usuario)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;

-- 201 curso de Sup A1 (casos principales) · 202 de Sup A2 · 204 de la empresa B
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos, estado) VALUES
 ('20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'HU20 Diapositivas Sup A1', 'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('20200000-0000-4000-8000-000000000202', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000103', 'HU20 Curso Sup A2',        'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('20200000-0000-4000-8000-000000000204', '20200000-0000-4000-8000-000000000002', '20200000-0000-4000-8000-000000000105', 'HU20 Curso empresa B',     'Curso QA', 'Seguridad', 30, 3, 'DRAFT');

INSERT INTO materiales_capacitacion (id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, render_estado, actualizado_en, empresa_id)
SELECT v.id::uuid, v.curso::uuid, v.autor::uuid, gen_random_uuid(), v.nombre, v.ext, v.bytes, '["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',
       'empresas/' || v.empresa || '/capacitaciones/' || v.curso || '/' || v.id || '.' || v.ext,
       'LISTO', v.meta::jsonb, v.render::"EstadoRender", now(), v.empresa::uuid
FROM (VALUES
 ('20200000-0000-4000-8000-000000000301', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'Detalle fino 12.pdf',   'pdf',  307389, '{"paginas": 12}', 'PENDIENTE'),
 ('20200000-0000-4000-8000-000000000302', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'Charla 50.pptx',        'pptx', 72498,  '{"diapositivas": 50}', 'PENDIENTE'),
 ('20200000-0000-4000-8000-000000000303', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'Charla antigua 50.ppt', 'ppt',  131584, '{}', 'PENDIENTE'),
 ('20200000-0000-4000-8000-000000000304', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'Danado.pdf',            'pdf',  25,     '{"paginas": 1}', 'PENDIENTE'),
 ('20200000-0000-4000-8000-000000000305', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'Video.mp4',             'mp4',  1000,   '{"duracionSegundos": 60}', 'NO_APLICA'),
 ('20200000-0000-4000-8000-000000000311', '20200000-0000-4000-8000-000000000202', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000103', 'Ajeno A2.pdf',          'pdf',  307389, '{"paginas": 12}', 'PENDIENTE'),
 ('20200000-0000-4000-8000-000000000341', '20200000-0000-4000-8000-000000000204', '20200000-0000-4000-8000-000000000002', '20200000-0000-4000-8000-000000000105', 'Empresa B.pdf',         'pdf',  307389, '{"paginas": 12}', 'PENDIENTE')
) AS v(id, curso, empresa, autor, nombre, ext, bytes, meta, render);

INSERT INTO capsulas (id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en, empresa_id) VALUES
 ('20200000-0000-4000-8000-000000000501', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000301', '20200000-0000-4000-8000-000000000102', 'DIAPOSITIVAS', 'PDF completo',      1, '{"desde":1,"hasta":12}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000502', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000301', '20200000-0000-4000-8000-000000000102', 'DIAPOSITIVAS', 'PDF páginas 3–5',   2, '{"desde":3,"hasta":5}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000503', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000302', '20200000-0000-4000-8000-000000000102', 'DIAPOSITIVAS', 'PPTX 50',           3, '{"desde":1,"hasta":null}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000504', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000303', '20200000-0000-4000-8000-000000000102', 'DIAPOSITIVAS', 'PPT 50',            4, '{"desde":1,"hasta":null}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000505', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000304', '20200000-0000-4000-8000-000000000102', 'DIAPOSITIVAS', 'PDF dañado',        5, '{"desde":1,"hasta":1}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000506', '20200000-0000-4000-8000-000000000201', '20200000-0000-4000-8000-000000000305', '20200000-0000-4000-8000-000000000102', 'VIDEO',        'Video',             6, '{"inicioSeg":0,"finSeg":60}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000511', '20200000-0000-4000-8000-000000000202', '20200000-0000-4000-8000-000000000311', '20200000-0000-4000-8000-000000000103', 'DIAPOSITIVAS', 'Ajeno A2',          1, '{"desde":1,"hasta":12}', now(), '20200000-0000-4000-8000-000000000001'),
 ('20200000-0000-4000-8000-000000000541', '20200000-0000-4000-8000-000000000204', '20200000-0000-4000-8000-000000000341', '20200000-0000-4000-8000-000000000105', 'DIAPOSITIVAS', 'Empresa B',         1, '{"desde":1,"hasta":12}', now(), '20200000-0000-4000-8000-000000000002');
COMMIT;
SELECT u.usuario, u.rol, e.subdominio FROM usuarios u JOIN empresas e ON e.id = u.empresa_id WHERE u.id::text LIKE '20200000-%' ORDER BY 1;
