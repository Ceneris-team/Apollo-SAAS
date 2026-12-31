import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { generateKeyPairSync } from 'node:crypto'
import * as cdk from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import * as path from 'node:path'
import {
  API_ERROR_RATE_THRESHOLD_PERCENT,
  ComputeStack,
  DataStack,
  NetworkStack,
  type DeploymentStage,
  type ComputeStackProps,
  type MediaHlsSigningProps,
  type ObservabilityProps,
} from '../src/stacks.js'

const env = { account: '111111111111', region: 'us-east-1' }

function createStacks(
  stage: DeploymentStage = 'dev',
  app = new cdk.App(),
  observability?: ObservabilityProps,
  mediaHls?: MediaHlsSigningProps,
  contenidoIa?: ComputeStackProps['contenidoIa'],
  correoSes?: ComputeStackProps['correoSes'],
) {
  const prefix = `Test${stage}`
  const network = new NetworkStack(app, `${prefix}Network`, { env, stage })
  const data = new DataStack(app, `${prefix}Data`, { env, stage, network })
  const repoRoot = path.resolve(import.meta.dirname, '../../../..')
  const compute = new ComputeStack(app, `${prefix}Compute`, {
    env,
    stage,
    network,
    data,
    repoRoot,
    clientAssetsPath: path.resolve(import.meta.dirname, '../../test/fixtures/web'),
    observability,
    mediaHls,
    contenidoIa,
    correoSes,
  })

  return { network, data, compute }
}

test('OBS-193: configura el remitente y limita el envío SES al rol de la tarea API', () => {
  const remitente = 'notificaciones@example.com'
  const { compute } = createStacks('qa', new cdk.App(), undefined, undefined, undefined, {
    remitente,
    region: 'us-west-2',
    identidad: 'example.com',
  })
  const template = Template.fromStack(compute)
  const tareas = Object.values(template.findResources('AWS::ECS::TaskDefinition'))
  const esApi = ({ Name }: { Name: string }) => Name === 'ApiContainer'
  const tareaApi = tareas.find(({ Properties }) => Properties.ContainerDefinitions.some(esApi))
  assert.ok(tareaApi)
  const variables = tareas.flatMap(({ Properties }) =>
    Properties.ContainerDefinitions.flatMap(
      ({ Name, Environment }: { Name: string; Environment?: { Name: string; Value: string }[] }) =>
        (Environment ?? [])
          .filter((variable) => variable.Name.startsWith('SES_'))
          .map((variable) => ({
            contenedor: Name,
            ...variable,
          })),
    ),
  )
  assert.deepEqual(variables, [
    { contenedor: 'ApiContainer', Name: 'SES_FROM_EMAIL', Value: remitente },
    { contenedor: 'ApiContainer', Name: 'SES_REGION', Value: 'us-west-2' },
  ])
  const rolApi = tareaApi.Properties.TaskRoleArn['Fn::GetAtt'][0]
  const politicasSes = Object.values(template.findResources('AWS::IAM::Policy')).flatMap(
    ({ Properties }) =>
      Properties.PolicyDocument.Statement.filter(({ Action }: { Action: string | string[] }) =>
        [Action].flat().includes('ses:SendEmail'),
      ).map((instruccion: unknown) => ({ roles: Properties.Roles, instruccion })),
  )
  assert.deepEqual(politicasSes, [
    {
      roles: [{ Ref: rolApi }],
      instruccion: {
        Action: 'ses:SendEmail',
        Condition: { StringEquals: { 'ses:FromAddress': remitente } },
        Effect: 'Allow',
        Resource: {
          'Fn::Join': [
            '',
            ['arn:', { Ref: 'AWS::Partition' }, ':ses:us-west-2:111111111111:identity/example.com'],
          ],
        },
      },
    },
  ])
})

test('OBS-193: un entorno sin remitente no recibe variables ni permisos de SES', () => {
  const { compute } = createStacks()
  const plantilla = JSON.stringify(Template.fromStack(compute).toJSON())
  assert.doesNotMatch(plantilla, /SES_FROM_EMAIL|SES_REGION|ses:SendEmail/)
})

