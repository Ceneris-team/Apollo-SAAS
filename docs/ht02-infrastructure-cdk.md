# HT-02: infraestructura de AWS con CDK

La infraestructura se define en `infra/cdk` y se separa en tres stacks:

- **Network**: VPC en dos zonas de disponibilidad, subredes públicas, privadas con salida y privadas aisladas. Los servicios ECS usan subredes privadas; RDS queda en subredes aisladas. Solo el ALB recibe tráfico público.
- **Data**: RDS PostgreSQL cifrado, buckets privados e independientes para archivos y materiales, cola SQS cifrada y DLQ. La cola principal envía a DLQ después de cuatro entregas (un intento inicial y tres reintentos).
- **Compute**: servicios ECS Fargate para API y worker, bucket privado para los assets web, ALB y CloudFront. CloudFront entrega la web desde S3 y enruta `/api/*` al ALB. Una CloudFront Function reescribe las rutas SPA al `index.html` solo en el comportamiento web; los errores HTTP del API no se convierten en respuestas de la web. API y worker esperan a que un contenedor de migraciones (Docker target `migrate`) termine correctamente antes de iniciar.

Los stages válidos son `dev`, `qa` y `prod`; `dev` es el predeterminado. Cada stage usa stacks independientes. `prod` activa Multi-AZ, protección contra borrado y siete días de backups; `dev` y `qa` usan un día de backups. Consulta [HT-03: entornos](./ht03-environments.md) para el despliegue y las garantías de aislamiento.

## Requisitos para desplegar

No se necesita Lightsail. Hace falta una cuenta AWS para CDK y permisos de despliegue. Antes de desplegar:

1. Confirma la región según el ADR D1. No se fija una región en el código; puede suministrarse por `CDK_DEFAULT_REGION`, `AWS_REGION` o contexto CDK.
2. Configura un perfil local de AWS con acceso a CloudFormation, IAM/`iam:PassRole`, VPC/EC2, ECS, ECR, RDS, S3, CloudFront, SQS, Secrets Manager, CloudWatch Logs y Lambda.
3. Instala y ejecuta Docker Desktop. CDK construye la imagen de API/worker desde el repositorio.
4. Bootstrap del account/region una vez, por ejemplo:

   ```powershell
   cdk bootstrap aws://<ACCOUNT_ID>/<REGION> --profile <AWS_PROFILE>
   ```

El stack genera en Secrets Manager credenciales separadas para migraciones y para la API/worker, además del secreto de firma JWT. API y worker usan un rol PostgreSQL sin propiedad de las tablas ni `BYPASSRLS`; el contenedor de migración crea/actualiza ese rol y aplica las migraciones. El `.dockerignore` excluye los archivos `.env` locales del contexto y la imagen; ECS entrega la configuración de base de datos y secretos mediante variables y Secrets Manager.

## Comandos

Desde la raíz del monorepo, después de seleccionar la cuenta y región:

```powershell
$env:AWS_PROFILE = '<AWS_PROFILE>'
$env:CDK_DEFAULT_REGION = '<REGION_CONFIRMADA_EN_ADR_D1>'
pnpm install --frozen-lockfile
pnpm infra:synth
pnpm infra:diff
pnpm infra:deploy
```

`infra:synth` y `infra:diff` no crean recursos en AWS. `infra:deploy` crea recursos facturables, incluidos NAT Gateway, RDS, ALB, ECS y CloudFront. Revisar `cdk diff` y el costo estimado antes de desplegar. Los contenedores de migración de API y worker ejecutan `prisma migrate deploy` antes de iniciar los servicios; usan credenciales administrativas de Secrets Manager. Los procesos API/worker usan credenciales separadas y restringidas.

La prueba `pnpm --filter @apollo/infra test` valida la topología de red, RDS privado, servicios ECS sin IP pública, S3, CloudFront y la política de DLQ sin conectarse a AWS.
