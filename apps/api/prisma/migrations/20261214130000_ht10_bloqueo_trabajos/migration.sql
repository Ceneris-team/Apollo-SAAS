-- DEF-58 (HT-10): un PROCESANDO vivo no se puede volver a reclamar. Cada worker
-- toma el trabajo por un plazo (el visibility timeout de SQS) que su latido
-- renueva; una entrega duplicada del mismo mensaje solo lo retoma si el plazo
-- venció, es decir, si el worker anterior se cayó.
-- DEF-57: el mismo plazo permite cerrar como COLA_ERRORES el trabajo cuyo worker
-- se cayó en el último intento (su mensaje ya pasó a la DLQ).
ALTER TABLE "trabajos_async" ADD COLUMN "bloqueo_hasta" TIMESTAMPTZ(6);
