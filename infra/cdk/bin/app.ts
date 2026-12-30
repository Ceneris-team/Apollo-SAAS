import * as cdk from 'aws-cdk-lib'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ComputeStack,
  DataStack,
  NetworkStack,
  type DeploymentStage,
  type MediaHlsSigningProps,
} from '../src/stacks.js'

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
const sesRemitente = textoOpcional(process.env.SES_FROM_EMAIL)
const correoSes = sesRemitente
  ? {
      remitente: sesRemitente,
      region: textoOpcional(process.env.SES_REGION),
      identidad: textoOpcional(process.env.SES_IDENTITY),
    }
  : undefined
const iaUrl = textoOpcional(process.env.CAPACITACION_IA_URL)
const iaModelo = textoOpcional(process.env.CAPACITACION_IA_MODELO)
const iaSecretArn = textoOpcional(process.env.CAPACITACION_IA_API_KEY_SECRET_ARN)
if (Boolean(iaUrl) !== Boolean(iaModelo) || (iaSecretArn && !iaUrl)) {
  throw new Error('Configura CAPACITACION_IA_URL y CAPACITACION_IA_MODELO juntos.')
}
const mediaPublicKey = textoOpcional(process.env.CLOUDFRONT_MEDIA_PUBLIC_KEY)
const mediaPrivateKeySecretArn = textoOpcional(process.env.CLOUDFRONT_MEDIA_PRIVATE_KEY_SECRET_ARN)
if (Boolean(mediaPublicKey) !== Boolean(mediaPrivateKeySecretArn)) {
  throw new Error(
    'Configure both CLOUDFRONT_MEDIA_PUBLIC_KEY and CLOUDFRONT_MEDIA_PRIVATE_KEY_SECRET_ARN to enable private HLS delivery.',
  )
}
const mediaHls: MediaHlsSigningProps | undefined =
  mediaPublicKey && mediaPrivateKeySecretArn
    ? { publicKey: mediaPublicKey, privateKeySecretArn: mediaPrivateKeySecretArn }
    : undefined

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
  correoSes,
  contenidoIa:
    iaUrl && iaModelo ? { url: iaUrl, modelo: iaModelo, apiKeySecretArn: iaSecretArn } : undefined,
  mediaHls,
  repoRoot: fileURLToPath(new URL('../../../../', import.meta.url)),
  clientAssetsPath: path.resolve(
    fileURLToPath(new URL('../../../../', import.meta.url)),
    'apps/client/dist',
  ),
})
