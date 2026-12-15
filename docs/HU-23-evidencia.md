# HU-23: generar paquete de capacitación con IA

## Alcance implementado

- `POST /api/capacitaciones/:id/paquete-ia` crea una generación durable y encola el trabajo
  `GENERAR_PAQUETE_CAPACITACION`.
- `GET /api/capacitaciones/:id/paquete-ia` consulta el estado y, al terminar, devuelve el paquete
  como borrador.
- El worker utiliza exclusivamente transcripciones listas de videos y texto extraído de PDF, PPT y
  PPTX. La salida debe ajustarse al esquema del paquete; si falla la primera validación, se solicita
  una corrección y se valida una vez más. Un segundo fallo deja la generación en `REVISION_MANUAL`.
- Las cápsulas y preguntas se guardan en la capacitación y los juegos sugeridos como cápsulas con
  revisión de juego `DRAFT`. El resumen, los escenarios y el paquete completo quedan registrados en
  la generación para su consulta.
- AiGateway registra tokens y costo por llamada. El consumo de créditos de la generación se
  devuelve si el trabajo falla.

## Requisitos para ejecución local integrada

La API debe tener configurados `SQS_QUEUE_URL` y `AWS_REGION` (o `SQS_REGION`), y debe ejecutarse
el worker con `SQS_WORKER_ENABLED=true`. AiGateway requiere la configuración del proveedor/modelo y
permisos AWS correspondientes. Las pruebas automatizadas simulan SQS, el proveedor y el
almacenamiento; no validan credenciales ni cargos reales de AWS.

El procesamiento de PDF/PPT/PPTX extrae texto disponible en el documento. No se incluye OCR:
materiales escaneados o que solo contengan imágenes sin capa de texto no pueden servir de fuente y
la API informa que no pudo extraer texto.

## Verificación para QA

1. Con todos los materiales procesados, iniciar la generación y comprobar el estado `PENDIENTE` /
   `PROCESANDO` antes de `COMPLETADO`.
2. Verificar que la capacitación muestre el borrador y que las cápsulas, preguntas y juegos no estén
   publicados; los juegos deben quedar en `DRAFT`.
3. Probar una respuesta estructurada inválida y confirmar dos llamadas al modelo y el estado
   `REVISION_MANUAL` si ambas respuestas son inválidas.
4. Confirmar que no se permita generar mientras algún material esté pendiente, fallido, sin
   transcripción o sin texto extraíble, ni consultar una capacitación de otra empresa.
5. Revisar el ledger AiGateway para los tokens y costo de cada llamada.
