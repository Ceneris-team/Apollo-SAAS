// HT-02 (APO-323) · Verifica las plantillas sintetizadas por CDK (sin conectarse a AWS).
// Uso: node qa/apollo/scripts/verificar_ht02_cdk.mjs <cdk.out> <stage> [carpeta del asset Docker]
// Imprime una línea por comprobación: «OK|FALLA|RIESGO · CP-nnn · descripción · detalle». Exit 1 si hay FALLA.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const [out = 'infra/cdk/cdk.out', stage = 'dev', assetDir] = process.argv.slice(2)
const leer = (s) => JSON.parse(readFileSync(join(out, `Apollo-${stage}-${s}.template.json`), 'utf8')).Resources
const net = leer('Network')
const data = leer('Data')
const comp = leer('Compute')
const de = (res, tipo) => Object.entries(res).filter(([, r]) => r.Type === tipo)
const imp = (v) => JSON.stringify(v)
let fallas = 0
const r = (estado, cp, texto, detalle = '') => {
  if (estado === 'FALLA') fallas++
  console.log(`${estado.padEnd(6)} · ${cp} · ${texto}${detalle ? ` · ${detalle}` : ''}`)
}

// --- Red (APO-324) ---
const subredes = de(net, 'AWS::EC2::Subnet').map(([id, s]) => ({
  id,
  tipo: s.Properties.Tags.find((t) => t.Key === 'aws-cdk:subnet-type').Value,
  az: imp(s.Properties.AvailabilityZone),
  publica: s.Properties.MapPublicIpOnLaunch,
}))
const porTipo = (t) => subredes.filter((s) => s.tipo === t)
r(subredes.length === 6 ? 'OK' : 'FALLA', 'CP-193', 'VPC con 6 subredes', `${subredes.length} subredes`)
r(new Set(subredes.map((s) => s.az)).size === 2 ? 'OK' : 'FALLA', 'CP-193', 'Dos zonas de disponibilidad', `${new Set(subredes.map((s) => s.az)).size} AZ`)
r(['Public', 'Private', 'Isolated'].every((t) => porTipo(t).length === 2) ? 'OK' : 'FALLA', 'CP-193', '2 públicas, 2 privadas con salida, 2 aisladas', ['Public', 'Private', 'Isolated'].map((t) => `${t}=${porTipo(t).length}`).join(' '))
const rutas = de(net, 'AWS::EC2::Route').map(([id, x]) => ({ id, igw: !!x.Properties.GatewayId, nat: !!x.Properties.NatGatewayId }))
const rutasDe = (sub) => rutas.filter((x) => x.id.startsWith(sub.id.replace(/Subnet[0-9A-F]{8}$/, '')))
r(porTipo('Isolated').every((s) => rutasDe(s).length === 0) ? 'OK' : 'FALLA', 'CP-195', 'Subredes aisladas sin ruta por defecto (ni IGW ni NAT)', porTipo('Isolated').map((s) => `${s.id}: ${rutasDe(s).length} rutas`).join(', '))
r(porTipo('Private').every((s) => rutasDe(s).every((x) => x.nat && !x.igw) && rutasDe(s).length > 0) ? 'OK' : 'FALLA', 'CP-196', 'Subredes privadas salen solo por NAT', porTipo('Private').map((s) => `${s.id}: NAT`).join(', '))
r(de(net, 'AWS::EC2::NatGateway').length === 1 ? 'RIESGO' : 'OK', 'CP-193', 'NAT Gateway', `${de(net, 'AWS::EC2::NatGateway').length} NAT para 2 AZ (punto único de falla en la salida)`)

