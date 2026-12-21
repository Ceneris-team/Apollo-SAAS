CREATE TABLE "limpiezas_fotos_identidad" (
    "objeto_id" UUID PRIMARY KEY,
    "empresa_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "bucket" TEXT NOT NULL,
    "disponible_en" TIMESTAMPTZ(3) NOT NULL,
    "retirando" BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX "limpiezas_fotos_identidad_bucket_disponible_en_idx"
    ON "limpiezas_fotos_identidad" ("bucket", "disponible_en");

ALTER TABLE "limpiezas_fotos_identidad" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "limpiezas_fotos_identidad" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "limpiezas_fotos_identidad"
    USING (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    );
