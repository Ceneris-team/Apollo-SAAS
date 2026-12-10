-- Fixture QA HU-44 (APO-203). Idempotente. Uso:
--   docker exec -i apollo-qa-db psql -U apollo -d apollo -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_hu44_r3_fixture.sql
-- Los usuarios reutilizan el hash de contraseña del superadmin QA (no se crean secretos nuevos).
-- Las fechas límite son relativas a la fecha de hoy en Lima, para que la urgencia (CA2) sea reproducible cualquier día.
-- Prefijo de ids: 44440000-0000-4000-8000-…  (0xx empresa/área/puesto · 1xx usuarios · 2xx capacitaciones · 3xx asignaciones · 4xx avances)
BEGIN;
-- Borra también lo que el seed:hu44 del dev haya creado dentro de las empresas QA (CP-263).
DELETE FROM avances_capacitacion WHERE id::text LIKE '44440000-%' OR usuario_id IN (SELECT id FROM usuarios WHERE empresa_id::text LIKE '44440000-%')
  OR capacitacion_id IN (SELECT id FROM capacitaciones WHERE empresa_id::text LIKE '44440000-%');
DELETE FROM asignaciones_capacitacion WHERE id::text LIKE '44440000-%' OR puesto_id::text LIKE '44440000-%';
DELETE FROM capsulas WHERE capacitacion_id IN (SELECT id FROM capacitaciones WHERE empresa_id::text LIKE '44440000-%');
DELETE FROM capacitaciones WHERE empresa_id::text LIKE '44440000-%';
-- R3: HU-16 agregó historial_puestos (FK a usuarios y puestos) y HT-05 sedes con empresa.
-- El trigger de HU-16 la hace de solo inserción: se suspende solo para limpiar las filas QA (base local).
ALTER TABLE historial_puestos DISABLE TRIGGER historial_puestos_sin_cambios;
DELETE FROM historial_puestos WHERE empresa_id::text LIKE '44440000-%';
ALTER TABLE historial_puestos ENABLE TRIGGER historial_puestos_sin_cambios;
DELETE FROM usuarios WHERE empresa_id::text LIKE '44440000-%';
DELETE FROM sedes WHERE empresa_id::text LIKE '44440000-%';
DELETE FROM puestos WHERE id::text LIKE '44440000-%';
DELETE FROM areas WHERE id::text LIKE '44440000-%';
DELETE FROM empresas WHERE id::text LIKE '44440000-%';

CREATE TEMP TABLE hoy_lima AS SELECT (now() AT TIME ZONE 'America/Lima')::date AS d;

INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('44440000-0000-4000-8000-000000000001', 'QA HU44 Empresa A SAC', '20444400001', 'qa-hu44-a', now()),
 ('44440000-0000-4000-8000-000000000002', 'QA HU44 Empresa B SAC', '20444400002', 'qa-hu44-b', now());
INSERT INTO areas (id, empresa_id, nombre) VALUES
 ('44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000001', 'Operaciones'),
 ('44440000-0000-4000-8000-000000000012', '44440000-0000-4000-8000-000000000002', 'Operaciones B');
-- P1 Operario (lista completa) · P2 Electricista (cambio de puesto) · P3 Almacenero (al día) · P4 Vigilante (sin asignaciones) · P5 Operario B
INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES
 ('44440000-0000-4000-8000-000000000021', '44440000-0000-4000-8000-000000000001', '44440000-0000-4000-8000-000000000011', 'Operario de planta'),
 ('44440000-0000-4000-8000-000000000022', '44440000-0000-4000-8000-000000000001', '44440000-0000-4000-8000-000000000011', 'Electricista'),
 ('44440000-0000-4000-8000-000000000023', '44440000-0000-4000-8000-000000000001', '44440000-0000-4000-8000-000000000011', 'Almacenero'),
 ('44440000-0000-4000-8000-000000000024', '44440000-0000-4000-8000-000000000001', '44440000-0000-4000-8000-000000000011', 'Vigilante'),
 ('44440000-0000-4000-8000-000000000025', '44440000-0000-4000-8000-000000000002', '44440000-0000-4000-8000-000000000012', 'Operario B');

