# HU-46 · Preguntas dentro del video que bloquean el avance

Jira: APO-211 (APO-212 pausa, APO-213 tarjeta con explicación, APO-214 evento de aprendizaje).
Depende de HU-45 (avance del video validado por el servidor).

## Decisiones (confirmadas con el equipo)

| # | Decisión |
|---|---|
| D1 | La nota del curso usa el **primer intento** de cada pregunta del video, guardado en el servidor. Lo que envíe el navegador a `finalizar` no cuenta para esas preguntas. |
| D2 | Tras fallar, para seguir hay que **acertar**. Reintentos ilimitados. **Nunca se revela la opción correcta.** |
| D3 | «Volver a ver el fragmento» va desde la pregunta anterior (o el inicio de la cápsula) hasta la pregunta actual, que vuelve a pausar. |
| D4 | Curso aprobado o en solo consulta: las preguntas no bloquean y no se registran eventos. |
| D5 | La explicación se muestra al fallar y también al acertar. |

## Qué cambia

**API (`apps/api/src/mis-capacitaciones`)**
- `GET /mis-capacitaciones/:id/capsulas/:capsulaId/preguntas`: devuelve las preguntas del video **sin `correcta` ni `explicacion`** y marca las ya resueltas en el intento vigente.
- `POST /mis-capacitaciones/:id/capsulas/:capsulaId/preguntas/:preguntaId/respuesta` `{ clave, opciones }`:
  - corrige y devuelve `{ correcta, explicacion, numeroIntento }`, sin decir cuál era la correcta;
  - registra el envío como evento de aprendizaje;
  - si llega de nuevo la misma `clave` (reintento de red), no duplica el evento.
- Tabla `eventos_aprendizaje`: solo se insertan filas, con RLS por empresa. Si se borra la pregunta o la cápsula, el evento se conserva con su copia del enunciado.
- Avance del video (HU-45):
  - el servidor no reconoce avance más allá de una pregunta sin resolver (+0,5 s);
  - un video **no cuenta como completo** mientras tenga preguntas sin responder bien en el intento. Esto incluye las preguntas agregadas al republicar, y lo aplican `obtener`, `registrar`, `capsulas`, el contador de HU-47 y `finalizar`.
- `finalizar`:
  - las preguntas del video se califican con el primer evento del intento (D1);
  - si se vio el video pero quedan preguntas pendientes, responde «Aún faltan preguntas del video por responder.».

**Cliente (`apps/client/src/features/trabajador/video`)**
- `usePreguntasVideo`:
  - pausa en el segundo exacto de cada pregunta pendiente;
  - bloquea play, teclado y adelantar;
  - sale de pantalla completa para que la pregunta se vea;
  - al recargar la página retoma en la pendiente.
- `TarjetaPreguntaVideo`:
  - flujo responder → explicación → Continuar (si acierta) o Reintentar / Volver a ver el fragmento (si falla);
  - usa los colores del reproductor del curso (tema claro y oscuro).
- Ubicación de la tarjeta: sobre el video si el reproductor mide 56rem o más; si no, debajo (teléfono y modal del curso).

## Casos verificados en la app real (BD copia, curso «Uso correcto de EPP»)

| Caso | Resultado |
|---|---|
| CA1: pausa en el segundo de la pregunta, controles ocultos | Pausa en 68,02 s, tarjeta visible |
| CA1: play desde el navegador o adelantar a 85 s | Sigue en 68 s |
| CA1: reportar avance de 75 s directo a la API | El servidor guarda 68,5 s, video no completo |
| CA1: recargar con una pregunta pendiente | Retoma en esa pregunta; las resueltas no vuelven a pausar |
| La respuesta de la API no trae la correcta ni la explicación | Confirmado en la red |
| CA2: respuesta incorrecta | «No es correcto», explicación, Reintentar y Volver a ver; la correcta no se marca |
| D3: volver a ver | Vuelve a 60 s (inicio) y pausa otra vez en 68 s |
| CA2: respuesta correcta | «¡Correcto!», explicación y el video continúa |
| CA3: eventos en la BD | Una fila por envío con intento 1, 2, 3…, opciones, segundo y versión |
| Video completo antes de existir la pregunta | Deja de contar como completo y retoma en la pregunta |
| D1: falló al primer intento una de 5 preguntas | Nota 16/20 (no 20) |
| D4: curso aprobado | No pausa; responder devuelve 403 sin registrar |

## Pendiente de verificar

- La tarjeta superpuesta sobre el video en un reproductor de 56rem o más (se probó la ubicación debajo del video).
- Safari/iOS (salir de la pantalla completa nativa con `webkitExitFullscreen`).
