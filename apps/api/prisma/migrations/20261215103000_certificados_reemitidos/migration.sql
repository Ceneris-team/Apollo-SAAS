CREATE TABLE "certificados_anteriores" (
  "codigo" UUID NOT NULL PRIMARY KEY,
  "avance_id" UUID NOT NULL REFERENCES "avances_capacitacion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "datos" JSONB NOT NULL
);

CREATE INDEX "certificados_anteriores_avance_id_idx" ON "certificados_anteriores" ("avance_id");

ALTER TABLE "certificados_anteriores" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "certificados_anteriores" FORCE ROW LEVEL SECURITY;

CREATE POLICY "tenant_isolation" ON "certificados_anteriores"
  USING (current_setting('app.is_platform', true) = 'true' OR EXISTS (
    SELECT 1 FROM "avances_capacitacion" a JOIN "capacitaciones" c ON c.id = a.capacitacion_id
    WHERE a.id = avance_id AND c.empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid
  ))
  WITH CHECK (current_setting('app.is_platform', true) = 'true' OR EXISTS (
    SELECT 1 FROM "avances_capacitacion" a JOIN "capacitaciones" c ON c.id = a.capacitacion_id
    WHERE a.id = avance_id AND c.empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::uuid
  ));
