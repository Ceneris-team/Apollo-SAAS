# HT-24 · Evidencia de despliegue y verificación en AWS

## Correcciones de QA

El [PR #88](https://github.com/Ceneris-team/Apollo-SAAS/pull/88) integró las correcciones para la reprueba de APO-584.

| Hallazgo         | Verificación en integración                                                                                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DEF-135 · CP-708 | La migración histórica conserva las fotos en PostgreSQL si falla la verificación de S3. Cuando las tres copias coinciden y tienen cifrado `AES256`, registra la referencia y retira los archivos de PostgreSQL. Una segunda ejecución migra cero envíos en el escenario probado. |
| DEF-136 · CP-710 | Tras dos fallos de escritura en PostgreSQL, las imágenes de los intentos fallidos se limpiaron y las fotos vigentes siguieron disponibles.                                                                                                                                       |
| DEF-137 · CP-709 | Cuando S3 no pudo borrar las imágenes reemplazadas, el borrado quedó pendiente y se completó al reintentar. El enlace del envío anterior devolvió `404`.                                                                                                                         |

En la rama de correcciones pasaron 1.579 pruebas Jest de la API y 28 pruebas de integración con PostgreSQL y RLS. Las pruebas de integración utilizaron fotos ficticias y respuestas simuladas de S3.

## Despliegue en Apollo dev

En `apollo-dev.ceneris.com` se desplegó `2bc0332`. El operador confirmó la lectura y el checksum del respaldo privado, la aplicación de las 44 migraciones pendientes de esquema y el estado saludable de `api`, `client` y `db`. La consulta posterior por HTTPS devolvió `200`.

## IMP-01 · Comprobación del bucket real

Desde la API activa en Lightsail se probó el bucket privado de Apollo en `us-east-1` con un archivo ficticio, bajo el prefijo de identidad.

| Operación                     | Resultado                          |
| ----------------------------- | ---------------------------------- |
| Escritura                     | `200`                              |
| Lectura                       | `200`, cifrado `AES256` verificado |
| HTTPS con firma válida        | `200`                              |
| HTTPS sin credenciales        | `403`                              |
| HTTP con firma válida         | `403`                              |
| Borrado del archivo de prueba | `204`                              |

## Validaciones pendientes

- **CP-721.** Completar en Apollo el flujo con una cuenta de trabajador y una revisora de QA. Subir tres fotos ficticias, verificar el cifrado de los objetos, abrir una foto con enlace temporal y comprobar la auditoría. Rechazar el envío, reenviar tres fotos nuevas y verificar el borrado de los objetos anteriores.
- **Fotos históricas.** Ejecutar la migración de archivos una vez validado el flujo desplegado. Las migraciones de esquema ya se aplicaron.
- **OBS-118.** Queda pendiente configurar y validar la auditoría de lecturas directas de objetos desde AWS. QA la clasificó como observación no bloqueante.
- **OBS-119.** Queda pendiente la definición del plazo de conservación y del retiro del consentimiento con el PO y asesoría legal. QA indicó resolverlo antes de usar datos reales en producción.
