-- DEF-218 y DEF-227: antes de eliminar duplicados históricos por (empresa_id, sha256),
-- redirigir en juegos_revisiones.contenido cualquier referencia al registro duplicado
-- (en assets o en piezas/opciones del juego, con o sin ?tamano=movil) hacia el registro
-- más antiguo que se conserva.
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    WITH duplicados AS (
      SELECT
        a."id" AS eliminado_id,
        FIRST_VALUE(a."id") OVER (
          PARTITION BY a."empresa_id", a."sha256"
          ORDER BY a."creado_en" ASC, a."id" ASC
        ) AS conservado_id
      FROM "imagenes_banco" a
    )
    SELECT eliminado_id, conservado_id
    FROM duplicados
    WHERE eliminado_id <> conservado_id
  LOOP
    UPDATE "juegos_revisiones"
    SET "contenido" = replace(
      "contenido"::text,
      '/api/imagenes-banco/' || rec.eliminado_id::text,
      '/api/imagenes-banco/' || rec.conservado_id::text
    )::jsonb
    WHERE "contenido"::text LIKE '%/api/imagenes-banco/' || rec.eliminado_id::text || '%';
  END LOOP;
END $$;

-- DEF-218: eliminar posibles duplicados históricos conservando el registro más antiguo por (empresa_id, sha256).
DELETE FROM "imagenes_banco" a
USING "imagenes_banco" b
WHERE a."empresa_id" = b."empresa_id"
  AND a."sha256" = b."sha256"
  AND (a."creado_en" > b."creado_en" OR (a."creado_en" = b."creado_en" AND a."id" > b."id"));

DROP INDEX IF EXISTS "imagenes_banco_empresa_id_sha256_idx";

CREATE UNIQUE INDEX "imagenes_banco_empresa_id_sha256_key"
  ON "imagenes_banco"("empresa_id", "sha256");
