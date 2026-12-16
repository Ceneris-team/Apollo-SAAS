BEGIN;

-- Todas estas tablas conservan sus políticas RLS. La migración debe recorrer
-- todas las empresas para trasladar los firmantes existentes al catálogo.
SELECT set_config('app.is_platform', 'true', true);

ALTER TABLE "firmas_certificado" ALTER COLUMN "imagen" DROP NOT NULL;
ALTER TABLE "firmantes_certificado" ADD COLUMN "firma_id" UUID;

CREATE TEMP TABLE "firmantes_por_migrar" ON COMMIT DROP AS
SELECT f."id", f."empresa_id", f."nombre", COALESCE(f."cargo", '') AS "cargo",
       i."png" AS "imagen", existente."id" AS "firma_existente",
       COALESCE(existente."id", gen_random_uuid()) AS "firma_id"
FROM "firmantes_certificado" f
LEFT JOIN "imagenes_firma" i
  ON i."empresa_id" = f."empresa_id" AND i."sha256" = f."imagen_sha256"
LEFT JOIN LATERAL (
  SELECT c."id" FROM "firmas_certificado" c
  WHERE c."empresa_id" = f."empresa_id" AND c."nombre" = f."nombre"
    AND c."cargo" = COALESCE(f."cargo", '') AND c."imagen" IS NOT DISTINCT FROM i."png"
  ORDER BY c."id"
  LIMIT 1
) existente ON true;

INSERT INTO "firmas_certificado" ("id", "empresa_id", "nombre", "cargo", "imagen")
SELECT "firma_id", "empresa_id", "nombre", "cargo", "imagen"
FROM "firmantes_por_migrar" WHERE "firma_existente" IS NULL;

UPDATE "firmantes_certificado" f SET "firma_id" = m."firma_id"
FROM "firmantes_por_migrar" m WHERE f."id" = m."id";

-- El tercer firmante queda en el catálogo para poder seleccionarlo más tarde.
DELETE FROM "firmantes_certificado" f WHERE f."orden" > 2 OR EXISTS (
  SELECT 1 FROM "firmantes_certificado" anterior
  WHERE anterior."empresa_id" = f."empresa_id" AND anterior."firma_id" = f."firma_id"
    AND anterior."orden" < f."orden"
);

ALTER TABLE "firmantes_certificado"
  ALTER COLUMN "firma_id" SET NOT NULL,
  DROP CONSTRAINT "firmantes_certificado_orden_check",
  ADD CONSTRAINT "firmantes_certificado_orden_check" CHECK ("orden" BETWEEN 1 AND 2),
  ADD CONSTRAINT "firmantes_certificado_firma_fkey"
    FOREIGN KEY ("empresa_id", "firma_id") REFERENCES "firmas_certificado" ("empresa_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  DROP COLUMN "nombre",
  DROP COLUMN "cargo",
  DROP COLUMN "imagen_sha256";

CREATE UNIQUE INDEX "firmantes_certificado_empresa_id_firma_id_key"
  ON "firmantes_certificado" ("empresa_id", "firma_id");

COMMIT;
