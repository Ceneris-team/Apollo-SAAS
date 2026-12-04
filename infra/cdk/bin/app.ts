import * as cdk from 'aws-cdk-lib'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ComputeStack, DataStack, NetworkStack, type DeploymentStage } from '../src/stacks.js'

const app = new cdk.App()
const stageValue: unknown = app.node.tryGetContext('stage') ?? 'dev'
if (stageValue !== 'dev' && stageValue !== 'qa' && stageValue !== 'prod') {
  throw new Error('CDK context "stage" must be one of: dev, qa, prod.')
}
const stage: DeploymentStage = stageValue
const region =
  app.node.tryGetContext('region') ?? process.env.CDK_DEFAULT_REGION ?? process.env.AWS_REGION
const account = process.env.CDK_DEFAULT_ACCOUNT
const env = account && region ? { account, region } : undefined

// HT-25: los valores llegan desde el workflow de despliegue; en un deploy local quedan vacíos.
const textoOpcional = (valor: unknown) =>
  typeof valor === 'string' && valor.trim() ? valor.trim() : undefined
const alertEmails = (
  textoOpcional(app.node.tryGetContext('alertEmails')) ??
  textoOpcional(process.env.ALERT_EMAILS) ??
  ''
)
  .split(',')
  .map((email) => email.trim())
  .filter(Boolean)
const observability = {
  sentryDsn: textoOpcional(process.env.SENTRY_DSN_API),
  sentryRelease: textoOpcional(process.env.SENTRY_RELEASE) ?? textoOpcional(process.env.GITHUB_SHA),
  alertEmails,
}

const network = new NetworkStack(app, `Apollo-${stage}-Network`, { env, stage })
const data = new DataStack(app, `Apollo-${stage}-Data`, {
  env,
  stage,
  network,
})
new ComputeStack(app, `Apollo-${stage}-Compute`, {
  env,
  stage,
  network,
  data,
  observability,
  repoRoot: fileURLToPath(new URL('../../../../', import.meta.url)),
  clientAssetsPath: path.resolve(
    fileURLToPath(new URL('../../../../', import.meta.url)),
    'apps/client/dist',
  ),
})
