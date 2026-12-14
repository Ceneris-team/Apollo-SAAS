ALTER TABLE "envios_identidad" ADD COLUMN "motivo_rechazo" TEXT;

-- Los rechazos anteriores no tenían un campo para el motivo. Exigirlo en
-- las nuevas revisiones sin inventar un motivo para registros existentes.
ALTER TABLE "envios_identidad" ADD CONSTRAINT "envios_identidad_motivo_estado"
  CHECK (
    CASE WHEN "estado" = 'RECHAZADA'
      THEN "motivo_rechazo" IS NOT NULL AND "motivo_rechazo" ~ '[^[:space:]]'
      ELSE "motivo_rechazo" IS NULL
    END
  ) NOT VALID;
