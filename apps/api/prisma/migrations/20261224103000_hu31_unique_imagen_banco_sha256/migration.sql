-- DEF-218: eliminar posibles duplicados históricos conservando el registro más antiguo por (empresa_id, sha256).
DELETE FROM "imagenes_banco" a
USING "imagenes_banco" b
WHERE a."empresa_id" = b."empresa_id"
  AND a."sha256" = b."sha256"
  AND (a."creado_en" > b."creado_en" OR (a."creado_en" = b."creado_en" AND a."id" > b."id"));

DROP INDEX IF EXISTS "imagenes_banco_empresa_id_sha256_idx";

CREATE UNIQUE INDEX "imagenes_banco_empresa_id_sha256_key"
  ON "imagenes_banco"("empresa_id", "sha256");
