# HU-62 · Identidad verificada para emitir certificados

La regla se aplica a todas las empresas. La identidad debe estar aprobada en la misma empresa y para la versión de consentimiento que muestra el perfil del trabajador.

Cuando un trabajador aprueba un curso sin cumplir esa condición, se guardan la nota y la fecha de aprobación. El avance queda sin código de certificado y la API indica `certificadoRetenido: true`. Al aprobar la identidad vigente en HU-61, la misma transacción registra la decisión, emite los certificados retenidos y vincula cada código con su curso. Si falla la emisión, se revierte la transacción completa.

El cierre del curso y la aprobación de identidad comparten un bloqueo por empresa y trabajador. El PDF se prepara mediante el flujo existente de HU-57.

## Recorrido de QA

Usar cuentas e imágenes ficticias y una empresa con dos cursos asignados al trabajador.

1. En **Mi perfil → Seguridad → Verificar identidad**, enviar las tres fotos y mantener la solicitud pendiente.
2. Aprobar los dos cursos. En **Mi progreso y constancias**, comprobar que ambos aparecen aprobados y con certificado retenido. Anotar las notas y las fechas.
3. Desde la bandeja de HU-61, rechazar la identidad con un motivo. Comprobar que los certificados siguen retenidos tras el rechazo y el reenvío.
4. Aprobar las nuevas fotos con un administrador de empresa o un supervisor de la sede. Volver a consultar **Mi progreso y constancias** sin repetir los cursos. Comprobar que aparecen dos certificados con códigos distintos y las notas y fechas originales.
5. Aprobar un curso adicional con la identidad ya verificada. Comprobar que se emite directamente y que los dos códigos previos siguen iguales.
6. Repetir la validación en otra empresa. Comprobar que una decisión no afecta a otros trabajadores ni a cursos desaprobados.

## Pruebas automatizadas

Desde la raíz del repositorio, con las dependencias y el cliente Prisma actualizados, ejecutar los siguientes comandos. La integración requiere una base de pruebas migrada y `RLS_TEST_DATABASE_URL` configurada con el rol restringido.

```sh
pnpm --filter api exec jest --runInBand mis-capacitaciones/ certificados/ verificacion-identidad/ fotos-identidad.spec.ts
pnpm --filter api test:rls
pnpm --filter client exec vitest run src/features/trabajador/ --testTimeout=20000
```
