import {
  ArnFormat,
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  Tags,
  Token,
  type StackProps,
} from 'aws-cdk-lib'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch'
import * as cloudwatchActions from 'aws-cdk-lib/aws-cloudwatch-actions'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as ecrAssets from 'aws-cdk-lib/aws-ecr-assets'
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2'
import * as iam from 'aws-cdk-lib/aws-iam'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as rds from 'aws-cdk-lib/aws-rds'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
import * as sns from 'aws-cdk-lib/aws-sns'
import * as snsSubscriptions from 'aws-cdk-lib/aws-sns-subscriptions'
import * as sqs from 'aws-cdk-lib/aws-sqs'
import { Construct } from 'constructs'

const browserUploadCors: s3.CorsRule[] = [
  {
    allowedMethods: [
      s3.HttpMethods.GET,
      s3.HttpMethods.HEAD,
      s3.HttpMethods.POST,
      s3.HttpMethods.PUT,
    ],
    allowedOrigins: ['*'],
    allowedHeaders: ['*'],
    exposedHeaders: ['ETag'],
    maxAge: 3600,
  },
]

export type DeploymentStage = 'dev' | 'qa' | 'prod'

export interface ApolloStackProps extends StackProps {
  stage: DeploymentStage
}

export class NetworkStack extends Stack {
  readonly vpc: ec2.Vpc
  readonly apiSecurityGroup: ec2.SecurityGroup
  readonly workerSecurityGroup: ec2.SecurityGroup
  readonly databaseSecurityGroup: ec2.SecurityGroup
  readonly loadBalancerSecurityGroup: ec2.SecurityGroup

  constructor(scope: Construct, id: string, props: ApolloStackProps) {
    super(scope, id, props)
    Tags.of(this).add('Environment', props.stage)

    this.vpc = new ec2.Vpc(this, 'Vpc', {
      vpcName: `apollo-${props.stage}`,
      maxAzs: 2,
      natGateways: 1,
      subnetConfiguration: [
        {
          name: 'Public',
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
        {
          name: 'Application',
          subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
          cidrMask: 24,
        },
        {
          name: 'Database',
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
          cidrMask: 24,
        },
      ],
    })

    this.loadBalancerSecurityGroup = new ec2.SecurityGroup(this, 'LoadBalancerSecurityGroup', {
      vpc: this.vpc,
      description: 'Public HTTP entry point for CloudFront API origin.',
      allowAllOutbound: true,
    })
    this.loadBalancerSecurityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(80),
      'HTTP from CloudFront and health checks',
    )

    this.apiSecurityGroup = new ec2.SecurityGroup(this, 'ApiSecurityGroup', {
      vpc: this.vpc,
      description: 'Private API tasks; ingress only from the load balancer.',
      allowAllOutbound: true,
    })
    this.apiSecurityGroup.addIngressRule(
      this.loadBalancerSecurityGroup,
      ec2.Port.tcp(3000),
      'API traffic from the load balancer',
    )

    this.workerSecurityGroup = new ec2.SecurityGroup(this, 'WorkerSecurityGroup', {
      vpc: this.vpc,
      description: 'Private background worker tasks with no inbound access.',
      allowAllOutbound: true,
    })

    this.databaseSecurityGroup = new ec2.SecurityGroup(this, 'DatabaseSecurityGroup', {
      vpc: this.vpc,
      description: 'Private PostgreSQL access from API and worker tasks only.',
      allowAllOutbound: true,
    })
    this.databaseSecurityGroup.addIngressRule(
      this.apiSecurityGroup,
      ec2.Port.tcp(5432),
      'PostgreSQL from API tasks',
    )
    this.databaseSecurityGroup.addIngressRule(
      this.workerSecurityGroup,
      ec2.Port.tcp(5432),
      'PostgreSQL from worker tasks',
    )

    new CfnOutput(this, 'VpcId', { value: this.vpc.vpcId })
  }
}

export interface DataStackProps extends ApolloStackProps {
  network: NetworkStack
}

