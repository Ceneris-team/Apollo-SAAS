-- Fixture QA HT-18 (APO-399): curso publicado con una cápsula JUEGO asignada a un trabajador. Idempotente.
-- psql -v hash="'<hash bcrypt de la clave de prueba>'" < preparar_ht18_fixture.sql
BEGIN;
DELETE FROM asignaciones_capacitacion WHERE capacitacion_id = '39900000-0000-4000-8000-000000000201';
DELETE FROM capsulas WHERE capacitacion_id = '39900000-0000-4000-8000-000000000201';
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('39900000-0000-4000-8000-000000000001', 'QA HT18 SAC', '20399000001', 'qa-ht18', now()) ON CONFLICT DO NOTHING;
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('39900000-0000-4000-8000-000000000011', '39900000-0000-4000-8000-000000000001', 'Operaciones QA') ON CONFLICT DO NOTHING;
INSERT INTO puestos (id, empresa_id, nombre, area_id) VALUES
 ('39900000-0000-4000-8000-000000000012', '39900000-0000-4000-8000-000000000001', 'Operario QA', '39900000-0000-4000-8000-000000000011') ON CONFLICT DO NOTHING;
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario, area_id, puesto_id) VALUES
 ('39900000-0000-4000-8000-000000000101', '39900000-0000-4000-8000-000000000001', 'Trabajador', 'QA HT18', :hash, 'TRABAJADOR', false, 'ht18.trab',
  '39900000-0000-4000-8000-000000000011', '39900000-0000-4000-8000-000000000012')
 ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash;
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos, estado) VALUES
 ('39900000-0000-4000-8000-000000000201', '39900000-0000-4000-8000-000000000001', '39900000-0000-4000-8000-000000000101', 'Inducción con juegos (QA HT18)', 'Curso QA', 'Seguridad', 30, 3, 'PUBLISHED')
 ON CONFLICT DO NOTHING;
INSERT INTO capsulas (id, capacitacion_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en, empresa_id) VALUES
 ('39900000-0000-4000-8000-000000000301', '39900000-0000-4000-8000-000000000201', '39900000-0000-4000-8000-000000000101', 'JUEGO', 'Clasifica las condiciones', 1, '{}', now(), '39900000-0000-4000-8000-000000000001');
INSERT INTO asignaciones_capacitacion (id, capacitacion_id, puesto_id, asignado_por_id) VALUES
 (gen_random_uuid(), '39900000-0000-4000-8000-000000000201', '39900000-0000-4000-8000-000000000012', '39900000-0000-4000-8000-000000000101');
COMMIT;
