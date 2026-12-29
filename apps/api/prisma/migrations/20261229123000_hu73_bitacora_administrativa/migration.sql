-- HU-73: bitácora inmutable de acciones administrativas con aislamiento RLS por empresa y ámbito.

CREATE TYPE "AmbitoBitacora" AS ENUM ('PLATAFORMA', 'EMPRESA');

CREATE TABLE "eventos_bitacora" (
  "id" UUID NOT NULL,
  "ambito" "AmbitoBitacora" NOT NULL,
  "empresa_id" UUID,
  "actor_id" UUID NOT NULL,
  "actor_nombre" VARCHAR(250) NOT NULL,
  "actor_usuario" VARCHAR(80) NOT NULL,
  "actor_rol" "Rol" NOT NULL,
  "accion" VARCHAR(60) NOT NULL,
  "recurso_tipo" VARCHAR(40) NOT NULL,
  "recurso_id" VARCHAR(100),
  "recurso_etiqueta" VARCHAR(250) NOT NULL,
  "detalle" VARCHAR(500),
  "ocurrido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "eventos_bitacora_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "eventos_bitacora_ambito_empresa_chk" CHECK (
    ("ambito" = 'PLATAFORMA') OR ("ambito" = 'EMPRESA' AND "empresa_id" IS NOT NULL)
  )
);

CREATE INDEX "eventos_bitacora_empresa_id_ocurrido_en_idx"
  ON "eventos_bitacora"("empresa_id", "ocurrido_en");

CREATE INDEX "eventos_bitacora_ambito_ocurrido_en_idx"
  ON "eventos_bitacora"("ambito", "ocurrido_en");

CREATE INDEX "eventos_bitacora_accion_ocurrido_en_idx"
  ON "eventos_bitacora"("accion", "ocurrido_en");

-- La bitácora administrativa es append-only: se prohíbe modificar o eliminar eventos.
CREATE FUNCTION eventos_bitacora_inmutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'eventos_bitacora es de solo inserción';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER eventos_bitacora_sin_cambios
  BEFORE UPDATE OR DELETE ON "eventos_bitacora"
  FOR EACH ROW EXECUTE FUNCTION eventos_bitacora_inmutable();

ALTER TABLE "eventos_bitacora" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "eventos_bitacora" FORCE ROW LEVEL SECURITY;

CREATE POLICY "consultar_eventos_bitacora" ON "eventos_bitacora" FOR SELECT
  USING (
    (
      current_setting('app.is_platform', true) = 'true'
      AND "ambito" = 'PLATAFORMA'
    )
    OR (
      "empresa_id" IS NOT NULL
      AND "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    )
  );

CREATE POLICY "registrar_eventos_bitacora" ON "eventos_bitacora" FOR INSERT
  WITH CHECK (
    (
      current_setting('app.is_platform', true) = 'true'
      AND "ambito" = 'PLATAFORMA'
    )
    OR (
      "empresa_id" IS NOT NULL
      AND "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
      AND "ambito" = 'EMPRESA'
    )
  );
