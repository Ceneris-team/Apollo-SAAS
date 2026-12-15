-- HU-57 (APO-261): generación del PDF al aprobar.
--
-- La fila del certificado hace de cola durable (igual que el render de HU-20):
-- un worker toma las PENDIENTE con una concesión temporal, genera el PDF, lo
-- sube a S3 sin poder sobrescribirlo y la marca GENERADO. Estas columnas no
-- son parte de la copia protegida, así que el trigger las deja avanzar hasta
-- que el certificado queda GENERADO.

-- D3: aviso al administrador cuando el certificado sale sin documento.
ALTER TYPE "TipoNotificacion" ADD VALUE 'CERTIFICADO_SIN_DOCUMENTO';

ALTER TABLE "certificados"
    ADD COLUMN "pdf_intentos" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "pdf_lease_token" UUID,
    -- Con concesión: hasta cuándo es del worker. Sin ella: desde cuándo se puede reintentar.
    ADD COLUMN "pdf_lease_hasta" TIMESTAMPTZ(6);
