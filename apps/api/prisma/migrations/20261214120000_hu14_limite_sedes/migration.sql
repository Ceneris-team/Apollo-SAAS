-- DEF-59 (HU-14): «cada empresa crea las sedes que necesite, sin un número fijo
-- (sujeto a su plan)». El plan limita las sedes activas; el superadministrador
-- puede dar una excepción por empresa, igual que con usuarios y almacenamiento.
-- Las sedes inactivas no cuentan: se conservan con su historial y no ocupan cupo.

-- AlterEnum
ALTER TYPE "RecursoLimite" ADD VALUE 'SEDES';

-- AlterTable
ALTER TABLE "planes" ADD COLUMN "max_sedes" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "empresas" ADD COLUMN "limite_sedes" INTEGER;

-- Valores provisionales, editables sin desplegar.
UPDATE "planes" SET "max_sedes" = 3 WHERE "id" = 'BASICO';
UPDATE "planes" SET "max_sedes" = 10 WHERE "id" = 'ESTANDAR';
UPDATE "planes" SET "max_sedes" = 50 WHERE "id" = 'PREMIUM';

-- Empresas que ya superan el tope de su plan: se respeta lo que tienen con una
-- excepción igual a sus sedes activas (no se desactiva nada; solo no crecen).
UPDATE "empresas" e
SET "limite_sedes" = s.activas
FROM (
  SELECT "empresa_id", count(*)::int AS activas
  FROM "sedes" WHERE "activa" GROUP BY "empresa_id"
) s, "planes" p
WHERE s."empresa_id" = e."id" AND p."id" = e."plan_id"
  AND e."limite_sedes" IS NULL AND s.activas > p."max_sedes";
