ALTER TYPE "TipoEventoAprendizaje" ADD VALUE 'VIDEO_VISTO';
ALTER TYPE "TipoEventoAprendizaje" ADD VALUE 'DIAPOSITIVA_VISTA';
ALTER TYPE "TipoEventoAprendizaje" ADD VALUE 'RESPUESTA_PREGUNTA';
ALTER TYPE "TipoEventoAprendizaje" ADD VALUE 'JUEGO_TERMINADO';
ALTER TYPE "TipoEventoAprendizaje" ADD VALUE 'CURSO_CALIFICADO';

ALTER TABLE "eventos_aprendizaje"
  DROP CONSTRAINT "eventos_aprendizaje_capsula_id_fkey",
  DROP CONSTRAINT "eventos_aprendizaje_pregunta_id_fkey",
  DROP CONSTRAINT "eventos_aprendizaje_opciones_elegidas_check",
  ADD COLUMN "datos" JSONB,
  ALTER COLUMN "opciones_elegidas" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "correcta" SET DEFAULT false,
  ALTER COLUMN "numero_intento" SET DEFAULT 1,
  ALTER COLUMN "version_preguntas" SET DEFAULT 0,
  ALTER COLUMN "enunciado" SET DEFAULT '',
  ADD CONSTRAINT "eventos_aprendizaje_datos_check" CHECK (
    CASE WHEN "tipo"::TEXT = 'RESPUESTA_PREGUNTA_VIDEO'
      THEN cardinality("opciones_elegidas") > 0
      ELSE "datos" IS NOT NULL AND jsonb_typeof("datos") = 'object'
    END
  );

CREATE FUNCTION impedir_mutacion_eventos_aprendizaje()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Los eventos de aprendizaje son inmutables' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER eventos_aprendizaje_inmutables
  BEFORE UPDATE OR DELETE OR TRUNCATE ON "eventos_aprendizaje"
  FOR EACH STATEMENT EXECUTE FUNCTION impedir_mutacion_eventos_aprendizaje();
