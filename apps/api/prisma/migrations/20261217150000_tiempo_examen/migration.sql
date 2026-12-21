ALTER TABLE "capacitaciones" ADD COLUMN "tiempo_examen_minutos" INTEGER;
ALTER TABLE "capacitaciones" ADD CONSTRAINT "capacitaciones_tiempo_examen_check"
  CHECK ("tiempo_examen_minutos" BETWEEN 1 AND 480);

ALTER TABLE "avances_capacitacion" ADD COLUMN "examen_vence_en" TIMESTAMPTZ(6);
CREATE INDEX "avances_examen_vencimiento_idx"
  ON "avances_capacitacion" ("completado_en", "examen_vence_en");