test('OBS-193: usa la región de la pila y la identidad del remitente por defecto', () => {
  const remitente = 'notificaciones@example.com'
  const { compute } = createStacks('qa', new cdk.App(), undefined, undefined, undefined, {
    remitente,
  })
  const template = Template.fromStack(compute)
  template.hasResourceProperties('AWS::IAM::Policy', {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Action: 'ses:SendEmail',
          Resource: {
            'Fn::Join': [
              '',
              [
                'arn:',
                { Ref: 'AWS::Partition' },
                `:ses:us-east-1:111111111111:identity/${remitente}`,
              ],
            ],
          },
        }),
      ]),
    },
  })
})

test('OBS-193: rechaza una identidad SES con comodines', () => {
  assert.throws(
    () =>
      createStacks('qa', new cdk.App(), undefined, undefined, undefined, {
        remitente: 'notificaciones@example.com',
        identidad: '*.example.com',
      }),
    /identidad de SES/,
  )
})

test('configura el proveedor de IA y su secreto en la API y en el worker', () => {
  const proveedor = {
    url: 'https://ia.example/v1/chat/completions',
    modelo: 'modelo-qa',
    apiKeySecretArn: 'arn:aws:secretsmanager:us-east-1:111111111111:secret:apollo-ia-Abc123',
  }
  const { compute } = createStacks('dev', new cdk.App(), undefined, undefined, proveedor)
  const tareas = Object.values(
    Template.fromStack(compute).findResources('AWS::ECS::TaskDefinition'),
  )
  const configurados = tareas.flatMap((tarea) =>
    tarea.Properties.ContainerDefinitions.filter((contenedor: { Name: string }) =>
      ['ApiContainer', 'WorkerContainer'].includes(contenedor.Name),
    ),
  )
  assert.equal(configurados.length, 2)
  for (const contenedor of configurados) {
    assert.ok(
      contenedor.Environment.some(
        ({ Name, Value }: { Name: string; Value: string }) =>
          Name === 'CAPACITACION_IA_URL' && Value === proveedor.url,
      ),
    )
    assert.ok(
      contenedor.Environment.some(
        ({ Name, Value }: { Name: string; Value: string }) =>
          Name === 'CAPACITACION_IA_MODELO' && Value === proveedor.modelo,
      ),
    )
    assert.ok(
      contenedor.Environment.some(({ Name }: { Name: string }) => Name === 'AI_GATEWAY_MODEL_ID'),
    )
    assert.ok(
      contenedor.Environment.some(
        ({ Name }: { Name: string }) => Name === 'AI_GATEWAY_SCENARIO_MODEL_ID',
      ),
    )
    assert.ok(
      contenedor.Environment.some(
        ({ Name }: { Name: string }) => Name === 'AI_GATEWAY_SCENARIO_INPUT_USD_PER_MILLION',
      ),
    )
    assert.ok(
      contenedor.Secrets.some(({ Name }: { Name: string }) => Name === 'CAPACITACION_IA_API_KEY'),
    )
  }
})

test('creates public, private application, and isolated database subnet tiers', () => {
  const { network } = createStacks()
  const template = Template.fromStack(network)

  template.resourceCountIs('AWS::EC2::Subnet', 6)
  template.hasResourceProperties('AWS::EC2::Subnet', { MapPublicIpOnLaunch: true })
  template.hasResourceProperties('AWS::EC2::Subnet', { MapPublicIpOnLaunch: false })
  template.hasResourceProperties('AWS::EC2::NatGateway', {})
})

test('keeps RDS private and configures S3 and the SQS dead-letter policy', () => {
  const { data } = createStacks()
  const template = Template.fromStack(data)

  template.hasResourceProperties('AWS::RDS::DBInstance', {
    PubliclyAccessible: false,
    StorageEncrypted: true,
  })
  template.resourceCountIs('AWS::S3::Bucket', 3)
  const databaseSubnetGroups = template.findResources('AWS::RDS::DBSubnetGroup')
  assert.ok(
    Object.values(databaseSubnetGroups).some(
      (subnetGroup) => subnetGroup.Properties.SubnetIds.length > 0,
    ),
  )
  template.hasResourceProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    },
  })
  template.resourceCountIs('AWS::SQS::Queue', 2)
  template.hasResourceProperties('AWS::SQS::Queue', {
    RedrivePolicy: {
      deadLetterTargetArn: Match.anyValue(),
      maxReceiveCount: 4,
    },
  })
})

