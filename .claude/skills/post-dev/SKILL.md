---
name: post-dev
description: Validar una implementación o corrección antes de QA, con o sin pre-dev. Generar PDF y comentario, registrar impedimentos y verificar entrega en Jira. Sustituye pre-qa.
---

# Cierre del desarrollador

En la raíz del repo, F significa `node .claude/dev/flujo.mjs`. Reemplaza F y la clave en cada comando. Los archivos de trabajo están en `.pre-qa/CLAVE-147/`. No reutilices entregas antiguas. Solo la verificación de esta ronda permite proponer el cambio de estado.

## Control técnico

1. Empieza después del CI cuando exista. Sigue [lectura de CI](ci.md) antes de ejecutar pruebas. Ejecuta `F leer CLAVE-147`. Usa el plan como índice. Contrasta versión del ticket, cambios de alcance, último reporte de QA, diff y dependencias. Si falta el plan funciona de forma independiente. Actualiza casos y dudas solo con decisiones verificables. No releas documentos completos ni vuelques logs. Sin subagentes.
2. Sigue [pruebas](pruebas.md) por secciones según el tipo. Lee referencias auxiliares solo al necesitarlas. Comprueba cada criterio y riesgo, incluidos negativos y regresión aplicable. Comparte evidencia equivalente entre casos. Hasta dos vueltas de corrección. Sin autorización de edición, reporta los fallos. Ningún fallo, pendiente o criterio sin evidencia permite cerrar.
3. Detecta el proceso real, incluso sin CI. Usa el perfil existente o [configura los comandos](references/perfil.md) según el proyecto. El perfil de ejemplo es solo para Apollo. No omitas una CI existente por falta de perfil. Comprueba controles requeridos, SHA y pasos ejecutados (incluidos omitidos). Para proveedores externos usa ci.proveedor en el perfil y en datos.json ci.estado, ci.commit completo y ci.enlace de la ejecución verificada. Usa Verde, Roja, En curso o Sin confirmar. Sin CI ejecuta los controles locales. Confirma integración con referencias actualizadas. No hagas push, merge ni despliegue.
4. Completa datos.json según la guía con resultados reales y sin secretos. En caso de impedimento ve directamente a Bloqueo aunque no existan resultados. Si todo pasa ejecuta `F informe CLAVE-147`. Revisa el PDF, evidencias legibles, versión, cambios, pruebas, roles y resultados. Ante error corrige el problema o registra bloqueo. No presentes archivos de otra ejecución.

## Qué bloquea y qué se observa

- **Bloquea:** un criterio que falla o no se probó, una prueba o recorrido en falla, CI roja o sin confirmar, cambios sin commit o sin integrar, una duda activa del plan y todo lo de `pendiente`.
- **Es observación y no bloquea:** lo que depende de otra persona si los criterios se cumplen, como desplegar en el servidor de pruebas o confirmar una regla que el ticket no detalla. El veredicto es «Listo para QA, con observaciones» y salen arriba de «Qué cambió».
- El despliegue pendiente se agrega solo desde `servidor_pruebas`, con lo que falta probar ahí. Nunca pongas `Desplegado` ni `necesario: false` para evitarlo.
- Las reglas sin confirmar llegan del plan de pre-dev; agrega otras en `observaciones`. No escondas ahí un criterio incumplido.
- Si el servidor ya tiene el cambio y algo falla en él, es una falla del criterio, no una observación.

## Si la rama no trae estas herramientas

`.claude` puede existir solo en la rama de QA. Con el cambio ya integrado, no pruebes mezclando ramas: crea una carpeta aparte con `git worktree add --detach <carpeta> <commit integrado>`, copia ahí `.claude/dev`, `.claude/pre-qa`, `.claude/skills/post-dev` y `.pre-qa/CLAVE-147`, instala las dependencias y ejecuta todo desde ella con `--base <commit anterior al ticket>`. No cambies la rama de la carpeta del dev.

## Entrega a Jira

Usa el conector autorizado o la interfaz disponible. Para escribir en Jira, adjuntar o cambiar estado necesitas autorización explícita para esas acciones y ese ticket. Si falta, solicita en conjunto lo pendiente. La ejecución local por sí sola no autoriza publicar. Nunca marques la subtarea de QA.

1. Lee el ticket correcto, sus adjuntos y comentarios antes de escribir. Reutiliza entregas idénticas. Si una publicación fue parcial, completa solo lo que falta. Adjunta el PDF de entrega.json y publica comentario-jira.md como comentario del desarrollador, conservando el texto. El veredicto del PDF es técnico.
2. Vuelve a consultar Jira. Descarga el adjunto a un archivo distinto y lee el comentario publicado. Pasa a `F verificar CLAVE-147 ruta/lectura.json` los campos clave, adjuntoId y comentarioId como texto, nombre del PDF, descarga (ruta local del archivo descargado) y texto (contenido recuperado). Nunca simules la lectura con archivos de origen. El motor coteja contenido y versión, no consulta Jira directamente.
3. Solo con ENTREGA_VERIFICADA, sin impedimentos ni cambios posteriores y con autorización, aplica la transición «Listo para QA» y vuelve a leer el estado. Cierra informando estado real, enlace del comentario y adjunto. Si la transición falla conserva la entrega, comunica el motivo y deja el cambio pendiente. Si cambió el contenido, revalida.

## Bloqueo

No pases a QA. Ejecuta `F bloqueo CLAVE-147` con un JSON por entrada estándar o ruta final. Ejemplo de formato:

```json
{"causa":"Servicio de identificación responde 503","impacto":"No se verificó el alta","accion":"Restablecer el servicio y repetir integración","avance":"12 unitarias aprobadas, 2 pendientes"}
```

Usa hechos concretos, breves y reproducibles. Publica el comentario de impedimento autorizado en el mismo ticket y comprueba su ID y texto. Evita duplicados. Si Jira no está disponible, conserva los archivos locales y declara qué falta publicar. No anuncies entrega ni generes un PDF aprobado. Al reanudar, confirma la resolución, repite lo afectado y vuelve a verificar.
