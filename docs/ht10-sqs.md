# HT-10: trabajos asíncronos con SQS

## Arquitectura

- `infra/ht10-sqs-template.json` crea una cola estándar y su DLQ. La cola principal usa long polling, retiene mensajes 4 días y los mueve a la DLQ después de 4 recepciones sin éxito (intento inicial más 3 reintentos); la DLQ conserva mensajes 14 días.
- Los mensajes se definen con JSON Schema (draft 2020-12): `packages/schemas/job-message.schema.json`, exportado también como `jobMessageJsonSchema` desde `@apollo/schemas` (`@apollo/schemas/job-message.schema.json` para quien no usa TypeScript). Campos: `schemaVersion`, `jobId`, `type`, `payload`, `createdAt` y `correlationId` opcional. La API y el worker validan con `jobMessageSchema` (Zod); una prueba de `packages/schemas` comprueba con Ajv que ambos aceptan y rechazan los mismos mensajes y que el archivo es idéntico a la constante.
- `JobsService.encolar()` registra el trabajo en PostgreSQL y lo publica en SQS. Los procesadores se registran por tipo en `JobProcessorRegistry`.
- El proceso Nest `start:worker` consume mensajes, extiende su visibility timeout durante trabajos largos, actualiza el estado y elimina de la cola solo los trabajos completados.
- Un solo worker por trabajo: al tomarlo fija `bloqueo_hasta` (ahora + visibility timeout) y el latido lo renueva junto con la visibilidad del mensaje. Una entrega duplicada del mismo mensaje no toca un trabajo `PROCESANDO` cuyo plazo sigue vigente; solo lo retoma si el plazo venció (el worker anterior se cayó).
- Conciliación de la cola de errores: con `SQS_DLQ_URL`, el worker lee la DLQ y deja constancia de cada mensaje en `trabajos_async` sin borrarlo de la DLQ: un trabajo que quedó `PROCESANDO` o `REINTENTANDO` pasa a `COLA_ERRORES` con el motivo; un mensaje inválido o de un trabajo desconocido se registra como `MENSAJE_INVALIDO` (con su cuerpo y su `sqs_message_id`); un duplicado de un trabajo ya `COMPLETADO` se borra de la DLQ. Además, cada minuto cierra como `COLA_ERRORES` los trabajos cuyo worker se cayó en el 4.º intento, aunque la DLQ no esté configurada.
- Soporte ve la cola de errores por dos vías:
  - En la aplicación, `GET /api/trabajos/errores` (rol `SUPERADMIN`, alcance plataforma: el equipo de la plataforma es quien da soporte; las empresas no ven trabajos de otras).
  - En AWS, el grupo IAM `apollo-<stage>-soporte` (CDK, salida `JobsSupportGroupName`) puede ver la DLQ, leer sus mensajes y reenviarlos a la cola principal (redrive), pero no borrarlos. Para dar acceso a una persona, agrégala a ese grupo.
  - La alarma `apollo-<stage>-cola-errores` avisa por el tema SNS de alertas (HT-25) cuando hay mensajes en la DLQ.

## Despliegue

1. Aprovisionar las colas en la cuenta y región AWS del entorno:

   ```powershell
   aws cloudformation deploy --template-file infra/ht10-sqs-template.json --stack-name apollo-ht10
   aws cloudformation describe-stacks --stack-name apollo-ht10 --query "Stacks[0].Outputs"
   ```

2. Configurar el rol IAM de la aplicación con `sqs:SendMessage` en la cola principal. El rol del worker necesita además `sqs:ReceiveMessage`, `sqs:DeleteMessage` y `sqs:ChangeMessageVisibility` en esa cola. No incluir credenciales AWS en `.env`; usar el rol del entorno.
3. Aplicar la migración con `pnpm --filter api db:deploy`.
4. Configurar `AWS_REGION`, `SQS_QUEUE_URL` y `SQS_DLQ_URL` con la región y los outputs (`JobsQueueUrl` y `JobsDeadLetterQueueUrl` del CDK). El rol del worker necesita en la DLQ `sqs:ReceiveMessage`, `sqs:ChangeMessageVisibility`, `sqs:GetQueueAttributes` y `sqs:DeleteMessage` (el CDK ya los concede).
5. Ejecutar el worker en un proceso separado con `SQS_WORKER_ENABLED=true` y `pnpm --filter api start:worker`. Mantener `SQS_WORKER_ENABLED=false` en instancias que solo sirven HTTP.

## Registrar un procesador

Un módulo de dominio puede inyectar `JobProcessorRegistry` y registrar un handler en su inicialización. El tipo debe usar mayúsculas y guiones bajos, por ejemplo `GENERAR_REPORTE`. Si no existe un handler, el mensaje falla explícitamente y sigue el flujo de reintentos hacia la DLQ.

Los payloads deben ser JSON serializable, menores de 1 MiB y no contener secretos. Para archivos grandes, enviar una referencia al objeto S3 en vez del archivo.

## Prueba operativa

Publicar un mensaje mediante `JobsService.encolar()`, observar `PENDIENTE` → `PROCESANDO` → `COMPLETADO` en `trabajos_async` y confirmar su eliminación de la cola. Probar también un handler que falle: tras el intento inicial y 3 reintentos el estado pasa a `COLA_ERRORES` y SQS mueve el mensaje a la DLQ. La validación en AWS requiere desplegar el template y proporcionar IAM, región, URL de cola y una base de datos accesible.
