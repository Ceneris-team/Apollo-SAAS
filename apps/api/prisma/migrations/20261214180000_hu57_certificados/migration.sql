-- HU-57 (APO-263): el certificado emitido no se puede modificar.
-- Los datos del certificado salen de avances_capacitacion (fila que cambia con
-- cada intento) y pasan a una tabla propia, con una copia de los datos del
-- momento de la aprobación que ningún UPDATE ni DELETE puede alterar.

-- CreateEnum
CREATE TYPE "EstadoCertificadoPdf" AS ENUM ('PENDIENTE', 'GENERADO', 'ERROR');

-- CreateTable
CREATE TABLE "certificados" (
    "id" UUID NOT NULL,
    "codigo" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "capacitacion_id" UUID NOT NULL,
    -- Copia de los datos al aprobar: no cambian aunque cambie el origen.
    "nombre_completo" VARCHAR(250) NOT NULL,
    "tipo_documento" "TipoDocumento",
    "numero_documento" VARCHAR(12),
    "capacitacion_titulo" VARCHAR(200) NOT NULL,
    "nota" DOUBLE PRECISION NOT NULL,
    "aprobado_en" TIMESTAMPTZ(6) NOT NULL,
    "empresa_razon_social" VARCHAR(200) NOT NULL,
    "empresa_logo_url" VARCHAR(500),
    "empresa_color_primario" CHAR(7),
    "empresa_color_acento" CHAR(7),
    "firmas" JSONB NOT NULL DEFAULT '[]',
    "plantilla_version" INTEGER NOT NULL DEFAULT 1,
    "emitido_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Único dato que avanza: el PDF se genera una sola vez (APO-261).
    "estado_pdf" "EstadoCertificadoPdf" NOT NULL DEFAULT 'PENDIENTE',
    "pdf_clave" VARCHAR(512),
    "pdf_sha256" CHAR(64),
    "pdf_generado_en" TIMESTAMPTZ(6),
    "pdf_error" VARCHAR(500),

    CONSTRAINT "certificados_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "certificados_nota_check" CHECK ("nota" >= 0 AND "nota" <= 20),
    CONSTRAINT "certificados_firmas_check" CHECK (jsonb_typeof("firmas") = 'array'),
    CONSTRAINT "certificados_pdf_generado_check" CHECK (
        "estado_pdf" <> 'GENERADO'
        OR ("pdf_clave" IS NOT NULL AND "pdf_sha256" IS NOT NULL AND "pdf_generado_en" IS NOT NULL)
    )
);

-- CreateIndex
CREATE UNIQUE INDEX "certificados_codigo_key" ON "certificados"("codigo");
CREATE UNIQUE INDEX "certificados_usuario_id_capacitacion_id_key"
    ON "certificados"("usuario_id", "capacitacion_id");
CREATE INDEX "certificados_empresa_id_emitido_en_idx" ON "certificados"("empresa_id", "emitido_en");
CREATE INDEX "certificados_capacitacion_id_idx" ON "certificados"("capacitacion_id");
CREATE INDEX "certificados_estado_pdf_idx" ON "certificados"("estado_pdf")
    WHERE "estado_pdf" <> 'GENERADO';

-- AddForeignKey
ALTER TABLE "certificados" ADD CONSTRAINT "certificados_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificados" ADD CONSTRAINT "certificados_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificados" ADD CONSTRAINT "certificados_capacitacion_id_fkey"
    FOREIGN KEY ("capacitacion_id") REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Traslado de los certificados ya emitidos. Se conserva el mismo código para
-- que los QR y enlaces existentes sigan funcionando. Los datos copiados al
-- aprobar mandan; lo que no se copió entonces (documento, empresa) se toma hoy.
INSERT INTO "certificados" (
    "id", "codigo", "empresa_id", "usuario_id", "capacitacion_id",
    "nombre_completo", "tipo_documento", "numero_documento", "capacitacion_titulo",
    "nota", "aprobado_en", "empresa_razon_social", "empresa_logo_url",
    "empresa_color_primario", "empresa_color_acento", "firmas", "emitido_en"
)
SELECT
    gen_random_uuid(),
    a."certificado_codigo",
    c."empresa_id",
    a."usuario_id",
    a."capacitacion_id",
    LEFT(COALESCE(NULLIF(a."certificado_datos" ->> 'nombre', ''), TRIM(u."nombres" || ' ' || u."apellidos")), 250),
    u."tipo_documento",
    u."numero_documento",
    LEFT(COALESCE(NULLIF(a."certificado_datos" ->> 'curso', ''), c."titulo"), 200),
    LEAST(20, GREATEST(0, COALESCE(
        CASE WHEN jsonb_typeof(a."certificado_datos" -> 'nota') = 'number'
             THEN (a."certificado_datos" ->> 'nota')::DOUBLE PRECISION END,
        a."mejor_nota",
        0
    ))),
    COALESCE(
        CASE WHEN (a."certificado_datos" ->> 'fecha') ~ '^\d{4}-\d{2}-\d{2}T'
             THEN (a."certificado_datos" ->> 'fecha')::TIMESTAMPTZ END,
        a."aprobado_en",
        a."completado_en",
        CURRENT_TIMESTAMP
    ),
    e."razon_social",
    e."logo_url",
    e."color_primario",
    e."color_acento",
    CASE WHEN jsonb_typeof(a."certificado_datos" -> 'firmas') = 'array'
         THEN a."certificado_datos" -> 'firmas' ELSE '[]'::JSONB END,
    COALESCE(a."aprobado_en", a."completado_en", CURRENT_TIMESTAMP)
