# feat(capacitaciones): HU-17 crear capacitaciones en borrador

Base propuesta: dev. Rama propuesta: feature/hu17-crear-capacitacion.

Permite a administradores de empresa y supervisores crear capacitaciones con título, descripción, categoría, duración en minutos, nota mínima e intentos. Al crear se registra DRAFT (Borrador), con nota 11 por defecto y escala 0–20. Los campos obligatorios inválidos se resaltan y no se envía el formulario.

La API valida los datos y obtiene la empresa y el creador de la sesión. El supervisor consulta sus creaciones y el administrador las de su empresa. Incluye navegación y migración aditiva. La aprobación posterior del administrador no forma parte de HU-17; guardar el borrador no aprueba ni publica el curso.

## Validación

- 197 pruebas unitarias aprobadas (8 suites).
- Compilación API, TypeScript y Vite aprobados.
- Lint del frontend modificado aprobado.
- Se añadieron 21 casos HTTP con guard y ValidationPipe reales, autenticación y persistencia simuladas. La ejecución se bloqueó por EACCES en loopback: pendientes en un entorno sin esa restricción.
- PostgreSQL real y QA visual pendientes. Prisma migrate status no pudo conectar con localhost:5434 (P1001).
- No marcar APO-87 como completada hasta verificar persistencia y formulario en navegador.

## Antes del merge

Verificar contra dev remoto la dependencia de HT-08: la referencia local de dev no contiene los tres commits de diseño/tema/Storybook presentes en la rama actual. No incorporar esos commits accidentalmente como parte de HU-17.

Aplicar la migración 20261130120000_hu17_capacitaciones y ejecutar la suite HTTP y la lista manual de docs/HU-17-capacitaciones.md antes de cerrar la HU.
