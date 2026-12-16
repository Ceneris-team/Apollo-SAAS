-- HU-54: espera en horas entre intentos de una capacitación (0: sin espera).
ALTER TABLE "capacitaciones" ADD COLUMN "espera_intentos_horas" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "capacitaciones" ADD CONSTRAINT "capacitaciones_espera_intentos_horas_check"
  CHECK ("espera_intentos_horas" BETWEEN 0 AND 720);
