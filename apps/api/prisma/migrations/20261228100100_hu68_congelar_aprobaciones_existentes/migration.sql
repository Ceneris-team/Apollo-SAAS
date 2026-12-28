-- HU-68: conservar la evidencia existente sin modificar eventos ni certificados.
BEGIN;
SET LOCAL app.is_platform = 'true';
SET LOCAL TIME ZONE 'UTC';

WITH aprobaciones AS (
  SELECT a.id AS avance_id, a.usuario_id, a.capacitacion_id,
         c.empresa_id, c.titulo, a.aprobado_en AS aprobado_en,
         a.mejor_nota AS nota, a.iniciado_en, a.completado_en, a.intentos_usados
  FROM avances_capacitacion a
  JOIN capacitaciones c ON c.id = a.capacitacion_id
  JOIN usuarios u ON u.id = a.usuario_id AND u.empresa_id = c.empresa_id
  WHERE a.aprobado_en IS NOT NULL
  UNION ALL
  SELECT a.id, a.usuario_id, a.capacitacion_id, c.empresa_id, c.titulo,
         a.certificado_ganado_en, a.certificado_ganado_nota,
         NULL, NULL, NULL
  FROM avances_capacitacion a
  JOIN capacitaciones c ON c.id = a.capacitacion_id
  JOIN usuarios u ON u.id = a.usuario_id AND u.empresa_id = c.empresa_id
  WHERE a.certificado_ganado_en IS NOT NULL
    AND a.certificado_ganado_en IS DISTINCT FROM a.aprobado_en
)
INSERT INTO eventos_aprendizaje (id, clave, empresa_id, usuario_id, capacitacion_id, tipo, ocurrido_en, datos)
SELECT gen_random_uuid(), gen_random_uuid(), a.empresa_id, a.usuario_id, a.capacitacion_id,
       'CURSO_APROBADO_HISTORICO', a.aprobado_en AT TIME ZONE 'UTC',
       jsonb_build_object('aprobacionHistorica', jsonb_build_object(
         'titulo', COALESCE(cert.capacitacion_titulo, anterior.datos->>'curso', a.titulo),
         'nota', COALESCE(cert.nota,
           CASE WHEN jsonb_typeof(anterior.datos->'nota') = 'number'
                THEN (anterior.datos->>'nota')::double precision END, a.nota),
         'notaMinima', NULL, 'version', NULL,
         'aprobadoEn', a.aprobado_en AT TIME ZONE 'UTC',
         'completadoEn', COALESCE(a.completado_en, a.aprobado_en) AT TIME ZONE 'UTC',
         'iniciadoEn', a.iniciado_en AT TIME ZONE 'UTC',
         'asignadaEn', asignacion.creado_en AT TIME ZONE 'UTC',
         'intentosUsados', a.intentos_usados, 'intentosMaximos', NULL
       ))
FROM aprobaciones a
LEFT JOIN LATERAL (
  SELECT c.capacitacion_titulo, c.nota
  FROM certificados c
  WHERE c.empresa_id = a.empresa_id AND c.usuario_id = a.usuario_id
    AND c.capacitacion_id = a.capacitacion_id
    AND c.aprobado_en = a.aprobado_en AT TIME ZONE 'UTC'
  ORDER BY c.emitido_en ASC, c.id ASC LIMIT 1
) cert ON true
LEFT JOIN LATERAL (
  SELECT ca.datos
  FROM certificados_anteriores ca
  WHERE ca.avance_id = a.avance_id
    AND ca.datos->>'fecha' = to_char(a.aprobado_en, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    AND jsonb_typeof(ca.datos->'curso') = 'string'
  ORDER BY ca.codigo ASC LIMIT 1
) anterior ON true
LEFT JOIN LATERAL (
  SELECT MIN(f.creado_en) AS creado_en
  FROM (
    SELECT d.creado_en FROM asignaciones_trabajador d
    WHERE d.empresa_id = a.empresa_id AND d.capacitacion_id = a.capacitacion_id
      AND d.usuario_id = a.usuario_id AND d.creado_en <= a.aprobado_en
    UNION ALL
    SELECT p.creado_en FROM asignaciones_capacitacion p
    JOIN usuarios u ON u.id = a.usuario_id AND u.empresa_id = a.empresa_id
      AND u.puesto_id = p.puesto_id
    WHERE p.capacitacion_id = a.capacitacion_id AND p.creado_en <= a.aprobado_en
  ) f
) asignacion ON true;

COMMIT;
