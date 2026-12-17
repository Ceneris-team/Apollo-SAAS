ALTER TABLE "usos_ia_modelo"
  ADD COLUMN "generacion_id" UUID;

ALTER TABLE "usos_ia_modelo"
  ADD CONSTRAINT "usos_ia_modelo_generacion_id_fkey"
  FOREIGN KEY ("generacion_id")
  REFERENCES "generaciones_paquete_ia"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

CREATE INDEX "usos_ia_modelo_generacion_id_idx"
  ON "usos_ia_modelo"("generacion_id");