export class DataStack extends Stack {
  readonly database: rds.DatabaseInstance
  readonly uploadsBucket: s3.Bucket
  readonly materialsBucket: s3.Bucket
  readonly identityDocumentsBucket: s3.Bucket
  readonly jobsQueue: sqs.Queue
  readonly deadLetterQueue: sqs.Queue
  /** HT-10 (DEF-56): grupo IAM del equipo de soporte, con lectura y redrive de la DLQ. */
  readonly supportGroup: iam.Group

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props)
    Tags.of(this).add('Environment', props.stage)

    const isProduction = props.stage === 'prod'
    this.database = new rds.DatabaseInstance(this, 'Database', {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16_4,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
      vpc: props.network.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroups: [props.network.databaseSecurityGroup],
      credentials: rds.Credentials.fromGeneratedSecret('apollo_app', {
        secretName: `apollo/${props.stage}/database`,
      }),
      databaseName: 'apollo',
      allocatedStorage: 20,
      maxAllocatedStorage: 100,
      storageEncrypted: true,
      publiclyAccessible: false,
      multiAz: isProduction,
      backupRetention: Duration.days(isProduction ? 7 : 1),
      deletionProtection: isProduction,
      removalPolicy: isProduction ? RemovalPolicy.RETAIN : RemovalPolicy.SNAPSHOT,
    })

    this.uploadsBucket = new s3.Bucket(this, 'UploadsBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: true,
      removalPolicy: RemovalPolicy.RETAIN,
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(7) }],
      cors: browserUploadCors,
    })

    this.materialsBucket = new s3.Bucket(this, 'MaterialsBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: true,
      removalPolicy: RemovalPolicy.RETAIN,
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: Duration.days(7) }],
      cors: browserUploadCors,
    })

    this.identityDocumentsBucket = new s3.Bucket(this, 'IdentityDocumentsBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: RemovalPolicy.RETAIN,
    })

    this.deadLetterQueue = new sqs.Queue(this, 'JobsDeadLetterQueue', {
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      retentionPeriod: Duration.days(14),
    })
    this.jobsQueue = new sqs.Queue(this, 'JobsQueue', {
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      retentionPeriod: Duration.days(4),
      receiveMessageWaitTime: Duration.seconds(20),
      visibilityTimeout: Duration.seconds(60),
      deadLetterQueue: {
        queue: this.deadLetterQueue,
        maxReceiveCount: 4,
      },
    })

    // DEF-56 (HT-10): la cola de errores es visible para soporte. Quien esté en este
    // grupo puede ver cuántos mensajes hay, leerlos (consola de SQS → «Enviar y recibir
    // mensajes») y devolverlos a la cola principal (redrive). No puede borrarlos ni
    // enviar mensajes nuevos: el worker deja constancia de cada uno en trabajos_async.
    this.supportGroup = new iam.Group(this, 'JobsSupportGroup', {
      groupName: `apollo-${props.stage}-soporte`,
    })
    this.supportGroup.addManagedPolicy(
      new iam.ManagedPolicy(this, 'JobsDeadLetterSupportPolicy', {
        managedPolicyName: `apollo-${props.stage}-soporte-cola-errores`,
        description:
          'Soporte: ver la cola de errores de trabajos de Apollo y reenviar sus mensajes.',
        statements: [
          new iam.PolicyStatement({
            sid: 'VerColaDeErrores',
            actions: [
              'sqs:GetQueueAttributes',
              'sqs:GetQueueUrl',
              'sqs:ListDeadLetterSourceQueues',
              'sqs:ReceiveMessage',
              'sqs:ChangeMessageVisibility',
            ],
            resources: [this.deadLetterQueue.queueArn],
          }),
          new iam.PolicyStatement({
            sid: 'ReenviarAColaPrincipal',
            actions: [
              'sqs:StartMessageMoveTask',
              'sqs:ListMessageMoveTasks',
              'sqs:CancelMessageMoveTask',
            ],
            resources: [this.deadLetterQueue.queueArn],
          }),
          new iam.PolicyStatement({
            sid: 'RedriveHaciaColaPrincipal',
            actions: ['sqs:SendMessage', 'sqs:GetQueueAttributes'],
            resources: [this.jobsQueue.queueArn],
          }),
          new iam.PolicyStatement({
            sid: 'ListarColas',
            actions: ['sqs:ListQueues'],
            resources: ['*'],
          }),
        ],
      }),
    )

    new CfnOutput(this, 'DatabaseEndpoint', {
      value: this.database.instanceEndpoint.hostname,
    })
    new CfnOutput(this, 'DatabaseSecretArn', {
      value: this.database.secret!.secretArn,
    })
    new CfnOutput(this, 'UploadsBucketName', { value: this.uploadsBucket.bucketName })
    new CfnOutput(this, 'MaterialsBucketName', { value: this.materialsBucket.bucketName })
    new CfnOutput(this, 'IdentityDocumentsBucketName', {
      value: this.identityDocumentsBucket.bucketName,
    })
    new CfnOutput(this, 'JobsQueueUrl', { value: this.jobsQueue.queueUrl })
    new CfnOutput(this, 'JobsDeadLetterQueueUrl', {
      value: this.deadLetterQueue.queueUrl,
    })
    new CfnOutput(this, 'JobsSupportGroupName', { value: this.supportGroup.groupName })
  }
}

