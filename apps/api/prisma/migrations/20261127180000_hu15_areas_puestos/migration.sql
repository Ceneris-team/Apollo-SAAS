-- HU-15 (APO-74/75): áreas y puestos. Un puesto pertenece a una sola área; áreas y
-- puestos se desactivan en lugar de eliminarse cuando tienen trabajadores.
ALTER TABLE "areas" ADD COLUMN "activa" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "puestos"
  ADD COLUMN "area_id" UUID,
  ADD COLUMN "activo" BOOLEAN NOT NULL DEFAULT true;

-- Puestos ya existentes: se ubican en el área más frecuente entre sus trabajadores.
-- Los que no tienen trabajadores quedan sin área hasta que el administrador la elija.
UPDATE "puestos" p
SET "area_id" = x."area_id"
FROM (
  SELECT DISTINCT ON ("puesto_id") "puesto_id", "area_id"
  FROM "usuarios"
  WHERE "puesto_id" IS NOT NULL AND "area_id" IS NOT NULL
  GROUP BY "puesto_id", "area_id"
  ORDER BY "puesto_id", count(*) DESC, "area_id"
) x
WHERE p."id" = x."puesto_id";

CREATE INDEX "puestos_area_id_idx" ON "puestos"("area_id");

ALTER TABLE "puestos" ADD CONSTRAINT "puestos_area_id_fkey"
  FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
