-- QA HU-20 R7 · material convertido con la versión anterior (sin 960 ni 5120): copia de 306 (101 pág.) como 307 + cápsula 508.
INSERT INTO materiales_capacitacion (id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, render_estado, render, actualizado_en, empresa_id)
SELECT '20200000-0000-4000-8000-000000000307', capacitacion_id, creado_por_id, gen_random_uuid(), 'Antiguo 101.pdf', extension, bytes, hashes, replace(clave_s3,'306.pdf','307.pdf'), estado, metadatos, 'LISTO',
 jsonb_set(jsonb_set(render,'{anchos}','[480,1280,2560]'),'{hojas}',(SELECT jsonb_agg((h - 'densa') || '{"ancho":2560,"alto":1440}' ORDER BY o) FROM jsonb_array_elements(render->'hojas') WITH ORDINALITY x(h,o))), now(), empresa_id
FROM materiales_capacitacion WHERE id='20200000-0000-4000-8000-000000000306';
INSERT INTO capsulas (id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en, empresa_id)
SELECT '20200000-0000-4000-8000-000000000508', capacitacion_id, '20200000-0000-4000-8000-000000000307', creado_por_id, tipo, 'PDF antiguo 101', 8, contenido, now(), empresa_id FROM capsulas WHERE id='20200000-0000-4000-8000-000000000507';
