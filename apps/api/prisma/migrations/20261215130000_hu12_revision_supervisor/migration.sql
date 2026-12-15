-- HU-12: el supervisor envía capacitaciones a revisión y el administrador las
-- aprueba o devuelve. Se guarda cuándo se envió y se avisa dentro del sistema.

ALTER TYPE "TipoNotificacion" ADD VALUE 'CAPACITACION_EN_REVISION';
ALTER TYPE "TipoNotificacion" ADD VALUE 'CAPACITACION_OBSERVADA';
ALTER TYPE "TipoNotificacion" ADD VALUE 'CAPACITACION_PUBLICADA';

ALTER TABLE "capacitaciones" ADD COLUMN "enviada_revision_en" TIMESTAMP(3);

ALTER TABLE "notificaciones" ADD COLUMN "capacitacion_id" UUID;
ALTER TABLE "notificaciones"
  ADD CONSTRAINT "notificaciones_capacitacion_id_fkey"
  FOREIGN KEY ("capacitacion_id") REFERENCES "capacitaciones"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "notificaciones_capacitacion_id_idx" ON "notificaciones"("capacitacion_id");
