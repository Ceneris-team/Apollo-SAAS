CREATE TYPE "EstadoJuegoRevision" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED');

CREATE TABLE "juegos_revisiones" (
    "id" UUID NOT NULL PRIMARY KEY,
    "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "capsula_id" UUID NOT NULL REFERENCES "capsulas"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "estado" "EstadoJuegoRevision" NOT NULL DEFAULT 'DRAFT',
    "contenido" JSONB NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publicado_en" TIMESTAMP(3),
    "publicado_por_id" UUID REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CHECK (("estado" = 'PUBLISHED' AND "publicado_en" IS NOT NULL AND "publicado_por_id" IS NOT NULL)
        OR ("estado" <> 'PUBLISHED' AND "publicado_en" IS NULL AND "publicado_por_id" IS NULL))
);

CREATE UNIQUE INDEX "juegos_revisiones_capsula_activa_key"
    ON "juegos_revisiones"("capsula_id") WHERE "estado" IN ('DRAFT', 'IN_REVIEW');
CREATE INDEX "juegos_revisiones_empresa_id_capsula_id_publicado_en_idx"
    ON "juegos_revisiones"("empresa_id", "capsula_id", "publicado_en");

CREATE TABLE "intentos_juego" (
    "id" UUID NOT NULL PRIMARY KEY,
    "empresa_id" UUID NOT NULL REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "revision_id" UUID NOT NULL REFERENCES "juegos_revisiones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "clave" UUID NOT NULL,
    "resultado" JSONB NOT NULL,
    "completado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "intentos_juego_usuario_id_revision_id_clave_key"
    ON "intentos_juego"("usuario_id", "revision_id", "clave");
CREATE INDEX "intentos_juego_empresa_id_usuario_id_completado_en_idx"
    ON "intentos_juego"("empresa_id", "usuario_id", "completado_en");

ALTER TABLE "juegos_revisiones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "intentos_juego" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "juegos_revisiones"
    USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
    WITH CHECK ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid);
CREATE POLICY "tenant_isolation" ON "intentos_juego"
    USING ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
    WITH CHECK ("empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid);
