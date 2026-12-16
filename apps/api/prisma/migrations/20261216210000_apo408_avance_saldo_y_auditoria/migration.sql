-- APO-409 (DEF-84, DEF-85): el avance del video se mide con un saldo acumulado
-- de segundos; el margen de red se da una sola vez, no en cada reporte.
ALTER TABLE "avances_capsula" ADD COLUMN "saldo_seg" DOUBLE PRECISION NOT NULL DEFAULT 2;

-- APO-411 (DEF-156): auditoría de intentos de manipulación del avance.
CREATE TYPE "TipoManipulacion" AS ENUM ('AVANCE_VIDEO', 'RESPUESTA_ADELANTADA');

-- Sin claves foráneas: la evidencia sobrevive al reinicio del intento (que borra
-- avances_capsula) y a los cambios de cápsulas.
CREATE TABLE "intentos_manipulacion" (
 "id" UUID NOT NULL PRIMARY KEY,
 "empresa_id" UUID NOT NULL,
 "usuario_id" UUID NOT NULL,
 "capacitacion_id" UUID NOT NULL,
 "capsula_id" UUID NOT NULL,
 "pregunta_id" UUID,
 "tipo" "TipoManipulacion" NOT NULL,
 "valor_enviado" DOUBLE PRECISION NOT NULL,
 "avance_validado" DOUBLE PRECISION NOT NULL,
 "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "intentos_manipulacion_empresa_id_ocurrido_en_idx" ON "intentos_manipulacion"("empresa_id","ocurrido_en");
CREATE INDEX "intentos_manipulacion_usuario_id_capacitacion_id_idx" ON "intentos_manipulacion"("usuario_id","capacitacion_id");

CREATE POLICY "tenant_isolation" ON "intentos_manipulacion"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
ALTER TABLE "intentos_manipulacion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "intentos_manipulacion" FORCE ROW LEVEL SECURITY;

-- La auditoría es de solo inserción.
CREATE FUNCTION intentos_manipulacion_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'intentos_manipulacion es de solo inserción';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER intentos_manipulacion_sin_cambios
  BEFORE UPDATE OR DELETE ON "intentos_manipulacion"
  FOR EACH ROW EXECUTE FUNCTION intentos_manipulacion_inmutable();
