ALTER TABLE "capacitaciones" ADD COLUMN "version_capsulas" INTEGER NOT NULL DEFAULT 0;
CREATE TYPE "TipoCapsula" AS ENUM ('VIDEO','DIAPOSITIVAS','JUEGO');
CREATE TABLE "capsulas" (
 "id" UUID NOT NULL PRIMARY KEY,
 "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "material_id" UUID REFERENCES "materiales_capacitacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "creado_por_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "tipo" "TipoCapsula" NOT NULL,
 "titulo" VARCHAR(120) NOT NULL CHECK (length(trim("titulo")) > 0),
 "descripcion" VARCHAR(1000),
 "orden" INTEGER NOT NULL CHECK ("orden" > 0),
 "contenido" JSONB NOT NULL,
 "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "actualizado_en" TIMESTAMP(3) NOT NULL,
 CHECK (("tipo" = 'JUEGO') = ("material_id" IS NULL))
);
CREATE INDEX "capsulas_capacitacion_id_orden_idx" ON "capsulas"("capacitacion_id","orden");
CREATE INDEX "capsulas_material_id_idx" ON "capsulas"("material_id");
