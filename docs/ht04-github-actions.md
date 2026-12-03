# HT-04: CI/CD con GitHub Actions

## Workflows incluidos

- `.github/workflows/ci.yml`: para pull requests dirigidos a `dev` o `main`, instala dependencias con el lockfile, ejecuta lint, pruebas, build y las pruebas del smoke check de QA.
- `.github/workflows/deploy-qa.yml`: despliega automáticamente `qa` cuando hay un push a `main`. También permite ejecución manual únicamente desde `main`. Tras el despliegue verifica la web y el endpoint `/api/` publicados por CloudFront.
- `.github/workflows/deploy-production.yml`: permite iniciar un despliegue de producción manualmente desde `main`. El job usa el entorno GitHub `production`, que debe configurarse para exigir aprobación de revisores antes de ejecutar.

Los despliegues construyen y publican la imagen de API/worker como un Docker asset de CDK en el repositorio ECR del bootstrap de CDK. No se almacenan claves AWS de larga duración en GitHub: los workflows usan OIDC para asumir un rol IAM.

## Configuración requerida en GitHub y AWS

Esta parte requiere permisos de administrador del repositorio y de la cuenta AWS:

1. Confirma la región aprobada en ADR D1 y haz bootstrap de CDK en la cuenta/región de QA y producción:

   ```sh
   cdk bootstrap aws://<ACCOUNT_ID>/<REGION>
   ```

2. Configura el proveedor de identidad OIDC de GitHub en AWS y roles IAM separados para QA y producción. Restringe el `sub` del trust policy a este repositorio y su entorno correspondiente:
   - `repo:Ceneris-team/Apollo-SAAS:environment:qa`
   - `repo:Ceneris-team/Apollo-SAAS:environment:production`

   Los roles necesitan permisos de publicación de assets al ECR del bootstrap y despliegue de los stacks CDK; deben limitarse a la cuenta/región y recursos del stage correspondiente.

3. En **Settings → Environments**, crea `qa` y `production`. Define en ambos las variables `AWS_ROLE_ARN` y `AWS_REGION`. En `production`, configura revisores requeridos, evita la autoaprobación y deshabilita el bypass de protección si la política del repositorio lo permite. Limita el despliegue de producción a la rama `main`.
4. Protege `main` para requerir que pase el check `Lint, test, and build` antes de permitir el merge.
5. No ejecutes el workflow hasta que los roles, región y stacks de la cuenta objetivo hayan sido revisados. El deploy CDK crea o actualiza recursos facturables.

## Pruebas posteriores al despliegue

`scripts/qa-smoke.mjs` lee el `CloudFrontUrl` generado por CDK, verifica que la aplicación web y `/api/` respondan exitosamente y reintenta hasta cinco minutos para permitir propagación y estabilización. Sus pruebas locales se ejecutan con:

```sh
node --test scripts/qa-smoke.test.mjs
```

La ejecución local valida el comportamiento del smoke check; no sustituye un despliegue y verificación real en AWS.
