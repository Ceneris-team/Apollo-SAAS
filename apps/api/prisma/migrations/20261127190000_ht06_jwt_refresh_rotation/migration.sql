-- HT-06: refresh tokens rotativos; cada fila conserva el historial de la familia.
ALTER TABLE "sesiones"
  ADD COLUMN "familia_id" UUID,
  ADD COLUMN "familia_creada_en" TIMESTAMPTZ(6),
  ADD COLUMN "reemplazada_por_id" UUID;

UPDATE "sesiones"
SET "familia_id" = "id",
    "familia_creada_en" = "creada_en";

ALTER TABLE "sesiones"
  ALTER COLUMN "familia_id" SET NOT NULL,
  ALTER COLUMN "familia_creada_en" SET NOT NULL;

CREATE UNIQUE INDEX "sesiones_reemplazada_por_key" ON "sesiones"("reemplazada_por_id");
CREATE INDEX "sesiones_familia_estado_idx" ON "sesiones"("familia_id", "revocada_en", "expira_en");

ALTER TABLE "sesiones"
  ADD CONSTRAINT "sesiones_reemplazada_por_id_fkey"
  FOREIGN KEY ("reemplazada_por_id") REFERENCES "sesiones"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
