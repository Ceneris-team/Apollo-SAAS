BEGIN;

ALTER TABLE "usuarios"
  ADD COLUMN "version_datos_identidad" UUID NOT NULL DEFAULT gen_random_uuid();

CREATE FUNCTION actualizar_version_datos_identidad() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW."nombres", NEW."apellidos", NEW."tipo_documento", NEW."numero_documento")
     IS DISTINCT FROM ROW(OLD."nombres", OLD."apellidos", OLD."tipo_documento", OLD."numero_documento")
  THEN
    NEW."version_datos_identidad" := gen_random_uuid();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "usuarios_version_datos_identidad"
  BEFORE UPDATE OF "nombres", "apellidos", "tipo_documento", "numero_documento" ON "usuarios"
  FOR EACH ROW EXECUTE FUNCTION actualizar_version_datos_identidad();

ALTER TABLE "envios_identidad" ADD COLUMN "version_datos" UUID;
ALTER TABLE "verificaciones_identidad"
  ADD COLUMN "nombre_verificado" VARCHAR(250),
  ADD COLUMN "tipo_documento_verificado" "TipoDocumento",
  ADD COLUMN "numero_documento_verificado" VARCHAR(12);

-- Los envíos aún pendientes se pueden revisar. Las aprobaciones anteriores no
-- tienen una copia comprobable de los datos y requieren un envío nuevo.
ALTER TABLE "usuarios" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE "envios_identidad" NO FORCE ROW LEVEL SECURITY;
UPDATE "envios_identidad" e
SET "version_datos" = u."version_datos_identidad"
FROM "usuarios" u
WHERE e."estado" = 'PENDIENTE'
  AND e."usuario_id" = u."id" AND e."empresa_id" = u."empresa_id";
ALTER TABLE "envios_identidad" FORCE ROW LEVEL SECURITY;
ALTER TABLE "usuarios" FORCE ROW LEVEL SECURITY;

ALTER TABLE "avances_capacitacion"
  ADD COLUMN "certificado_ganado_en" TIMESTAMP(3),
  ADD COLUMN "certificado_ganado_nota" DOUBLE PRECISION,
  ADD CONSTRAINT "avances_certificado_ganado_completo" CHECK (
    ("certificado_ganado_en" IS NULL) = ("certificado_ganado_nota" IS NULL)
  );

COMMIT;