export interface ComputeStackProps extends ApolloStackProps {
  network: NetworkStack
  data: DataStack
  repoRoot: string
  clientAssetsPath: string
  mediaHls?: MediaHlsSigningProps
  contenidoIa?: { url: string; modelo: string; apiKeySecretArn?: string }
  correoSes?: { remitente: string; region?: string; identidad?: string }
  /** HT-25: Sentry y destinatarios de las alertas. Todo es opcional. */
  observability?: ObservabilityProps
}

export interface MediaHlsSigningProps {
  /** PEM público asociado con la clave privada guardada en Secrets Manager. */
  publicKey: string
  privateKeySecretArn: string
}

export interface ObservabilityProps {
  /** DSN del proyecto de Sentry del backend (API y worker). Sin DSN, Sentry queda apagado. */
  sentryDsn?: string
  /** Versión desplegada (p. ej. el SHA del commit) para agrupar los errores por release. */
  sentryRelease?: string
  /** Correos suscritos a las alertas; cada uno debe confirmar el correo de AWS SNS. */
  alertEmails?: string[]
}

/**
 * HT-14: regiones a las que enruta cada perfil de inferencia entre regiones de Bedrock.
 * Invocar `us.anthropic.*` desde `us-east-1` puede atender la petición en cualquiera de
 * las regiones de su grupo, así que el permiso debe cubrirlas todas.
 */
export const REGIONES_PERFIL_INFERENCIA: Record<string, string[]> = {
  us: ['us-east-1', 'us-east-2', 'us-west-2'],
  eu: ['eu-central-1', 'eu-north-1', 'eu-west-1', 'eu-west-3'],
  ap: [
    'ap-northeast-1',
    'ap-northeast-2',
    'ap-northeast-3',
    'ap-south-1',
    'ap-southeast-1',
    'ap-southeast-2',
  ],
}

/**
 * Regiones de modelos base que debe cubrir el permiso de Bedrock para la región dada.
 * Si la región aún no está resuelta (síntesis sin cuenta ni región), se usa el comodín:
 * es la única forma de no romper el enrutado del perfil de inferencia.
 */
export function regionesDelPerfilDeInferencia(region: string): string[] {
  if (Token.isUnresolved(region)) return ['*']
  return REGIONES_PERFIL_INFERENCIA[region.slice(0, 2)] ?? [region]
}

/** HT-25: la alerta salta si más del 2 % de las respuestas de la API son 5xx en 5 minutos. */
export const API_ERROR_RATE_THRESHOLD_PERCENT = 2
/** Errores del worker en 5 minutos que indican un problema persistente (no un reintento aislado). */
export const WORKER_ERROR_LOGS_THRESHOLD = 5
const ALARM_PERIOD = Duration.minutes(5)