test('HT-24 provisions a private encrypted identity bucket with HTTPS and scoped API access', () => {
  const { data, compute } = createStacks()
  const dataTemplate = Template.fromStack(data)
  const bucketId = data.getLogicalId(
    data.identityDocumentsBucket.node.defaultChild as cdk.CfnResource,
  )
  const bucketRef = { Ref: bucketId }
  const bucket = dataTemplate.findResources('AWS::S3::Bucket')[bucketId]
  assert.equal(bucket.DeletionPolicy, 'Retain')
  assert.equal(bucket.UpdateReplacePolicy, 'Retain')
  assert.deepEqual(bucket.Properties.BucketEncryption, {
    ServerSideEncryptionConfiguration: [
      { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
    ],
  })
  assert.deepEqual(bucket.Properties.OwnershipControls, {
    Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }],
  })
  assert.deepEqual(bucket.Properties.PublicAccessBlockConfiguration, {
    BlockPublicAcls: true,
    BlockPublicPolicy: true,
    IgnorePublicAcls: true,
    RestrictPublicBuckets: true,
  })
  assert.equal(bucket.Properties.CorsConfiguration, undefined)
  assert.equal(bucket.Properties.WebsiteConfiguration, undefined)
  dataTemplate.hasResourceProperties('AWS::S3::BucketPolicy', {
    Bucket: bucketRef,
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Effect: 'Deny',
          Principal: { AWS: '*' },
          Action: 's3:*',
          Condition: { Bool: { 'aws:SecureTransport': 'false' } },
        }),
      ]),
    },
  })

  const computeTemplate = Template.fromStack(compute)
  const tasks = Object.values(computeTemplate.findResources('AWS::ECS::TaskDefinition'))
  const apiTask = tasks.find((task) =>
    task.Properties.ContainerDefinitions.some(
      ({ Name }: { Name: string }) => Name === 'ApiContainer',
    ),
  )
  assert.ok(apiTask)
  for (const task of tasks) {
    for (const container of task.Properties.ContainerDefinitions) {
      const config = container.Environment.find(
        ({ Name }: { Name: string }) => Name === 'S3_IDENTIDAD_BUCKET',
      )
      if (container.Name === 'ApiContainer') {
        assert.ok(config)
        assert.match(JSON.stringify(config.Value), new RegExp(bucketId))
      } else {
        assert.equal(config, undefined)
      }
    }
  }
  const grants = Object.values(computeTemplate.findResources('AWS::IAM::Policy')).flatMap(
    ({ Properties }) =>
      Properties.PolicyDocument.Statement.filter((statement: { Resource: unknown }) =>
        JSON.stringify(statement.Resource).includes(bucketId),
      ).map((statement: { Action: string[]; Resource: unknown; Effect: string }) => ({
        statement,
        roles: Properties.Roles,
      })),
  )
  assert.equal(grants.length, 1)
  assert.deepEqual(grants[0].roles, [{ Ref: apiTask.Properties.TaskRoleArn['Fn::GetAtt'][0] }])
  assert.equal(grants[0].statement.Effect, 'Allow')
  assert.deepEqual(grants[0].statement.Action, ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'])
  assert.match(JSON.stringify(grants[0].statement.Resource), /\/empresas\/\*\/identidad\/\*/)
})

