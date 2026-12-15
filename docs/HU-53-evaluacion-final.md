# HU-53 · Rendir la evaluación final

**Historia:** como trabajador, quiero rendir una evaluación final con preguntas al azar del banco aprobado, para demostrar lo aprendido.

## Criterios y cómo se cumplen

| Criterio                                                                                         | Implementación                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1: al completar todas las cápsulas, la evaluación muestra preguntas al azar del banco aprobado | `POST /mis-capacitaciones/:id/examen` solo responde si el curso está **publicado** y asignado, y si el servidor validó los videos, sus preguntas (HU-46) y los minijuegos del intento (misma verificación que `finalizar`). Sortea de las preguntas **sueltas** del banco. |
| CA2: en un intento nuevo, las preguntas y su orden son distintos                                 | Al reintentar (o al reactivar), las preguntas del examen pasan a `examen_anterior`. El sorteo nuevo usa primero las que no salieron; solo repite si el banco no alcanza. Siempre baraja el orden (nunca repite el orden anterior) y las opciones (salvo verdadero/falso).  |

## Decisiones

- **Banco:** solo las preguntas sueltas (sin cápsula). Las de video y pantalla se siguen respondiendo en su cápsula y siguen sumando a la nota.
- **Cantidad por intento:** `capacitaciones.preguntas_evaluacion` (1–100), configurable en _Evaluación_ junto a la nota mínima, en borrador u observado. Vacío: todas las del banco, en otro orden.
- **Banco aprobado:** basta con que la capacitación esté publicada.
- **Sorteo guardado:** se guarda en `avances_capacitacion.examen` con el intento y la versión del banco. Recargar o abrir en otro dispositivo devuelve las mismas preguntas; `finalizar` corrige solo esas. Si el banco cambia, se sortea de nuevo.
- **Sin corrección inmediata:** el examen no envía las respuestas correctas; la nota se calcula al finalizar. Por eso `/capacitaciones/:id/practica` ya no está disponible para el rol trabajador (sigue para el creador y el administrador en la vista previa).
- **Nota:** sin cambios en la fórmula de HU-52: la actividad `EVALUACION` se califica solo con las preguntas sorteadas en el intento y conserva su peso.

## Migración

`20261215150000_hu53_evaluacion_final`: agrega `capacitaciones.preguntas_evaluacion` y `avances_capacitacion.examen` / `examen_anterior`.