export class ComputeStack extends Stack {
  constructor(scope: Construct, id: string, props: ComputeStackProps) {
    super(scope, id, props)
    Tags.of(this).add('Environment', props.stage)

    const isProduction = props.stage === 'prod'
    const clientBucket = new s3.Bucket(this, 'ClientAssetsBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      autoDeleteObjects: !isProduction,
      removalPolicy: isProduction ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    })
    const videoOutputsBucket = new s3.Bucket(this, 'VideoOutputsBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: false,
      removalPolicy: RemovalPolicy.RETAIN,
    })
    const cluster = new ecs.Cluster(this, 'Cluster', {
      vpc: props.network.vpc,
      clusterName: `apollo-${props.stage}`,
    })
    const databaseSecret = props.data.database.secret
    if (!databaseSecret) {
      throw new Error('The RDS instance must expose a generated credentials secret.')
    }

    const jwtSecret = new secretsmanager.Secret(this, 'JwtAccessSecret', {
      secretName: `apollo/${props.stage}/jwt-access`,
      description: 'Access-token signing secret for the Apollo API.',
      generateSecretString: {
        passwordLength: 48,
        excludePunctuation: true,
      },
    })
    const runtimeDatabaseSecret = new secretsmanager.Secret(this, 'RuntimeDatabaseSecret', {
      secretName: `apollo/${props.stage}/database-runtime`,
      description: 'Restricted, non-owner database role used by API and worker tasks.',
      generateSecretString: {
        secretStringTemplate: JSON.stringify({ username: 'apollo_runtime' }),
        generateStringKey: 'password',
        passwordLength: 40,
        excludePunctuation: true,
      },
    })
    const mediaConvertRole = new iam.Role(this, 'MediaConvertRole', {
      assumedBy: new iam.ServicePrincipal('mediaconvert.amazonaws.com'),
      description: 'Reads uploaded videos and writes private HLS renditions and thumbnails.',
    })
    props.data.materialsBucket.grantRead(mediaConvertRole)
    videoOutputsBucket.grantWrite(mediaConvertRole)
    const transcribeDataAccessRole = new iam.Role(this, 'TranscribeDataAccessRole', {
      assumedBy: new iam.ServicePrincipal('transcribe.amazonaws.com', {
        conditions: {
          StringEquals: { 'aws:SourceAccount': Stack.of(this).account },
          ArnLike: {
            'aws:SourceArn': `arn:${Stack.of(this).partition}:transcribe:${Stack.of(this).region}:${Stack.of(this).account}:*`,
          },
        },
      }),
      description: 'Allows Amazon Transcribe to read private video audio and write transcripts.',
    })
    props.data.materialsBucket.grantRead(transcribeDataAccessRole)
    props.data.materialsBucket.grantWrite(transcribeDataAccessRole, 'transcripciones/*')
    videoOutputsBucket.grantRead(transcribeDataAccessRole, 'media/*')

    let mediaKeyGroup: cloudfront.IKeyGroup | undefined
    let mediaKeyPairId: string | undefined
    let mediaPrivateKeySecret: secretsmanager.ISecret | undefined
    if (props.mediaHls) {
      const mediaPublicKey = new cloudfront.PublicKey(this, 'MediaSigningPublicKey', {
        encodedKey: props.mediaHls.publicKey,
      })
      mediaKeyPairId = mediaPublicKey.publicKeyId
      mediaKeyGroup = new cloudfront.KeyGroup(this, 'MediaSigningKeyGroup', {
        items: [mediaPublicKey],
      })
      mediaPrivateKeySecret = secretsmanager.Secret.fromSecretCompleteArn(
        this,
        'MediaSigningPrivateKeySecret',
        props.mediaHls.privateKeySecretArn,
      )
    }

    const image = new ecrAssets.DockerImageAsset(this, 'ApiImage', {
      directory: props.repoRoot,
      file: 'apps/api/Dockerfile',
    })
    const migrationImage = new ecrAssets.DockerImageAsset(this, 'MigrationImage', {
      directory: props.repoRoot,
      file: 'apps/api/Dockerfile',
      target: 'migrate',
    })
    const baseEnvironment = {
      AWS_REGION: Stack.of(this).region,
      DB_HOST: props.data.database.instanceEndpoint.hostname,
      DB_PORT: String(props.data.database.instanceEndpoint.port),
      DB_NAME: 'apollo',
      DB_SSLMODE: 'require',
      S3_BUCKET: props.data.uploadsBucket.bucketName,
      S3_MATERIALES_BUCKET: props.data.materialsBucket.bucketName,
      S3_VIDEO_OUTPUT_BUCKET: videoOutputsBucket.bucketName,
      S3_REGION: Stack.of(this).region,
      SQS_QUEUE_URL: props.data.jobsQueue.queueUrl,
      // DEF-57: el worker concilia la cola de errores con trabajos_async.
      SQS_DLQ_URL: props.data.deadLetterQueue.queueUrl,
      MEDIACONVERT_ROLE_ARN: mediaConvertRole.roleArn,
      TRANSCRIBE_DATA_ACCESS_ROLE_ARN: transcribeDataAccessRole.roleArn,
      // HT-25: entorno de los logs y de Sentry. Sin SENTRY_DSN el SDK no envía nada.
      SENTRY_ENVIRONMENT: props.stage,
      LOG_LEVEL: 'info',
      ...(props.observability?.sentryDsn ? { SENTRY_DSN: props.observability.sentryDsn } : {}),
      ...(props.observability?.sentryRelease
        ? { SENTRY_RELEASE: props.observability.sentryRelease }
        : {}),
    }

    const entornoGateway = {
      AI_GATEWAY_PROVIDER: process.env.AI_GATEWAY_PROVIDER || 'bedrock',
      AI_GATEWAY_MODEL_ID: process.env.AI_GATEWAY_MODEL_ID ?? '',
      AI_GATEWAY_SCENARIO_MODEL_ID: process.env.AI_GATEWAY_SCENARIO_MODEL_ID ?? '',
      AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION:
        process.env.AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION ?? '',
      AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION:
        process.env.AI_GATEWAY_SCENARIO_OUTPUT_USD_PER_MILLION ?? '',
      AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION:
        process.env.AI_GATEWAY_SCENARIO_CACHE_READ_USD_PER_MILLION ?? '',
      AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION:
        process.env.AI_GATEWAY_SCENARIO_CACHE_WRITE_USD_PER_MILLION ?? '',
      AI_GATEWAY_PROMPT_CACHING: process.env.AI_GATEWAY_PROMPT_CACHING || 'true',
      AI_GATEWAY_INPUT_USD_PER_MILLION: process.env.AI_GATEWAY_INPUT_USD_PER_MILLION ?? '',
      AI_GATEWAY_OUTPUT_USD_PER_MILLION: process.env.AI_GATEWAY_OUTPUT_USD_PER_MILLION ?? '',
      AI_GATEWAY_CACHE_READ_USD_PER_MILLION:
        process.env.AI_GATEWAY_CACHE_READ_USD_PER_MILLION ?? '',
      AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION:
        process.env.AI_GATEWAY_CACHE_WRITE_USD_PER_MILLION ?? '',
    }
    const entornoIa: Record<string, string> = props.contenidoIa
      ? {
          CAPACITACION_IA_URL: props.contenidoIa.url,
          CAPACITACION_IA_MODELO: props.contenidoIa.modelo,
        }
      : {}
    const apiKeyIa = props.contenidoIa?.apiKeySecretArn
      ? secretsmanager.Secret.fromSecretCompleteArn(
          this,
          'ContenidoIaApiKey',
          props.contenidoIa.apiKeySecretArn,
        )
      : undefined
    const apiTask = new ecs.FargateTaskDefinition(this, 'ApiTask', {
      cpu: 512,
      memoryLimitMiB: 1024,
    })
    const correoSes = props.correoSes
    const regionSes = correoSes?.region ?? this.region
    if (correoSes) {
      const { remitente, identidad = remitente } = correoSes
      const dominio = remitente.split('@')[1]
      if (
        !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(remitente) ||
        (identidad !== remitente &&
          (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(identidad) ||
            (dominio !== identidad && !dominio?.endsWith(`.${identidad}`)))) ||
        (correoSes.region && !/^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/u.test(correoSes.region))
      ) {
        throw new Error('Configura un remitente, una identidad de SES y una región compatibles.')
      }
      apiTask.addToTaskRolePolicy(
        new iam.PolicyStatement({
          actions: ['ses:SendEmail'],
          resources: [
            this.formatArn({
              service: 'ses',
              region: regionSes,
              resource: 'identity',
              resourceName: identidad,
              arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
            }),
          ],
          conditions: { StringEquals: { 'ses:FromAddress': remitente } },
        }),
      )
    }
    const apiMigrationContainer = apiTask.addContainer('MigrationContainer', {
      image: ecs.ContainerImage.fromDockerImageAsset(migrationImage),
      workingDirectory: '/repo/apps/api',
      environment: baseEnvironment,
      essential: false,
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'apollo-api-migrations',
        logRetention: logs.RetentionDays.ONE_MONTH,
      }),
    })
    apiMigrationContainer.addSecret(
      'DB_USER',
      ecs.Secret.fromSecretsManager(databaseSecret, 'username'),
    )
    apiMigrationContainer.addSecret(
      'DB_PASSWORD',
      ecs.Secret.fromSecretsManager(databaseSecret, 'password'),
    )
    apiMigrationContainer.addSecret(
      'APP_DB_USER',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'username'),
    )
    apiMigrationContainer.addSecret(
      'APP_DB_PASSWORD',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'password'),
    )
    const apiLogDriver = new ecs.AwsLogDriver({
      streamPrefix: 'apollo-api',
      logRetention: logs.RetentionDays.ONE_MONTH,
    })
    const apiContainer = apiTask.addContainer('ApiContainer', {
      image: ecs.ContainerImage.fromDockerImageAsset(image),
      workingDirectory: '/repo/apps/api',
      environment: {
        ...baseEnvironment,
        ...entornoGateway,
        ...entornoIa,
        ...(correoSes ? { SES_FROM_EMAIL: correoSes.remitente, SES_REGION: regionSes } : {}),
        S3_IDENTIDAD_BUCKET: props.data.identityDocumentsBucket.bucketName,
        PORT: '3000',
        SQS_WORKER_ENABLED: 'false',
        MATERIALES_WORKER: 'false',
        RENDER_WORKER: 'false',
        VIDEO_HLS_WORKER: 'false',
        TRANSCRIBE_WORKER: 'false',
      },
      logging: apiLogDriver,
      healthCheck: {
        command: [
          'CMD-SHELL',
          'node -e "fetch(\'http://localhost:3000/api\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
        ],
        interval: Duration.seconds(30),
        timeout: Duration.seconds(5),
        retries: 3,
        startPeriod: Duration.seconds(90),
      },
    })
    apiContainer.addContainerDependencies({
      container: apiMigrationContainer,
      condition: ecs.ContainerDependencyCondition.SUCCESS,
    })
    apiContainer.addPortMappings({ containerPort: 3000 })
    apiContainer.addSecret(
      'DB_USER',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'username'),
    )
    apiContainer.addSecret(
      'DB_PASSWORD',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'password'),
    )
    apiContainer.addSecret('JWT_ACCESS_SECRET', ecs.Secret.fromSecretsManager(jwtSecret))
    if (apiKeyIa)
      apiContainer.addSecret('CAPACITACION_IA_API_KEY', ecs.Secret.fromSecretsManager(apiKeyIa))
    props.data.uploadsBucket.grantReadWrite(apiTask.taskRole)
    props.data.materialsBucket.grantReadWrite(apiTask.taskRole)
    apiTask.taskRole.addToPrincipalPolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
        resources: [props.data.identityDocumentsBucket.arnForObjects('empresas/*/identidad/*')],
      }),
    )
    props.data.jobsQueue.grantSendMessages(apiTask.taskRole)
    // HT-14: los modelos actuales de Bedrock (us.anthropic.*) se invocan a través de un
    // perfil de inferencia entre regiones. Hace falta el permiso sobre el propio perfil y
    // sobre los modelos base de TODAS las regiones a las que ese perfil enruta; si no,
    // cambiar AI_GATEWAY_MODEL_ID a un modelo actual falla con AccessDeniedException y
    // obliga a tocar la infraestructura, que es justo lo que el CA1 no permite.
    const { partition, region, account } = Stack.of(this)
    const regionesPerfilInferencia = regionesDelPerfilDeInferencia(region)
    const invocarModeloIa = new iam.PolicyStatement({
      actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
      resources: [
        ...regionesPerfilInferencia.map(
          (destino) => `arn:${partition}:bedrock:${destino}::foundation-model/*`,
        ),
        `arn:${partition}:bedrock:${region}:${account}:inference-profile/*`,
      ],
    })
    apiTask.taskRole.addToPrincipalPolicy(invocarModeloIa)

    const apiService = new ecs.FargateService(this, 'ApiService', {
      cluster,
      taskDefinition: apiTask,
      desiredCount: 1,
      assignPublicIp: false,
      securityGroups: [props.network.apiSecurityGroup],
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      circuitBreaker: { rollback: true },
    })

    const workerTask = new ecs.FargateTaskDefinition(this, 'WorkerTask', {
      cpu: 512,
      memoryLimitMiB: 1024,
    })
    const workerMigrationContainer = workerTask.addContainer('MigrationContainer', {
      image: ecs.ContainerImage.fromDockerImageAsset(migrationImage),
      workingDirectory: '/repo/apps/api',
      environment: baseEnvironment,
      essential: false,
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'apollo-worker-migrations',
        logRetention: logs.RetentionDays.ONE_MONTH,
      }),
    })
    workerMigrationContainer.addSecret(
      'DB_USER',
      ecs.Secret.fromSecretsManager(databaseSecret, 'username'),
    )
    workerMigrationContainer.addSecret(
      'DB_PASSWORD',
      ecs.Secret.fromSecretsManager(databaseSecret, 'password'),
    )
    workerMigrationContainer.addSecret(
      'APP_DB_USER',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'username'),
    )
    workerMigrationContainer.addSecret(
      'APP_DB_PASSWORD',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'password'),
    )
    const workerLogDriver = new ecs.AwsLogDriver({
      streamPrefix: 'apollo-worker',
      logRetention: logs.RetentionDays.ONE_MONTH,
    })
    const workerContainer = workerTask.addContainer('WorkerContainer', {
      image: ecs.ContainerImage.fromDockerImageAsset(image),
      workingDirectory: '/repo/apps/api',
      command: ['node', 'dist/worker.js'],
      environment: {
        ...baseEnvironment,
        ...entornoGateway,
        ...entornoIa,
        SQS_WORKER_ENABLED: 'true',
        MATERIALES_WORKER: 'true',
        RENDER_WORKER: 'true',
        VIDEO_HLS_WORKER: mediaKeyGroup ? 'true' : 'false',
      },
      logging: workerLogDriver,
    })
    workerContainer.addContainerDependencies({
      container: workerMigrationContainer,
      condition: ecs.ContainerDependencyCondition.SUCCESS,
    })
    workerContainer.addSecret(
      'DB_USER',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'username'),
    )
    workerContainer.addSecret(
      'DB_PASSWORD',
      ecs.Secret.fromSecretsManager(runtimeDatabaseSecret, 'password'),
    )
    workerContainer.addSecret('JWT_ACCESS_SECRET', ecs.Secret.fromSecretsManager(jwtSecret))
    if (apiKeyIa)
      workerContainer.addSecret('CAPACITACION_IA_API_KEY', ecs.Secret.fromSecretsManager(apiKeyIa))
    props.data.uploadsBucket.grantReadWrite(workerTask.taskRole)
    props.data.materialsBucket.grantReadWrite(workerTask.taskRole)
    videoOutputsBucket.grantRead(workerTask.taskRole)
    props.data.jobsQueue.grantConsumeMessages(workerTask.taskRole)
    workerTask.taskRole.addToPrincipalPolicy(invocarModeloIa)
    // DEF-57: lee la DLQ para registrar cada fallo en trabajos_async. Los mensajes de
    // trabajos fallidos quedan para soporte (lectura y redrive) durante 14 días; solo
    // borra los de trabajos que sí terminaron (entregas duplicadas).
    workerTask.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'sqs:ReceiveMessage',
          'sqs:ChangeMessageVisibility',
          'sqs:GetQueueAttributes',
          'sqs:DeleteMessage',
        ],
        resources: [props.data.deadLetterQueue.queueArn],
      }),
    )
    workerTask.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'mediaconvert:CreateJob',
          'mediaconvert:DescribeEndpoints',
          'mediaconvert:GetJob',
        ],
        resources: ['*'],
      }),
    )
    workerTask.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [mediaConvertRole.roleArn],
      }),
    )
    workerTask.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['transcribe:StartTranscriptionJob', 'transcribe:GetTranscriptionJob'],
        resources: [
          `arn:${Stack.of(this).partition}:transcribe:${Stack.of(this).region}:${Stack.of(this).account}:transcription-job/*`,
        ],
      }),
    )
    workerContainer.addEnvironment('TRANSCRIBE_WORKER', mediaKeyGroup ? 'true' : 'false')

    new ecs.FargateService(this, 'WorkerService', {
      cluster,
      taskDefinition: workerTask,
      desiredCount: 1,
      assignPublicIp: false,
      securityGroups: [props.network.workerSecurityGroup],
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS },
      circuitBreaker: { rollback: true },
    })

    const loadBalancer = new elbv2.ApplicationLoadBalancer(this, 'ApiLoadBalancer', {
      vpc: props.network.vpc,
      internetFacing: true,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroup: props.network.loadBalancerSecurityGroup,
    })
    const listener = loadBalancer.addListener('HttpListener', {
      port: 80,
      open: false,
    })
    listener.addTargets('ApiTargets', {
      port: 3000,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targets: [apiService],
      healthCheck: {
        path: '/api',
        healthyHttpCodes: '200-399',
        interval: Duration.seconds(30),
      },
    })

    this.addAlarms(props, loadBalancer, workerLogDriver)

    const spaFallback = new cloudfront.Function(this, 'SpaFallback', {
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  if (request.method !== 'GET' && request.method !== 'HEAD') return request;
  var lastSegment = request.uri.substring(request.uri.lastIndexOf('/') + 1);
  if (lastSegment === '' || lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
      `),
    })
    const apiOrigin = new origins.LoadBalancerV2Origin(loadBalancer, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
    })
    const apiBehavior: cloudfront.BehaviorOptions = {
      origin: apiOrigin,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
      cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
      originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      compress: true,
    }
    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(clientBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [
          {
            function: spaFallback,
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
          },
        ],
        compress: true,
      },
      additionalBehaviors: {
        api: apiBehavior,
        'api/*': apiBehavior,
        ...(mediaKeyGroup
          ? {
              'media/*': {
                origin: origins.S3BucketOrigin.withOriginAccessControl(videoOutputsBucket),
                viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
                allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
                cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD,
                cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
                trustedKeyGroups: [mediaKeyGroup],
              } satisfies cloudfront.BehaviorOptions,
            }
          : {}),
      },
    })

    apiContainer.addEnvironment('PUBLIC_APP_URL', `https://${distribution.distributionDomainName}`)

    if (mediaKeyGroup && mediaKeyPairId && mediaPrivateKeySecret) {
      apiContainer.addEnvironment('CLOUDFRONT_DOMAIN', distribution.distributionDomainName)
      apiContainer.addEnvironment('CLOUDFRONT_MEDIA_KEY_PAIR_ID', mediaKeyPairId)
      apiContainer.addSecret(
        'CLOUDFRONT_MEDIA_PRIVATE_KEY',
        ecs.Secret.fromSecretsManager(mediaPrivateKeySecret),
      )
      mediaPrivateKeySecret.grantRead(apiTask.taskRole)
    }

    new s3deploy.BucketDeployment(this, 'DeployClientAssets', {
      sources: [s3deploy.Source.asset(props.clientAssetsPath)],
      destinationBucket: clientBucket,
      distribution,
      distributionPaths: ['/*'],
      prune: true,
    })

    new CfnOutput(this, 'CloudFrontUrl', {
      value: `https://${distribution.distributionDomainName}`,
    })
    new CfnOutput(this, 'ApiLoadBalancerDnsName', {
      value: loadBalancer.loadBalancerDnsName,
    })
    new CfnOutput(this, 'ClientAssetsBucketName', {
      value: clientBucket.bucketName,
    })
    new CfnOutput(this, 'VideoOutputsBucketName', { value: videoOutputsBucket.bucketName })
  }

  /** HT-25 (APO-435): alarmas de CloudWatch que avisan al equipo por SNS. */
  private addAlarms(
    props: ComputeStackProps,
    loadBalancer: elbv2.ApplicationLoadBalancer,
    workerLogDriver: ecs.AwsLogDriver,
  ) {
    const alertsTopic = new sns.Topic(this, 'AlertsTopic', {
      topicName: `apollo-${props.stage}-alertas`,
      displayName: `Apollo ${props.stage} - alertas`,
    })
    for (const email of props.observability?.alertEmails ?? []) {
      alertsTopic.addSubscription(new snsSubscriptions.EmailSubscription(email))
    }
    const notify = new cloudwatchActions.SnsAction(alertsTopic)

    // Criterio 1: más del 2 % de errores de la API en 5 minutos. Cuenta los 5xx de la
    // API y los que genera el propio balanceador cuando no hay tareas sanas (502/503).
    const apiErrorRate = new cloudwatch.MathExpression({
      label: 'Porcentaje de respuestas 5xx de la API',
      expression: 'IF(requests > 0, 100 * (FILL(target5xx, 0) + FILL(elb5xx, 0)) / requests, 0)',
      usingMetrics: {
        requests: loadBalancer.metrics.requestCount({ period: ALARM_PERIOD, statistic: 'Sum' }),
        target5xx: loadBalancer.metrics.httpCodeTarget(elbv2.HttpCodeTarget.TARGET_5XX_COUNT, {
          period: ALARM_PERIOD,
          statistic: 'Sum',
        }),
        elb5xx: loadBalancer.metrics.httpCodeElb(elbv2.HttpCodeElb.ELB_5XX_COUNT, {
          period: ALARM_PERIOD,
          statistic: 'Sum',
        }),
      },
      period: ALARM_PERIOD,
    })
    const apiErrorRateAlarm = apiErrorRate.createAlarm(this, 'ApiErrorRateAlarm', {
      alarmName: `apollo-${props.stage}-api-errores-5xx`,
      alarmDescription: `Más del ${API_ERROR_RATE_THRESHOLD_PERCENT} % de las respuestas de la API de Apollo (${props.stage}) fueron errores 5xx en 5 minutos. Revisa Sentry y los logs de CloudWatch (filtra por level = "error").`,
      threshold: API_ERROR_RATE_THRESHOLD_PERCENT,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    })

    // El worker no responde HTTP: sus fallos se detectan contando los logs con level "error".
    const workerLogGroup = workerLogDriver.logGroup
    if (!workerLogGroup) throw new Error('The worker log driver must create its log group.')
    const workerErrors = new logs.MetricFilter(this, 'WorkerErrorLogsMetricFilter', {
      logGroup: workerLogGroup,
      filterPattern: logs.FilterPattern.stringValue('$.level', '=', 'error'),
      metricNamespace: `Apollo/${props.stage}`,
      metricName: 'WorkerErrorLogs',
      metricValue: '1',
      defaultValue: 0,
    }).metric({ period: ALARM_PERIOD, statistic: 'Sum' })
    const workerErrorsAlarm = workerErrors.createAlarm(this, 'WorkerErrorLogsAlarm', {
      alarmName: `apollo-${props.stage}-worker-errores`,
      alarmDescription: `El worker de Apollo (${props.stage}) registró ${WORKER_ERROR_LOGS_THRESHOLD} o más errores en 5 minutos (cola SQS, materiales o diapositivas). Revisa Sentry y los logs del worker.`,
      threshold: WORKER_ERROR_LOGS_THRESHOLD,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    })

    // DEF-56 (HT-10): un trabajo agotó sus reintentos y llegó a la cola de errores.
    const deadLetterAlarm = props.data.deadLetterQueue
      .metricApproximateNumberOfMessagesVisible({ period: ALARM_PERIOD, statistic: 'Maximum' })
      .createAlarm(this, 'JobsDeadLetterAlarm', {
        alarmName: `apollo-${props.stage}-cola-errores`,
        alarmDescription: `Hay trabajos de Apollo (${props.stage}) en la cola de errores tras 3 reintentos. Revisa GET /api/trabajos/errores o la DLQ en la consola de SQS (grupo IAM apollo-${props.stage}-soporte).`,
        threshold: 0,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
        evaluationPeriods: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      })

    for (const alarm of [apiErrorRateAlarm, workerErrorsAlarm, deadLetterAlarm]) {
      alarm.addAlarmAction(notify)
      // También avisa cuando se recupera, para saber que el incidente terminó.
      alarm.addOkAction(notify)
    }

    new CfnOutput(this, 'AlertsTopicArn', { value: alertsTopic.topicArn })
  }
}
