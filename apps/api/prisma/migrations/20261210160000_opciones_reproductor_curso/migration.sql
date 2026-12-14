ALTER TABLE "capacitaciones"
  ADD COLUMN "permitir_retroceder" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "permitir_repetir_juegos" BOOLEAN NOT NULL DEFAULT false;
