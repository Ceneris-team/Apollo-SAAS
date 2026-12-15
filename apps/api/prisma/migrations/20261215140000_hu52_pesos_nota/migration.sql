-- HU-52: el creador define cuánto pesa cada actividad del curso en la nota
-- y cómo se redondea. Sin pesos, la nota se calcula como antes.

CREATE TYPE "RedondeoNota" AS ENUM ('DOS_DECIMALES', 'ENTERO_MEDIO_ARRIBA', 'ENTERO_TRUNCADO');

ALTER TABLE "capacitaciones"
  ADD COLUMN "pesos_nota" JSONB,
  ADD COLUMN "redondeo_nota" "RedondeoNota" NOT NULL DEFAULT 'DOS_DECIMALES';
