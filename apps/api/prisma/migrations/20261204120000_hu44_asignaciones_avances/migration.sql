CREATE TABLE "asignaciones_capacitacion" (
 "id" UUID NOT NULL PRIMARY KEY,
 "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "puesto_id" UUID NOT NULL REFERENCES "puestos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "fecha_limite" DATE,
 "asignado_por_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "asignaciones_capacitacion_capacitacion_id_puesto_id_key" ON "asignaciones_capacitacion"("capacitacion_id","puesto_id");
CREATE INDEX "asignaciones_capacitacion_puesto_id_idx" ON "asignaciones_capacitacion"("puesto_id");

CREATE TABLE "avances_capacitacion" (
 "id" UUID NOT NULL PRIMARY KEY,
 "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capacitacion_id" UUID NOT NULL REFERENCES "capacitaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "capsulas_completadas" INTEGER NOT NULL DEFAULT 0 CHECK ("capsulas_completadas" >= 0),
 "mejor_nota" DOUBLE PRECISION CHECK ("mejor_nota" >= 0 AND "mejor_nota" <= 20),
 "intentos_usados" INTEGER NOT NULL DEFAULT 0 CHECK ("intentos_usados" >= 0),
 "iniciado_en" TIMESTAMP(3),
 "aprobado_en" TIMESTAMP(3),
 "actualizado_en" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "avances_capacitacion_usuario_id_capacitacion_id_key" ON "avances_capacitacion"("usuario_id","capacitacion_id");
CREATE INDEX "avances_capacitacion_capacitacion_id_idx" ON "avances_capacitacion"("capacitacion_id");
