// HT-03 (APO-328) · Verifica que dev, qa y prod quedan aislados en las plantillas que sintetiza CDK.
// Uso: node qa/apollo/scripts/verificar_ht03_entornos.mjs <carpeta con cdk.out.dev|qa|prod> [raíz del repo]
// Cada stage se sintetiza aparte: cdk synth --context stage=<stage> -o <carpeta>/cdk.out.<stage>
// Imprime «OK|FALLA|INFO · CP-nnn · descripción · detalle». Exit 1 si hay alguna FALLA.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const [base, repo = '.'] = process.argv.slice(2)
if (!base) {
  console.error('Uso: node verificar_ht03_entornos.mjs <carpeta con cdk.out.<stage>> [raíz del repo]')
  process.exit(2)
}
const STAGES = ['dev', 'qa', 'prod']
const CAPAS = ['Network', 'Data', 'Compute']
const imp = (v) => JSON.stringify(v)
let fallas = 0
const r = (ok, cp, texto, detalle = '') => {
  const estado = ok === null ? 'INFO' : ok ? 'OK' : 'FALLA'
  if (estado === 'FALLA') fallas++
  console.log(`${estado.padEnd(5)} · ${cp} · ${texto}${detalle ? ` · ${detalle}` : ''}`)
}

// --- Carga ---
const plantillas = {}
for (const s of STAGES) {
  const dir = join(base, `cdk.out.${s}`)
  plantillas[s] = {}
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.template.json'))) {
    plantillas[s][f.replace('.template.json', '')] = JSON.parse(readFileSync(join(dir, f), 'utf8'))
  }
}
const recursos = (s) => Object.entries(plantillas[s]).flatMap(([stack, t]) => Object.entries(t.Resources).map(([id, x]) => ({ stack, id, ...x })))
const de = (s, tipo) => recursos(s).filter((x) => x.Type === tipo)
const tag = (x) => (Array.isArray(x.Properties?.Tags) ? x.Properties.Tags : []).find((t) => t.Key === 'Environment')?.Value

// --- CP-204 · stacks por stage ---
for (const s of STAGES) {
  const esperados = CAPAS.map((c) => `Apollo-${s}-${c}`)
  const reales = Object.keys(plantillas[s]).sort()
  r(esperados.every((e) => reales.includes(e)) && reales.length === 3, 'CP-204', `stage ${s}: 3 stacks propios`, reales.join(', '))
}
const todos = STAGES.flatMap((s) => Object.keys(plantillas[s]))
r(new Set(todos).size === 9, 'CP-204', '9 stacks con nombres distintos entre los 3 stages', `${new Set(todos).size} nombres únicos`)

// --- CP-205 · inventario por stage ---
const filas = []
for (const s of STAGES) {
  const cuenta = (t) => de(s, t).length
  const vpc = de(s, 'AWS::EC2::VPC')[0]
  const vpcNombre = vpc?.Properties.Tags?.find((t) => t.Key === 'Name')?.Value
  const cluster = de(s, 'AWS::ECS::Cluster')[0]?.Properties.ClusterName
  const secretos = de(s, 'AWS::SecretsManager::Secret').map((x) => x.Properties.Name).sort()
  const buckets = de(s, 'AWS::S3::Bucket')
  const inv = {
    stage: s,
    RDS: cuenta('AWS::RDS::DBInstance'),
    buckets: buckets.length,
    colas: cuenta('AWS::SQS::Queue'),
    secretos: secretos.join(' + '),
    VPC: vpcNombre,
    cluster,
    CloudFront: cuenta('AWS::CloudFront::Distribution'),
  }
  filas.push(inv)
  r(inv.RDS === 1, 'CP-205', `${s}: base de datos propia`, `${inv.RDS} instancia RDS en Apollo-${s}-Data`)
  r(buckets.length === 2, 'CP-205', `${s}: buckets propios`, buckets.map((b) => `${b.stack}/${b.id.replace(/[0-9A-F]{8}$/, '')}`).join(', '))
  r(inv.colas === 2, 'CP-205', `${s}: colas propias`, `${inv.colas} colas (trabajos + DLQ)`)
  r(vpcNombre === `apollo-${s}` && cluster === `apollo-${s}`, 'CP-205', `${s}: VPC y cluster con el nombre del stage`, `VPC=${vpcNombre} cluster=${cluster}`)
  const etiquetables = [...de(s, 'AWS::RDS::DBInstance'), ...buckets, ...de(s, 'AWS::SQS::Queue'), ...de(s, 'AWS::EC2::VPC'), ...de(s, 'AWS::SecretsManager::Secret'), ...de(s, 'AWS::ECS::Cluster')]
  const malEtiquetados = etiquetables.filter((x) => tag(x) !== s)
  r(malEtiquetados.length === 0, 'CP-205', `${s}: etiqueta Environment=${s}`, `${etiquetables.length - malEtiquetados.length}/${etiquetables.length} recursos${malEtiquetados.length ? ' · sin etiqueta: ' + malEtiquetados.map((x) => x.id).join(', ') : ''}`)
  const nombresFijos = buckets.filter((b) => b.Properties.BucketName)
  r(nombresFijos.length === 0, 'CP-205', `${s}: buckets con nombre generado por CloudFormation`, nombresFijos.length ? nombresFijos.map((b) => b.Properties.BucketName).join(', ') : 'sin BucketName fijo')
}
console.log('\nInventario por stage:')
console.table(filas)

