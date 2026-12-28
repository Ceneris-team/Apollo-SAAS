-- DEF-218 y DEF-227: antes de eliminar duplicados históricos por (empresa_id, sha256),
-- redirigir en juegos_revisiones.contenido->'assets' cualquier referencia al registro
-- duplicado hacia el registro más antiguo que se conserva.
WITH duplicados AS (
  SELECT
    a."id" AS eliminado_id,
    FIRST_VALUE(a."id") OVER (
      PARTITION BY a."empresa_id", a."sha256"
      ORDER BY a."creado_en" ASC, a."id" ASC
    ) AS conservado_id
  FROM "imagenes_banco" a
),
reemplazos AS (
  SELECT eliminado_id, conservado_id
  FROM duplicados
  WHERE eliminado_id <> conservado_id
)
UPDATE "juegos_revisiones" jr
SET "contenido" = jsonb_set(
  jr."contenido",
  '{assets}',
  (
    SELECT jsonb_object_agg(
      kv.key,
      COALESCE(
        (
          SELECT to_jsonb(
            replace(
              kv.val,
              '/api/imagenes-banco/' || r.eliminado_id::text,
              '/api/imagenes-banco/' || r.conservado_id::text
            )
          )
          FROM reemplazos r
          WHERE kv.val = '/api/imagenes-banco/' || r.eliminado_id::text
             OR kv.val LIKE '/api/imagenes-banco/' || r.eliminado_id::text || '?%'
          LIMIT 1
        ),
        to_jsonb(kv.val)
      )
    )
    FROM jsonb_each_text(jr."contenido"->'assets') AS kv(key, val)
  )
)
WHERE jr."contenido" ? 'assets'
  AND jsonb_typeof(jr."contenido"->'assets') = 'object'
  AND EXISTS (
    SELECT 1
    FROM jsonb_each_text(jr."contenido"->'assets') AS kv(key, val)
    JOIN reemplazos r
      ON kv.val = '/api/imagenes-banco/' || r.eliminado_id::text
      OR kv.val LIKE '/api/imagenes-banco/' || r.eliminado_id::text || '?%'
  );

-- DEF-218: eliminar posibles duplicados históricos conservando el registro más antiguo por (empresa_id, sha256).
DELETE FROM "imagenes_banco" a
USING "imagenes_banco" b
WHERE a."empresa_id" = b."empresa_id"
  AND a."sha256" = b."sha256"
  AND (a."creado_en" > b."creado_en" OR (a."creado_en" = b."creado_en" AND a."id" > b."id"));

DROP INDEX IF EXISTS "imagenes_banco_empresa_id_sha256_idx";

CREATE UNIQUE INDEX "imagenes_banco_empresa_id_sha256_key"
  ON "imagenes_banco"("empresa_id", "sha256");
