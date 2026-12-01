ALTER TABLE "capacitaciones" ADD COLUMN "version_preguntas" INTEGER NOT NULL DEFAULT 0;
CREATE TYPE "TipoPregunta" AS ENUM ('OPCION_UNICA','OPCION_MULTIPLE','VERDADERO_FALSO');
CREATE TYPE "OrigenPregunta" AS ENUM ('MANUAL','IA');
CREATE TABLE "preguntas" (
 "id" UUID NOT NULL PRIMARY KEY,
 "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capsula_id" UUID REFERENCES "capsulas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "creado_por_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "tipo" "TipoPregunta" NOT NULL,
 "origen" "OrigenPregunta" NOT NULL DEFAULT 'MANUAL',
 "enunciado" VARCHAR(500) NOT NULL CHECK (length(trim("enunciado")) > 0),
 "opciones" JSONB NOT NULL CHECK (jsonb_typeof("opciones") = 'array'),
 "explicacion" VARCHAR(1000) NOT NULL CHECK (length(trim("explicacion")) > 0),
 "segundo" DOUBLE PRECISION CHECK ("segundo" >= 0),
 "orden" INTEGER NOT NULL CHECK ("orden" > 0),
 "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "actualizado_en" TIMESTAMP(3) NOT NULL,
 CHECK (("capsula_id" IS NULL) = ("segundo" IS NULL))
);
CREATE INDEX "preguntas_capacitacion_id_orden_idx" ON "preguntas"("capacitacion_id","orden");
CREATE INDEX "preguntas_capsula_id_segundo_idx" ON "preguntas"("capsula_id","segundo");
