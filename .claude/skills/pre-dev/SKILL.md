---
name: pre-dev
description: Preparar una historia, tarea técnica o bug antes de programar. Identifica ambigüedades, impacto y pruebas preventivas. Comparte el plan con post-dev.
---

# Antes del desarrollo

Desde la raíz del repositorio usa `node .claude/dev/flujo.mjs leer CLAVE-147`. Si ya hay plan, actualiza solo diferencias. Toma la clave del pedido o confirma si hay duda.

1. Lee el ticket, criterios y decisiones vigentes. Consulta padre, adjuntos o defectos previos solo si afectan el alcance. Aprovecha lo ya proporcionado. Revisa los puntos de entrada, dependencias y pruebas cercanas. Sin barrido global, logs completos ni subagentes.
2. Resume para quién es el cambio, qué resultado espera y qué queda fuera. Por criterio conserva su ID, qué daño previene la prueba y un resultado observable. Para bugs incluye reproducción y prueba de regresión que falle antes del arreglo. Reutiliza pruebas existentes.
3. Ajusta profundidad al impacto. En texto basta la vista afectada. En operaciones críticas considera permisos, límites, reintentos, concurrencia, integridad y aislamiento donde apliquen. Separa dudas de negocio de sugerencias. No inventes requisitos. Detén únicamente la parte que dependa de una decisión indispensable. Si una regla no está en el ticket pero el dev acepta una propuesta y ningún criterio la contradice, va en `decisiones`; mientras el responsable no la confirme, anótala también en `observaciones` (máximo 240 caracteres, con quién la confirma). No es una duda: no bloquea y post-dev la muestra.
4. Guarda por entrada estándar JSON UTF-8 con `node .claude/dev/flujo.mjs plan CLAVE-147`. También acepta ruta del JSON como último argumento. Ejemplo mínimo:

```json
{"clave":"CLAVE-147","objetivo":"Evitar altas repetidas","casos":[{"id":"CA-1","riesgo":"Duplicar trabajador","prueba":"Dos envíos simultáneos dejan un solo registro"}],"dudas":[]}
```

Agrega solo si aporta valor: versión del ticket, módulos, decisiones, exclusiones y referencias de pruebas. Conserva base al actualizar. En dudas deja solo bloqueos activos. Al confirmarse una observación, quítala del plan. Sin secretos ni copias de Jira. No programes ni publiques ni generes PDF en esta fase. Responde en pocas líneas con estado (listo, observaciones o requiere aclaración), riesgos prioritarios y ruta del plan. Si existe un impedimento real y se pide registrarlo, sigue el procedimiento de bloqueo de post-dev.