// --- Grupos de seguridad ---
const sgs = Object.fromEntries(de(net, 'AWS::EC2::SecurityGroup').map(([id, s]) => [id, s.Properties]))
const ingresos = de(net, 'AWS::EC2::SecurityGroupIngress').map(([, i]) => i.Properties)
const sgId = (pref) => Object.keys(sgs).find((k) => k.startsWith(pref))
const entradaDe = (pref) => [
  ...(sgs[sgId(pref)].SecurityGroupIngress ?? []),
  ...ingresos.filter((i) => imp(i.GroupId).includes(sgId(pref))),
]
const origen = (i) => i.CidrIp ?? i.CidrIpv6 ?? Object.values(i.SourceSecurityGroupId ?? {})[0]?.[0] ?? imp(i.SourceSecurityGroupId)
const db = entradaDe('DatabaseSecurityGroup')
r(db.length === 2 && db.every((i) => i.FromPort === 5432 && i.ToPort === 5432 && !i.CidrIp) && db.some((i) => origen(i).startsWith('ApiSecurityGroup')) && db.some((i) => origen(i).startsWith('WorkerSecurityGroup')) ? 'OK' : 'FALLA', 'CP-197', 'BD acepta solo 5432 desde API y worker', db.map((i) => `${origen(i)}:${i.FromPort}`).join(', '))
const wk = entradaDe('WorkerSecurityGroup')
r(wk.length === 0 ? 'OK' : 'FALLA', 'CP-197', 'Worker sin reglas de entrada', `${wk.length} reglas`)
const api = entradaDe('ApiSecurityGroup')
r(api.length === 1 && origen(api[0]).startsWith('LoadBalancerSecurityGroup') && api[0].FromPort === 3000 ? 'OK' : 'FALLA', 'CP-197', 'API acepta solo 3000 desde el ALB', api.map((i) => `${origen(i)}:${i.FromPort}`).join(', '))
const lb = entradaDe('LoadBalancerSecurityGroup')
r(lb.some((i) => i.CidrIp === '0.0.0.0/0') ? 'RIESGO' : 'OK', 'CP-197', 'ALB: origen de la entrada pública', lb.map((i) => `${origen(i)}:${i.FromPort}`).join(', ') + ' (no restringido a CloudFront)')

// --- Datos (APO-325) ---
const [[, rds]] = de(data, 'AWS::RDS::DBInstance')
const [[, grupoBd]] = de(data, 'AWS::RDS::DBSubnetGroup')
const subBd = grupoBd.Properties.SubnetIds.map(imp)
r(subBd.length === 2 && subBd.every((s) => /DatabaseSubnet/.test(s)) ? 'OK' : 'FALLA', 'CP-195', 'RDS en las subredes aisladas «Database»', subBd.map((s) => s.match(/Vpc(\w+?Subnet\d)/)?.[1]).join(', '))
r(rds.Properties.PubliclyAccessible === false && rds.Properties.StorageEncrypted === true ? 'OK' : 'FALLA', 'CP-198', 'RDS no público y cifrado', `PubliclyAccessible=${rds.Properties.PubliclyAccessible} StorageEncrypted=${rds.Properties.StorageEncrypted}`)
r(rds.Properties.Engine === 'postgres' ? 'OK' : 'FALLA', 'CP-193', 'Motor PostgreSQL', `${rds.Properties.Engine} ${rds.Properties.EngineVersion}`)
const colas = de(data, 'AWS::SQS::Queue').map(([, q]) => q.Properties)
const principal = colas.find((q) => q.RedrivePolicy)
r(colas.length === 2 && principal?.RedrivePolicy.maxReceiveCount === 4 && colas.every((q) => q.SqsManagedSseEnabled) ? 'OK' : 'FALLA', 'CP-193', 'SQS cifrada con DLQ (maxReceiveCount 4)', `${colas.length} colas, maxReceiveCount=${principal?.RedrivePolicy.maxReceiveCount}`)

// --- S3 (datos y cómputo) ---
const buckets = [...de(data, 'AWS::S3::Bucket'), ...de(comp, 'AWS::S3::Bucket')]
const bloqueado = (b) => Object.values(b.Properties.PublicAccessBlockConfiguration ?? {}).every(Boolean)
r(buckets.every(([, b]) => bloqueado(b) && b.Properties.BucketEncryption) ? 'OK' : 'FALLA', 'CP-198', 'Buckets privados y cifrados', buckets.map(([id]) => id).join(', '))
const politicas = [...de(data, 'AWS::S3::BucketPolicy'), ...de(comp, 'AWS::S3::BucketPolicy')]
r(politicas.length === buckets.length && politicas.every(([, p]) => imp(p.Properties.PolicyDocument).includes('aws:SecureTransport')) ? 'OK' : 'FALLA', 'CP-198', 'SSL forzado en los buckets', `${politicas.length}/${buckets.length} políticas con aws:SecureTransport`)
const cors = buckets.flatMap(([id, b]) => (b.Properties.CorsConfiguration?.CorsRules ?? []).map((c) => [id, c]))
r(cors.some(([, c]) => c.AllowedOrigins.includes('*') && c.AllowedMethods.includes('PUT')) ? 'RIESGO' : 'OK', 'CP-198', 'CORS del bucket de subidas', cors.map(([id, c]) => `${id}: origins=${c.AllowedOrigins} methods=${c.AllowedMethods}`).join(', '))

