# HT-03: entornos de desarrollo, QA y producción

CDK permite desplegar un stage a la vez mediante el contexto `stage`. Los valores aceptados son `dev`, `qa` y `prod`; si no se indica uno, se usa `dev`. Cada stage crea tres stacks propios:

- `Apollo-<stage>-Network`
- `Apollo-<stage>-Data`
- `Apollo-<stage>-Compute`

Los nombres de secretos incluyen el stage: `apollo/<stage>/database` y `apollo/<stage>/jwt-access`. Cada stage crea su propia base de datos, buckets de subidas y materiales, bucket de assets web, colas SQS, VPC y servicios. Los buckets de subidas (`S3_BUCKET`) y materiales (`S3_MATERIALES_BUCKET`) son distintos; API y worker reciben ambos nombres y permisos de lectura/escritura para cada bucket. Los buckets usan nombres físicos generados por CloudFormation y son recursos de sus respectivos stacks; no se comparten entre stages. Los recursos llevan la etiqueta `Environment=<stage>` para facilitar su identificación y operación.

La configuración de RDS es deliberadamente distinta para proteger producción:

| Stage  | Retención de backups | Multi-AZ | Protección contra borrado |
| ------ | -------------------: | -------- | ------------------------- |
| `dev`  |                1 día | No       | No                        |
| `qa`   |                1 día | No       | No                        |
| `prod` |               7 días | Sí       | Sí                        |

`dev` y `qa` tienen bases y buckets separados de producción, por lo que las pruebas no modifican datos productivos. Para una barrera adicional, se recomienda usar cuentas AWS separadas para producción y no conceder a QA permisos sobre esas cuentas. La cuenta y región de destino las determina el perfil AWS seleccionado y la región confirmada en ADR D1.

## Sintetizar y revisar cada entorno

Desde la raíz del monorepo, el argumento `--context stage=<stage>` se puede pasar a los comandos de infraestructura:

```powershell
pnpm infra:synth -- --context stage=dev
pnpm infra:synth -- --context stage=qa
pnpm infra:synth -- --context stage=prod

pnpm infra:diff -- --context stage=qa --profile <AWS_PROFILE_QA>
pnpm infra:diff -- --context stage=prod --profile <AWS_PROFILE_PROD>
```

Antes de crear recursos, configura el perfil y la región aprobada. Despliega cada stage solo después de revisar su diff:

```powershell
pnpm infra:deploy -- --context stage=qa --profile <AWS_PROFILE_QA>
pnpm infra:deploy -- --context stage=prod --profile <AWS_PROFILE_PROD>
```

`infra:deploy` crea recursos facturables. No se debe desplegar producción hasta confirmar el perfil/cuenta de destino, la región del ADR D1 y el `cdk diff`.

## Verificación automatizada

`pnpm --filter @apollo/infra test` sintetiza los stacks de `dev`, `qa` y `prod` y comprueba que:

- Los nueve stacks tienen nombres distintos, con secretos de base de datos y JWT separados por stage.
- Cada stage tiene buckets propios de subidas, materiales y assets web, etiquetados con su entorno; API y worker usan buckets de materiales separados de los de subidas.
- Producción activa backups de siete días, Multi-AZ y protección contra borrado; desarrollo y QA no heredan esa configuración productiva.
