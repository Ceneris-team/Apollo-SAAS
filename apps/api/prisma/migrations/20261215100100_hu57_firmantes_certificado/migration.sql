-- HU-57 (APO-262): firmantes del certificado por empresa (de 1 a 3).
--
-- Las imágenes de firma se guardan por su hash (sha256) y nunca cambian ni se
-- borran: el certificado emitido copia el hash, así que su PDF siempre usa la
-- misma imagen aunque el administrador cambie después a los firmantes.

-- CreateTable
CREATE TABLE "imagenes_firma" (
    "empresa_id" UUID NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "png" BYTEA NOT NULL,
    "ancho" INTEGER NOT NULL,
    "alto" INTEGER NOT NULL,
    "creada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imagenes_firma_pkey" PRIMARY KEY ("empresa_id", "sha256"),
    CONSTRAINT "imagenes_firma_sha256_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "imagenes_firma_tamano_check" CHECK (octet_length("png") <= 1048576)
);

-- CreateTable
CREATE TABLE "firmantes_certificado" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "orden" SMALLINT NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "cargo" VARCHAR(120),
    "imagen_sha256" CHAR(64),
    "actualizado_por_id" UUID NOT NULL,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "firmantes_certificado_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "firmantes_certificado_orden_check" CHECK ("orden" BETWEEN 1 AND 3)
);

-- CreateIndex
CREATE UNIQUE INDEX "firmantes_certificado_empresa_id_orden_key"
    ON "firmantes_certificado"("empresa_id", "orden");

-- AddForeignKey
ALTER TABLE "imagenes_firma" ADD CONSTRAINT "imagenes_firma_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firmantes_certificado" ADD CONSTRAINT "firmantes_certificado_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "firmantes_certificado" ADD CONSTRAINT "firmantes_certificado_imagen_fkey"
    FOREIGN KEY ("empresa_id", "imagen_sha256") REFERENCES "imagenes_firma"("empresa_id", "sha256")
    ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "firmantes_certificado" ADD CONSTRAINT "firmantes_certificado_actualizado_por_id_fkey"
    FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RLS por empresa (HT-05).
ALTER TABLE "imagenes_firma" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "imagenes_firma" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "imagenes_firma"
    USING (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    );

ALTER TABLE "firmantes_certificado" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "firmantes_certificado" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "firmantes_certificado"
    USING (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    );

-- Las imágenes de firma son de solo inserción: un certificado puede apuntar a ellas.
CREATE FUNCTION imagenes_firma_inmutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'La imagen de firma no se puede modificar ni eliminar'
        USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER imagenes_firma_sin_cambios
    BEFORE UPDATE OR DELETE ON "imagenes_firma"
    FOR EACH ROW EXECUTE FUNCTION imagenes_firma_inmutable();

CREATE TRIGGER imagenes_firma_sin_truncar
    BEFORE TRUNCATE ON "imagenes_firma"
    FOR EACH STATEMENT EXECUTE FUNCTION imagenes_firma_inmutable();
