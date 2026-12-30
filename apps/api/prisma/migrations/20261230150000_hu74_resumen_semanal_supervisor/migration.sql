-- HU-74: resumen semanal de pendientes para supervisores con prevención de duplicados y aislamiento RLS.
CREATE TYPE "EstadoEnvioResumenSemanal" AS ENUM (
  'ACEPTADO_PROVEEDOR',
  'SIN_CORREO_VALIDO',
  'SIN_ALCANCE',
  'FALLIDO'
);

CREATE TABLE "envios_resumen_semanal" (
  "id" UUID NOT NULL,
  "empresa_id" UUID NOT NULL,
  "supervisor_id" UUID NOT NULL,
  "periodo" VARCHAR(12) NOT NULL,
  "periodo_inicio" DATE NOT NULL,
  "periodo_fin" DATE NOT NULL,
  "correo_destino" VARCHAR(254),
  "sede_nombre" VARCHAR(120),
  "area_nombre" VARCHAR(120),
  "estado" "EstadoEnvioResumenSemanal" NOT NULL,
  "total_pendientes" INTEGER NOT NULL DEFAULT 0,
  "total_vencidas" INTEGER NOT NULL DEFAULT 0,
  "intentos" INTEGER NOT NULL DEFAULT 1,
  "proveedor_intento_id" VARCHAR(100),
  "proveedor_mensaje_id" VARCHAR(200),
  "codigo_error" VARCHAR(60),
  "motivo_error" VARCHAR(300),
  "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "envios_resumen_semanal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "envios_resumen_semanal_empresa_id_fkey" FOREIGN KEY ("empresa_id")
    REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "envios_resumen_semanal_supervisor_id_fkey" FOREIGN KEY ("supervisor_id")
    REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Un solo registro por supervisor y periodo semanal evita duplicar envíos en reejecuciones o réplicas.
CREATE UNIQUE INDEX "envios_resumen_semanal_empresa_id_supervisor_id_periodo_key"
  ON "envios_resumen_semanal"("empresa_id", "supervisor_id", "periodo");
CREATE INDEX "envios_resumen_semanal_empresa_id_actualizado_en_idx"
  ON "envios_resumen_semanal"("empresa_id", "actualizado_en");
CREATE INDEX "envios_resumen_semanal_supervisor_id_periodo_idx"
  ON "envios_resumen_semanal"("supervisor_id", "periodo");

ALTER TABLE "envios_resumen_semanal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "envios_resumen_semanal" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "envios_resumen_semanal"
  USING (current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid)
  WITH CHECK (current_setting('app.is_platform', true) = 'true'
    OR "empresa_id" = NULLIF(current_setting('app.empresa_id', true), '')::uuid);
