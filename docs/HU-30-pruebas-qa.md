# HU-30 · Pruebas de los criterios de aceptación

**Resultado local del 22/12/2026** · Ambos criterios aprobados sobre `a96ad73`. Las pruebas usaron Chrome, la API de Apollo, PostgreSQL y cuentas ficticias.

| Criterio | Procedimiento y resultado | Evidencia |
| --- | --- | --- |
| **CA-01 · Descripción y juego de cada espacio** | Como administrador, guardé la propuesta de ejemplo y abrí **Capacitaciones → Imágenes** desde las pestañas del curso. La lista mostró la descripción «Foto de un área de trabajo despejada para el paso de inspección inicial», el enlace al juego «Ordena la preparación de la tarea» y el estado **Pendiente**. | [Captura de CA-01](evidencias/hu-30/CA-01-pendiente.png) |
| **CA-02 · Imagen ya asociada** | Asocié un PNG ficticio al espacio mediante el endpoint de guardado del borrador del juego y recargué la sección **Imágenes**. La misma fila conservó su descripción y su juego, y mostró **Completado**. | [Captura de CA-02](evidencias/hu-30/CA-02-completado.png) |
| **Acceso del supervisor** | La API devolvió HTTP 404 al supervisor que consultó el curso de otro creador. Con el mismo supervisor como creador del curso de prueba, la lista se mostró correctamente en Chrome con un viewport móvil. | [Captura móvil](evidencias/hu-30/supervisor-movil.png) |

## Regresión automatizada

- **API y PostgreSQL** · 2 pruebas aprobadas. Cubren la propuesta guardada, el cambio de estado y la consulta sin sesión. [Suite de integración](../apps/api/src/capacitaciones/propuesta-ia.rls.integration.test.ts)
- **Interfaz** · 3 pruebas aprobadas. Cubren la navegación y el listado con espacios de distintos juegos. [Prueba de la lista](../apps/client/src/features/admin/capacitaciones/ImagenesJuegosPage.test.tsx) · [Pruebas de la cabecera](../apps/client/src/features/admin/capacitaciones/CabeceraCapacitacion.test.tsx)

Se usó la propuesta de ejemplo integrada en Apollo para reproducir la respuesta de la IA sin consumir créditos. La asociación del PNG se preparó por API. La validación del proveedor de IA y del entorno desplegado queda fuera de esta ejecución local.