// --- Cómputo (APO-326) ---
const servicios = de(comp, 'AWS::ECS::Service')
r(servicios.length === 2 && servicios.every(([, s]) => s.Properties.LaunchType === 'FARGATE' && s.Properties.NetworkConfiguration.AwsvpcConfiguration.AssignPublicIp === 'DISABLED') ? 'OK' : 'FALLA', 'CP-196', 'ECS Fargate API y worker sin IP pública', servicios.map(([id, s]) => `${id}:${s.Properties.LaunchType}/${s.Properties.NetworkConfiguration.AwsvpcConfiguration.AssignPublicIp}`).join(', '))
r(servicios.every(([, s]) => s.Properties.NetworkConfiguration.AwsvpcConfiguration.Subnets.map(imp).every((x) => /ApplicationSubnet/.test(x))) ? 'OK' : 'FALLA', 'CP-196', 'Tareas ECS en subredes privadas «Application»', servicios.map(([id, s]) => `${id}: ${s.Properties.NetworkConfiguration.AwsvpcConfiguration.Subnets.map((x) => imp(x).match(/Vpc(\w+?Subnet\d)/)?.[1]).join('+')}`).join(', '))
const tareas = de(comp, 'AWS::ECS::TaskDefinition')
const contenedor = (pref) => tareas.find(([id]) => id.startsWith(pref))[1].Properties.ContainerDefinitions[0]
const secretosWorker = (contenedor('WorkerTask').Secrets ?? []).map((s) => s.Name)
r(secretosWorker.includes('JWT_ACCESS_SECRET') ? 'RIESGO' : 'OK', 'CP-197', 'Secretos del worker (mínimo privilegio)', secretosWorker.join(', '))
const [[, alb]] = de(comp, 'AWS::ElasticLoadBalancingV2::LoadBalancer')
const [[, listener]] = de(comp, 'AWS::ElasticLoadBalancingV2::Listener')
r(alb.Properties.Scheme === 'internet-facing' && listener.Properties.Protocol === 'HTTP' ? 'RIESGO' : 'OK', 'CP-194', 'ALB público con listener', `${alb.Properties.Scheme} · ${listener.Properties.Protocol}:${listener.Properties.Port}`)
const [[, dist]] = de(comp, 'AWS::CloudFront::Distribution')
const dc = dist.Properties.DistributionConfig
const apiBeh = dc.CacheBehaviors.find((b) => b.PathPattern === 'api/*')
const origenApi = dc.Origins.find((o) => o.Id === apiBeh?.TargetOriginId)
r(apiBeh && imp(origenApi.DomainName).includes('ApiLoadBalancer') ? 'OK' : 'FALLA', 'CP-194', 'CloudFront enruta api/* al ALB y el resto a S3', `api/* → ${imp(origenApi?.DomainName).match(/ApiLoadBalancer\w*/)?.[0]}; default → S3 con OAC`)
r(origenApi?.CustomOriginConfig.OriginProtocolPolicy === 'http-only' ? 'RIESGO' : 'OK', 'CP-194', 'Protocolo CloudFront → ALB', origenApi?.CustomOriginConfig.OriginProtocolPolicy)
const errores = dc.CustomErrorResponses ?? []
const reescritos = errores.filter((e) => [403, 404].includes(e.ErrorCode) && e.ResponseCode === 200)
r(reescritos.length ? 'FALLA' : 'OK', 'CP-199', 'Errores 403/404 del API llegan con su código', reescritos.length ? `CustomErrorResponses de toda la distribución (incluye api/*): ${reescritos.map((e) => `${e.ErrorCode}→${e.ResponseCode} ${e.ResponsePagePath}`).join(', ')}` : 'sin reescritura')

// --- Contexto del asset Docker (lo que se copia a la imagen con COPY . .) ---
if (assetDir && existsSync(assetDir)) {
  const buscar = (dir, rel = '') =>
    readdirSync(dir).flatMap((n) => {
      if (n === 'node_modules' || n === '.git') return []
      const p = join(dir, n)
      const r2 = rel ? `${rel}/${n}` : n
      return statSync(p).isDirectory() ? buscar(p, r2) : /^\.env(\.|$)/.test(n) && !/\.example$/.test(n) ? [r2] : []
    })
  const envs = buscar(assetDir)
  r(envs.length ? 'FALLA' : 'OK', 'CP-192', 'El contexto Docker no incluye archivos .env locales', envs.length ? `incluidos: ${envs.join(', ')} (.dockerignore excluye solo el .env de la raíz)` : 'ninguno')
}

console.log(`\nResumen ${stage}: ${fallas} FALLA`)
process.exit(fallas ? 1 : 0)