FROM "avances_capacitacion" AS a
JOIN "usuarios" AS u ON u."id" = a."usuario_id"
JOIN "capacitaciones" AS c ON c."id" = a."capacitacion_id"
JOIN "empresas" AS e ON e."id" = c."empresa_id"
WHERE a."certificado_codigo" IS NOT NULL;

-- El avance solo apunta al certificado; sus datos ya no viven aquí.
ALTER TABLE "avances_capacitacion" DROP COLUMN "certificado_datos";
ALTER TABLE "avances_capacitacion" ADD CONSTRAINT "avances_capacitacion_certificado_codigo_fkey"
    FOREIGN KEY ("certificado_codigo") REFERENCES "certificados"("codigo")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

-- RLS por empresa (HT-05). La verificación pública entra como plataforma.
ALTER TABLE "certificados" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "certificados" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "certificados"
    USING (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    )
    WITH CHECK (
        current_setting('app.is_platform', true) = 'true'
        OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    );

-- Inmutabilidad (CA2). Nadie borra un certificado, ni siquiera la plataforma.
-- En un UPDATE solo pueden cambiar las columnas del PDF y solo mientras no
-- esté GENERADO; una vez generado, el certificado queda congelado.
CREATE FUNCTION certificados_inmutable() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' OR TG_OP = 'TRUNCATE' THEN
        RAISE EXCEPTION 'El certificado emitido no se puede eliminar'
            USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
    END IF;

    IF OLD."estado_pdf" = 'GENERADO' THEN
        RAISE EXCEPTION 'El certificado emitido no se puede modificar'
            USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
    END IF;

    IF (NEW."id", NEW."codigo", NEW."empresa_id", NEW."usuario_id", NEW."capacitacion_id",
        NEW."nombre_completo", NEW."tipo_documento", NEW."numero_documento",
        NEW."capacitacion_titulo", NEW."nota", NEW."aprobado_en", NEW."empresa_razon_social",
        NEW."empresa_logo_url", NEW."empresa_color_primario", NEW."empresa_color_acento", NEW."firmas", NEW."plantilla_version", NEW."emitido_en")
       IS DISTINCT FROM
       (OLD."id", OLD."codigo", OLD."empresa_id", OLD."usuario_id", OLD."capacitacion_id",
        OLD."nombre_completo", OLD."tipo_documento", OLD."numero_documento",
        OLD."capacitacion_titulo", OLD."nota", OLD."aprobado_en", OLD."empresa_razon_social",
        OLD."empresa_logo_url", OLD."empresa_color_primario", OLD."empresa_color_acento", OLD."firmas", OLD."plantilla_version", OLD."emitido_en") THEN
        RAISE EXCEPTION 'El certificado emitido no se puede modificar'
            USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER certificados_sin_cambios
    BEFORE UPDATE OR DELETE ON "certificados"
    FOR EACH ROW EXECUTE FUNCTION certificados_inmutable();

CREATE TRIGGER certificados_sin_truncar
    BEFORE TRUNCATE ON "certificados"
    FOR EACH STATEMENT EXECUTE FUNCTION certificados_inmutable();

-- Una vez emitido, el avance no puede soltar ni cambiar su certificado
-- (p. ej. una reactivación del administrador).
CREATE FUNCTION avances_certificado_fijo() RETURNS trigger AS $$
BEGIN
    IF OLD."certificado_codigo" IS NOT NULL
       AND NEW."certificado_codigo" IS DISTINCT FROM OLD."certificado_codigo" THEN
        RAISE EXCEPTION 'El certificado emitido no se puede modificar'
            USING ERRCODE = 'P0001', HINT = 'certificado_inmutable';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER avances_capacitacion_certificado_fijo
    BEFORE UPDATE OF "certificado_codigo" ON "avances_capacitacion"
    FOR EACH ROW EXECUTE FUNCTION avances_certificado_fijo();
