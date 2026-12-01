import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as cdk from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import * as path from 'node:path'
import { ComputeStack, DataStack, NetworkStack, type DeploymentStage } from '../src/stacks.js'

const env = { account: '111111111111', region: 'us-east-1' }

function createStacks(stage: DeploymentStage = 'dev', app = new cdk.App()) {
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
  })

  return { network, data, compute }
}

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

test('runs API and worker tasks privately behind CloudFront and a public load balancer', () => {
  const { compute } = createStacks()
  const template = Template.fromStack(compute)
  const services = template.findResources('AWS::ECS::Service')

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
    dataTemplate.resourceCountIs('AWS::S3::Bucket', 1)
    computeTemplate.resourceCountIs('AWS::S3::Bucket', 1)
    const database = Object.values(dataTemplate.findResources('AWS::RDS::DBInstance'))[0]
    const uploadsBucket = Object.values(dataTemplate.findResources('AWS::S3::Bucket'))[0]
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
      uploadsBucket.Properties.Tags.some(
        (tag: { Key: string; Value: string }) => tag.Key === 'Environment' && tag.Value === stage,
      ),
    )
    assert.ok(
      clientBucket.Properties.Tags.some(
        (tag: { Key: string; Value: string }) => tag.Key === 'Environment' && tag.Value === stage,
      ),
    )
  }
})
