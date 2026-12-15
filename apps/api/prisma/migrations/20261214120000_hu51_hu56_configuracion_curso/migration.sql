ALTER TABLE "capacitaciones" ADD COLUMN "fecha_limite" DATE;
CREATE UNIQUE INDEX "capacitaciones_empresa_id_id_key" ON "capacitaciones" ("empresa_id", "id");

CREATE TABLE "firmas_certificado" (
  "id" UUID NOT NULL PRIMARY KEY,
  "empresa_id" UUID NOT NULL REFERENCES "empresas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "nombre" VARCHAR(150) NOT NULL,
  "cargo" VARCHAR(150) NOT NULL,
  "imagen" BYTEA NOT NULL
);
CREATE UNIQUE INDEX "firmas_certificado_empresa_id_id_key" ON "firmas_certificado" ("empresa_id", "id");

CREATE TABLE "firmas_capacitacion" (
  "empresa_id" UUID NOT NULL,
  "capacitacion_id" UUID NOT NULL,
  "firma_id" UUID NOT NULL,
  "orden" INTEGER NOT NULL CHECK ("orden" BETWEEN 1 AND 3),
  PRIMARY KEY ("capacitacion_id", "firma_id"),
  FOREIGN KEY ("empresa_id", "capacitacion_id") REFERENCES "capacitaciones" ("empresa_id", "id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("empresa_id", "firma_id") REFERENCES "firmas_certificado" ("empresa_id", "id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "firmas_capacitacion_capacitacion_id_orden_key" ON "firmas_capacitacion" ("capacitacion_id", "orden");
CREATE INDEX "firmas_capacitacion_empresa_id_firma_id_idx" ON "firmas_capacitacion" ("empresa_id", "firma_id");

DO $$
DECLARE tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['firmas_certificado', 'firmas_capacitacion'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tabla);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
       USING (current_setting(''app.is_platform'', true) = ''true'' OR empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::uuid)
       WITH CHECK (current_setting(''app.is_platform'', true) = ''true'' OR empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::uuid)',
      tabla
    );
  END LOOP;
END;
$$;
