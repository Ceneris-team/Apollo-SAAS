# RTM · APO-43 · HU-09

Ronda 1 · 30/11/2026 · dev @ c85c03a3fd8cc8fa0ff6ad47868e726e51168ca1

Diseñados 7 de 7 requisitos (100 %). Aprobados 6 de 7 (86 %). Criterios Jira 4 de 4. Dos regresiones aprobadas.

| Requisito | Criterio | Esperado | Casos | Estado | Evidencias |
|---|---|---|---|---|---|
| RQ-45 | CA 1 | Descargar plantilla con columnas requeridas y una fila de ejemplo. | CP-109 | Aprobado | EV-HU09-PLANTILLA, EV-HU09-HTTP-DATOS |
| RQ-46 | CA 2 | Crear únicamente las filas válidas y reportar el motivo de cada fila inválida. | CP-110, CP-111, CP-112 | Aprobado | EV-HU09-MIXTA, EV-HU09-HTTP-DATOS, EV-HU09-PG-TXT, EV-HU09-ERRORES |
| RQ-47 | CA 3 | Rechazar más de 5.000 filas e indicar el límite. | CP-113, CP-114 | Aprobado | EV-HU09-HTTP-DATOS, EV-HU09-PG-TXT |
| RQ-48 | CA 4 | Mostrar el total de usuarios creados, omitidos y con error al finalizar. | CP-115 | Aprobado | EV-HU09-UI-RESUMEN, EV-HU09-UI-ERRORES, EV-HU09-UI-CIFRADO, EV-HU09-UI3-HTML |
| RQ-49 | Detalle 1 | Entregar un archivo de contraseñas protegido y comprobar el cambio de la temporal. | CP-116 | Aprobado | EV-HU09-HTTP-DATOS, EV-HU09-UI-ACCESO, EV-HU09-UI3-HTML |
| RQ-50 | Detalle 2 | Asignar automáticamente las capacitaciones del puesto al trabajador importado. | CP-117 | Bloqueado | EV-HU09-HTTP-DATOS, EV-HU09-PG-TXT, EV-HU09-HTTP-HTML |
| RQ-51 | Transversal | Restringir plantilla y carga al administrador de empresa y mantener el aislamiento. | CP-118 | Aprobado | EV-HU09-HTTP-DATOS, EV-HU09-PG-TXT |

RG-011 (CP-119) confirma el alta individual. RG-012 (CP-120) confirma la búsqueda del importado.

OBS-22 / IMP-04. PO y Desarrollo deben identificar la historia, la regla y el flujo para configurar una capacitación elegible por puesto. QA repetirá CP-117 desde la importación hasta confirmar la asignación.
