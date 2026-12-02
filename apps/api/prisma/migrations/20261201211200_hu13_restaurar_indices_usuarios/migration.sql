CREATE INDEX IF NOT EXISTS "usuarios_busqueda_trgm_idx"
  ON "usuarios" USING GIN ("busqueda" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "usuarios_numero_documento_trgm_idx"
  ON "usuarios" USING GIN ("numero_documento" gin_trgm_ops);
