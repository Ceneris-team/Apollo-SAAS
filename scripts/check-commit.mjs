import { spawnSync } from 'node:child_process'

function git(args, input, allowedStatuses = [0]) {
  const result = spawnSync('git', args, {
    input,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })

  if (result.error) throw result.error
  if (!allowedStatuses.includes(result.status)) {
    throw new Error(result.stderr.trim() || 'Git no pudo completar la revisión.')
  }

  return result.stdout
}

function splitPaths(output) {
  return output ? output.slice(0, -1).split('\0') : []
}

function checkCommit() {
  const staged = splitPaths(git([
    'diff', '--cached', '--raw', '-z', '--no-renames', '--diff-filter=ACM', '--',
  ]))
  const paths = new Set()
  const repositories = []

  for (let index = 0; index < staged.length; index += 2) {
    const [, mode] = staged[index].split(' ')
    const path = staged[index + 1]
    paths.add(path)
    if (mode === '160000') repositories.push(path)
  }

  if (paths.size === 0) return

  const ignored = splitPaths(git(
    ['check-ignore', '--no-index', '-z', '--stdin'],
    [...paths, ''].join('\0'),
    [0, 1],
  ))
  const credentialsPattern = [
    '-----BEGIN [A-Z ]*PRIVATE KEY-----',
    '(^|[^[:alnum:]_])(AKIA|ASIA)[A-Z0-9]{16}([^[:alnum:]_]|$)',
    'github_pat_[A-Za-z0-9_]{22,}',
    'gh[pousr]_[A-Za-z0-9_]{30,}',
    'npm_[A-Za-z0-9]{30,}',
    'sk_live_[A-Za-z0-9]{20,}',
    '_authToken[[:space:]]*=[[:space:]]*[A-Za-z0-9_-]{16,}',
  ].join('|')
  const credentials = splitPaths(git(
    ['grep', '--cached', '-z', '-I', '-l', '-E', '-e', credentialsPattern, '--'],
    undefined,
    [0, 1],
  )).filter((path) => paths.has(path))
  const findings = [
    ...ignored.map((path) => ['Archivo ignorado', path]),
    ...repositories.map((path) => ['Repositorio Git anidado', path]),
    ...credentials.map((path) => ['Posible credencial en el contenido preparado', path]),
  ]

  if (findings.length === 0) return

  console.error('Commit detenido. Revisa los siguientes archivos:')
  for (const [reason, path] of findings) {
    console.error('  %s — %s', reason, JSON.stringify(path))
  }
  console.error('Corrige el contenido o retira el archivo del área de preparación y vuelve a intentar.')
  process.exitCode = 1
}

try {
  checkCommit()
} catch (error) {
  console.error('No se pudo revisar el commit:', error.message)
  process.exitCode = 1
}
