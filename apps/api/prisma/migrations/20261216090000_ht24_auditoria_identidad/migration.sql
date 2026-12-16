CREATE TYPE "CampoFotoIdentidad" AS ENUM ('anverso', 'reverso', 'selfie');

CREATE TABLE "accesos_fotos_identidad" (
  "id" UUID NOT NULL PRIMARY KEY,
  "empresa_id" UUID NOT NULL,
  "usuario_id" UUID NOT NULL,
  "actor_id" UUID NOT NULL,
  "version" TEXT NOT NULL,
  "enviado_en" TIMESTAMPTZ(3) NOT NULL,
  "foto" "CampoFotoIdentidad" NOT NULL,
  "consultado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "accesos_fotos_identidad_empresa_id_usuario_id_consultado_en_idx"
  ON "accesos_fotos_identidad" ("empresa_id", "usuario_id", "consultado_en");

ALTER TABLE "accesos_fotos_identidad" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "accesos_fotos_identidad" FORCE ROW LEVEL SECURITY;

CREATE POLICY "consultar_accesos_identidad" ON "accesos_fotos_identidad" FOR SELECT
  USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID);

CREATE POLICY "registrar_acceso_identidad" ON "accesos_fotos_identidad" FOR INSERT
  WITH CHECK (
    "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    AND EXISTS (
      SELECT 1 FROM "usuarios" actor
      WHERE actor."id" = "actor_id"
        AND actor."empresa_id" = "accesos_fotos_identidad"."empresa_id"
        AND actor."activo"
        AND actor."rol" IN ('ADMINISTRADOR_EMPRESA', 'SUPERVISOR')
    )
  );
