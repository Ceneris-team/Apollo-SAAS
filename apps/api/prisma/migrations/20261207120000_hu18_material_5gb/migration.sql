-- DEF-09 (APO-88, HU-18 detalle 1): límite por archivo de 5 GB por defecto y
-- configurable por empresa. INTEGER llega solo a ~2,1 GB: ambas columnas pasan a BIGINT.
ALTER TABLE "empresas" DROP CONSTRAINT IF EXISTS "empresas_max_archivo_bytes_check";
ALTER TABLE "empresas"
  ALTER COLUMN "max_archivo_bytes" TYPE BIGINT,
  ALTER COLUMN "max_archivo_bytes" SET DEFAULT 5000000000;
-- Las empresas que seguían en el antiguo valor por defecto (que además era el tope) pasan al nuevo.
UPDATE "empresas" SET "max_archivo_bytes" = 5000000000 WHERE "max_archivo_bytes" = 1000000000;
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_max_archivo_bytes_check"
  CHECK ("max_archivo_bytes" BETWEEN 1 AND 5000000000);

ALTER TABLE "materiales_capacitacion" DROP CONSTRAINT IF EXISTS "materiales_capacitacion_bytes_check";
ALTER TABLE "materiales_capacitacion" ALTER COLUMN "bytes" TYPE BIGINT;
ALTER TABLE "materiales_capacitacion" ADD CONSTRAINT "materiales_capacitacion_bytes_check"
  CHECK ("bytes" BETWEEN 1 AND 5000000000);
