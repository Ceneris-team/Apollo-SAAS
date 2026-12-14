ALTER TABLE "avances_capacitacion"
  ADD COLUMN "completado_en" TIMESTAMP(3),
  ADD COLUMN "certificado_codigo" UUID,
  ADD COLUMN "certificado_datos" JSONB,
  ADD COLUMN "firma_cierre" TEXT;

CREATE UNIQUE INDEX "avances_capacitacion_certificado_codigo_key"
  ON "avances_capacitacion"("certificado_codigo");
