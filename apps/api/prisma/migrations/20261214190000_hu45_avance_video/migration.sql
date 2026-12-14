-- HU-45: avance validado por el servidor en cápsulas de video.
CREATE TABLE "avances_capsula" (
 "id" UUID NOT NULL PRIMARY KEY,
 "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capsula_id" UUID NOT NULL REFERENCES "capsulas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "segundo_maximo" DOUBLE PRECISION NOT NULL CHECK ("segundo_maximo" >= 0),
 "ultimo_reporte_en" TIMESTAMPTZ(6),
 "completada_en" TIMESTAMPTZ(6),
 "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "actualizado_en" TIMESTAMPTZ(6) NOT NULL
);
CREATE UNIQUE INDEX "avances_capsula_usuario_id_capsula_id_key" ON "avances_capsula"("usuario_id","capsula_id");
CREATE INDEX "avances_capsula_empresa_id_idx" ON "avances_capsula"("empresa_id");
CREATE INDEX "avances_capsula_usuario_id_capacitacion_id_idx" ON "avances_capsula"("usuario_id","capacitacion_id");
CREATE INDEX "avances_capsula_capsula_id_idx" ON "avances_capsula"("capsula_id");

CREATE POLICY "tenant_isolation" ON "avances_capsula"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
ALTER TABLE "avances_capsula" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "avances_capsula" FORCE ROW LEVEL SECURITY;
