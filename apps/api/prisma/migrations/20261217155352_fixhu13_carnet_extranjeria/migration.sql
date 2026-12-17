-- AlterTable
ALTER TABLE "materiales_capacitacion" ALTER COLUMN "transcripcion_lease_hasta" SET DATA TYPE TIMESTAMP(3);

-- RenameForeignKey
ALTER TABLE "firmantes_certificado" RENAME CONSTRAINT "firmantes_certificado_firma_fkey" TO "firmantes_certificado_empresa_id_firma_id_fkey";

-- RenameIndex
ALTER INDEX "materiales_capacitacion_transcripcion_estado_lease_idx" RENAME TO "materiales_capacitacion_transcripcion_estado_transcripcion__idx";
