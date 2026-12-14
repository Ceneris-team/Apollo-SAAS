// Fixture QA HU-28 (APO-133). Idempotente. Prefijo de ids 2828…. No imprime secretos.
// Uso (raíz del repo): node qa/apollo/scripts/preparar_hu28_fixture.cjs   (API compilada en apps/api/dist)
const path = require('path'),
  fs = require('fs'),
  crypto = require('crypto')
const api = path.resolve(__dirname, '../../../apps/api')
const { Client } = require(path.join(api, 'node_modules/pg'))
const { hashPassword } = require(path.join(api, 'dist/auth/password.js'))
const local = path.resolve(__dirname, '../_local/hu28')
const secreto = path.join(local, 'qa.secret')
if (!fs.existsSync(secreto))
  fs.writeFileSync(secreto, 'Qa1!' + crypto.randomBytes(12).toString('hex'))
const url = new URL(
  fs
    .readFileSync(path.join(api, '.env'), 'utf8')
    .match(/^DATABASE_URL=(.*)$/m)[1]
    .trim()
    .replace(/"/g, ''),
)
url.pathname = '/apo133_hu28'
url.search = ''
const id = (n) => `28280000-0000-4000-8000-${String(n).padStart(12, '0')}`
;(async () => {
  const db = new Client({ connectionString: url.toString() })
  await db.connect()
  const hash = await hashPassword(fs.readFileSync(secreto, 'utf8'))
  const q = (sql, v) => db.query(sql + ' ON CONFLICT DO NOTHING', v)
  for (const [e, n, l] of [
    [1, 'QA HU28 Empresa A SAC', 'a'],
    [2, 'QA HU28 Empresa B SAC', 'b'],
  ]) {
    await q(
      'INSERT INTO empresas (id, razon_social, ruc, subdominio, actualizado_en) VALUES ($1,$2,$3,$4,now())',
      [id(e), n, `2028280000${e}`, `qa-hu28-${l}`],
    )
    await q('INSERT INTO areas (id, empresa_id, nombre) VALUES ($1,$2,$3)', [
      id(10 + e),
      id(e),
      'Operaciones',
    ])
  }
  for (const [p, nombre] of [
    [21, 'Operario de planta'],
    [22, 'Almacenero'],
  ])
    await q('INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES ($1,$2,$3,$4)', [
      id(p),
      id(1),
      id(11),
      nombre,
    ])
  const usuarios = [
    [101, 1, 'Ada', 'ADMINISTRADOR_EMPRESA', 'hu28.admin'],
    [102, 1, 'Saul', 'SUPERVISOR', 'hu28.sup'],
    [103, 1, 'Sara', 'SUPERVISOR', 'hu28.sup2'],
    [104, 1, 'Tito', 'TRABAJADOR', 'hu28.t1', 21],
    [105, 1, 'Tania', 'TRABAJADOR', 'hu28.t2', 22],
    [108, 2, 'Berta', 'ADMINISTRADOR_EMPRESA', 'hu28.admin.b'],
  ]
  for (const [u, e, nombre, rol, usuario, puesto] of usuarios)
    await q(
      'INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario, area_id, puesto_id) VALUES ($1,$2,$3,$4,$5,$6,false,$7,$8,$9)',
      [
        id(u),
        id(e),
        nombre,
        'QA HU28',
        hash,
        rol,
        usuario,
        puesto ? id(11) : null,
        puesto ? id(puesto) : null,
      ],
    )
  console.log(
    (
      await db.query(
        "SELECT usuario, rol FROM usuarios WHERE usuario LIKE 'hu28.%' ORDER BY usuario",
      )
    ).rows
      .map((r) => `${r.usuario} (${r.rol})`)
      .join(', '),
  )
  await db.end()
})().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
