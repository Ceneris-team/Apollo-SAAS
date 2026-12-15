-- HU-46 (CA3): eventos de aprendizaje. Solo se insertan filas.
CREATE TYPE "TipoEventoAprendizaje" AS ENUM ('RESPUESTA_PREGUNTA_VIDEO');

CREATE TABLE "eventos_aprendizaje" (
 "id" UUID NOT NULL PRIMARY KEY,
 "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capsula_id" UUID REFERENCES "capsulas"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "pregunta_id" UUID REFERENCES "preguntas"("id") ON DELETE SET NULL ON UPDATE CASCADE,
 "tipo" "TipoEventoAprendizaje" NOT NULL,
 "clave" UUID NOT NULL,
 "opciones_elegidas" TEXT[] NOT NULL CHECK (cardinality("opciones_elegidas") > 0),
 "correcta" BOOLEAN NOT NULL,
 "numero_intento" INTEGER NOT NULL CHECK ("numero_intento" >= 1),
 "segundo_video" DOUBLE PRECISION,
 "version_preguntas" INTEGER NOT NULL,
 "enunciado" VARCHAR(500) NOT NULL,
 "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "eventos_aprendizaje_usuario_id_clave_key" ON "eventos_aprendizaje"("usuario_id","clave");
CREATE INDEX "eventos_aprendizaje_empresa_id_idx" ON "eventos_aprendizaje"("empresa_id");
CREATE INDEX "eventos_aprendizaje_usuario_id_capacitacion_id_ocurrido_en_idx" ON "eventos_aprendizaje"("usuario_id","capacitacion_id","ocurrido_en");
CREATE INDEX "eventos_aprendizaje_pregunta_id_idx" ON "eventos_aprendizaje"("pregunta_id");
CREATE INDEX "eventos_aprendizaje_capsula_id_idx" ON "eventos_aprendizaje"("capsula_id");

CREATE POLICY "tenant_isolation" ON "eventos_aprendizaje"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
ALTER TABLE "eventos_aprendizaje" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "eventos_aprendizaje" FORCE ROW LEVEL SECURITY;
