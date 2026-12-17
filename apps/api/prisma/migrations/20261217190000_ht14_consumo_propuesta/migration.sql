ALTER TABLE "usos_ia_modelo"
  ADD COLUMN "propuesta_id" UUID;

CREATE INDEX "usos_ia_modelo_propuesta_id_idx"
  ON "usos_ia_modelo"("propuesta_id");