// --- CP-206 · sin referencias cruzadas entre stages ---
for (const s of STAGES) {
  const texto = Object.values(plantillas[s]).map(imp).join('\n')
  const importados = [...texto.matchAll(/"Fn::ImportValue":"([^"]+)"/g)].map((m) => m[1])
  const ajenos = importados.filter((i) => !i.startsWith(`Apollo-${s}-`))
  r(ajenos.length === 0, 'CP-206', `${s}: solo importa exports de su propio stage`, `${importados.length} Fn::ImportValue, ${ajenos.length} ajenos${ajenos.length ? ': ' + ajenos.join(', ') : ''}`)
  const otros = STAGES.filter((o) => o !== s)
  const menciones = otros.flatMap((o) => [...texto.matchAll(new RegExp(`(apollo[-/]${o}\\b|Apollo-${o}-)`, 'gi'))].map((m) => m[0]))
  r(menciones.length === 0, 'CP-206', `${s}: ninguna mención a nombres de otro stage`, menciones.length ? [...new Set(menciones)].join(', ') : `0 menciones a ${otros.join('/')}`)
}
// Nombre físico prefijado por tipo: la VPC y el cluster del mismo stage pueden llamarse igual.
const nombresFisicos = STAGES.flatMap((s) => [
  ...de(s, 'AWS::SecretsManager::Secret').map((x) => `secreto:${x.Properties.Name}`),
  ...de(s, 'AWS::ECS::Cluster').map((x) => `cluster:${x.Properties.ClusterName}`),
  ...de(s, 'AWS::EC2::VPC').map((x) => `vpc:${x.Properties.Tags.find((t) => t.Key === 'Name').Value}`),
])
r(new Set(nombresFisicos).size === nombresFisicos.length, 'CP-206', 'Nombres físicos (secretos, clusters, VPC) únicos entre stages', `${nombresFisicos.length} nombres, ${new Set(nombresFisicos).size} distintos`)

// --- CP-207 · secretos por stage, inyectados desde el propio stage ---
const SENSIBLE = /PASS|SECRET|TOKEN|KEY|DATABASE_URL/i
for (const s of STAGES) {
  const secretos = de(s, 'AWS::SecretsManager::Secret')
  const nombres = secretos.map((x) => x.Properties.Name).sort()
  r(imp(nombres) === imp([`apollo/${s}/database`, `apollo/${s}/jwt-access`]), 'CP-207', `${s}: secretos de BD y JWT propios`, nombres.join(', '))
  r(secretos.every((x) => x.Properties.GenerateSecretString && !x.Properties.SecretString), 'CP-207', `${s}: valores generados por Secrets Manager (no en la plantilla)`, secretos.map((x) => `${x.Properties.Name}: ${x.Properties.GenerateSecretString ? 'GenerateSecretString' : 'SecretString literal'}`).join(', '))
  for (const t of de(s, 'AWS::ECS::TaskDefinition')) {
    const c = t.Properties.ContainerDefinitions[0]
    const enClaro = (c.Environment ?? []).filter((e) => SENSIBLE.test(e.Name))
    const origen = (c.Secrets ?? []).map((x) => `${x.Name}←${imp(x.ValueFrom).includes(`Apollo-${s}-Data`) ? `Apollo-${s}-Data` : imp(x.ValueFrom).includes('JwtAccessSecret') ? `JwtAccessSecret (Apollo-${s}-Compute)` : 'OTRO'}`)
    r(enClaro.length === 0 && !origen.some((o) => o.endsWith('OTRO')), 'CP-207', `${s}/${t.id.replace(/[0-9A-F]{8}$/, '')}: secretos desde Secrets Manager del stage`, `${origen.join(', ')}${enClaro.length ? ' · EN CLARO: ' + enClaro.map((e) => e.Name).join(', ') : ''}`)
  }
}

