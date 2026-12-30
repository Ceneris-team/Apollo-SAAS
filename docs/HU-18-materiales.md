# HU-18: carga de materiales

Estado: implementación local con pruebas automatizadas aprobadas al 01/12/2026. Integración a dev solicitada por el usuario; quedan las comprobaciones manuales indicadas al final.

## Implementación

- Desde Capacitaciones, «Abrir material» muestra selección por archivo o arrastre, progreso real, pausa y reanudación.
- Formatos: PPT, PPTX, PDF, MP4 y MOV. Máximo absoluto: 1 GB decimal (1.000.000.000 bytes). El superadministrador puede reducir el límite por empresa desde el menú de empresas.
- La API comprueba empresa y rol. El supervisor solo modifica sus capacitaciones; el administrador gestiona las de su empresa. Solo se modifica material en DRAFT u OBSERVED.
- S3 recibe partes de 16 MiB directamente desde el navegador mediante URLs firmadas de cinco minutos. Cada parte usa SHA-256; la API consulta las partes reales antes de finalizar.
- Al perder conexión se reintenta y se conservan partes confirmadas. Una parte interrumpida se transmite de nuevo. Después de cerrar la página hay que seleccionar el mismo archivo; se comprueban nombre, tamaño y hashes.
- Estados persistentes: INICIANDO, SUBIENDO, COMPLETANDO, PROCESANDO, LISTO, ERROR, CANCELADO. La fila de base de datos es la cola durable; un worker con concesión temporal recupera trabajos tras un reinicio. No requiere SQS.
- El procesador corre en un proceso separado y valida estructura básica: páginas PDF, diapositivas PPTX, contenedor PPT, pista y duración de video mediante ffprobe. No convierte formatos ni analiza contenido con IA. «Listo» no aprueba la capacitación.
- HT-12 añade una fase de transcodificación de video independiente del estado base del material. Ver [HT-12-video-hls.md](./HT-12-video-hls.md) para el flujo HLS, permisos y configuración segura de CloudFront.

## Preparación local

Desde la raíz, instalar las dependencias declaradas y actualizar el lockfile:

```powershell
pnpm install
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
pnpm --filter api build
pnpm --filter client build
```

Configurar AWS_REGION y S3_MATERIALES_BUCKET en apps/api/.env. Usar credenciales del rol IAM del servidor o un perfil local autorizado; no compartir ni versionar secretos. Instalar ffprobe y poner su ruta en FFPROBE_PATH o incluirlo en PATH. La imagen de Docker de la API ya lo incluye (paquete ffmpeg). El despliegue debe incluir apps/api/scripts/inspeccionar-material.cjs junto al directorio dist, además de las dependencias de producción. Reservar disco temporal para un archivo de hasta 1 GB por worker y memoria suficiente para los analizadores (límite del proceso Node: 3 GB).

## S3

Usar bucket privado con bloqueo de acceso público. La API necesita permisos sobre el prefijo empresas/: s3:PutObject, s3:GetObject, s3:AbortMultipartUpload y s3:ListMultipartUploadParts. HeadObject necesita GetObject; para distinguir un objeto inexistente como 404, el rol también necesita s3:ListBucket en el bucket (acotar al prefijo cuando corresponda). El worker comprueba existencia antes de completar una carga.

Configurar CORS del bucket para los orígenes reales del frontend, método PUT, encabezados content-type y x-amz-checksum-sha256, y exponer ETag y x-amz-checksum-sha256. Ejemplo para desarrollo local; sustituir/agregar el origen real según la configuración de Vite:

```json
[
  {
    "AllowedOrigins": ["http://localhost:5173"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type", "x-amz-checksum-sha256"],
    "ExposeHeaders": ["ETag", "x-amz-checksum-sha256"],
    "MaxAgeSeconds": 300
  }
]
```

Configurar una regla de ciclo de vida AbortIncompleteMultipartUpload después de 7 días. Tras caducar, una carga debe iniciarse de nuevo. No activar eliminación automática de objetos completos como parte de esta historia.

## Evidencia y pruebas pendientes

Validado localmente el 01/12/2026:

- API: 451 pruebas aprobadas en 12 suites, con timeout de 20 segundos para las pruebas de cifrado existentes.
- Flujo cliente: 4 pruebas aprobadas (rechazo 403 sin bucle, respuesta perdida sin retransmisión, parte realmente perdida y reanudación con partes previas).
- Procesador de documentos: 5 pruebas aprobadas.
- Procesador de video: MP4 y MOV generados para prueba, ambos analizados correctamente por ffprobe; video corrupto rechazado.
- Compilaciones Nest, TypeScript y Vite aprobadas. Vite mantiene un aviso de bundle mayor de 500 kB.
- Prisma: 12 migraciones, esquema actualizado; migración HU18 aplicada.
- Configuración local de bucket, región, perfil AWS y ruta de ffprobe completada, fuera del control de versiones.
- CORS e identidad IAM del bucket de desarrollo configurados por el usuario. Las capturas muestran que el video alcanzó procesamiento; posteriormente se instaló y verificó ffprobe.

Correcciones realizadas: separar verificación local del avance de transferencia; firmar el checksum como cabecera; detener reintentos ante rechazos permanentes de S3; consultar partes ya recibidas antes de reenviar; mostrar errores de configuración y procesamiento. La subida utiliza hashes para evitar reanudar con otro archivo.

Alcance de la evidencia: estas pruebas no certifican una transferencia real de 1 GB ni un corte de red físico desde el navegador. No se ha completado una prueba de aceptación de los cinco formatos de extremo a extremo. La regla S3 para abortar cargas incompletas a los 7 días está documentada, pero su aplicación no ha sido comprobada.

| Criterio | Prueba real antes del merge                                                                                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1      | Subir un archivo válido de cada formato; comprobar progreso y porcentaje de bytes transmitidos.                                                                                                          |
| CA2      | Subir un video mayor de 32 MiB, cortar red tras la primera parte, recuperar red; verificar que no se retransmite la parte confirmada. Repetir cerrando y abriendo la página y seleccionando el original. |
| CA3      | Configurar límite menor por empresa y probar un byte por encima, el valor exacto y una empresa distinta; repetir el rechazo llamando directamente a la API. Probar 1 GB real para rendimiento.           |
| CA4      | Comprobar Procesando → Listo con material válido y Procesando → Error con archivo corrupto/renombrado; verificar motivo. Reiniciar API durante procesamiento y comprobar recuperación.                   |
| Permisos | Probar trabajador, supervisor ajeno, otra empresa y curso en revisión. Deben denegarse en API.                                                                                                           |

Las pruebas aprobadas no garantizan ausencia absoluta de bugs. Los pendientes anteriores deben registrarse al revisar el merge. No versionar .env ni credenciales AWS.