test('runs API and worker tasks privately behind CloudFront and a public load balancer', () => {
  const { compute } = createStacks()
  const template = Template.fromStack(compute)
  const services = template.findResources('AWS::ECS::Service')
  const taskDefinitions = Object.values(template.findResources('AWS::ECS::TaskDefinition'))

  assert.equal(Object.keys(services).length, 2)
  for (const service of Object.values(services)) {
    assert.equal(
      service.Properties.NetworkConfiguration.AwsvpcConfiguration.AssignPublicIp,
      'DISABLED',
    )
    assert.ok(service.Properties.NetworkConfiguration.AwsvpcConfiguration.Subnets.length > 0)
  }

  template.resourceCountIs('AWS::CloudFront::Distribution', 1)
  template.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: Match.objectLike({
      DefaultRootObject: 'index.html',
      Enabled: true,
    }),
  })
  template.hasResourceProperties('AWS::ElasticLoadBalancingV2::LoadBalancer', {
    Scheme: 'internet-facing',
  })
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'ApiContainer',
        Environment: Match.arrayWith([
          { Name: 'S3_MATERIALES_BUCKET', Value: Match.anyValue() },
          { Name: 'MATERIALES_WORKER', Value: 'false' },
          { Name: 'RENDER_WORKER', Value: 'false' },
          { Name: 'VIDEO_HLS_WORKER', Value: 'false' },
          { Name: 'TRANSCRIBE_WORKER', Value: 'false' },
          { Name: 'PUBLIC_APP_URL', Value: Match.anyValue() },
        ]),
      }),
    ]),
  })
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'WorkerContainer',
        Command: ['node', 'dist/worker.js'],
        Environment: Match.arrayWith([
          { Name: 'S3_MATERIALES_BUCKET', Value: Match.anyValue() },
          { Name: 'MATERIALES_WORKER', Value: 'true' },
          { Name: 'RENDER_WORKER', Value: 'true' },
          { Name: 'VIDEO_HLS_WORKER', Value: 'false' },
          { Name: 'TRANSCRIBE_WORKER', Value: 'false' },
        ]),
      }),
    ]),
  })

  for (const containerName of ['ApiContainer', 'WorkerContainer']) {
    const task = taskDefinitions.find((definition) =>
      definition.Properties.ContainerDefinitions.some(
        (container: { Name: string }) => container.Name === containerName,
      ),
    )
    assert.ok(task)
    const container = task.Properties.ContainerDefinitions.find(
      (definition: { Name: string }) => definition.Name === containerName,
    )
    const uploadsBucket = container.Environment.find(
      (variable: { Name: string }) => variable.Name === 'S3_BUCKET',
    )
    const materialsBucket = container.Environment.find(
      (variable: { Name: string }) => variable.Name === 'S3_MATERIALES_BUCKET',
    )
    assert.ok(uploadsBucket)
    assert.ok(materialsBucket)
    assert.notDeepEqual(uploadsBucket.Value, materialsBucket.Value)

    const taskRole = task.Properties.TaskRoleArn['Fn::GetAtt'][0]
    const rolePolicies = Object.values(template.findResources('AWS::IAM::Policy')).filter(
      (policy) => policy.Properties.Roles.some((role: { Ref: string }) => role.Ref === taskRole),
    )
    assert.ok(
      rolePolicies.some((policy) =>
        policy.Properties.PolicyDocument.Statement.some(
          (statement: { Action: string | string[]; Resource: unknown }) => {
            const actions = Array.isArray(statement.Action) ? statement.Action : [statement.Action]
            return (
              actions.includes('s3:PutObject') &&
              JSON.stringify(statement.Resource).includes('MaterialsBucket')
            )
          },
        ),
      ),
      `${containerName} task role must be able to write to its materials bucket`,
    )
    if (containerName === 'ApiContainer') {
      assert.ok(
        rolePolicies.some((policy) =>
          policy.Properties.PolicyDocument.Statement.some(
            (statement: { Action: string | string[]; Resource: unknown }) => {
              const actions = Array.isArray(statement.Action)
                ? statement.Action
                : [statement.Action]
              return (
                actions.includes('bedrock:InvokeModel') &&
                JSON.stringify(statement.Resource).includes('foundation-model')
              )
            },
          ),
        ),
        'API task role must be able to invoke configured Bedrock foundation models',
      )
      // HT-14 · CA1: cambiar AI_GATEWAY_MODEL_ID a un modelo actual (us.anthropic.*) no
      // debe exigir tocar la infraestructura. Esos modelos se invocan por perfil de
      // inferencia entre regiones, así que el permiso cubre el perfil y los modelos base
      // de las tres regiones del grupo `us`.
      const permisoBedrock = rolePolicies
        .flatMap((policy) => policy.Properties.PolicyDocument.Statement)
        .find((statement: { Action: string | string[] }) => {
          const actions = Array.isArray(statement.Action) ? statement.Action : [statement.Action]
          return actions.includes('bedrock:InvokeModel')
        })
      const recursosBedrock = JSON.stringify(permisoBedrock.Resource)
      for (const regionDestino of ['us-east-1', 'us-east-2', 'us-west-2']) {
        assert.ok(
          recursosBedrock.includes(`bedrock:${regionDestino}::foundation-model/*`),
          `API task role must allow Bedrock foundation models in ${regionDestino} for cross-region inference profiles`,
        )
      }
      assert.ok(
        recursosBedrock.includes('inference-profile/*'),
        'API task role must be able to invoke Bedrock cross-region inference profiles',
      )
    } else {
      assert.ok(
        rolePolicies.some((policy) =>
          policy.Properties.PolicyDocument.Statement.some(
            (statement: { Action: string | string[] }) => {
              const actions = Array.isArray(statement.Action)
                ? statement.Action
                : [statement.Action]
              return (
                actions.includes('transcribe:StartTranscriptionJob') &&
                actions.includes('transcribe:GetTranscriptionJob')
              )
            },
          ),
        ),
        'worker task role must be able to start and query Transcribe jobs',
      )
    }
  }

  template.hasResourceProperties('AWS::IAM::Role', {
    AssumeRolePolicyDocument: Match.objectLike({
      Statement: Match.arrayWith([
        Match.objectLike({
          Principal: Match.objectLike({ Service: 'transcribe.amazonaws.com' }),
        }),
      ]),
    }),
  })
})

