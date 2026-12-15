# HT-12: procesamiento y entrega de video HLS

## Flujo implementado

1. Al terminar la carga, el worker valida MP4/MOV con ffprobe y marca `video_estado=PENDIENTE`.
2. `VideoHlsWorker` reclama la fila con una concesión temporal y crea un trabajo MediaConvert idempotente. El mismo worker consulta el resultado; no añade otra cola ni depende de que una notificación llegue.
3. MediaConvert lee el original del bucket privado de materiales y escribe tres variantes H.264/AAC (480p, 720p y 1080p, con dimensiones limitadas al tamaño del origen), segmentos HLS de 6 segundos y una miniatura JPG en un bucket privado separado.
4. Antes de marcar `LISTO`, el worker confirma que existan la playlist maestra y la miniatura. Los errores reintentables se procesan hasta tres veces.
5. La API solo autoriza a miembros del curso y devuelve la playlist junto con cookies firmadas de CloudFront, con alcance a la carpeta del video y vigencia de una hora. El comportamiento `/media/*` usa el bucket privado como origen OAC y exige un grupo de claves confiable.
6. El reproductor utiliza HLS nativo cuando está disponible y hls.js en otros navegadores; la selección adaptativa inicia en una tasa baja y conserva los límites de fragmento y las pausas de preguntas.

Los objetos de cada intento quedan bajo `media/{empresaId}/{materialId}/v{intento}/`. No se elimina el MP4 original. La miniatura se usa como poster del reproductor. Los videos existentes antes de HT-12 conservan su reproducción MP4 con URL S3 firmada; la migración no los encola automáticamente ni provoca cargos retroactivos. Las nuevas subidas pasan por HLS.

## Configuración de firma para CloudFront

La clave privada nunca se incluye en el repositorio ni en el template de CloudFormation:

- Crear una pareja RSA para CloudFront y guardar el PEM privado como valor de un secreto en AWS Secrets Manager.
- Proporcionar el PEM público en `CLOUDFRONT_MEDIA_PUBLIC_KEY` y el ARN completo del secreto en `CLOUDFRONT_MEDIA_PRIVATE_KEY_SECRET_ARN` durante `cdk synth/deploy`.
- Para los despliegues GitHub Actions, configurar en cada ambiente (`qa` y `production`) el secret `CLOUDFRONT_MEDIA_PUBLIC_KEY` con el PEM público y la variable `CLOUDFRONT_MEDIA_PRIVATE_KEY_SECRET_ARN` con el ARN de Secrets Manager. Los workflows de despliegue pasan esos valores al CDK. El PEM privado no debe guardarse en GitHub.
- CDK crea la clave pública y el trusted key group, habilita `/media/*` con esa restricción y permite que solo la API lea el secreto privado.
- Si no se proporcionan ambos valores, la distribución no publica el comportamiento `media/*`; la API no entrega HLS y responde que la entrega segura no está configurada.
- En ese caso CDK también deja apagado `VideoHlsWorker`, por lo que las nuevas cargas no lanzan trabajos facturables hasta completar la configuración.

El rol de ejecución del worker requiere `mediaconvert:CreateJob`, `mediaconvert:GetJob`, `mediaconvert:DescribeEndpoints` e `iam:PassRole` limitado al rol de servicio de MediaConvert. Ese rol de servicio puede leer y escribir en el bucket de materiales. CDK define ambos roles y permisos.

## Verificación y límites

Pruebas locales y `cdk synth` no ejecutan trabajos ni generan cargos. La aceptación real aún requiere una cuenta AWS autorizada y desplegar la migración, el worker, el rol de MediaConvert, la clave de firma y CloudFront. No se ha desplegado ni se ha probado una transcodificación real en AWS.

En QA, validar:

- Subida de videos con y sin audio y en MP4/MOV; completar el estado `PENDIENTE → PROCESANDO → LISTO`.
- Existencia de tres rendiciones, playlist maestra y miniatura en S3; la playlist debe contener las tres variantes.
- Reproducción por CloudFront con selección de bitrate en red limitada, avance/retroceso, fragmentos de cápsula y pausas de preguntas.
- Solicitudes sin cookie, con cookie expirada y desde otro curso/empresa deben rechazarse.
- Recuperación del worker durante un trabajo activo y estado `ERROR` después de tres fallos.

La selección propuesta es 480p/720p/1080p con H.264, audio AAC a 128 kb/s cuando existe audio, segmentos de 6 segundos y miniatura del primer fotograma. La HU no fija resolución ni duración de segmento; ajustar estos valores si el equipo decide otro perfil antes del despliegue. El costo depende del metraje y la región; no se ha iniciado ningún trabajo facturable.
