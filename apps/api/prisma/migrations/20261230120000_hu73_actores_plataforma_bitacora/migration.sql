-- DEF-271 (HU-73): permite resolver de forma consistente el nombre y usuario del
-- superadministrador en eventos de auditoria_empresas y cambios_limites_empresa cuando
-- consulta un administrador de empresa (bajo RLS), sin exponer usuarios de otras empresas
-- ni credenciales.
CREATE OR REPLACE FUNCTION obtener_actores_plataforma_bitacora(actor_ids UUID[])
RETURNS TABLE (
  id UUID,
  nombres VARCHAR(120),
  apellidos VARCHAR(120),
  usuario VARCHAR(50),
  rol "Rol"
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u."id", u."nombres", u."apellidos", u."usuario", u."rol"
  FROM "usuarios" u
  WHERE u."id" = ANY(actor_ids)
    AND u."rol" = 'SUPERADMIN'
    AND u."empresa_id" IS NULL;
$$;

GRANT EXECUTE ON FUNCTION obtener_actores_plataforma_bitacora(UUID[]) TO PUBLIC;
