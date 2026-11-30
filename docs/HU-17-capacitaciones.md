# HU-17 — Crear una capacitación

## Implementación

- POST /api/capacitaciones: administrador de empresa y supervisor autenticados.
- GET /api/capacitaciones: administrador consulta su empresa; supervisor consulta sus propias creaciones dentro de su empresa.
- Empresa y creador proceden de la sesión. No se admiten estos identificadores ni el estado en el cuerpo.
- Estado inicial DRAFT (Borrador); nota mínima 11 cuando se omite, editable de 0 a 20 con hasta dos decimales.
- Título, descripción y categoría obligatorios, sin espacios vacíos; duración en minutos e intentos enteros positivos.
- Formulario en /admin/capacitaciones y /supervisor/capacitaciones, integrado al layout y tema existentes.
- Campos inválidos resaltados y primer error enfocado. Se conservan los datos ante errores de red.
- Migración aditiva: 20261130120000_hu17_capacitaciones.

## Decisiones de alcance

La categoría se captura como texto porque no existe catálogo de categorías. La duración se expresa en minutos. Los intentos comienzan en 1 y son editables. El supervisor lista sus creaciones; asignación de cursos y trabajadores, contenido, edición y publicación requieren sus propios flujos. El dashboard anterior contiene datos de demostración y no se convirtió en un dashboard conectado como parte de esta HU. La creación de empresas sigue perteneciendo al superadministrador.

## Validación realizada

- API: 8 suites y 197 pruebas aprobadas, incluidas las nuevas pruebas de HU-17.
- Prisma Client generado y compilación de API aprobada.
- TypeScript y compilación Vite del cliente aprobados.
- ESLint de la pantalla, layout y rutas modificados aprobado.
- Migración intentada: bloqueada por P1001 (PostgreSQL no disponible en localhost:5434).
- Docker: acceso al motor denegado desde el entorno del agente.
- Pendiente: aplicación de migración y prueba integrada en navegador con PostgreSQL real.

## Arranque local (PowerShell desde la raíz)

Abrir Docker Desktop y esperar a que el motor esté listo. Conservar el volumen existente.

```powershell
docker compose up -d db
docker compose ps
Push-Location apps/api
.\node_modules\.bin\prisma.cmd migrate deploy
Pop-Location
```

El puerto externo es 5434; el contenedor escucha en 5432. No cambiar a 5432 en la API salvo que se use una instalación distinta de PostgreSQL.

## QA manual pendiente (APO-87)

1. Ingresar como supervisor: debe abrir /supervisor/capacitaciones.
2. Crear con todos los campos y nota inicial: aparece Borrador y 11/20. Recargar y verificar persistencia.
3. Vaciar cada campo y guardar: campo resaltado, foco en primer error y ninguna solicitud POST.
4. Probar solo espacios en título, descripción y categoría.
5. Probar notas 0 y 20, luego -1 y 21; solo las primeras se aceptan.
6. Vaciar nota mínima: el formulario debe exigirla; omitirla en API usa 11.
7. Probar duración/intentos 0, negativos y fraccionarios: rechazados.
8. Verificar administrador de la misma empresa y supervisor de otra empresa: no se filtran datos entre empresas.
9. Con sesión de trabajador o superadministrador, POST/GET deben devolver 403; sin sesión, 401.
10. Simular error de conexión: conservar el formulario y permitir reintentar.
11. Revisar escritorio, móvil, navegación con teclado y lectura de errores.

## Revalidación para entrega a dev

Se repitieron las 197 pruebas unitarias, la compilación de API y cliente y el lint de frontend. Se añadieron 21 casos HTTP en test/capacitaciones.e2e-spec.ts; su ejecución está bloqueada por EACCES de conexiones loopback, no aprobada. Usan guard y ValidationPipe reales, con autenticación y persistencia simuladas.

Para ejecutar la suite HTTP desde apps/api:

```powershell
node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.json --runInBand capacitaciones.e2e-spec.ts
```

La entrega remota no se realizó: .git es de solo lectura en esta sesión, gh no está autenticado y github.com no se resuelve. Ni rama, ni commit, ni push, ni PR, ni merge fueron creados. El cuerpo propuesto del PR está en docs/HU-17-PR.md.
