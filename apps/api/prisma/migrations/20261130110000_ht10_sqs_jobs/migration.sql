CREATE TYPE "estado_trabajo_async" AS ENUM (
    'PENDIENTE',
    'PROCESANDO',
    'REINTENTANDO',
    'COMPLETADO',
    'COLA_ERRORES',
    'ERROR_ENVIO'
);

CREATE TABLE "trabajos_async" (
    "id" UUID NOT NULL,
    "tipo" VARCHAR(100) NOT NULL,
    "estado" "estado_trabajo_async" NOT NULL DEFAULT 'PENDIENTE',
    "payload" JSONB NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "sqs_message_id" VARCHAR(128),
    "ultimo_error" VARCHAR(2000),
    "creado_en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(6) NOT NULL,
    "iniciado_en" TIMESTAMPTZ(6),
    "finalizado_en" TIMESTAMPTZ(6),

    CONSTRAINT "trabajos_async_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "trabajos_async_estado_actualizado_idx"
    ON "trabajos_async"("estado", "actualizado_en");
