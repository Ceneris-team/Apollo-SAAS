\set ON_ERROR_STOP on
\if :{?aplicar}
\else
\set aplicar false
\endif

BEGIN;

-- PostgreSQL devuelve un error si alguna política RLS ocultaría filas durante el diagnóstico.
SET LOCAL row_security = off;

CREATE TEMP TABLE hu31_respaldo (
  empresa_id uuid NOT NULL,
  id uuid PRIMARY KEY,
  sha256 char(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$')
) ON COMMIT DROP;

\copy hu31_respaldo (empresa_id, id, sha256) FROM 'hu31-imagenes-respaldo.csv' WITH (FORMAT csv, HEADER true)

LOCK TABLE imagenes_banco IN SHARE MODE;
LOCK TABLE juegos_revisiones IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  imagen record;
  actualizadas integer;
  total bigint := 0;
BEGIN
  FOR imagen IN
    SELECT respaldo.empresa_id, respaldo.id AS anterior, vigente.id AS vigente
    FROM hu31_respaldo respaldo
    JOIN imagenes_banco vigente
      ON vigente.empresa_id = respaldo.empresa_id AND vigente.sha256 = respaldo.sha256
    WHERE NOT EXISTS (SELECT 1 FROM imagenes_banco original WHERE original.id = respaldo.id)
    AND EXISTS (
      SELECT 1 FROM juegos_revisiones revision
      WHERE revision.empresa_id = respaldo.empresa_id
        AND revision.contenido::text ~ ('"/api/imagenes-banco/' || respaldo.id || '(?=["?#])')
    )
  LOOP
    UPDATE juegos_revisiones
    SET contenido = regexp_replace(
      contenido::text,
      '"/api/imagenes-banco/' || imagen.anterior || '(?=["?#])',
      '"/api/imagenes-banco/' || imagen.vigente,
      'g'
    )::jsonb
    WHERE empresa_id = imagen.empresa_id
      AND contenido::text ~ ('"/api/imagenes-banco/' || imagen.anterior || '(?=["?#])');
    GET DIAGNOSTICS actualizadas = ROW_COUNT;
    total := total + actualizadas;
  END LOOP;
  RAISE NOTICE 'Actualizaciones de referencias por imagen y revisión: %', total;
END $$;

SELECT count(*) AS referencias_sin_imagen
FROM juegos_revisiones revision
CROSS JOIN LATERAL regexp_matches(
  revision.contenido::text,
  '"/api/imagenes-banco/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?=["?#])',
  'g'
) referencia
WHERE NOT EXISTS (
  SELECT 1 FROM imagenes_banco imagen
  WHERE imagen.empresa_id = revision.empresa_id AND imagen.id = referencia[1]::uuid
);

\if :aplicar
COMMIT;
\else
ROLLBACK;
\endif
