CREATE TYPE "EstadoRender" AS ENUM ('NO_APLICA','PENDIENTE','PROCESANDO','LISTO','ERROR');
ALTER TABLE "materiales_capacitacion"
  ADD COLUMN "render_estado" "EstadoRender" NOT NULL DEFAULT 'NO_APLICA',
  ADD COLUMN "render_motivo" VARCHAR(500),
  ADD COLUMN "render" JSONB,
  ADD COLUMN "render_intentos" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "render_lease_hasta" TIMESTAMP(3),
  ADD COLUMN "render_lease_token" UUID;
CREATE INDEX "materiales_capacitacion_render_estado_render_lease_hasta_idx" ON "materiales_capacitacion"("render_estado","render_lease_hasta");
-- Documentos ya verificados antes de HU-20: quedan en cola para generar sus diapositivas.
UPDATE "materiales_capacitacion" SET "render_estado" = 'PENDIENTE' WHERE "estado" = 'LISTO' AND "extension" IN ('pdf','ppt','pptx');
