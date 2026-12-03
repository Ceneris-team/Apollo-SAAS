CREATE TYPE "EstadoCapacitacion" AS ENUM ('DRAFT', 'IN_REVIEW', 'OBSERVED', 'APPROVED', 'PUBLISHED');
CREATE TABLE "capacitaciones" (
 "id" UUID NOT NULL PRIMARY KEY,
 "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "creado_por_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "titulo" VARCHAR(200) NOT NULL CHECK (length(trim("titulo")) > 0),
 "descripcion" VARCHAR(5000) NOT NULL CHECK (length(trim("descripcion")) > 0),
 "categoria" VARCHAR(120) NOT NULL CHECK (length(trim("categoria")) > 0),
 "duracion_minutos" INTEGER NOT NULL CHECK ("duracion_minutos" > 0),
 "nota_minima" DOUBLE PRECISION NOT NULL DEFAULT 11 CHECK ("nota_minima" BETWEEN 0 AND 20),
 "intentos" INTEGER NOT NULL CHECK ("intentos" > 0),
 "estado" "EstadoCapacitacion" NOT NULL DEFAULT 'DRAFT',
 "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "capacitaciones_empresa_id_creado_por_id_creado_en_idx" ON "capacitaciones"("empresa_id", "creado_por_id", "creado_en");
