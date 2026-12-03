-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('DNI', 'CE');

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "area_id" UUID,
ADD COLUMN     "numero_documento" VARCHAR(12),
ADD COLUMN     "puesto_id" UUID,
ADD COLUMN     "sede_id" UUID,
ADD COLUMN     "tipo_documento" "TipoDocumento",
ADD COLUMN     "usuario" VARCHAR(50),
ALTER COLUMN "email" DROP NOT NULL;

-- Usuarios existentes (superadmin y administradores de HU-01): el nombre de
-- usuario se toma de la parte local del correo, luego la columna pasa a obligatoria.
UPDATE "usuarios"
SET "usuario" = left(regexp_replace(lower(split_part("email", '@', 1)), '[^a-z0-9._-]', '', 'g'), 50)
WHERE "usuario" IS NULL;
UPDATE "usuarios" SET "usuario" = 'usuario' || left(replace("id"::text, '-', ''), 8)
WHERE "usuario" IS NULL OR length("usuario") < 3;
ALTER TABLE "usuarios" ALTER COLUMN "usuario" SET NOT NULL;

-- CreateTable
CREATE TABLE "sedes" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sedes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "areas" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "puestos" (
    "id" UUID NOT NULL,
    "empresa_id" UUID NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "puestos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sedes_empresa_id_idx" ON "sedes"("empresa_id");

-- CreateIndex
CREATE INDEX "areas_empresa_id_idx" ON "areas"("empresa_id");

-- CreateIndex
CREATE INDEX "puestos_empresa_id_idx" ON "puestos"("empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_empresa_id_usuario_key" ON "usuarios"("empresa_id", "usuario");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_empresa_id_tipo_documento_numero_documento_key" ON "usuarios"("empresa_id", "tipo_documento", "numero_documento");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_sede_id_fkey" FOREIGN KEY ("sede_id") REFERENCES "sedes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_puesto_id_fkey" FOREIGN KEY ("puesto_id") REFERENCES "puestos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sedes" ADD CONSTRAINT "sedes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "areas" ADD CONSTRAINT "areas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "puestos" ADD CONSTRAINT "puestos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Nombre de catálogo único por empresa sin distinguir mayúsculas ni espacios extremos.
CREATE UNIQUE INDEX "sedes_empresa_id_nombre_key" ON "sedes"("empresa_id", lower(btrim("nombre")));
CREATE UNIQUE INDEX "areas_empresa_id_nombre_key" ON "areas"("empresa_id", lower(btrim("nombre")));
CREATE UNIQUE INDEX "puestos_empresa_id_nombre_key" ON "puestos"("empresa_id", lower(btrim("nombre")));
