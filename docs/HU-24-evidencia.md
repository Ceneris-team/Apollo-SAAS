# HU-24: cápsulas de video

## Alcance implementado

- HT-13 transcribe automáticamente videos MP4 y MOV y guarda segmentos `{ inicioSeg, finSeg, texto }` vinculados al material. También se conserva el endpoint `POST /api/capacitaciones/{cursoId}/materiales/{materialId}/transcripcion` para guardar una transcripción disponible.
- Solo se acepta un video `LISTO` de la capacitación, con segmentos ordenados, marcas dentro de la duración del video y texto limitado. La transcripción queda vinculada al material.
- El administrador o supervisor puede generar cápsulas desde la pantalla del recorrido cuando el video ya tiene transcripción. La generación usa el AiGateway de HT-14; el adaptador actual es Amazon Bedrock y se configura con `AI_GATEWAY_PROVIDER`, `AI_GATEWAY_MODEL_ID` y los precios por token.
- Se valida que las cápsulas cubran el video completo en orden, duren entre 180 y 300 segundos, e incluyan título, resumen y exactamente una pregunta de opción única.
- Las cápsulas y preguntas se guardan en una transacción. Los créditos se devuelven si la IA falla o si el recorrido cambia durante la generación.
- El editor conserva el video de origen y rechaza cortes de cápsulas generadas fuera de 3–5 minutos. Los cortes manuales existentes mantienen su comportamiento.
- Se evita generar una segunda propuesta para un mismo video mientras permanezcan cápsulas generadas de ese material.
- La generación depende de que HT-13 haya dejado la transcripción disponible y de que el modelo de Bedrock esté habilitado y configurado.

## Evidencia automatizada

| Criterio / control                                                                                        | Prueba                         |
| --------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Duraciones mínima y máxima, duraciones incompatibles y capacidad del recorrido                            | `capsulas-ia.politica.spec.ts` |
| Generación, persistencia transaccional, preguntas ancladas y rechazo de un video de duración incompatible | `capsulas-ia.service.spec.ts`  |
| Guardado de transcripción y rechazo de segmentos fuera de orden                                           | `materiales.service.spec.ts`   |
| Edición de cápsulas generadas y preservación del video de origen                                          | `capsulas.service.spec.ts`     |
| Permisos de los endpoints de transcripción y generación                                                   | `authorization-matrix.spec.ts` |

## Verificación manual pendiente en entorno integrado

La prueba end-to-end con Amazon Bedrock, la transcripción automática y la base de datos del entorno no se ejecutó localmente. Antes de cerrar QA:

1. Aplicar las migraciones de HU-24, HT-13 y HT-14; configurar la región, los buckets y permisos AWS necesarios para MediaConvert y Transcribe.
2. Habilitar Bedrock en la cuenta y región de QA, asignar al API permiso `bedrock:InvokeModel` y configurar `AI_GATEWAY_PROVIDER`, `AI_GATEWAY_MODEL_ID` y las cuatro tarifas de tokens/caché.
3. Subir y procesar un video de duración compatible con una partición exacta en cápsulas de 3–5 minutos; comprobar que HT-13 deja la transcripción disponible.
4. Generar cápsulas desde la pantalla del recorrido; verificar cobertura completa, duración, título, resumen y pregunta de cada una.
5. Editar un corte y guardar uno válido; comprobar que se persiste. Intentar un corte de menos de 3 o más de 5 minutos y comprobar que se rechaza.
6. Probar una duración no particionable, como 5:01–5:59, y verificar que no se consume IA ni se altera el recorrido.
7. Probar sin transcripción, con video no listo y con un usuario sin permisos; verificar rechazo sin cambios parciales.

## Defectos / observaciones

- No se registra un defecto automatizado conocido.
- La verificación manual de proveedor, migración y experiencia real de reproducción queda pendiente del entorno integrado.
