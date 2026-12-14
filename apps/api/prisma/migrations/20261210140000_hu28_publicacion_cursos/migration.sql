ALTER TABLE "capacitaciones"
    ADD COLUMN "observaciones_revision" VARCHAR(2000),
    ADD COLUMN "publicada_en" TIMESTAMP(3),
    ADD COLUMN "publicada_por_id" UUID REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "asignaciones_trabajador" (
    "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("capacitacion_id", "usuario_id")
);

CREATE INDEX "asignaciones_trabajador_empresa_id_usuario_id_idx"
    ON "asignaciones_trabajador"("empresa_id", "usuario_id");
ALTER TABLE "asignaciones_trabajador" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "asignaciones_trabajador"
    USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
    WITH CHECK ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid);

ALTER TABLE "preguntas" DROP CONSTRAINT "preguntas_check",
    ADD CONSTRAINT "preguntas_segundo_requiere_capsula_check"
        CHECK ("segundo" IS NULL OR "capsula_id" IS NOT NULL);
