# HU-55 · Ver mi nota y el detalle por actividad

**Historia:** como trabajador, quiero ver mi nota y el detalle por actividad, para saber en qué me fue bien y en qué debo mejorar.

## Criterios y cómo se cumplen

| Criterio                                                                                                       | Implementación                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1: al terminar una capacitación, al abrir el resultado se muestra la nota total de 0 a 20 y si aprobé        | `GET /mis-capacitaciones/:id/resultado` devuelve `nota`, `notaMinima` y `aprobada` (nota ≥ nota mínima, la misma regla que «Mis capacitaciones»). En la página del curso, el paso **Evaluación final** muestra la tarjeta «Tu resultado» en cuanto hay nota. Al finalizar, el reproductor ofrece «Ver el detalle de mi nota». |
| CA2: al abrir el detalle se muestra la nota de cada juego, de las preguntas del video y de la evaluación final | «Ver detalle por actividad» lista cada actividad calificada con su nota de 0 a 20, los aciertos (`x de y`), su peso en la nota y una marca «Te fue bien» / «Por mejorar» (según la nota mínima del curso).                                                                                                                    |

## Decisiones

- **Mejor intento:** la nota y el detalle son del intento que obtuvo la mejor nota (detalle de la conversación). Entre los eventos `CURSO_CALIFICADO` del trabajador se toma el más reciente cuya nota _del intento_ (sin compararla con la anterior) es igual a `mejor_nota`.
- **Detalle fiel a la nota registrada:** se arma con los aciertos por actividad y los pesos guardados en el evento al calificar (HU-52), no con la configuración actual del curso. Si después cambian los pesos, el detalle sigue explicando la nota obtenida. Solo los títulos se leen del curso actual.
- **Nota por actividad:** `aciertos / total × 20`, con dos decimales. El peso es el porcentaje que la actividad representa en la nota final.
- **Pantallas con preguntas:** también suman a la nota (HU-52), así que se muestran como «Preguntas de la pantalla».
- **Calificaciones anteriores a HU-52** (`algoritmo: 1`): se agrupan por cápsula (las preguntas sueltas van a la evaluación final) con el reparto sin pesos.
- **Sin registro del intento:** se muestra la nota y si aprobó, sin detalle.
- **Una sola regla para leer el evento:** `detalle-nota.ts` (`leerCalificacion`, `notaDelIntento`) también la usa `recalcularNotaDesdeEvento`.
- **Acceso:** solo el rol trabajador y solo su propio avance en capacitaciones publicadas de su empresa. Sin nota responde 404 «Aún no tienes una nota en esta capacitación.».
- **Formato:** coma decimal, como los pesos (DEF-147).

## Migración

No requiere: usa `avances_capacitacion.mejor_nota` y los datos de `eventos_aprendizaje` (`CURSO_CALIFICADO`).
