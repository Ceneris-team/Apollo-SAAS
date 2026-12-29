-- HU-77: vigencia de la capacitación y recertificación al vencer.
ALTER TABLE "capacitaciones" ADD COLUMN "vigencia_meses" INTEGER,
  ADD CONSTRAINT "capacitaciones_vigencia_meses_check"
    CHECK ("vigencia_meses" IS NULL OR "vigencia_meses" BETWEEN 1 AND 120);

CREATE TABLE "recertificaciones" (
  "id" UUID NOT NULL,
  "empresa_id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "capacitacion_id" UUID NOT NULL,
  "aprobado_en" TIMESTAMPTZ(6) NOT NULL,
  "nota" DOUBLE PRECISION NOT NULL,
  "intentos_usados" INTEGER NOT NULL,
  "certificado_codigo" UUID,
  "vigencia_meses" INTEGER NOT NULL,
  "vencio_en" DATE NOT NULL,
  "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "recertificaciones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recertificaciones_empresa_id_fkey" FOREIGN KEY ("empresa_id")
    REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "recertificaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id")
    REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "recertificaciones_capacitacion_id_fkey" FOREIGN KEY ("capacitacion_id")
    REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "recertificaciones_certificado_codigo_fkey" FOREIGN KEY ("certificado_codigo")
    REFERENCES "certificados"("codigo") ON DELETE RESTRICT ON UPDATE RESTRICT
);
-- Una sola recertificación por aprobación, aunque el proceso se repita o corra dos veces a la vez.
CREATE UNIQUE INDEX "recertificaciones_usuario_id_capacitacion_id_aprobado_en_key"
  ON "recertificaciones"("usuario_id", "capacitacion_id", "aprobado_en");
CREATE UNIQUE INDEX "recertificaciones_certificado_codigo_key" ON "recertificaciones"("certificado_codigo");
CREATE INDEX "recertificaciones_capacitacion_id_idx" ON "recertificaciones"("capacitacion_id");
CREATE INDEX "recertificaciones_empresa_id_idx" ON "recertificaciones"("empresa_id");

ALTER TABLE "recertificaciones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recertificaciones" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "recertificaciones"
  USING (current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

-- El registro es historial: solo puede completarse un certificado que estaba retenido.
CREATE FUNCTION recertificaciones_inmutable() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'El historial de recertificación no se puede eliminar' USING ERRCODE = 'P0001';
  END IF;
  IF (to_jsonb(NEW) - 'certificado_codigo') IS DISTINCT FROM (to_jsonb(OLD) - 'certificado_codigo')
     OR (OLD."certificado_codigo" IS NOT NULL
         AND NEW."certificado_codigo" IS DISTINCT FROM OLD."certificado_codigo") THEN
    RAISE EXCEPTION 'El historial de recertificación no se puede modificar' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER recertificaciones_sin_cambios BEFORE UPDATE OR DELETE ON "recertificaciones"
  FOR EACH ROW EXECUTE FUNCTION recertificaciones_inmutable();
CREATE TRIGGER recertificaciones_sin_truncar BEFORE TRUNCATE ON "recertificaciones"
  FOR EACH STATEMENT EXECUTE FUNCTION recertificaciones_inmutable();

-- Un certificado original por aprobación (antes: uno por trabajador y curso).
DROP INDEX "certificados_emision_original_key";
CREATE UNIQUE INDEX "certificados_emision_original_key"
  ON "certificados"("usuario_id", "capacitacion_id", "aprobado_en")
  WHERE "reemplaza_codigo" IS NULL;

-- El avance solo suelta su certificado si ya quedó guardado en una recertificación.
CREATE OR REPLACE FUNCTION avances_certificado_fijo() RETURNS trigger AS $$
BEGIN
  IF NEW."certificado_codigo" IS DISTINCT FROM OLD."certificado_codigo"
     AND NOT (
       NEW."certificado_codigo" IS NULL AND EXISTS (
         SELECT 1 FROM "recertificaciones" r
         WHERE r."certificado_codigo" = OLD."certificado_codigo"
           AND r."usuario_id" = NEW."usuario_id"
           AND r."capacitacion_id" = NEW."capacitacion_id"
       )
     )
     AND NOT EXISTS (
       SELECT 1
       FROM "certificados" c
       JOIN "capacitaciones" curso ON curso."id" = NEW."capacitacion_id"
       WHERE c."codigo" = NEW."certificado_codigo"
         AND c."reemplaza_codigo" IS NOT DISTINCT FROM OLD."certificado_codigo"
         AND c."usuario_id" = NEW."usuario_id"
         AND c."capacitacion_id" = NEW."capacitacion_id"
         AND c."empresa_id" = curso."empresa_id"
     ) THEN
    RAISE EXCEPTION 'El certificado emitido no se puede modificar'
      USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
