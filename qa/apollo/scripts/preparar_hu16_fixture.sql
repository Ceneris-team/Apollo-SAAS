-- Fixture QA HU-16 (APO-78 / APO-485). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo_hu16 -v ON_ERROR_STOP=1 < preparar_hu16_fixture.sql
-- Contraseña de todos los usuarios QA: valor de prueba local (bcrypt abajo), solo en la base aislada apollo_hu16.
-- Prefijo de ids: 16160000-0000-4000-8000-…  (0xx catálogos · 1xx usuarios · 2xx capacitaciones · 3xx asignaciones · 4xx avances · 5xx masivo)
BEGIN;
DELETE FROM notificaciones WHERE empresa_id::text LIKE '16160000-%';
ALTER TABLE historial_puestos DISABLE TRIGGER historial_puestos_sin_cambios;
DELETE FROM historial_puestos WHERE empresa_id::text LIKE '16160000-%';
ALTER TABLE historial_puestos ENABLE TRIGGER historial_puestos_sin_cambios;
DELETE FROM avances_capacitacion WHERE usuario_id IN (SELECT id FROM usuarios WHERE empresa_id::text LIKE '16160000-%');
DELETE FROM asignaciones_capacitacion WHERE puesto_id::text LIKE '16160000-%';
DELETE FROM capsulas WHERE capacitacion_id IN (SELECT id FROM capacitaciones WHERE empresa_id::text LIKE '16160000-%');
DELETE FROM capacitaciones WHERE empresa_id::text LIKE '16160000-%';
DELETE FROM usuarios WHERE empresa_id::text LIKE '16160000-%';
DELETE FROM puestos WHERE id::text LIKE '16160000-%';
DELETE FROM areas WHERE id::text LIKE '16160000-%';
DELETE FROM sedes WHERE id::text LIKE '16160000-%';
DELETE FROM empresas WHERE id::text LIKE '16160000-%';

CREATE TEMP TABLE hoy_lima AS SELECT (now() AT TIME ZONE 'America/Lima')::date AS d;
CREATE TEMP TABLE pw AS SELECT '$2b$10$4kUSRHdgE2LgJ6kOd.WNJeHDegAu.s5LtoRjYKK5sn.hmMAnQEDzq'::text AS h;

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('16160000-0000-4000-8000-000000000001', 'QA HU16 Empresa A SAC', '20161600001', 'qa-hu16-a', now()),
 ('16160000-0000-4000-8000-000000000002', 'QA HU16 Empresa B SAC', '20161600002', 'qa-hu16-b', now());
INSERT INTO sedes (id, empresa_id, nombre) VALUES
 ('16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000001', 'Sede Lima'),
 ('16160000-0000-4000-8000-000000000032', '16160000-0000-4000-8000-000000000001', 'Sede Cusco'),
 ('16160000-0000-4000-8000-000000000033', '16160000-0000-4000-8000-000000000002', 'Sede B');
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('16160000-0000-4000-8000-000000000011', '16160000-0000-4000-8000-000000000001', 'Operaciones'),
 ('16160000-0000-4000-8000-000000000012', '16160000-0000-4000-8000-000000000001', 'Mantenimiento'),
 ('16160000-0000-4000-8000-000000000013', '16160000-0000-4000-8000-000000000002', 'Operaciones B');
