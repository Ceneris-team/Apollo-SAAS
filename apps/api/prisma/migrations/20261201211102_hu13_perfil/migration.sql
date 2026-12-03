-- CreateEnum
CREATE TYPE "RegionPerfil" AS ENUM ('ES_PE', 'ES_ES', 'EN_US');

-- CreateEnum
CREATE TYPE "FrecuenciaResumen" AS ENUM ('DIARIA', 'SEMANAL', 'MENSUAL', 'DESACTIVADA');

-- DropIndex
DROP INDEX "usuarios_busqueda_trgm_idx";

-- DropIndex
DROP INDEX "usuarios_numero_documento_trgm_idx";

-- AlterTable
ALTER TABLE "sesiones" ADD COLUMN     "agente" VARCHAR(512),
ALTER COLUMN "familia_creada_en" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "password_cambiado_en" TIMESTAMPTZ(6),
ADD COLUMN     "perfil_actualizado_en" TIMESTAMPTZ(6),
ADD COLUMN     "region_perfil" "RegionPerfil" NOT NULL DEFAULT 'ES_PE',
ADD COLUMN     "telefono" VARCHAR(16);

-- CreateTable
CREATE TABLE "fotos_perfil" (
    "usuario_id" UUID NOT NULL,
    "tipo" VARCHAR(24) NOT NULL,
    "contenido" BYTEA NOT NULL,

    CONSTRAINT "fotos_perfil_pkey" PRIMARY KEY ("usuario_id")
);

-- CreateTable
CREATE TABLE "preferencias_perfil" (
    "usuario_id" UUID NOT NULL,
    "frecuencia" "FrecuenciaResumen" NOT NULL DEFAULT 'SEMANAL',
    "nuevos_accesos" BOOLEAN NOT NULL DEFAULT true,
    "intentos_fallidos" BOOLEAN NOT NULL DEFAULT true,
    "cambios_seguridad" BOOLEAN NOT NULL DEFAULT true,
    "nuevas_empresas" BOOLEAN NOT NULL DEFAULT true,
    "estado_empresas" BOOLEAN NOT NULL DEFAULT true,
    "facturacion" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "preferencias_perfil_pkey" PRIMARY KEY ("usuario_id")
);

-- AddForeignKey
ALTER TABLE "fotos_perfil" ADD CONSTRAINT "fotos_perfil_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preferencias_perfil" ADD CONSTRAINT "preferencias_perfil_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
