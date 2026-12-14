CREATE TYPE "EstadoIdentidad" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

CREATE TABLE "envios_identidad" (
  "empresa_id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "version" TEXT NOT NULL,
  "anverso" BYTEA NOT NULL,
  "reverso" BYTEA NOT NULL,
  "selfie" BYTEA NOT NULL,
  "enviado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "estado" "EstadoIdentidad" NOT NULL DEFAULT 'PENDIENTE',
  PRIMARY KEY ("empresa_id", "usuario_id", "version"),
  FOREIGN KEY ("empresa_id", "usuario_id", "version")
    REFERENCES "consentimientos_biometricos" ("empresa_id", "usuario_id", "version")
    ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "envios_identidad" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "envios_identidad" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "envios_identidad"
  USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID)
  WITH CHECK ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID);