test('rewrites SPA routes without changing API error responses', () => {
  const { compute } = createStacks()
  const template = Template.fromStack(compute)
  const distribution = Object.values(template.findResources('AWS::CloudFront::Distribution'))[0]
    .Properties.DistributionConfig
  const apiBehaviors = distribution.CacheBehaviors.filter(
    (behavior: { PathPattern: string }) =>
      behavior.PathPattern === 'api' || behavior.PathPattern === 'api/*',
  )

  assert.equal(distribution.CustomErrorResponses, undefined)
  assert.equal(
    distribution.DefaultCacheBehavior.FunctionAssociations[0].EventType,
    'viewer-request',
  )
  assert.deepEqual(
    apiBehaviors.map((behavior: { PathPattern: string }) => behavior.PathPattern).sort(),
    ['api', 'api/*'],
  )
  assert.ok(
    apiBehaviors.every(
      (behavior: { FunctionAssociations?: unknown }) => !behavior.FunctionAssociations,
    ),
  )

  const functions = Object.values(template.findResources('AWS::CloudFront::Function'))
  assert.equal(functions.length, 1)
  const functionCode = functions[0].Properties.FunctionCode
  assert.match(functionCode, /request\.uri = '\/index\.html'/)

  const pathAfterRewrite = (uri: string, method = 'GET') => {
    const event = { request: { uri, method } }
    runInNewContext(`${functionCode}\nhandler(event)`, { event })
    return event.request.uri
  }
  assert.equal(pathAfterRewrite('/admin/capacitaciones'), '/index.html')
  assert.equal(pathAfterRewrite('/assets/missing.js'), '/assets/missing.js')
  assert.equal(pathAfterRewrite('/form', 'POST'), '/form')
})

test('HT-12 protects the media origin with CloudFront signed cookies', () => {
  const { publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  })
  const mediaHls: MediaHlsSigningProps = {
    publicKey,
    privateKeySecretArn: 'arn:aws:secretsmanager:us-east-1:111111111111:secret:media-key-abcdef',
  }
  const { compute } = createStacks('qa', new cdk.App(), undefined, mediaHls)
  const template = Template.fromStack(compute)
  const distribution = Object.values(template.findResources('AWS::CloudFront::Distribution'))[0]
    .Properties.DistributionConfig
  const media = distribution.CacheBehaviors.find(
    (behavior: { PathPattern: string }) => behavior.PathPattern === 'media/*',
  )

  assert.ok(media, 'the media origin must be configured')
  assert.ok(Array.isArray(media.TrustedKeyGroups) && media.TrustedKeyGroups.length > 0)
  template.resourceCountIs('AWS::CloudFront::PublicKey', 1)
  template.resourceCountIs('AWS::CloudFront::KeyGroup', 1)
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'ApiContainer',
        Environment: Match.arrayWith([
          { Name: 'CLOUDFRONT_DOMAIN', Value: Match.anyValue() },
          { Name: 'CLOUDFRONT_MEDIA_KEY_PAIR_ID', Value: Match.anyValue() },
        ]),
        Secrets: Match.arrayWith([
          Match.objectLike({
            Name: 'CLOUDFRONT_MEDIA_PRIVATE_KEY',
            ValueFrom: Match.anyValue(),
          }),
        ]),
      }),
    ]),
  })
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'WorkerContainer',
        Environment: Match.arrayWith([{ Name: 'VIDEO_HLS_WORKER', Value: 'true' }]),
      }),
    ]),
  })
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'WorkerContainer',
        Environment: Match.arrayWith([
          { Name: 'TRANSCRIBE_DATA_ACCESS_ROLE_ARN', Value: Match.anyValue() },
          { Name: 'TRANSCRIBE_WORKER', Value: 'true' },
        ]),
      }),
    ]),
  })
})

