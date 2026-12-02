ALTER TABLE "fotos_perfil" ADD COLUMN "empresa_id" UUID;
UPDATE "fotos_perfil" AS f
SET "empresa_id" = u."empresa_id"
FROM "usuarios" AS u
WHERE u."id" = f."usuario_id";
ALTER TABLE "fotos_perfil"
  ADD CONSTRAINT "fotos_perfil_empresa_id_fkey"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "fotos_perfil_empresa_id_idx" ON "fotos_perfil"("empresa_id");

ALTER TABLE "preferencias_perfil" ADD COLUMN "empresa_id" UUID;
UPDATE "preferencias_perfil" AS p
SET "empresa_id" = u."empresa_id"
FROM "usuarios" AS u
WHERE u."id" = p."usuario_id";
ALTER TABLE "preferencias_perfil"
  ADD CONSTRAINT "preferencias_perfil_empresa_id_fkey"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "preferencias_perfil_empresa_id_idx" ON "preferencias_perfil"("empresa_id");

ALTER TABLE "materiales_capacitacion" ADD COLUMN "empresa_id" UUID;
UPDATE "materiales_capacitacion" AS m
SET "empresa_id" = c."empresa_id"
FROM "capacitaciones" AS c
WHERE c."id" = m."capacitacion_id";
ALTER TABLE "materiales_capacitacion"
  ALTER COLUMN "empresa_id" SET NOT NULL,
  ADD CONSTRAINT "materiales_capacitacion_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "materiales_capacitacion_empresa_id_idx"
  ON "materiales_capacitacion"("empresa_id");

ALTER TABLE "capsulas" ADD COLUMN "empresa_id" UUID;
UPDATE "capsulas" AS c
SET "empresa_id" = cap."empresa_id"
FROM "capacitaciones" AS cap
WHERE cap."id" = c."capacitacion_id";
ALTER TABLE "capsulas"
  ALTER COLUMN "empresa_id" SET NOT NULL,
  ADD CONSTRAINT "capsulas_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "capsulas_empresa_id_idx" ON "capsulas"("empresa_id");

ALTER TABLE "preguntas" ADD COLUMN "empresa_id" UUID;
UPDATE "preguntas" AS p
SET "empresa_id" = c."empresa_id"
FROM "capacitaciones" AS c
WHERE c."id" = p."capacitacion_id";
ALTER TABLE "preguntas"
  ALTER COLUMN "empresa_id" SET NOT NULL,
  ADD CONSTRAINT "preguntas_empresa_id_fkey"
    FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "preguntas_empresa_id_idx" ON "preguntas"("empresa_id");

CREATE POLICY "tenant_isolation" ON "usuarios"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    OR (
      "empresa_id" IS NULL
      AND "rol" = 'SUPERADMIN'
      AND current_setting('app.is_auth', true) = 'true'
    )
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
    OR (
      "empresa_id" IS NULL
      AND "rol" = 'SUPERADMIN'
      AND current_setting('app.is_auth', true) = 'true'
    )
  );
CREATE POLICY "tenant_isolation" ON "auditoria_empresas"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "sedes"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "areas"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "puestos"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "capacitaciones"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "subidas_s3"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "fotos_perfil"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "preferencias_perfil"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "materiales_capacitacion"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "capsulas"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );
CREATE POLICY "tenant_isolation" ON "preguntas"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::UUID
  );

ALTER TABLE "usuarios" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usuarios" FORCE ROW LEVEL SECURITY;
ALTER TABLE "auditoria_empresas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auditoria_empresas" FORCE ROW LEVEL SECURITY;
ALTER TABLE "sedes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sedes" FORCE ROW LEVEL SECURITY;
ALTER TABLE "areas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "areas" FORCE ROW LEVEL SECURITY;
ALTER TABLE "puestos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "puestos" FORCE ROW LEVEL SECURITY;
ALTER TABLE "capacitaciones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "capacitaciones" FORCE ROW LEVEL SECURITY;
ALTER TABLE "subidas_s3" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subidas_s3" FORCE ROW LEVEL SECURITY;
ALTER TABLE "fotos_perfil" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fotos_perfil" FORCE ROW LEVEL SECURITY;
ALTER TABLE "preferencias_perfil" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "preferencias_perfil" FORCE ROW LEVEL SECURITY;
ALTER TABLE "materiales_capacitacion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "materiales_capacitacion" FORCE ROW LEVEL SECURITY;
ALTER TABLE "capsulas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "capsulas" FORCE ROW LEVEL SECURITY;
ALTER TABLE "preguntas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "preguntas" FORCE ROW LEVEL SECURITY;
