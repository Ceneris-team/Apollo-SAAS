# HT-19: notas históricas sin eventos

Las notas existentes se conservan. No se crean eventos para acciones cuya evidencia no está disponible. Una nota sin un evento de calificación del intento que la obtuvo debe tratarse como histórica o sin evidencia suficiente: no puede verificarse mediante los eventos disponibles.

El endpoint de administración `GET /capacitaciones/:cursoId/intentos/:usuarioId/recalcular-nota` devuelve `estadoVerificacion`:

- `SIN_NOTA`: no existe una nota registrada.
- `SIN_EVENTO_CALIFICACION`: hay una nota, pero ningún evento conocido registra un intento con esa misma nota.
- `EVENTO_DISPONIBLE`: hay al menos un evento de calificación de un intento con esa nota.

`coincide` compara la nota registrada con el cálculo del último evento. Un valor `true` no demuestra por sí solo la procedencia de la mejor nota: ese evento puede conservar una nota anterior para la que no hay evidencia. La coincidencia de una nota con un intento tampoco demuestra que ese intento sea necesariamente el que originó la nota histórica. El estado se refiere únicamente a la evidencia disponible y no modifica notas, certificados ni eventos.

Para cerrar la observación de video de QA se debe ejecutar CP-767 en un entorno de QA con un video reproducible y revisar el evento generado; una prueba de API no sustituye la reproducción en el visor.
