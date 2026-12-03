-- DEF-24 (HU-03): una acción bloqueada antes del tope real ya no se avisa como
-- «alcanzó su límite»; tiene su propio aviso (umbral 0 en avisos_limite).
ALTER TYPE "TipoNotificacion" ADD VALUE IF NOT EXISTS 'LIMITE_BLOQUEO';
ALTER TABLE "avisos_limite" DROP CONSTRAINT IF EXISTS "avisos_limite_umbral_chk";
ALTER TABLE "avisos_limite" ADD CONSTRAINT "avisos_limite_umbral_chk" CHECK ("umbral" IN (0, 80, 100));
