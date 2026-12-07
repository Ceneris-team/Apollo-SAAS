-- Fixture QA HT-08 (APO-351). Empresa A (a la que se le cambia el tema) y B (control de aislamiento).
--   docker exec -i apollo-qa-db psql -U apollo -d apo351_ht08 -v ON_ERROR_STOP=1 -v su="'<usuario superadmin QA>'" < preparar_ht08_fixture.sql
-- Los usuarios reutilizan el hash del superadmin QA (no se crean secretos).
BEGIN;
INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES
 ('35135100-0000-4000-8000-000000000001', 'QA HT08 Empresa A SAC', '20351350001', 'qa-ht08-a', now()),
 ('35135100-0000-4000-8000-000000000002', 'QA HT08 Empresa B SAC', '20351350002', 'qa-ht08-b', now())
ON CONFLICT (id) DO UPDATE SET color_primario = NULL, color_acento = NULL;
INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario, activo)
SELECT v.id::uuid, v.empresa::uuid, v.nombres, 'QA HT08', s.password_hash, v.rol::"Rol", false, v.usuario, true
FROM (VALUES
 ('35135100-0000-4000-8000-000000000101', '35135100-0000-4000-8000-000000000001', 'Admin A', 'ADMINISTRADOR_EMPRESA', 'ht08.admin.a'),
 ('35135100-0000-4000-8000-000000000102', '35135100-0000-4000-8000-000000000001', 'Supervisor A', 'SUPERVISOR', 'ht08.sup.a'),
 ('35135100-0000-4000-8000-000000000103', '35135100-0000-4000-8000-000000000001', 'Trabajador A', 'TRABAJADOR', 'ht08.trab.a'),
 ('35135100-0000-4000-8000-000000000104', '35135100-0000-4000-8000-000000000002', 'Admin B', 'ADMINISTRADOR_EMPRESA', 'ht08.admin.b')
) AS v(id, empresa, nombres, rol, usuario)
CROSS JOIN (SELECT password_hash FROM usuarios WHERE rol = 'SUPERADMIN' AND usuario = :su) s
ON CONFLICT (id) DO NOTHING;
COMMIT;
SELECT usuario, rol FROM usuarios WHERE empresa_id::text LIKE '35135100-%' ORDER BY id;