INSERT INTO usuarios (id, empresa_id, nombres, apellidos, email, password_hash, rol, debe_cambiar_password, usuario, area_id, puesto_id)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HU44', NULL, s.password_hash, v.rol::"Rol", false, v.usuario, v.area::uuid, v.puesto::uuid
FROM (VALUES
 ('44440000-0000-4000-8000-000000000101', '44440000-0000-4000-8000-000000000001', 'Admin A',      'ADMINISTRADOR_EMPRESA', 'hu44.admin.a', NULL, NULL),
 ('44440000-0000-4000-8000-000000000102', '44440000-0000-4000-8000-000000000001', 'Supervisor A', 'SUPERVISOR',            'hu44.sup.a',   NULL, NULL),
 ('44440000-0000-4000-8000-000000000103', '44440000-0000-4000-8000-000000000001', 'Rosa',         'TRABAJADOR', 'hu44.t1.operario',  '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000021'),
 ('44440000-0000-4000-8000-000000000104', '44440000-0000-4000-8000-000000000001', 'Luis',         'TRABAJADOR', 'hu44.t2.cambio',    '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000022'),
 ('44440000-0000-4000-8000-000000000105', '44440000-0000-4000-8000-000000000001', 'Ana',          'TRABAJADOR', 'hu44.t3.sinpuesto', NULL, NULL),
 ('44440000-0000-4000-8000-000000000106', '44440000-0000-4000-8000-000000000001', 'Pedro',        'TRABAJADOR', 'hu44.t4.aldia',     '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000023'),
 ('44440000-0000-4000-8000-000000000107', '44440000-0000-4000-8000-000000000001', 'Carla',        'TRABAJADOR', 'hu44.t5.vacio',     '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000024'),
 ('44440000-0000-4000-8000-000000000108', '44440000-0000-4000-8000-000000000002', 'Admin B',      'ADMINISTRADOR_EMPRESA', 'hu44.admin.b', NULL, NULL),
 ('44440000-0000-4000-8000-000000000109', '44440000-0000-4000-8000-000000000002', 'Jorge',        'TRABAJADOR', 'hu44.tb.operario',  '44440000-0000-4000-8000-000000000012', '44440000-0000-4000-8000-000000000025'),
 ('44440000-0000-4000-8000-000000000110', '44440000-0000-4000-8000-000000000001', 'Marta',        'TRABAJADOR', 'hu44.t6.operario2', '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000021')
) AS v(id, empresa, nombres, rol, usuario, area, puesto)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s;

-- R3 · HU-16: Luis (104) pasó de Operario de planta (021) a Electricista (022) hace 30 días, como lo registra
-- la pantalla de cambio de puesto. Sin esta fila el historial no tiene antecedente (regla de DEF-22).
INSERT INTO sedes (id, empresa_id, nombre) VALUES ('44440000-0000-4000-8000-000000000031', '44440000-0000-4000-8000-000000000001', 'Sede QA HU44');
INSERT INTO historial_puestos (id, empresa_id, usuario_id, sede_anterior_id, area_anterior_id, puesto_anterior_id, sede_nueva_id, area_nueva_id, puesto_nuevo_id, realizado_por_id, realizado_en)
VALUES ('44440000-0000-4000-8000-000000000501', '44440000-0000-4000-8000-000000000001', '44440000-0000-4000-8000-000000000104',
 '44440000-0000-4000-8000-000000000031', '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000021',
 '44440000-0000-4000-8000-000000000031', '44440000-0000-4000-8000-000000000011', '44440000-0000-4000-8000-000000000022',
 '44440000-0000-4000-8000-000000000101', now() - interval '30 days');

-- Capacitaciones: nota mínima 14/20 y 3 intentos (salvo 214, que no tiene cápsulas).
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, nota_minima, intentos, estado)
SELECT ('44440000-0000-4000-8000-000000000' || v.n)::uuid, ('44440000-0000-4000-8000-00000000000' || v.e)::uuid,
       CASE v.e WHEN '1' THEN '44440000-0000-4000-8000-000000000101'::uuid ELSE '44440000-0000-4000-8000-000000000108'::uuid END,
       v.titulo, 'Curso QA HU-44', v.cat, v.dur, 14, 3, v.estado::"EstadoCapacitacion"
