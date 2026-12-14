CREATE TABLE "consentimientos_biometricos" (
  "empresa_id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "version" TEXT NOT NULL,
  "texto" TEXT NOT NULL,
  "aceptado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("empresa_id", "usuario_id", "version")
);

ALTER TABLE "consentimientos_biometricos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consentimientos_biometricos" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "consentimientos_biometricos"
  USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID)
  WITH CHECK (
    "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    AND EXISTS (
      SELECT 1 FROM "usuarios" u
      WHERE u.id = "consentimientos_biometricos"."usuario_id"
        AND u.empresa_id = "consentimientos_biometricos"."empresa_id"
    )
  );
