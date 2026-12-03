import { CfnOutput, Duration, RemovalPolicy, Stack, Tags, type StackProps } from 'aws-cdk-lib'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as ecs from 'aws-cdk-lib/aws-ecs'
import * as ecrAssets from 'aws-cdk-lib/aws-ecr-assets'
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2'
import * as logs from 'aws-cdk-lib/aws-logs'
import * as rds from 'aws-cdk-lib/aws-rds'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment'
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager'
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
  readonly jobsQueue: sqs.Queue
  readonly deadLetterQueue: sqs.Queue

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

    new CfnOutput(this, 'DatabaseEndpoint', {
      value: this.database.instanceEndpoint.hostname,
    })
    new CfnOutput(this, 'DatabaseSecretArn', {
      value: this.database.secret!.secretArn,
    })
    new CfnOutput(this, 'UploadsBucketName', { value: this.uploadsBucket.bucketName })
    new CfnOutput(this, 'MaterialsBucketName', { value: this.materialsBucket.bucketName })
    new CfnOutput(this, 'JobsQueueUrl', { value: this.jobsQueue.queueUrl })
    new CfnOutput(this, 'JobsDeadLetterQueueUrl', {
      value: this.deadLetterQueue.queueUrl,
    })
  }
}

export interface ComputeStackProps extends ApolloStackProps {
  network: NetworkStack
  data: DataStack
  repoRoot: string
  clientAssetsPath: string
}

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
      S3_REGION: Stack.of(this).region,
      SQS_QUEUE_URL: props.data.jobsQueue.queueUrl,
    }

    const apiTask = new ecs.FargateTaskDefinition(this, 'ApiTask', {
      cpu: 512,
      memoryLimitMiB: 1024,
    })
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
    const apiContainer = apiTask.addContainer('ApiContainer', {
      image: ecs.ContainerImage.fromDockerImageAsset(image),
      workingDirectory: '/repo/apps/api',
      environment: {
        ...baseEnvironment,
        PORT: '3000',
        SQS_WORKER_ENABLED: 'false',
        MATERIALES_WORKER: 'false',
        RENDER_WORKER: 'false',
      },
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'apollo-api',
        logRetention: logs.RetentionDays.ONE_MONTH,
      }),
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
    props.data.uploadsBucket.grantReadWrite(apiTask.taskRole)
    props.data.materialsBucket.grantReadWrite(apiTask.taskRole)
    props.data.jobsQueue.grantSendMessages(apiTask.taskRole)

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
    const workerContainer = workerTask.addContainer('WorkerContainer', {
      image: ecs.ContainerImage.fromDockerImageAsset(image),
      workingDirectory: '/repo/apps/api',
      command: ['node', 'dist/worker.js'],
      environment: {
        ...baseEnvironment,
        SQS_WORKER_ENABLED: 'true',
        MATERIALES_WORKER: 'true',
        RENDER_WORKER: 'true',
      },
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: 'apollo-worker',
        logRetention: logs.RetentionDays.ONE_MONTH,
      }),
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
    props.data.uploadsBucket.grantReadWrite(workerTask.taskRole)
    props.data.materialsBucket.grantReadWrite(workerTask.taskRole)
    props.data.jobsQueue.grantConsumeMessages(workerTask.taskRole)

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
      },
    })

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
  }
}
