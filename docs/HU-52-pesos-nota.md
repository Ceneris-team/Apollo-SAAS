# HU-52 · Definir el peso de cada actividad en la nota

**Historia:** como creador de capacitaciones (administrador de empresa o supervisor), quiero definir cuánto pesa cada actividad del curso (preguntas del video, cada juego y evaluación final), para que la nota refleje lo más importante.

## Criterios y cómo se cumplen

| Criterio | Implementación |
| --- | --- |
| CA1: si la suma no es 100 %, no se guarda y se indica la diferencia | `PUT /capacitaciones/:id/pesos-nota` responde 400 con «Los pesos deben sumar 100 %. Faltan/Sobran X %.». La pantalla muestra la suma en vivo y desactiva «Guardar pesos» mientras no sea 100 %. |
| CA2: con pesos que suman 100 %, la nota se calcula de 0 a 20 con esos pesos | Al finalizar (`cierre-curso.service.ts`), cada actividad aporta `peso × aciertos / elementos`; el total se lleva a 20 y se redondea con la regla del curso (`calcularNota` en `capacitaciones/pesos-nota.ts`). |
| CA3: si la nota alcanza la mínima, aprueba | Se compara la nota **ya redondeada** con `nota_minima` (por defecto 11, sin cambios). |

## Decisiones

- **Actividades calificables** (por actividad, no por tipo), en el orden del recorrido:
  - las preguntas de cada **video** (una actividad por video con preguntas);
  - las preguntas de cada **pantalla propia** con preguntas (no lo pide la HU, pero ya suman a la nota);
  - cada **minijuego** con puntaje (el visor de documento no califica);
  - la **evaluación final**: las preguntas del banco sin cápsula (clave `EVALUACION`). Con HU-53 son las del examen; el peso no cambia.
- Dentro de una actividad, cada pregunta o elemento del juego pesa igual.
- **Peso 0** está permitido (la actividad se completa pero no suma).
- **Sin pesos guardados** (todas las capacitaciones existentes) cada pregunta y cada juego pesa igual (un juego vale como una pregunta, tenga los elementos que tenga; la evaluación cuenta las preguntas que se sortean). Ese reparto (`repartoSinPesos`) es una sola regla: la API lo devuelve en `sinPesos`, la pantalla lo muestra tal cual y el cierre del curso califica con él (`pesosDelIntento`), así la nota coincide con lo que se ve (DEF-142).
- **Volver a pesos iguales** borra los pesos guardados después de confirmarlo (DEF-144).
- **Actividad sin calificar en el intento** (p. ej. el juego se cambió a un visor de documento): no regala su peso; la nota se calcula solo con las actividades calificadas, sobre la suma de sus pesos. Si ninguna actividad con peso se calificó, se usa el reparto sin pesos (DEF-143).
- **Cambios sin guardar:** se pide confirmar antes de salir por otra pestaña del curso, el menú, las migas, «Atrás», o al cerrar o recargar (DEF-145, `useAvisoAlSalir`).
- **Pantalla:** en el celular el nombre de cada actividad va en su propia línea y los controles debajo (DEF-146); los pesos se muestran y escriben con coma decimal (DEF-147); un fallo de conexión se avisa en español (DEF-148).
- **Quién y cuándo:** administrador (cualquier capacitación de su empresa) y supervisor (solo las que creó); solo en borrador u observada, igual que la nota mínima.
- **Si las actividades cambian** después de guardar (se agrega un juego, una pregunta a un video, etc.), la pantalla avisa y propone un reparto nuevo, y la revisión del curso lo marca como pendiente: no se puede publicar hasta corregirlo.
- **Redondeo configurable** (pendiente de definir con el cliente):
  - `DOS_DECIMALES` (por defecto, el comportamiento actual): 13,456 → 13,46;
  - `ENTERO_MEDIO_ARRIBA`: 10,5 → 11;
  - `ENTERO_TRUNCADO`: 10,9 → 10.

## Pantalla

Pestaña **Nota** del detalle de la capacitación (`/admin|supervisor/capacitaciones/:id/nota`). Desde *Evaluación* cada curso enlaza a «Pesos y redondeo».

## Migración

`20261215140000_hu52_pesos_nota`: agrega `capacitaciones.pesos_nota` (JSONB, `{actividadId: porcentaje}`) y `capacitaciones.redondeo_nota` (enum `RedondeoNota`, por defecto `DOS_DECIMALES`).
