-- HT-14: proveedor, tokens, caché y costo estimado de cada inferencia.
CREATE TABLE "usos_ia_modelo" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "capacitacion_id" UUID,
    "usuario_id" UUID,
    "proveedor" VARCHAR(32) NOT NULL,
    "modelo" VARCHAR(255) NOT NULL,
    "operacion" VARCHAR(80) NOT NULL,
    "tokens_entrada" INTEGER NOT NULL,
    "tokens_salida" INTEGER NOT NULL,
    "tokens_cache_lectura" INTEGER NOT NULL DEFAULT 0,
    "tokens_cache_escritura" INTEGER NOT NULL DEFAULT 0,
    "costo_usd" DECIMAL(20,12) NOT NULL,
    "request_id" VARCHAR(128),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usos_ia_modelo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "usos_ia_modelo_empresa_id_creado_en_idx"
  ON "usos_ia_modelo"("empresa_id", "creado_en");
CREATE INDEX "usos_ia_modelo_capacitacion_id_idx"
  ON "usos_ia_modelo"("capacitacion_id");

ALTER TABLE "usos_ia_modelo"
  ADD CONSTRAINT "usos_ia_modelo_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "usos_ia_modelo_capacitacion_id_fkey"
    FOREIGN KEY ("capacitacion_id") REFERENCES "capacitaciones"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "usos_ia_modelo_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "usos_ia_modelo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usos_ia_modelo" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "usos_ia_modelo"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
