CREATE TYPE "estado_generacion_paquete_ia" AS ENUM (
    'PENDIENTE',
    'PROCESANDO',
    'COMPLETADO',
    'REVISION_MANUAL',
    'ERROR'
);

CREATE TABLE "generaciones_paquete_ia" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "capacitacion_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "trabajo_id" UUID,
    "estado" "estado_generacion_paquete_ia" NOT NULL DEFAULT 'PENDIENTE',
    "resultado" JSONB,
    "motivo" VARCHAR(1000),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "generaciones_paquete_ia_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "generaciones_paquete_ia_empresa_id_fkey"
      FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_paquete_ia_capacitacion_id_fkey"
      FOREIGN KEY ("capacitacion_id") REFERENCES "capacitaciones"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_paquete_ia_usuario_id_fkey"
      FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "generaciones_paquete_ia_trabajo_id_key"
  ON "generaciones_paquete_ia"("trabajo_id");
CREATE INDEX "generaciones_paquete_ia_capacitacion_id_creado_en_idx"
  ON "generaciones_paquete_ia"("capacitacion_id", "creado_en");
CREATE UNIQUE INDEX "generaciones_paquete_ia_capacitacion_activa_key"
  ON "generaciones_paquete_ia"("capacitacion_id")
  WHERE "estado" IN ('PENDIENTE', 'PROCESANDO');

ALTER TABLE "generaciones_paquete_ia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "generaciones_paquete_ia" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "generaciones_paquete_ia"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
