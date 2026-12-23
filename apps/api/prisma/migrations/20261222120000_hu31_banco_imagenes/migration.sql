CREATE TABLE "imagenes_banco" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "empresa_id" UUID NOT NULL,
  "subido_por_id" UUID NOT NULL,
  "nombre_original" VARCHAR(255) NOT NULL,
  "descripcion" VARCHAR(300),
  "formato" VARCHAR(16) NOT NULL DEFAULT 'webp',
  "ancho" INTEGER NOT NULL,
  "alto" INTEGER NOT NULL,
  "bytes" INTEGER NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "contenido" BYTEA NOT NULL,
  "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "imagenes_banco_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "imagenes_banco_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "imagenes_banco_subido_por_id_fkey" FOREIGN KEY ("subido_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "imagenes_banco_empresa_id_creado_en_idx"
  ON "imagenes_banco"("empresa_id", "creado_en" DESC);

CREATE INDEX "imagenes_banco_empresa_id_sha256_idx"
  ON "imagenes_banco"("empresa_id", "sha256");

ALTER TABLE "imagenes_banco" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "imagenes_banco" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "imagenes_banco"
  USING (current_setting('app.is_platform', true) = 'true' OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID)
  WITH CHECK (current_setting('app.is_platform', true) = 'true' OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID);