// --- CP-208 · IAM: las tareas solo tocan recursos de su stage ---
for (const s of STAGES) {
  for (const p of de(s, 'AWS::IAM::Policy').filter((x) => /Task(Task|Execution)Role/.test(x.id))) {
    const st = p.Properties.PolicyDocument.Statement
    const datos = st.filter((x) => [x.Action].flat().some((a) => /^(s3|sqs|secretsmanager):/.test(a)))
    const comodin = datos.filter((x) => [x.Resource].flat().some((res) => res === '*'))
    const ajenos = datos.filter((x) => [x.Resource].flat().some((res) => { const t = imp(res); return t.includes('ImportValue') && !t.includes(`Apollo-${s}-`) }))
    r(comodin.length === 0 && ajenos.length === 0, 'CP-208', `${s}/${p.id.replace(/DefaultPolicy\w+$/, '')}: permisos S3/SQS/Secrets solo del stage`, `${datos.length} sentencias${comodin.length ? ` · ${comodin.length} con Resource "*"` : ''}${ajenos.length ? ` · ${ajenos.length} de otro stage` : ''}`)
  }
}

// --- CP-209 · RDS por stage (respaldos automáticos en prod) ---
const esperadoRds = { dev: [1, false, false, 'Snapshot'], qa: [1, false, false, 'Snapshot'], prod: [7, true, true, 'Retain'] }
for (const s of STAGES) {
  const [db] = de(s, 'AWS::RDS::DBInstance')
  const p = db.Properties
  const real = [p.BackupRetentionPeriod, p.MultiAZ, p.DeletionProtection, db.DeletionPolicy]
  r(imp(real) === imp(esperadoRds[s]) && p.StorageEncrypted === true, 'CP-209', `${s}: RDS según su stage`, `BackupRetentionPeriod=${real[0]} MultiAZ=${real[1]} DeletionProtection=${real[2]} DeletionPolicy=${real[3]} StorageEncrypted=${p.StorageEncrypted}`)
}

// --- CP-211 · parametrización: variables que lee la API vs. las que inyecta ECS ---
const fuentes = []
const recorrer = (d) => {
  for (const f of readdirSync(d)) {
    const ruta = join(d, f)
    if (statSync(ruta).isDirectory()) { if (!/generated|scripts/.test(f)) recorrer(ruta) } else if (f.endsWith('.ts') && !f.endsWith('.spec.ts')) fuentes.push(ruta)
  }
}
recorrer(join(repo, 'apps/api/src'))
const leidas = new Map()
for (const f of fuentes) {
  for (const m of readFileSync(f, 'utf8').matchAll(/process\.env\.([A-Z0-9_]+)|\b(DB_HOST|DB_PORT|DB_NAME|DB_USER|DB_PASSWORD|DB_SSLMODE)\b/g)) {
    const v = m[1] ?? m[2]
    if (!leidas.has(v)) leidas.set(v, relative(repo, f).replaceAll('\\', '/'))
  }
}
// Variables con alternativa o valor por defecto válido en la nube (no se exigen en ECS).
const opcionales = {
  DATABASE_URL: 'alternativa a DB_* (ECS usa DB_*)',
  NODE_ENV: 'la imagen fija NODE_ENV=production',
  S3_ENDPOINT: 'solo para MinIO local',
  S3_FORCE_PATH_STYLE: 'solo para MinIO local',
  SQS_REGION: 'alternativa a AWS_REGION',
  MATERIALES_WORKER: 'por defecto activo',
  RENDER_WORKER: 'por defecto activo',
  FFPROBE_PATH: 'por defecto se busca en PATH',
  SOFFICE_PATH: 'por defecto se busca en PATH',
  SUPERADMIN_PASSWORD: 'solo el script crear-superadmin',
  NODE_TEST_CONTEXT: 'solo pruebas',
}
for (const s of STAGES) {
  const inyectadas = new Set(de(s, 'AWS::ECS::TaskDefinition').flatMap((t) => { const c = t.Properties.ContainerDefinitions[0]; return [...(c.Environment ?? []), ...(c.Secrets ?? [])].map((e) => e.Name) }))
  const faltan = [...leidas.keys()].filter((v) => !inyectadas.has(v) && !(v in opcionales))
  r(faltan.length === 0, 'CP-211', `${s}: la API recibe todas las variables que exige`, faltan.length ? `faltan: ${faltan.map((v) => `${v} (${leidas.get(v)})`).join(', ')}` : `${inyectadas.size} variables inyectadas`)
}
console.log('\nVariables que lee apps/api/src (sin specs ni scripts):')
console.table([...leidas].map(([v, f]) => ({ variable: v, archivo: f, ECS: STAGES.every((s) => de(s, 'AWS::ECS::TaskDefinition').some((t) => imp(t.Properties.ContainerDefinitions[0]).includes(`"Name":"${v}"`))) ? 'sí' : 'no', nota: opcionales[v] ?? '' })))

console.log(`\nResultado: ${fallas ? `${fallas} FALLA(S)` : 'sin fallas'}`)
process.exit(fallas ? 1 : 0)