FROM (VALUES
 ('201', '1', 'HU44 Pendiente vencida hace 2 días', 'Seguridad', 30, 'PUBLISHED'),
 ('202', '1', 'HU44 Pendiente vence hoy',            'Seguridad', 45, 'PUBLISHED'),
 ('203', '1', 'HU44 Pendiente vence en 7 días',      'Calidad',   60, 'PUBLISHED'),
 ('204', '1', 'HU44 Pendiente vence en 8 días',      'Calidad',   90, 'PUBLISHED'),
 ('205', '1', 'HU44 Pendiente sin fecha límite',     'Ambiental', 20, 'PUBLISHED'),
 ('206', '1', 'HU44 En curso 50 % vence en 3 días',  'Seguridad', 30, 'PUBLISHED'),
 ('207', '1', 'HU44 Desaprobada 10 con intentos',    'Seguridad', 30, 'PUBLISHED'),
 ('208', '1', 'HU44 Sin intentos vence en 5 días',   'Seguridad', 30, 'PUBLISHED'),
 ('209', '1', 'HU44 Aprobada con 14 exacto',         'Seguridad', 30, 'PUBLISHED'),
 ('210', '1', 'HU44 Aprobada con 18.5',              'Seguridad', 30, 'PUBLISHED'),
 ('211', '1', 'HU44 Borrador asignado',              'Seguridad', 30, 'DRAFT'),
 ('212', '1', 'HU44 En revisión asignada',           'Seguridad', 30, 'IN_REVIEW'),
 ('213', '1', 'HU44 Aprobada por revisor no publicada', 'Seguridad', 30, 'APPROVED'),
 ('214', '1', 'HU44 Sin cápsulas',                   'Seguridad', 30, 'PUBLISHED'),
 ('215', '1', 'HU44 En curso cápsulas excedidas',    'Seguridad', 30, 'PUBLISHED'),
 ('216', '2', 'HU44 Empresa B asignada a puesto A',  'Seguridad', 30, 'PUBLISHED'),
 ('217', '1', 'HU44 Solo Electricista',              'Eléctrica', 30, 'PUBLISHED'),
 ('218', '1', 'HU44 Operario en curso (ex puesto)',  'Seguridad', 30, 'PUBLISHED'),
 ('219', '1', 'HU44 Operario aprobada (ex puesto)',  'Seguridad', 30, 'PUBLISHED'),
 ('220', '2', 'HU44 Curso de la empresa B',          'Seguridad', 30, 'PUBLISHED'),
 ('221', '1', 'HU44 Almacén aprobada',               'Logística', 30, 'PUBLISHED'),
 ('222', '1', 'HU44 Común Operario y Electricista',  'Seguridad', 30, 'PUBLISHED')
) AS v(n, e, titulo, cat, dur, estado);

-- 4 cápsulas de juego por capacitación (214 no tiene ninguna).
-- R3: HT-05 exige empresa_id en cápsulas.
INSERT INTO capsulas (id, empresa_id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en)
SELECT gen_random_uuid(), c.empresa_id, c.id, NULL, c.creado_por_id, 'JUEGO', 'Cápsula ' || n, n, '{}'::jsonb, now()
FROM capacitaciones c CROSS JOIN generate_series(1, 4) n
WHERE c.id::text LIKE '44440000-%' AND c.id <> '44440000-0000-4000-8000-000000000214';

-- Asignaciones (fecha límite = hoy en Lima + días; NULL = sin fecha).
INSERT INTO asignaciones_capacitacion (id, capacitacion_id, puesto_id, fecha_limite, asignado_por_id)
SELECT ('44440000-0000-4000-8000-000000000' || v.n)::uuid, ('44440000-0000-4000-8000-000000000' || v.cap)::uuid,
       ('44440000-0000-4000-8000-0000000000' || v.p)::uuid, CASE WHEN v.dias IS NULL THEN NULL ELSE h.d + v.dias END,
       CASE v.p WHEN '25' THEN '44440000-0000-4000-8000-000000000108'::uuid ELSE '44440000-0000-4000-8000-000000000101'::uuid END
