-- HU-25: fuente de origen de preguntas IA, contador de regeneraciones y estado de revisión.
ALTER TABLE "preguntas"
  ADD COLUMN "fuente" JSONB,
  ADD COLUMN "regeneraciones" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "editada_por_humano" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "revisada" BOOLEAN NOT NULL DEFAULT false;

-- Backfill de preguntas IA existentes derivando la fuente de su cápsula.
UPDATE "preguntas" p
SET "fuente" = CASE
  WHEN c."tipo" = 'VIDEO'
    AND (c."contenido"->>'inicioSeg') IS NOT NULL
    AND (c."contenido"->>'finSeg') IS NOT NULL
  THEN jsonb_build_object(
    'tipo', 'VIDEO',
    'inicioSeg', (c."contenido"->>'inicioSeg')::double precision,
    'finSeg', (c."contenido"->>'finSeg')::double precision
  )
  WHEN c."tipo" = 'DIAPOSITIVAS'
    AND c."material_id" IS NOT NULL
  THEN jsonb_strip_nulls(jsonb_build_object(
    'tipo', 'DIAPOSITIVA',
    'materialId', c."material_id"::text,
    'desde', COALESCE((c."contenido"->>'desde')::int, 1),
    'hasta', CASE WHEN (c."contenido"->>'hasta') IS NULL THEN NULL ELSE (c."contenido"->>'hasta')::int END
  ))
  ELSE NULL
END
FROM "capsulas" c
WHERE p."capsula_id" = c."id"
  AND p."origen" = 'IA'
  AND p."fuente" IS NULL;