test('isolates dev, qa, and prod resources and enables production backups', () => {
  const app = new cdk.App()
  const stages: DeploymentStage[] = ['dev', 'qa', 'prod']
  const environments = stages.map((stage) => createStacks(stage, app))

  assert.equal(
    new Set(
      environments.flatMap(({ network, data, compute }) => [
        network.stackName,
        data.stackName,
        compute.stackName,
      ]),
    ).size,
    9,
  )

  for (const [index, stage] of stages.entries()) {
    const { data, compute } = environments[index]
    const dataTemplate = Template.fromStack(data)
    const computeTemplate = Template.fromStack(compute)
    dataTemplate.resourceCountIs('AWS::RDS::DBInstance', 1)
    dataTemplate.resourceCountIs('AWS::S3::Bucket', 3)
    computeTemplate.resourceCountIs('AWS::S3::Bucket', 2)
    const database = Object.values(dataTemplate.findResources('AWS::RDS::DBInstance'))[0]
    const dataBuckets = Object.values(dataTemplate.findResources('AWS::S3::Bucket'))
    const clientBucket = Object.values(computeTemplate.findResources('AWS::S3::Bucket'))[0]

    dataTemplate.hasResourceProperties('AWS::SecretsManager::Secret', {
      Name: `apollo/${stage}/database`,
    })
    computeTemplate.hasResourceProperties('AWS::SecretsManager::Secret', {
      Name: `apollo/${stage}/jwt-access`,
    })
    assert.equal(database.Properties.BackupRetentionPeriod, stage === 'prod' ? 7 : 1)
    assert.equal(database.Properties.MultiAZ, stage === 'prod')
    assert.equal(database.Properties.DeletionProtection, stage === 'prod')
    assert.ok(
      dataBuckets.every((bucket) =>
        bucket.Properties.Tags.some(
          (tag: { Key: string; Value: string }) => tag.Key === 'Environment' && tag.Value === stage,
        ),
      ),
    )
    assert.ok(
      clientBucket.Properties.Tags.some(
        (tag: { Key: string; Value: string }) => tag.Key === 'Environment' && tag.Value === stage,
      ),
    )
  }
})

test('HT-25: alerts the team when more than 2% of API responses are 5xx in 5 minutes', () => {
  const { compute } = createStacks('qa', new cdk.App(), {
    alertEmails: ['equipo@example.com', 'guardia@example.com'],
  })
  const template = Template.fromStack(compute)

  template.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'apollo-qa-alertas' })
  template.resourceCountIs('AWS::SNS::Subscription', 2)
  template.hasResourceProperties('AWS::SNS::Subscription', {
    Protocol: 'email',
    Endpoint: 'equipo@example.com',
  })

  const alarms = template.findResources('AWS::CloudWatch::Alarm')
  const apiAlarm = Object.values(alarms).find(
    (alarm) => alarm.Properties.AlarmName === 'apollo-qa-api-errores-5xx',
  )
  assert.ok(apiAlarm, 'the API error-rate alarm must exist')
  const props = apiAlarm.Properties
  assert.equal(props.Threshold, API_ERROR_RATE_THRESHOLD_PERCENT)
  assert.equal(props.Threshold, 2)
  assert.equal(props.ComparisonOperator, 'GreaterThanThreshold')
  assert.equal(props.EvaluationPeriods, 1)
  assert.equal(props.TreatMissingData, 'notBreaching')
  assert.equal(props.AlarmActions.length, 1)
  assert.equal(props.OKActions.length, 1)

  const expression = props.Metrics.find((metric: { ReturnData?: boolean }) => metric.ReturnData)
  assert.match(
    expression.Expression,
    /100 \* \(FILL\(target5xx, 0\) \+ FILL\(elb5xx, 0\)\) \/ requests/,
  )
  const inputs = props.Metrics.filter((metric: { MetricStat?: unknown }) => metric.MetricStat)
  assert.deepEqual(
    inputs
      .map(
        (metric: { MetricStat: { Metric: { MetricName: string } } }) =>
          metric.MetricStat.Metric.MetricName,
      )
      .sort(),
    ['HTTPCode_ELB_5XX_Count', 'HTTPCode_Target_5XX_Count', 'RequestCount'],
  )
  for (const metric of inputs) {
    assert.equal(metric.MetricStat.Period, 300)
    assert.equal(metric.MetricStat.Stat, 'Sum')
  }
})

