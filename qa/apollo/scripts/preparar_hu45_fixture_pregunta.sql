-- HU-45 · curso 208: video de 20 s con una pregunta anclada en el segundo 8 (riesgo 3: ¿el trabajador la ve?).
BEGIN;
INSERT INTO capacitaciones (id, empresa_id, creado_por_id, titulo, descripcion, categoria, duracion_minutos, nota_minima, intentos, estado, publicada_en)
VALUES ('45450000-0000-4000-8000-000000000208','45450000-0000-4000-8000-000000000001','45450000-0000-4000-8000-000000000101','HU45 Video con pregunta anclada','Curso QA HU-45','Seguridad',1,14,3,'PUBLISHED',now());
INSERT INTO materiales_capacitacion (id, empresa_id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, actualizado_en)
VALUES ('45450000-0000-4000-8000-000000000309','45450000-0000-4000-8000-000000000001','45450000-0000-4000-8000-000000000208','45450000-0000-4000-8000-000000000101',gen_random_uuid(),'video.mp4','mp4',1000,'["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]','qa-hu45/309.mp4','LISTO','{"duracionSegundos": 20}',now());
INSERT INTO capsulas (id, empresa_id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en)
VALUES ('45450000-0000-4000-8000-000000000509','45450000-0000-4000-8000-000000000001','45450000-0000-4000-8000-000000000208','45450000-0000-4000-8000-000000000309','45450000-0000-4000-8000-000000000101','VIDEO','Video con pregunta',1,'{"inicioSeg":0,"finSeg":20}',now());
INSERT INTO preguntas (id, empresa_id, capacitacion_id, capsula_id, creado_por_id, tipo, enunciado, opciones, explicacion, segundo, orden, actualizado_en)
VALUES ('45450000-0000-4000-8000-000000000801','45450000-0000-4000-8000-000000000001','45450000-0000-4000-8000-000000000208','45450000-0000-4000-8000-000000000509','45450000-0000-4000-8000-000000000101','VERDADERO_FALSO','¿Hay que usar casco en planta?',
 '[{"id":"v","texto":"Verdadero","correcta":true},{"id":"f","texto":"Falso","correcta":false}]','El casco es obligatorio.',8,1,now());
INSERT INTO asignaciones_capacitacion (id, capacitacion_id, puesto_id, asignado_por_id)
VALUES ('45450000-0000-4000-8000-000000000608','45450000-0000-4000-8000-000000000208','45450000-0000-4000-8000-000000000021','45450000-0000-4000-8000-000000000101');
COMMIT;
