-- QA HU-15 (APO-73) R2 · CP-325 ampliado: estado posterior a hu15_areas_puestos y ANTES de
-- 20261210130000_hu15_reparar_puestos_de_otra_area. Se suma a preparar_hu15_migracion.sql.
-- Prefijo 73730000-0000-4000-8000-0000000005xx (empresa B 502, capacitación 551).
BEGIN;
-- Capacitación asignada a los puestos descuadrados (debe copiarse) y avance de mig.t4 (debe conservarse).
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, intentos)
SELECT '73730000-0000-4000-8000-000000000551', '73730000-0000-4000-8000-000000000001', u.id, 'Seguridad QA', 'QA HU15', 'SST', 30, 3
FROM usuarios u WHERE u.usuario = 'mig.t1';
INSERT INTO asignaciones_capacitacion (id, capacitacion_id, puesto_id, fecha_limite, asignado_por_id)
SELECT gen_random_uuid(), '73730000-0000-4000-8000-000000000551', p, DATE '2027-01-31', (SELECT id FROM usuarios WHERE usuario='mig.t1')
FROM unnest(ARRAY['73730000-0000-4000-8000-000000000021','73730000-0000-4000-8000-000000000022']::uuid[]) p;
INSERT INTO avances_capacitacion (id, usuario_id, capacitacion_id, actualizado_en)
SELECT gen_random_uuid(), id, '73730000-0000-4000-8000-000000000551', now() FROM usuarios WHERE usuario = 'mig.t4';
-- Colisión: el nombre que la reparación quiere crear ya existe (debe numerar).
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES
 ('73730000-0000-4000-8000-000000000531','73730000-0000-4000-8000-000000000001','73730000-0000-4000-8000-000000000012','Mayoria 3 a 1 (Mantenimiento)');
-- Puesto inactivo y de nombre largo (120) descuadrados.
INSERT INTO puestos (id, empresa_id, area_id, nombre, activo) VALUES
 ('73730000-0000-4000-8000-000000000532','73730000-0000-4000-8000-000000000001','73730000-0000-4000-8000-000000000011','Inactivo QA', false),
 ('73730000-0000-4000-8000-000000000533','73730000-0000-4000-8000-000000000001','73730000-0000-4000-8000-000000000011', 'Largo ' || repeat('x',114), true);
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, usuario, area_id, puesto_id) VALUES
 (gen_random_uuid(),'73730000-0000-4000-8000-000000000001','T8','Mig','x','TRABAJADOR','mig.t8','73730000-0000-4000-8000-000000000012','73730000-0000-4000-8000-000000000532'),
 (gen_random_uuid(),'73730000-0000-4000-8000-000000000001','T9','Mig','x','TRABAJADOR','mig.t9','73730000-0000-4000-8000-000000000012','73730000-0000-4000-8000-000000000533');
-- Empresa B con el mismo nombre de puesto y su propio descuadre (no debe cruzarse con A).
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES ('73730000-0000-4000-8000-000000000502','QA Migracion B SAC','20737300502','qa-mig-b',now());
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('73730000-0000-4000-8000-000000000511','73730000-0000-4000-8000-000000000502','Operaciones'),
 ('73730000-0000-4000-8000-000000000512','73730000-0000-4000-8000-000000000502','Mantenimiento');
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES
 ('73730000-0000-4000-8000-000000000521','73730000-0000-4000-8000-000000000502','73730000-0000-4000-8000-000000000511','Mayoria 3 a 1');
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, usuario, area_id, puesto_id) VALUES
 (gen_random_uuid(),'73730000-0000-4000-8000-000000000502','B1','Mig','x','TRABAJADOR','migb.t1','73730000-0000-4000-8000-000000000511','73730000-0000-4000-8000-000000000521'),
 (gen_random_uuid(),'73730000-0000-4000-8000-000000000502','B2','Mig','x','TRABAJADOR','migb.t2','73730000-0000-4000-8000-000000000512','73730000-0000-4000-8000-000000000521');
COMMIT;
