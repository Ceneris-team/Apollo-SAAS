CREATE TABLE "verificaciones_identidad" (
  "empresa_id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "version" TEXT NOT NULL,
  "enviado_en" TIMESTAMPTZ(3) NOT NULL,
  "estado" "EstadoIdentidad" NOT NULL,
  "motivo_rechazo" TEXT,
  "verificado_por_id" UUID NOT NULL REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "verificado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("empresa_id", "usuario_id", "version", "enviado_en"),
  CONSTRAINT "verificaciones_identidad_envio_fk"
    FOREIGN KEY ("empresa_id", "usuario_id", "version")
    REFERENCES "envios_identidad" ("empresa_id", "usuario_id", "version")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "verificaciones_identidad_decision" CHECK (
    ("estado" = 'APROBADA' AND "motivo_rechazo" IS NULL) OR
    ("estado" = 'RECHAZADA' AND "motivo_rechazo" IS NOT NULL AND "motivo_rechazo" ~ '[^[:space:]]')
  )
);

CREATE INDEX "verificaciones_identidad_verificado_por_id_idx"
  ON "verificaciones_identidad" ("verificado_por_id");

-- La aplicación puede registrar y consultar decisiones, pero no reescribir el historial.
ALTER TABLE "verificaciones_identidad" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "verificaciones_identidad" FORCE ROW LEVEL SECURITY;
CREATE POLICY "consultar_verificaciones" ON "verificaciones_identidad" FOR SELECT
  USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID);
CREATE POLICY "registrar_verificacion" ON "verificaciones_identidad" FOR INSERT
  WITH CHECK (
    "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    AND EXISTS (
      SELECT 1 FROM "usuarios" u
      WHERE u."id" = "verificaciones_identidad"."verificado_por_id"
        AND u."empresa_id" = "verificaciones_identidad"."empresa_id"
        AND u."activo" AND u."rol" IN ('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
    )
  );
