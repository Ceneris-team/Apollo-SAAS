# HT-13: transcripción con Amazon Transcribe

Cuando un video MP4 termina la verificación de carga, el worker inicia una transcripción batch de Amazon Transcribe en español (`es-US`). Las palabras y sus marcas de tiempo se agrupan en frases y se guardan en `materiales_capacitacion.transcripcion`; `transcripcion_estado` refleja el estado del procesamiento.

Amazon Transcribe no admite contenedores MOV. Para esos videos, MediaConvert genera un WAV mono privado de 16 kHz junto con HLS y la miniatura; Transcribe usa ese WAV. Si el video no tiene audio, la transcripción queda en `NO_APLICA`.

Los errores de inicio, lectura o interpretación se reintentan hasta tres veces con espera entre intentos. Un trabajo de Transcribe que termina en `FAILED` también vuelve a la cola hasta ese límite. Al agotarse los intentos, el material queda en `ERROR` con un motivo visible y se puede reintentar desde la gestión de materiales. Los trabajos usan lease persistente para evitar ejecuciones concurrentes y recuperarse tras reinicios.

## AWS e infraestructura

CDK configura:

- Un rol de acceso de datos para Amazon Transcribe, limitado a leer el audio privado y escribir resultados bajo `transcripciones/`.
- Permisos del worker para iniciar y consultar trabajos de Transcribe, además de leer el audio WAV de MediaConvert.
- `TRANSCRIBE_WORKER=false` en API y activación solo en el worker cuando el pipeline HLS está habilitado.

En local, configura `AWS_REGION`, los buckets privados, un rol con permisos equivalentes y `TRANSCRIBE_DATA_ACCESS_ROLE_ARN`; establece `TRANSCRIBE_WORKER=true` para habilitar el poller. No guardes credenciales AWS en el repositorio. La región debe tener habilitado Amazon Transcribe y el locale `es-US`.

## Verificación

Pruebas enfocadas:

```powershell
pnpm --filter api exec jest --runInBand src/materiales/transcripcion.worker.spec.ts src/materiales/materiales.service.spec.ts
pnpm --filter @apollo/infra test
```

En AWS, valida una carga MP4 y una MOV con audio, confirma frases temporizadas y el estado `LISTO`, y provoca una falla de permisos del rol para comprobar tres intentos y el estado `ERROR`. Después restaura el rol y usa “Reintentar transcripción”. Las pruebas automáticas usan clientes simulados y no generan cargos de AWS.
