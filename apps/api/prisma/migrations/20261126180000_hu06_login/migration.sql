-- HU-06: bloqueo por cinco fallos y sesión persistente con 30 min de inactividad.
CREATE TABLE "intentos_login" (
    "id" UUID NOT NULL,
    "clave_empresa" VARCHAR(63) NOT NULL,
    "usuario" VARCHAR(50) NOT NULL,
    "intentos_fallidos" INTEGER NOT NULL DEFAULT 0,
    "bloqueado_hasta" TIMESTAMPTZ(6),
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "intentos_login_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sesiones" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "empresa_id" UUID,
    "token_hash" VARCHAR(64) NOT NULL,
    "creada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultima_actividad" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expira_en" TIMESTAMPTZ(6) NOT NULL,
    "revocada_en" TIMESTAMPTZ(6),
    CONSTRAINT "sesiones_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "intentos_login_empresa_usuario_key" ON "intentos_login"("clave_empresa", "usuario");
CREATE INDEX "intentos_login_bloqueado_hasta_idx" ON "intentos_login"("bloqueado_hasta");
CREATE UNIQUE INDEX "sesiones_token_hash_key" ON "sesiones"("token_hash");
CREATE INDEX "sesiones_empresa_usuario_revocada_idx" ON "sesiones"("empresa_id", "usuario_id", "revocada_en");
CREATE INDEX "sesiones_expira_en_idx" ON "sesiones"("expira_en");

ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuario_id_fkey"
  FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_empresa_id_fkey"
  FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
