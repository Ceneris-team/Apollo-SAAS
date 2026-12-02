-- HU-03: planes, límites por empresa, billetera de créditos de IA y avisos dentro del sistema.

-- CreateEnum
CREATE TYPE "PeriodoCreditosIa" AS ENUM ('DIARIO', 'SEMANAL', 'MENSUAL');

-- CreateEnum
CREATE TYPE "OperacionIa" AS ENUM ('GENERAR_CAPACITACION', 'GENERAR_PREGUNTAS', 'GENERAR_IMAGEN');

-- CreateEnum
CREATE TYPE "RecursoLimite" AS ENUM ('USUARIOS', 'ALMACENAMIENTO', 'CREDITOS_IA');

-- CreateEnum
CREATE TYPE "TipoNotificacion" AS ENUM ('LIMITE_CERCANO', 'LIMITE_ALCANZADO');

-- AlterTable
ALTER TABLE "empresas" ADD COLUMN     "limite_almacenamiento_bytes" BIGINT,
ADD COLUMN     "limite_creditos_ia" INTEGER,
ADD COLUMN     "limite_usuarios" INTEGER,
ADD COLUMN     "plan_id" VARCHAR(20) NOT NULL DEFAULT 'ESTANDAR';

-- CreateTable
CREATE TABLE "planes" (
    "id" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "orden" INTEGER NOT NULL,
    "max_usuarios" INTEGER NOT NULL,
    "max_almacenamiento_bytes" BIGINT NOT NULL,
    "creditos_ia_mensuales" INTEGER NOT NULL,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planes_pkey" PRIMARY KEY ("id")
);

-- HU-03: planes iniciales (valores provisionales, editables sin desplegar).
-- 1 GB = 1 000 000 000 bytes. Créditos: 1 crédito = S/ 0.10.
INSERT INTO "planes" ("id", "nombre", "orden", "max_usuarios", "max_almacenamiento_bytes", "creditos_ia_mensuales", "actualizado_en") VALUES
  ('BASICO',   'Básico',   1,   50,  10000000000,   750, CURRENT_TIMESTAMP),
  ('ESTANDAR', 'Estándar', 2,  250,  50000000000,  3750, CURRENT_TIMESTAMP),
  ('PREMIUM',  'Premium',  3, 1000, 200000000000, 15000, CURRENT_TIMESTAMP);

-- CreateTable
CREATE TABLE "configuracion_ia" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "periodo" "PeriodoCreditosIa" NOT NULL DEFAULT 'MENSUAL',
    "valor_credito_centimos" INTEGER NOT NULL DEFAULT 10,
    "max_regeneraciones" INTEGER NOT NULL DEFAULT 3,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "configuracion_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "costos_operacion_ia" (
    "operacion" "OperacionIa" NOT NULL,
    "creditos" INTEGER NOT NULL,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "costos_operacion_ia_pkey" PRIMARY KEY ("operacion")
);

-- CreateTable
CREATE TABLE "movimientos_creditos_ia" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "periodo" VARCHAR(10) NOT NULL,
    "operacion" "OperacionIa" NOT NULL,
    "creditos" INTEGER NOT NULL,
    "usuario_id" UUID,
    "referencia" VARCHAR(100),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_creditos_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avisos_limite" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "recurso" "RecursoLimite" NOT NULL,
    "umbral" INTEGER NOT NULL,
    "ciclo" VARCHAR(40) NOT NULL,
    "uso" BIGINT NOT NULL,
    "limite" BIGINT NOT NULL,
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avisos_limite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "tipo" "TipoNotificacion" NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "mensaje" VARCHAR(500) NOT NULL,
    "aviso_id" UUID,
    "leida_en" TIMESTAMPTZ(6),
    "creada_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cambios_limites_empresa" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "plan_anterior_id" VARCHAR(20) NOT NULL,
    "plan_nuevo_id" VARCHAR(20) NOT NULL,
    "anterior" JSONB NOT NULL,
    "nuevo" JSONB NOT NULL,
    "realizado_por_id" UUID NOT NULL,
    "realizado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cambios_limites_empresa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "movimientos_creditos_ia_empresa_id_periodo_idx" ON "movimientos_creditos_ia"("empresa_id", "periodo");

