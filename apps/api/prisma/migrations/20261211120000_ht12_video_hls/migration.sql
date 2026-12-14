CREATE TYPE "EstadoVideo" AS ENUM ('NO_APLICA', 'PENDIENTE', 'PROCESANDO', 'LISTO', 'ERROR');

ALTER TABLE "materiales_capacitacion"
ADD COLUMN "video_estado" "EstadoVideo" NOT NULL DEFAULT 'NO_APLICA',
ADD COLUMN "video_motivo" VARCHAR(500),
ADD COLUMN "video_job_id" TEXT,
ADD COLUMN "video_manifest_key" TEXT,
ADD COLUMN "video_thumbnail_key" TEXT,
ADD COLUMN "video_intentos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "video_lease_hasta" TIMESTAMPTZ(6),
ADD COLUMN "video_lease_token" UUID;

CREATE INDEX "materiales_capacitacion_video_estado_video_lease_hasta_idx"
ON "materiales_capacitacion"("video_estado", "video_lease_hasta");
