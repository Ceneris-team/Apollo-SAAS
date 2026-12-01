ALTER TABLE "empresas" ADD COLUMN "max_archivo_bytes" INTEGER NOT NULL DEFAULT 1000000000 CHECK ("max_archivo_bytes" BETWEEN 1 AND 1000000000);
CREATE TYPE "EstadoMaterial" AS ENUM ('INICIANDO','SUBIENDO','COMPLETANDO','PROCESANDO','LISTO','ERROR','CANCELADO');
CREATE TABLE "materiales_capacitacion" (
 "id" UUID NOT NULL PRIMARY KEY, "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "creado_por_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "cliente_id" UUID NOT NULL, "nombre" VARCHAR(240) NOT NULL, "extension" VARCHAR(5) NOT NULL,
 "bytes" INTEGER NOT NULL CHECK ("bytes" BETWEEN 1 AND 1000000000), "hashes" JSONB NOT NULL,
 "clave_s3" TEXT NOT NULL UNIQUE, "upload_id" TEXT, "estado" "EstadoMaterial" NOT NULL DEFAULT 'INICIANDO',
 "motivo" VARCHAR(500), "metadatos" JSONB, "lease_hasta" TIMESTAMP(3), "lease_token" UUID,
 "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "actualizado_en" TIMESTAMP(3) NOT NULL,
 UNIQUE ("capacitacion_id","cliente_id")
);
CREATE INDEX "materiales_capacitacion_estado_lease_hasta_idx" ON "materiales_capacitacion"("estado","lease_hasta");
