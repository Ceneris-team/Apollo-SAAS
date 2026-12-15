ALTER TABLE "materiales_capacitacion"
ADD COLUMN "transcripcion" JSONB;

ALTER TABLE "materiales_capacitacion"
ADD COLUMN "transcripcion_disponible" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "capsulas"
ADD COLUMN "generada_por_ia" BOOLEAN NOT NULL DEFAULT false;
