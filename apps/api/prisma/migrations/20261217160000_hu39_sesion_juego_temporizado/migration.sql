CREATE TABLE "sesiones_juego_temporizado" (
  "id" UUID PRIMARY KEY,
  "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "revision_id" UUID NOT NULL REFERENCES "juegos_revisiones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "ciclo" VARCHAR(40) NOT NULL,
  "payload" JSONB NOT NULL,
  "respuestas" JSONB NOT NULL,
  "vence_en" TIMESTAMPTZ(6),
  "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "sesion_juego_usuario_revision_ciclo_idx"
  ON "sesiones_juego_temporizado"("usuario_id", "revision_id", "ciclo", "creado_en");
ALTER TABLE "sesiones_juego_temporizado" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sesiones_juego_temporizado" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "sesiones_juego_temporizado"
  USING (current_setting('app.is_platform', true) = 'true' OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID)
  WITH CHECK (current_setting('app.is_platform', true) = 'true' OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID);
