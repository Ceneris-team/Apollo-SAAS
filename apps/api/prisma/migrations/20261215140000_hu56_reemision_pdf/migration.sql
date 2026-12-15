ALTER TABLE "certificados" ADD COLUMN "reemplaza_codigo" UUID;

ALTER TABLE "certificados" ADD CONSTRAINT "certificados_reemplaza_codigo_fkey"
  FOREIGN KEY ("reemplaza_codigo") REFERENCES "certificados"("codigo")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE UNIQUE INDEX "certificados_reemplaza_codigo_key"
  ON "certificados"("reemplaza_codigo");

DROP INDEX "certificados_usuario_id_capacitacion_id_key";
CREATE UNIQUE INDEX "certificados_emision_original_key"
  ON "certificados"("usuario_id", "capacitacion_id")
  WHERE "reemplaza_codigo" IS NULL;

CREATE FUNCTION certificados_reemplazo_inmutable() RETURNS trigger AS $$
BEGIN
  IF NEW."reemplaza_codigo" IS DISTINCT FROM OLD."reemplaza_codigo" THEN
    RAISE EXCEPTION 'El certificado emitido no se puede modificar'
      USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER certificados_reemplazo_fijo
  BEFORE UPDATE OF "reemplaza_codigo" ON "certificados"
  FOR EACH ROW EXECUTE FUNCTION certificados_reemplazo_inmutable();

CREATE OR REPLACE FUNCTION avances_certificado_fijo() RETURNS trigger AS $$
BEGIN
  IF NEW."certificado_codigo" IS DISTINCT FROM OLD."certificado_codigo"
     AND (OLD."certificado_codigo" IS NOT NULL OR NEW."certificado_codigo" IS NOT NULL)
     AND NOT EXISTS (
       SELECT 1
       FROM "certificados" c
       JOIN "capacitaciones" curso ON curso."id" = NEW."capacitacion_id"
       WHERE c."codigo" = NEW."certificado_codigo"
         AND c."reemplaza_codigo" IS NOT DISTINCT FROM OLD."certificado_codigo"
         AND c."usuario_id" = NEW."usuario_id"
         AND c."capacitacion_id" = NEW."capacitacion_id"
         AND c."empresa_id" = curso."empresa_id"
     ) THEN
    RAISE EXCEPTION 'El certificado emitido no se puede modificar'
      USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION certificados_reemplazo_mismo_curso() RETURNS trigger AS $$
BEGIN
  IF NEW."reemplaza_codigo" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "certificados" anterior
    WHERE anterior."codigo" = NEW."reemplaza_codigo"
      AND anterior."empresa_id" = NEW."empresa_id"
      AND anterior."usuario_id" = NEW."usuario_id"
      AND anterior."capacitacion_id" = NEW."capacitacion_id"
  ) THEN
    RAISE EXCEPTION 'La reemisión debe corresponder a la misma empresa, trabajador y capacitación'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER certificados_reemplazo_mismo_curso
  BEFORE INSERT ON "certificados"
  FOR EACH ROW EXECUTE FUNCTION certificados_reemplazo_mismo_curso();
