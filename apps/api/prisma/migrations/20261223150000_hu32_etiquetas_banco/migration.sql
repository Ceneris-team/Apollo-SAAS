ALTER TABLE "imagenes_banco"
  ADD COLUMN "etiquetas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "imagenes_banco_etiquetas_idx"
  ON "imagenes_banco" USING GIN ("etiquetas");
