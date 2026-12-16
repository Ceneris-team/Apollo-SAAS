# HU-61 · Verificación de identidad

Las rutas usan la sesión de Apollo. El administrador ve los envíos de su empresa y el supervisor los de su sede, incluidas las demás áreas. La empresa, la sede y el verificador se obtienen de la sesión.

## Recorrido de la bandeja

1. Preparar envíos de prueba desde **Mi perfil → Seguridad → Verificar identidad** con trabajadores de dos sedes. Usar imágenes ficticias.
2. Abrir **Verificar identidad** desde el menú del administrador (`/admin/verificaciones-identidad`) o del supervisor (`/supervisor/verificaciones-identidad`). Comprobar el alcance de cada cuenta.
3. Buscar por nombre o DNI con **Buscar** o **Enter**. Combinar la búsqueda con el filtro de estado. Cada fila muestra trabajador, tipo y número de documento, sede, fecha de carga y estado. La bandeja muestra hasta diez envíos por página.
4. Elegir **Revisar** en una solicitud pendiente. Abrir las imágenes del anverso, reverso y selfie para ampliarlas. Si alguna falla, usar **Reintentar** antes de decidir.
5. Elegir **Rechazar** y comprobar que la confirmación sigue deshabilitada con un motivo vacío o compuesto solo por espacios. Escribir el motivo y confirmar. Verificar que el trabajador lo puede leer en su perfil y enviar fotos nuevas.
6. Abrir el nuevo envío y confirmar la aprobación. En **Ver detalle**, comprobar el estado, el nombre del verificador y la fecha de la decisión. Los envíos ya revisados son de solo lectura.

## Consultar la bandeja

`GET /api/verificaciones-identidad?q=María&estado=PENDIENTE&pagina=1&tamano=20`

Todos los filtros son opcionales. Sin filtros se muestran los envíos más recientes primero.

| Parámetro | Uso                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `q`       | Nombre o apellidos sin distinguir mayúsculas ni tildes, o fragmento del número de documento. Conservar los ceros iniciales del DNI. |
| `estado`  | `PENDIENTE`, `APROBADA` o `RECHAZADA`.                                                                                              |
| `pagina`  | Desde 1.                                                                                                                            |
| `tamano`  | De 1 a 100, con 20 por defecto.                                                                                                     |

La respuesta incluye `items`, `total`, `pagina`, `tamano` y `paginas`. Cada fila identifica al trabajador con `usuarioId`, `nombres`, `apellidos`, `tipoDocumento`, `numeroDocumento` y `sede`. También devuelve `estado`, `version` y `enviadoEn`. Los datos de documento y sede pueden ser nulos.

## Revisar un envío

Conservar `usuarioId`, `version` y `enviadoEn` de la misma fila. Pasar `version` y `enviadoEn` al consultar el detalle y al pedir el enlace de una foto. Usar la fecha UTC original, con sus milisegundos, sin convertirla al formato de presentación.

| Método y ruta                                                     | Respuesta                                                                                                                                                                                       |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/verificaciones-identidad/:usuarioId`                    | Datos de la fila más `motivoRechazo` y `verificacion`. Cuando existe una decisión registrada para ese intento, incluye `verificadoEn` y `verificadoPor` con identificador, nombres y apellidos. |
| `GET /api/verificaciones-identidad/:usuarioId/fotos/:foto/enlace` | Devuelve `url` con un enlace temporal para el anverso, el reverso o la selfie.                                                                                                                  |
| `GET /api/verificaciones-identidad/:usuarioId/fotos/:foto`        | Sirve la imagen JPEG al abrir el enlace devuelto, que incluye el token.                                                                                                                         |

La lista y el detalle omiten los archivos. Solicitar los enlaces solo al abrir un envío y descartar las vistas previas al cerrar la revisión. El enlace vence a los 60 segundos y se vincula a la cuenta del revisor, a la empresa, a la foto y al intento. La apertura exige una sesión vigente y vuelve a verificar la empresa o sede. La API registra en `accesos_fotos_identidad` cada entrega autorizada, incluidos el actor, la foto y la fecha. La generación del enlace por sí sola no registra una apertura.

## Almacenamiento de fotos

Al configurar `S3_IDENTIDAD_BUCKET`, la API guarda las tres imágenes normalizadas en el bucket privado con cifrado SSE-S3. Cada intento tiene un identificador distinto. PostgreSQL conserva ese identificador, el estado y la referencia de auditoría. La API lee los envíos anteriores desde PostgreSQL y registra sus accesos del mismo modo. Para desarrollo y pruebas sin S3, PostgreSQL también admite cargas nuevas. En producción hace falta el bucket para aceptar cargas nuevas.

El despliegue en AWS y la validación de las reglas de conservación y retiro del consentimiento quedan pendientes.

## Confirmar una decisión

`POST /api/verificaciones-identidad/:usuarioId/decision`

Enviar JSON con la misma referencia de las imágenes revisadas. Este ejemplo muestra un rechazo con datos ficticios.

```json
{
  "version": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "enviadoEn": "2026-12-15T15:30:00.123Z",
  "estado": "RECHAZADA",
  "motivoRechazo": "El reverso está borroso. Toma otra foto con buena luz."
}
```

Para aprobar, usar `APROBADA` y omitir `motivoRechazo`. Un rechazo exige un motivo visible para el trabajador en HU-60. La respuesta `201` incluye `estado`, `motivoRechazo`, `verificadoPorId` y `verificadoEn`.

| Código    | Acción                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------- |
| 400       | Corregir los datos indicados por la API.                                                                                  |
| 401 o 403 | Revisar la sesión o los permisos.                                                                                         |
| 404       | El envío solicitado no está disponible para esa sesión. Actualizar la bandeja.                                            |
| 409       | El envío ya fue revisado o el trabajador reemplazó las fotografías. Volver a abrir el envío antes de tomar otra decisión. |

## Pruebas

Desde la raíz, ejecutar `pnpm --filter client exec vitest run src/features/verificaciones` para probar la bandeja con respuestas simuladas.

Con las migraciones aplicadas en una base de pruebas y `RLS_TEST_DATABASE_URL` configurada con el rol de ejecución, ejecutar `pnpm --filter api test:rls`. La suite usa sesiones de prueba, fotografías sintéticas y dos sedes. Prueba la búsqueda, los permisos y el recorrido de rechazo, reenvío y aprobación.
