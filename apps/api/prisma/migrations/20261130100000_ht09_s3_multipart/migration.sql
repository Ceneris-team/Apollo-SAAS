CREATE TYPE "estado_subida_s3" AS ENUM ('INICIADA', 'COMPLETADA', 'ABORTADA');

CREATE TABLE "subidas_s3" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "clave_objeto" VARCHAR(512) NOT NULL,
    "upload_id" VARCHAR(2048) NOT NULL,
    "nombre_archivo" VARCHAR(255) NOT NULL,
    "tipo_contenido" VARCHAR(255) NOT NULL,
    "tamano_bytes" BIGINT NOT NULL,
    "tamano_parte" INTEGER NOT NULL,
    "estado" "estado_subida_s3" NOT NULL DEFAULT 'INICIADA',
    "expira_en" TIMESTAMPTZ(6) NOT NULL,
    "creada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completada_en" TIMESTAMPTZ(6),

    CONSTRAINT "subidas_s3_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subidas_s3_usuario_id_fkey"
        FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "subidas_s3_empresa_id_fkey"
        FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "subidas_s3_clave_objeto_key" ON "subidas_s3"("clave_objeto");
CREATE INDEX "subidas_s3_usuario_estado_idx" ON "subidas_s3"("usuario_id", "estado");
CREATE INDEX "subidas_s3_empresa_estado_idx" ON "subidas_s3"("empresa_id", "estado");
CREATE INDEX "subidas_s3_expira_en_idx" ON "subidas_s3"("expira_en");
