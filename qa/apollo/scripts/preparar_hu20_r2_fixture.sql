-- Fixture QA HU-20 (APO-97) · ronda 2 · acceso del Trabajador (DEF-16). Idempotente.
-- Se suma al fixture de la ronda 1 (preparar_hu20_fixture.sql + subir_hu20_fixture.mjs, ya en LISTO).
-- Uso: docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 < preparar_hu20_r2_fixture.sql
-- Los materiales reutilizan el render ya generado de 301 (empresa A) y 341 (empresa B): mismas imágenes en S3.
--
-- Puestos de la empresa A: 621 Operario (actual de hu20.trab.a), 622 Electricista (hu20.trab2.a),
-- 623 Ayudante (anterior de hu20.trab.a, por historial de HU-16). Empresa B: 624 Operario B (hu20.trab.b).
-- Cursos:  651 PUBLISHED → 621 (camino feliz)            652 DRAFT → 621 (borrador)
--          653 PUBLISHED → 622 (otro puesto)              654 PUBLISHED → 623 sin avance (puesto anterior)
--          655 PUBLISHED → 623 con avance de trab.a        656 PUBLISHED empresa B → 624
BEGIN;
DELETE FROM avances_capacitacion        WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%' OR capacitacion_id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM asignaciones_capacitacion   WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%' OR capacitacion_id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM capsulas                    WHERE capacitacion_id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM materiales_capacitacion     WHERE capacitacion_id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM capacitaciones              WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM historial_puestos           WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%';
UPDATE usuarios SET puesto_id = NULL, area_id = NULL, sede_id = NULL WHERE id = '20200000-0000-4000-8000-000000000104';
DELETE FROM usuarios                    WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM puestos                     WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM areas                       WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%';
DELETE FROM sedes                       WHERE id::text LIKE '20200000-0000-4000-8000-0000000006%';

INSERT INTO sedes (id, empresa_id, nombre) VALUES
 ('20200000-0000-4000-8000-000000000601', '20200000-0000-4000-8000-000000000001', 'HU20 Sede A'),
 ('20200000-0000-4000-8000-000000000611', '20200000-0000-4000-8000-000000000002', 'HU20 Sede B');
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('20200000-0000-4000-8000-000000000602', '20200000-0000-4000-8000-000000000001', 'HU20 Área A'),
 ('20200000-0000-4000-8000-000000000612', '20200000-0000-4000-8000-000000000002', 'HU20 Área B');
INSERT INTO puestos (id, empresa_id, nombre, area_id) VALUES
 ('20200000-0000-4000-8000-000000000621', '20200000-0000-4000-8000-000000000001', 'HU20 Operario',     '20200000-0000-4000-8000-000000000602'),
 ('20200000-0000-4000-8000-000000000622', '20200000-0000-4000-8000-000000000001', 'HU20 Electricista', '20200000-0000-4000-8000-000000000602'),
 ('20200000-0000-4000-8000-000000000623', '20200000-0000-4000-8000-000000000001', 'HU20 Ayudante',     '20200000-0000-4000-8000-000000000602'),
 ('20200000-0000-4000-8000-000000000624', '20200000-0000-4000-8000-000000000002', 'HU20 Operario B',   '20200000-0000-4000-8000-000000000612');

UPDATE usuarios SET puesto_id = '20200000-0000-4000-8000-000000000621', area_id = '20200000-0000-4000-8000-000000000602', sede_id = '20200000-0000-4000-8000-000000000601'
 WHERE id = '20200000-0000-4000-8000-000000000104';
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario, puesto_id, area_id, sede_id)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU20', v.email, s.password_hash, 'TRABAJADOR', false, v.usuario, v.puesto::uuid, v.area::uuid, v.sede::uuid
FROM (VALUES
 ('20200000-0000-4000-8000-000000000632', '20200000-0000-4000-8000-000000000001', 'Trabajador A2', 'trab2.a@qa-hu20.test', 'hu20.trab2.a', '20200000-0000-4000-8000-000000000622', '20200000-0000-4000-8000-000000000602', '20200000-0000-4000-8000-000000000601'),
 ('20200000-0000-4000-8000-000000000633', '20200000-0000-4000-8000-000000000002', 'Trabajador B',  'trab.b@qa-hu20.test',  'hu20.trab.b',  '20200000-0000-4000-8000-000000000624', '20200000-0000-4000-8000-000000000612', '20200000-0000-4000-8000-000000000611')
) AS v(id, empresa, nombres, email, usuario, puesto, area, sede)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE id = '20200000-0000-4000-8000-000000000104') s;

-- HU-16: trab.a estuvo antes en «Ayudante» (623) y pasó a «Operario» (621).
INSERT INTO historial_puestos (id, empresa_id, usuario_id, sede_anterior_id, area_anterior_id, puesto_anterior_id, sede_nueva_id, area_nueva_id, puesto_nuevo_id, realizado_por_id)
VALUES ('20200000-0000-4000-8000-000000000641', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000104',
        '20200000-0000-4000-8000-000000000601', '20200000-0000-4000-8000-000000000602', '20200000-0000-4000-8000-000000000623',
        '20200000-0000-4000-8000-000000000601', '20200000-0000-4000-8000-000000000602', '20200000-0000-4000-8000-000000000621',
        '20200000-0000-4000-8000-000000000101');

INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos, estado) VALUES
 ('20200000-0000-4000-8000-000000000651', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'HU20 R2 Publicada · mi puesto',          'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED'),
 ('20200000-0000-4000-8000-000000000652', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'HU20 R2 Borrador · mi puesto',           'Curso QA', 'Seguridad', 30, 3, 'DRAFT'),
 ('20200000-0000-4000-8000-000000000653', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'HU20 R2 Publicada · otro puesto',        'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED'),
 ('20200000-0000-4000-8000-000000000654', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'HU20 R2 Puesto anterior · sin avance',   'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED'),
 ('20200000-0000-4000-8000-000000000655', '20200000-0000-4000-8000-000000000001', '20200000-0000-4000-8000-000000000102', 'HU20 R2 Puesto anterior · con avance',   'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED'),
 ('20200000-0000-4000-8000-000000000656', '20200000-0000-4000-8000-000000000002', '20200000-0000-4000-8000-000000000105', 'HU20 R2 Publicada · empresa B',          'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED');

INSERT INTO materiales_capacitacion (id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, render_estado, render, actualizado_en, empresa_id)
SELECT v.id::uuid, v.curso::uuid, m.creado_por_id, gen_random_uuid(), 'Detalle fino 12.pdf', 'pdf', m.bytes, m.hashes, m.clave_s3 || '#r2-' || right(v.id, 3), 'LISTO', m.metadatos, 'LISTO', m.render, now(), m.empresa_id
FROM (VALUES
 ('20200000-0000-4000-8000-000000000661', '20200000-0000-4000-8000-000000000651', '20200000-0000-4000-8000-000000000301'),
 ('20200000-0000-4000-8000-000000000662', '20200000-0000-4000-8000-000000000652', '20200000-0000-4000-8000-000000000301'),
 ('20200000-0000-4000-8000-000000000663', '20200000-0000-4000-8000-000000000653', '20200000-0000-4000-8000-000000000301'),
 ('20200000-0000-4000-8000-000000000664', '20200000-0000-4000-8000-000000000654', '20200000-0000-4000-8000-000000000301'),
 ('20200000-0000-4000-8000-000000000665', '20200000-0000-4000-8000-000000000655', '20200000-0000-4000-8000-000000000301'),
 ('20200000-0000-4000-8000-000000000666', '20200000-0000-4000-8000-000000000656', '20200000-0000-4000-8000-000000000341')
) AS v(id, curso, origen)
JOIN materiales_capacitacion m ON m.id = v.origen::uuid;

INSERT INTO capsulas (id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en, empresa_id)
SELECT ('20200000-0000-4000-8000-0000000006' || (70 + n))::uuid, ('20200000-0000-4000-8000-0000000006' || (50 + n))::uuid,
       ('20200000-0000-4000-8000-0000000006' || (60 + n))::uuid, c.creado_por_id, 'DIAPOSITIVAS', 'PDF completo', 1, '{"desde":1,"hasta":12}', now(), c.empresa_id
FROM generate_series(1, 6) n JOIN capacitaciones c ON c.id = ('20200000-0000-4000-8000-0000000006' || (50 + n))::uuid;

INSERT INTO asignaciones_capacitacion (id, capacitacion_id, puesto_id, asignado_por_id) VALUES
 ('20200000-0000-4000-8000-000000000691', '20200000-0000-4000-8000-000000000651', '20200000-0000-4000-8000-000000000621', '20200000-0000-4000-8000-000000000101'),
 ('20200000-0000-4000-8000-000000000692', '20200000-0000-4000-8000-000000000652', '20200000-0000-4000-8000-000000000621', '20200000-0000-4000-8000-000000000101'),
 ('20200000-0000-4000-8000-000000000693', '20200000-0000-4000-8000-000000000653', '20200000-0000-4000-8000-000000000622', '20200000-0000-4000-8000-000000000101'),
 ('20200000-0000-4000-8000-000000000694', '20200000-0000-4000-8000-000000000654', '20200000-0000-4000-8000-000000000623', '20200000-0000-4000-8000-000000000101'),
 ('20200000-0000-4000-8000-000000000695', '20200000-0000-4000-8000-000000000655', '20200000-0000-4000-8000-000000000623', '20200000-0000-4000-8000-000000000101'),
 ('20200000-0000-4000-8000-000000000696', '20200000-0000-4000-8000-000000000656', '20200000-0000-4000-8000-000000000624', '20200000-0000-4000-8000-000000000105');

INSERT INTO avances_capacitacion (id, usuario_id, capacitacion_id, capsulas_completadas, iniciado_en, actualizado_en) VALUES
 ('20200000-0000-4000-8000-000000000681', '20200000-0000-4000-8000-000000000104', '20200000-0000-4000-8000-000000000655', 0, now(), now());
COMMIT;
SELECT c.titulo, c.estado, p.nombre AS puesto FROM capacitaciones c JOIN asignaciones_capacitacion a ON a.capacitacion_id = c.id JOIN puestos p ON p.id = a.puesto_id
 WHERE c.id::text LIKE '20200000-0000-4000-8000-0000000006%' ORDER BY c.id;