FROM (VALUES
 ('301', '201', '21', -2), ('302', '202', '21', 0), ('303', '203', '21', 7), ('304', '204', '21', 8), ('305', '205', '21', NULL),
 ('306', '206', '21', 3), ('307', '207', '21', 1), ('308', '208', '21', 5), ('309', '209', '21', -10), ('310', '210', '21', 20),
 ('311', '211', '21', 2), ('312', '212', '21', 2), ('313', '213', '21', 2), ('314', '214', '21', 30), ('315', '215', '21', 15),
 ('316', '216', '21', 2), ('317', '217', '22', 4), ('318', '218', '21', 6), ('319', '219', '21', 9), ('320', '220', '25', 1),
 ('321', '221', '23', 3), ('322', '222', '21', 12), ('323', '222', '22', 12)
) AS v(n, cap, p, dias) CROSS JOIN hoy_lima h;

-- Avances. T1 = 103 (Operario) · T2 = 104 (Electricista, antes Operario) · T3 = 105 (sin puesto) · T4 = 106 (al día) · TB = 109 (empresa B)
INSERT INTO avances_capacitacion (id, usuario_id, capacitacion_id, capsulas_completadas, mejor_nota, intentos_usados, iniciado_en, aprobado_en, actualizado_en)
SELECT ('44440000-0000-4000-8000-000000000' || v.n)::uuid, ('44440000-0000-4000-8000-000000000' || v.u)::uuid, ('44440000-0000-4000-8000-000000000' || v.cap)::uuid,
       v.caps, v.nota, v.intentos, CASE WHEN v.inicio IS NULL THEN NULL ELSE now() - make_interval(hours => v.inicio) END,
       CASE WHEN v.aprob IS NULL THEN NULL ELSE now() - make_interval(days => v.aprob) END,
       now() - make_interval(hours => v.act)
FROM (VALUES
 ('401', '103', '206', 2, NULL::float8, 0, 48, NULL, 1),     -- en curso 2/4, tocada hace 1 h → «Continúa donde lo dejaste»
 ('402', '103', '207', 4, 10, 1, 120, NULL, 24),             -- desaprobada con 2 intentos más
 ('403', '103', '208', 4, 9, 3, 200, NULL, 30),              -- sin intentos
 ('404', '103', '209', 4, 14, 1, 400, 12, 290),              -- aprobada con la nota mínima exacta
 ('405', '103', '210', 3, 18.5, 2, 300, 2, 48),              -- aprobada (cápsulas atrás: debe verse 100 %)
 ('406', '103', '215', 9, NULL, 0, 60, NULL, 48),            -- cápsulas registradas > total
 ('407', '103', '217', 2, 16, 1, 60, 1, 24),                 -- aprobada de OTRO puesto, nunca fue suyo
 ('408', '103', '211', 4, 18, 1, 60, 1, 24),                 -- aprobada de un borrador asignado
 ('411', '104', '218', 3, NULL, 0, 50, NULL, 2),             -- en curso del puesto anterior → no debe verse
 ('412', '104', '219', 4, 17, 1, 500, 20, 480),              -- aprobada del puesto anterior → historial
 ('413', '104', '222', 4, 15, 1, 300, 5, 120),               -- aprobada, asignada a los dos puestos → una sola vez
 ('421', '105', '219', 4, 16, 1, 500, 30, 720),              -- sin puesto, con una aprobada → historial
 ('431', '106', '221', 4, 19, 1, 100, 3, 72),                -- al día
 ('441', '109', '201', 2, NULL, 0, 10, NULL, 3),             -- empresa B con avance en curso A → no debe verse
 ('442', '109', '220', 1, NULL, 0, 10, NULL, 3)              -- su propia capacitación, en curso
) AS v(n, u, cap, caps, nota, intentos, inicio, aprob, act);
COMMIT;
SELECT u.usuario, u.rol, e.subdominio, coalesce(p.nombre, '—') FROM usuarios u JOIN empresas e ON e.id = u.empresa_id LEFT JOIN puestos p ON p.id = u.puesto_id WHERE u.id::text LIKE '44440000-%' ORDER BY 1;
