-- HU-14 (APO-69/70): gestión de sedes. Ubicación y vigencia opcionales; las sedes
-- no se eliminan, se desactivan. El nombre sigue siendo único por empresa (también
-- frente a sedes inactivas) gracias a "sedes_empresa_id_nombre_key".
ALTER TABLE "sedes"
  ADD COLUMN "ubicacion" VARCHAR(250),
  ADD COLUMN "vigencia_desde" DATE,
  ADD COLUMN "vigencia_hasta" DATE,
  ADD COLUMN "activa" BOOLEAN NOT NULL DEFAULT true,
  ADD CONSTRAINT "sedes_vigencia_valida"
    CHECK ("vigencia_desde" IS NULL OR "vigencia_hasta" IS NULL OR "vigencia_hasta" >= "vigencia_desde");
