BEGIN;

SELECT set_config('app.is_platform', 'true', true);
LOCK TABLE "firmas_capacitacion" IN ACCESS EXCLUSIVE MODE;

-- La tercera asignación deja de aplicarse a emisiones futuras. El catálogo y
-- las copias en los certificados emitidos se conservan.
DELETE FROM "firmas_capacitacion" WHERE "orden" > 2;

ALTER TABLE "firmas_capacitacion"
  DROP CONSTRAINT "firmas_capacitacion_orden_check",
  ADD CONSTRAINT "firmas_capacitacion_orden_check" CHECK ("orden" BETWEEN 1 AND 2);

COMMIT;