-- CreateIndex
CREATE UNIQUE INDEX "avisos_limite_empresa_id_recurso_umbral_ciclo_key" ON "avisos_limite"("empresa_id", "recurso", "umbral", "ciclo");

-- CreateIndex
CREATE INDEX "notificaciones_usuario_id_leida_en_creada_en_idx" ON "notificaciones"("usuario_id", "leida_en", "creada_en");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_usuario_id_aviso_id_key" ON "notificaciones"("usuario_id", "aviso_id");

-- CreateIndex
CREATE INDEX "cambios_limites_empresa_empresa_id_realizado_en_idx" ON "cambios_limites_empresa"("empresa_id", "realizado_en");

-- CreateIndex
CREATE INDEX "empresas_plan_id_idx" ON "empresas"("plan_id");

-- AddForeignKey
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "planes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_creditos_ia" ADD CONSTRAINT "movimientos_creditos_ia_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_creditos_ia" ADD CONSTRAINT "movimientos_creditos_ia_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_limite" ADD CONSTRAINT "avisos_limite_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_aviso_id_fkey" FOREIGN KEY ("aviso_id") REFERENCES "avisos_limite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cambios_limites_empresa" ADD CONSTRAINT "cambios_limites_empresa_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cambios_limites_empresa" ADD CONSTRAINT "cambios_limites_empresa_realizado_por_id_fkey" FOREIGN KEY ("realizado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- HU-03: parámetros globales de IA (una sola fila) y costos por operación.
INSERT INTO "configuracion_ia" ("id", "periodo", "valor_credito_centimos", "max_regeneraciones", "actualizado_en")
VALUES (1, 'MENSUAL', 10, 3, CURRENT_TIMESTAMP);

INSERT INTO "costos_operacion_ia" ("operacion", "creditos", "actualizado_en") VALUES
  ('GENERAR_CAPACITACION', 100, CURRENT_TIMESTAMP),
  ('GENERAR_PREGUNTAS',     10, CURRENT_TIMESTAMP),
  ('GENERAR_IMAGEN',         5, CURRENT_TIMESTAMP);

-- Reglas que Prisma no modela.
ALTER TABLE "planes" ADD CONSTRAINT "planes_valores_positivos_chk"
  CHECK ("max_usuarios" > 0 AND "max_almacenamiento_bytes" > 0 AND "creditos_ia_mensuales" >= 0);
ALTER TABLE "empresas" ADD CONSTRAINT "empresas_limites_positivos_chk"
  CHECK (("limite_usuarios" IS NULL OR "limite_usuarios" > 0)
     AND ("limite_almacenamiento_bytes" IS NULL OR "limite_almacenamiento_bytes" > 0)
     AND ("limite_creditos_ia" IS NULL OR "limite_creditos_ia" >= 0));
ALTER TABLE "configuracion_ia" ADD CONSTRAINT "configuracion_ia_fila_unica_chk"
  CHECK ("id" = 1 AND "valor_credito_centimos" > 0 AND "max_regeneraciones" >= 0);
ALTER TABLE "costos_operacion_ia" ADD CONSTRAINT "costos_operacion_ia_creditos_chk" CHECK ("creditos" >= 0);
ALTER TABLE "movimientos_creditos_ia" ADD CONSTRAINT "movimientos_creditos_ia_creditos_chk" CHECK ("creditos" <> 0);
ALTER TABLE "avisos_limite" ADD CONSTRAINT "avisos_limite_umbral_chk" CHECK ("umbral" IN (80, 100));

-- Movimientos de créditos e historial de límites son de solo inserción.
CREATE FUNCTION hu03_solo_insercion() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% es de solo inserción', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER movimientos_creditos_ia_sin_cambios
  BEFORE UPDATE OR DELETE ON "movimientos_creditos_ia"
  FOR EACH ROW EXECUTE FUNCTION hu03_solo_insercion();

CREATE TRIGGER cambios_limites_empresa_sin_cambios
  BEFORE UPDATE OR DELETE ON "cambios_limites_empresa"
  FOR EACH ROW EXECUTE FUNCTION hu03_solo_insercion();
