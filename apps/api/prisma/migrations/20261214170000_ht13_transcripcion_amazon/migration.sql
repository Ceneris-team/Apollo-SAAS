CREATE TYPE "EstadoTranscripcion" AS ENUM (
  'NO_APLICA',
  'PENDIENTE',
  'PROCESANDO',
  'LISTO',
  'ERROR'
);

ALTER TABLE "materiales_capacitacion"
ADD COLUMN "transcripcion_estado" "EstadoTranscripcion" NOT NULL DEFAULT 'NO_APLICA',
ADD COLUMN "transcripcion_motivo" VARCHAR(500),
ADD COLUMN "transcripcion_job_name" TEXT,
ADD COLUMN "transcripcion_intentos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "transcripcion_lease_hasta" TIMESTAMPTZ(3),
ADD COLUMN "transcripcion_lease_token" UUID,
ADD COLUMN "transcripcion_audio_key" TEXT;

UPDATE "materiales_capacitacion"
SET "transcripcion_estado" = 'LISTO'
WHERE "transcripcion_disponible" = true;

CREATE INDEX "materiales_capacitacion_transcripcion_estado_lease_idx"
ON "materiales_capacitacion"("transcripcion_estado", "transcripcion_lease_hasta");