test('HT-25: counts structured worker error logs and alerts on repeated failures', () => {
  const { compute } = createStacks('prod')
  const template = Template.fromStack(compute)

  template.hasResourceProperties('AWS::Logs::MetricFilter', {
    FilterPattern: '{ $.level = "error" }',
    MetricTransformations: [
      Match.objectLike({
        MetricNamespace: 'Apollo/prod',
        MetricName: 'WorkerErrorLogs',
        MetricValue: '1',
      }),
    ],
  })
  template.hasResourceProperties('AWS::CloudWatch::Alarm', {
    AlarmName: 'apollo-prod-worker-errores',
    Namespace: 'Apollo/prod',
    MetricName: 'WorkerErrorLogs',
    Period: 300,
    Threshold: 5,
  })
  // Sin correos configurados el tema existe igual, listo para suscribirse después.
  template.resourceCountIs('AWS::SNS::Subscription', 0)
})

test('HT-25: passes the Sentry DSN and environment to the API and worker only when configured', () => {
  const dsn = 'https://clave@o0.ingest.us.sentry.io/1'
  const configured = Template.fromStack(
    createStacks('qa', new cdk.App(), { sentryDsn: dsn, sentryRelease: 'abc123' }).compute,
  )
  for (const name of ['ApiContainer', 'WorkerContainer']) {
    configured.hasResourceProperties('AWS::ECS::TaskDefinition', {
      ContainerDefinitions: Match.arrayWith([
        Match.objectLike({
          Name: name,
          Environment: Match.arrayWith([
            { Name: 'SENTRY_ENVIRONMENT', Value: 'qa' },
            { Name: 'SENTRY_DSN', Value: dsn },
            { Name: 'SENTRY_RELEASE', Value: 'abc123' },
          ]),
        }),
      ]),
    })
  }

  const unconfigured = Template.fromStack(createStacks('dev').compute)
  const environments = Object.values(unconfigured.findResources('AWS::ECS::TaskDefinition'))
    .flatMap((task) => task.Properties.ContainerDefinitions)
    .flatMap((container: { Environment?: { Name: string }[] }) => container.Environment ?? [])
  assert.ok(!environments.some((variable) => variable.Name === 'SENTRY_DSN'))
})

test('HT-10 (DEF-56): support can read and redrive the dead-letter queue', () => {
  const { data } = createStacks('qa')
  const template = Template.fromStack(data)

  template.hasResourceProperties('AWS::IAM::Group', {
    GroupName: 'apollo-qa-soporte',
    ManagedPolicyArns: Match.anyValue(),
  })
  const policies = Object.values(template.findResources('AWS::IAM::ManagedPolicy'))
  const policy = policies.find(
    (p) => p.Properties.ManagedPolicyName === 'apollo-qa-soporte-cola-errores',
  )
  assert.ok(policy, 'the support policy must exist')
  const actions = policy.Properties.PolicyDocument.Statement.flatMap(
    (s: { Action: string | string[] }) => (Array.isArray(s.Action) ? s.Action : [s.Action]),
  )
  for (const action of [
    'sqs:ReceiveMessage',
    'sqs:GetQueueAttributes',
    'sqs:StartMessageMoveTask',
  ]) {
    assert.ok(actions.includes(action), `support needs ${action}`)
  }
  assert.ok(!actions.includes('sqs:DeleteMessage'), 'support must not delete failed jobs')
})

test('HT-10 (DEF-56/57): alerts on the dead-letter queue and lets the worker reconcile it', () => {
  const { compute } = createStacks('prod')
  const template = Template.fromStack(compute)

  template.hasResourceProperties('AWS::CloudWatch::Alarm', {
    AlarmName: 'apollo-prod-cola-errores',
    MetricName: 'ApproximateNumberOfMessagesVisible',
    Namespace: 'AWS/SQS',
    Threshold: 0,
    ComparisonOperator: 'GreaterThanThreshold',
  })
  template.hasResourceProperties('AWS::ECS::TaskDefinition', {
    ContainerDefinitions: Match.arrayWith([
      Match.objectLike({
        Name: 'WorkerContainer',
        Environment: Match.arrayWith([Match.objectLike({ Name: 'SQS_DLQ_URL' })]),
      }),
    ]),
  })
})
