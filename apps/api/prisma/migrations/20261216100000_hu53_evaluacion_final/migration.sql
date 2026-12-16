-- HU-53: evaluación final con preguntas al azar del banco.
ALTER TABLE "capacitaciones" ADD COLUMN "preguntas_evaluacion" INTEGER;
ALTER TABLE "capacitaciones" ADD CONSTRAINT "capacitaciones_preguntas_evaluacion_check"
  CHECK ("preguntas_evaluacion" IS NULL OR "preguntas_evaluacion" BETWEEN 1 AND 100);

ALTER TABLE "avances_capacitacion" ADD COLUMN "examen" JSONB,
ADD COLUMN "examen_anterior" JSONB;
