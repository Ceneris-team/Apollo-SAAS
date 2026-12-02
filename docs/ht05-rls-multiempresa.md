# HT-05: aislamiento multiempresa y Row Level Security

## Alcance

El esquema ya usaba `empresa_id` en usuarios, sedes, áreas, puestos, capacitaciones, auditoría y cargas multipartes. La migración `20261203130000_ht05_rls_tenants` agrega esa columna a materiales, cápsulas, preguntas, fotos de perfil y preferencias de perfil. Los registros existentes se rellenan desde su capacitación o usuario antes de habilitar `NOT NULL` donde corresponde y crear las claves foráneas e índices.

La migración habilita y fuerza RLS en las tablas de negocio tenant-owned. Las políticas comparan `empresa_id` con `app.empresa_id`; si no hay contexto, las consultas quedan cerradas. Las escrituras también validan `WITH CHECK`, por lo que un registro no puede asignarse a otra empresa.

## Contexto de conexión

`SesionGuard` valida la sesión antes del interceptor global. El interceptor establece el tenant derivado del token firmado en un contexto asíncrono; cada operación Prisma abre una transacción breve y configura allí `SET LOCAL`, sin mantener conexiones ocupadas durante llamadas a S3. Las transacciones interactivas conservan el mismo contexto. El contexto no se acepta desde parámetros, cabeceras ni cuerpos HTTP. Login y renovación establecen explícitamente un contexto de autenticación limitado a la fila SUPERADMIN; el seed de SUPERADMIN y los workers usan contexto de plataforma explícito.

Los servicios siguen filtrando por empresa y curso, y conservan sus excepciones `NotFoundException`; RLS constituye una segunda barrera y evita que un identificador de otra empresa sea visible. El rol `apollo_runtime` es distinto del propietario usado por las migraciones, no tiene `BYPASSRLS`, no puede asumir otros roles y recibe solo permisos de aplicación. El contenedor de migración crea/actualiza el rol usando el secreto administrativo y concede permisos existentes y predeterminados.

`empresas` permanece como directorio/control-plane para resolver subdominios y relaciones de empresa. `intentos_login`, `sesiones` y `trabajos_async` se mantienen como estado global de autenticación/cola, con acceso limitado por sus flujos de token y workers; no almacenan contenido de negocio de los tenants. Esta excepción evita romper el inicio de sesión, la rotación de refresh tokens y la cola durable.

## Verificación automática

`pnpm --filter api test:rls` usa una instancia PostgreSQL con el rol restringido para comprobar que una empresa no ve capacitaciones de otra mediante Prisma ni SQL directo, que el servicio responde 404 para el recurso ajeno y que RLS rechaza una escritura cruzada. CI, el despliegue de QA y el de producción aplican migraciones en PostgreSQL efímero y ejecutan esta prueba antes de compilar o desplegar.

Para validar en QA la topología real y los criterios de aceptación funcionales, el despliegue requiere credenciales y acceso a la cuenta AWS configurados en GitHub Actions. Esa comprobación de entorno no se puede completar desde una máquina local sin dichas credenciales.
