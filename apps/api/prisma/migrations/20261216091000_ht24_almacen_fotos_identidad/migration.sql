ALTER TABLE "envios_identidad"
  ALTER COLUMN "anverso" DROP NOT NULL,
  ALTER COLUMN "reverso" DROP NOT NULL,
  ALTER COLUMN "selfie" DROP NOT NULL,
  ADD COLUMN "objeto_id" UUID,
  ADD CONSTRAINT "envios_identidad_origen_fotos" CHECK (
    ("objeto_id" IS NULL AND "anverso" IS NOT NULL AND "reverso" IS NOT NULL AND "selfie" IS NOT NULL) OR
    ("objeto_id" IS NOT NULL AND "anverso" IS NULL AND "reverso" IS NULL AND "selfie" IS NULL)
  );