-- P21 Operario · P22 Electricista · P23 Almacenero · P24 Vigilante (sin asignaciones) · P25 Operario B
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES
 ('16160000-0000-4000-8000-000000000021', '16160000-0000-4000-8000-000000000001', '16160000-0000-4000-8000-000000000011', 'Operario de planta'),
 ('16160000-0000-4000-8000-000000000022', '16160000-0000-4000-8000-000000000001', '16160000-0000-4000-8000-000000000012', 'Electricista'),
 ('16160000-0000-4000-8000-000000000023', '16160000-0000-4000-8000-000000000001', '16160000-0000-4000-8000-000000000011', 'Almacenero'),
 ('16160000-0000-4000-8000-000000000024', '16160000-0000-4000-8000-000000000001', '16160000-0000-4000-8000-000000000011', 'Vigilante'),
 ('16160000-0000-4000-8000-000000000025', '16160000-0000-4000-8000-000000000002', '16160000-0000-4000-8000-000000000013', 'Operario B');

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario, sede_id, area_id, puesto_id, activo)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU16', NULL, pw.h, v.rol::"Rol", false, v.usuario, v.sede::uuid, v.area::uuid, v.puesto::uuid, v.activo
FROM pw, (VALUES
 ('16160000-0000-4000-8000-000000000101', '16160000-0000-4000-8000-000000000001', 'Admin A',      'ADMINISTRADOR_EMPRESA', 'hu16.admin.a', NULL, NULL, NULL, true),
 ('16160000-0000-4000-8000-000000000102', '16160000-0000-4000-8000-000000000001', 'Supervisor A', 'SUPERVISOR',            'hu16.sup.a',   '16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000011', NULL, true),
 ('16160000-0000-4000-8000-000000000103', '16160000-0000-4000-8000-000000000001', 'Rosa',         'TRABAJADOR', 'hu16.rosa',   '16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000011', '16160000-0000-4000-8000-000000000021', true),
 ('16160000-0000-4000-8000-000000000104', '16160000-0000-4000-8000-000000000001', 'Luis',         'TRABAJADOR', 'hu16.luis',   '16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000011', '16160000-0000-4000-8000-000000000021', true),
 ('16160000-0000-4000-8000-000000000105', '16160000-0000-4000-8000-000000000001', 'Marta',        'TRABAJADOR', 'hu16.marta',  '16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000011', '16160000-0000-4000-8000-000000000021', true),
 ('16160000-0000-4000-8000-000000000106', '16160000-0000-4000-8000-000000000001', 'Pedro',        'TRABAJADOR', 'hu16.pedro',  '16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000011', '16160000-0000-4000-8000-000000000023', true),
 ('16160000-0000-4000-8000-000000000107', '16160000-0000-4000-8000-000000000001', 'Inactivo',     'TRABAJADOR', 'hu16.inactivo','16160000-0000-4000-8000-000000000031', '16160000-0000-4000-8000-000000000011', '16160000-0000-4000-8000-000000000021', false),
 ('16160000-0000-4000-8000-000000000108', '16160000-0000-4000-8000-000000000002', 'Admin B',      'ADMINISTRADOR_EMPRESA', 'hu16.admin.b', NULL, NULL, NULL, true),
 ('16160000-0000-4000-8000-000000000109', '16160000-0000-4000-8000-000000000002', 'Jorge',        'TRABAJADOR', 'hu16.jorge',  '16160000-0000-4000-8000-000000000033', '16160000-0000-4000-8000-000000000013', '16160000-0000-4000-8000-000000000025', true)
) AS v(id, empresa, nombres, rol, usuario, sede, area, puesto, activo);

-- 205 vigilantes para el cambio masivo (límite 200).
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario, sede_id, area_id, puesto_id)
SELECT ('16160000-0000-4000-8000-000000000' || lpad((500 + n)::text, 3, '0'))::uuid, '16160000-0000-4000-8000-000000000001'::uuid,
       'Masivo' || lpad(n::text, 3, '0'), 'QA HU16', NULL, pw.h, 'TRABAJADOR'::"Rol", false, 'hu16.masivo' || lpad(n::text, 3, '0'),
       '16160000-0000-4000-8000-000000000031'::uuid, '16160000-0000-4000-8000-000000000011'::uuid, '16160000-0000-4000-8000-000000000024'::uuid
FROM pw, generate_series(1, 205) n;

-- Capacitaciones de A (nota mínima 14, 3 intentos).
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, nota_minima, intentos, estado)
SELECT ('16160000-0000-4000-8000-000000000' || v.n)::uuid, ('16160000-0000-4000-8000-00000000000' || v.e)::uuid,
       CASE v.e WHEN '1' THEN '16160000-0000-4000-8000-000000000101'::uuid ELSE '16160000-0000-4000-8000-000000000108'::uuid END,
       v.titulo, 'Curso QA HU-16', 'Seguridad', 30, 14, 3, v.estado::"EstadoCapacitacion"
FROM (VALUES
 ('201', '1', 'HU16 Solo Operario en curso',            'PUBLISHED'),
 ('202', '1', 'HU16 Solo Operario sin intentos',        'PUBLISHED'),
 ('203', '1', 'HU16 Solo Operario nunca empezada',      'PUBLISHED'),
 ('204', '1', 'HU16 Solo Operario aprobada',            'PUBLISHED'),
 ('205', '1', 'HU16 Común en curso',                    'PUBLISHED'),
 ('206', '1', 'HU16 Nueva Electricista vencida',        'PUBLISHED'),
 ('207', '1', 'HU16 Nueva Electricista sin fecha',      'PUBLISHED'),
 ('208', '1', 'HU16 Nueva Electricista en 10 días',     'PUBLISHED'),
 ('209', '1', 'HU16 Electricista borrador',             'DRAFT'),
 ('210', '1', 'HU16 Común aprobada',                    'PUBLISHED'),
 ('211', '2', 'HU16 Curso de la empresa B',             'PUBLISHED'),
 ('212', '1', 'HU16 Solo Operario aprobada y archivada','PUBLISHED')
) AS v(n, e, titulo, estado);
INSERT INTO capsulas (id, empresa_id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en)
SELECT gen_random_uuid(), c.empresa_id, c.id, NULL, c.creado_por_id, 'JUEGO', 'Cápsula ' || n, n, '{}'::jsonb, now()
FROM capacitaciones c CROSS JOIN generate_series(1, 4) n WHERE c.id::text LIKE '16160000-%';

-- Asignaciones por puesto (fecha límite relativa a hoy en Lima).
INSERT INTO asignaciones_capacitacion (id, capacitacion_id, puesto_id, fecha_limite, asignado_por_id)
SELECT ('16160000-0000-4000-8000-000000000' || v.n)::uuid, ('16160000-0000-4000-8000-000000000' || v.cap)::uuid,
       ('16160000-0000-4000-8000-0000000000' || v.p)::uuid, CASE WHEN v.dias IS NULL THEN NULL ELSE h.d + v.dias END,
       CASE v.p WHEN '25' THEN '16160000-0000-4000-8000-000000000108'::uuid ELSE '16160000-0000-4000-8000-000000000101'::uuid END
FROM (VALUES
 ('301','201','21', 5),  ('302','202','21', 5),  ('303','203','21', 5), ('304','204','21', 5), ('305','205','21', 3),
 ('306','205','22', 12), ('307','206','22', -5), ('308','207','22', NULL), ('309','208','22', 10), ('310','209','22', 4),
 ('311','210','21', 8),  ('312','210','22', 8),  ('313','211','25', 2), ('314','212','21', 5)
) AS v(n, cap, p, dias) CROSS JOIN hoy_lima h;

-- Avances de los tres operarios (Rosa 103, Luis 104, Marta 105) y del inactivo (107): mismo panorama.
INSERT INTO avances_capacitacion (id, usuario_id, capacitacion_id, capsulas_completadas, mejor_nota, intentos_usados, iniciado_en, aprobado_en, actualizado_en)
SELECT gen_random_uuid(), u.id, ('16160000-0000-4000-8000-000000000' || v.cap)::uuid, v.caps, v.nota, v.intentos, now() - interval '48 hours',
       CASE WHEN v.aprob THEN now() - interval '10 days' END, now() - interval '2 hours'
FROM (VALUES
 ('201', 2, NULL::float8, 0, false),  -- en curso 2/4
 ('202', 4, 9::float8,   3, false),    -- sin intentos
 ('204', 4, 17::float8,  1, true),     -- aprobada
 ('205', 1, NULL::float8, 0, false),  -- en curso, común a ambos puestos
 ('210', 4, 15::float8,  1, true),     -- aprobada común
 ('212', 4, 18::float8,  1, true)      -- aprobada (luego se archiva)
) AS v(cap, caps, nota, intentos, aprob)
CROSS JOIN (SELECT id FROM usuarios WHERE id::text IN
  ('16160000-0000-4000-8000-000000000103','16160000-0000-4000-8000-000000000104','16160000-0000-4000-8000-000000000105','16160000-0000-4000-8000-000000000107')) u;
COMMIT;
SELECT u.usuario, u.rol, e.subdominio, coalesce(p.nombre, '—') AS puesto FROM usuarios u JOIN empresas e ON e.id = u.empresa_id LEFT JOIN puestos p ON p.id = u.puesto_id
WHERE u.id::text LIKE '16160000-%' AND u.usuario NOT LIKE 'hu16.masivo%' ORDER BY 1;
