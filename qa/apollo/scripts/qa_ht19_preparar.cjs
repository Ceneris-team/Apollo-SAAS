// QA HT-19 (APO-404): base nueva apollo_ht19 (contenedor apollo-qa-db), rol sin BYPASSRLS, dos empresas y usuarios ficticios.
// Las migraciones se aplican en dos tramos: antes de «ht19_eventos_inmutables» se crea un curso antiguo para comprobar que conserva su cálculo.
const path = require('path'), fs = require('fs'), crypto = require('crypto'), { execSync } = require('child_process')
const api = path.resolve(__dirname, '../../../apps/api'), L = path.resolve(__dirname, '../_local/ht19'), f = L + '/secretos.json'
const req = require('module').createRequire(api + '/package.json'), { Client } = req('pg')
const base = new URL(fs.readFileSync(api + '/.env', 'utf8').match(/^DATABASE_URL=["']?([^"'\r\n]+)/m)[1])
if (!['localhost', '127.0.0.1'].includes(base.hostname) || base.port !== '5434') throw new Error('La base no es la QA local')
const id = (n) => '40400000-0000-4000-8000-' + String(n).padStart(12, '0')
const migrar = (url, cfg) => execSync('node_modules\\.bin\\prisma migrate deploy' + (cfg ? ` --config "${cfg}"` : ''), { cwd: api, env: { ...process.env, DATABASE_URL: url }, encoding: 'utf8' }).replaceAll(base.password, '***').split('\n').slice(-5).join('\n')
;(async () => {
  const sec = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : { rol: crypto.randomBytes(18).toString('hex'), usuario: 'Qa1!' + crypto.randomBytes(9).toString('hex'), jwt: crypto.randomBytes(48).toString('hex') }
  let c = new Client({ connectionString: base.href }); await c.connect()
  await c.query('drop database if exists apollo_ht19 with (force)'); await c.query('create database apollo_ht19')
  if (!(await c.query("select 1 from pg_roles where rolname='qa_ht19_runtime'")).rowCount) await c.query('create role qa_ht19_runtime')
  await c.query(`alter role qa_ht19_runtime login password '${sec.rol}' nosuperuser nobypassrls`); await c.end()
  const admin = new URL(base.href); admin.pathname = '/apollo_ht19'
  const run = new URL(admin.href); run.username = 'qa_ht19_runtime'; run.password = sec.rol
  Object.assign(sec, { admin: admin.href, run: run.href }); fs.mkdirSync(L, { recursive: true }); fs.writeFileSync(f, JSON.stringify(sec))
  const previas = L + '/previas'; fs.rmSync(previas, { recursive: true, force: true }); fs.cpSync(api + '/prisma', previas, { recursive: true })
  for (const d of fs.readdirSync(previas + '/migrations')) if (/^\d/.test(d) && d >= '20261215140000_ht19') fs.rmSync(previas + '/migrations/' + d, { recursive: true })
  fs.writeFileSync(L + '/previas.config.mjs', `export default {schema:${JSON.stringify(previas + '/schema.prisma')},migrations:{path:${JSON.stringify(previas + '/migrations')}},datasource:{url:process.env.DATABASE_URL}}`)
  console.log('--- migraciones anteriores a ht19_eventos_inmutables\n' + migrar(admin.href, L + '/previas.config.mjs'))
  c = new Client({ connectionString: admin.href }); await c.connect()
  const hash = await req('bcryptjs').hash(sec.usuario, 10)
  for (const [n, l, r] of [[1, 'a', 'Minera Andina QA S.A.C.'], [2, 'b', 'Bórax Ñandú QA S.A.']]) await c.query('insert into empresas(id,razon_social,ruc,subdominio,actualizado_en) values($1,$2,$3,$4,now())', [id(n), r, '2040400000' + n, 'qa-ht19-' + l])
  for (const [n, e, nom] of [[11, 1, 'Lima'], [13, 2, 'Sede B']]) await c.query('insert into sedes(id,empresa_id,nombre) values($1,$2,$3)', [id(n), id(e), nom])
  await c.query('insert into areas(id,empresa_id,nombre) values($1,$2,$3)', [id(15), id(1), 'Operaciones'])
  const u = (n, nom, ape, usu, rol, e, s, doc) => c.query(`insert into usuarios(id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password,activo,sede_id,tipo_documento,numero_documento) values($1,$2,$3,$4,$5,$6,$7::"Rol",false,true,$8,$9::"TipoDocumento",$10)`, [id(n), id(e), nom, ape, usu, hash, rol, s ? id(s) : null, doc ? 'DNI' : null, doc ?? null])
  await u(100, 'Andrea', 'Admin Uno', 'admin.a', 'ADMINISTRADOR_EMPRESA', 1); await u(101, 'Beto', 'Admin B', 'admin.b', 'ADMINISTRADOR_EMPRESA', 2)
  await u(102, 'Sara', 'Supervisora Creadora', 'sup.a', 'SUPERVISOR', 1, 11); await u(103, 'Saúl', 'Supervisor Ajeno', 'sup.otro', 'SUPERVISOR', 1, 11)
  await c.query('update usuarios set area_id=$1 where id = any($2::uuid[])', [id(15), [id(102), id(103)]])
  for (let i = 1; i <= 40; i++) await u(200 + i, 'Trabajador ' + i, 'Ficticio', 't' + String(i).padStart(3, '0'), 'TRABAJADOR', 1, 11, String(70400000 + i))
  await u(301, 'Trabajador B', 'Ficticio', 'b001', 'TRABAJADOR', 2, 13, '70400001')
  await c.query(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos) values($1,$2,$3,'Curso anterior a HT-19','Ficticio','Seguridad',10,3)`, [id(400), id(1), id(100)])
  // Datos anteriores a HT-19: un evento de HU-46 y una nota ya registrada (sin evento de calificación).
  await c.query(`insert into eventos_aprendizaje(id,empresa_id,usuario_id,capacitacion_id,tipo,clave,opciones_elegidas,correcta,numero_intento,segundo_video,version_preguntas,enunciado) values($1,$2,$3,$4,'RESPUESTA_PREGUNTA_VIDEO',gen_random_uuid(),'{v}',true,1,3,1,'Pregunta anterior a HT-19')`, [id(401), id(1), id(240), id(400)])
  await c.query(`insert into avances_capacitacion(id,usuario_id,capacitacion_id,capsulas_completadas,mejor_nota,intentos_usados,iniciado_en,completado_en,actualizado_en) values(gen_random_uuid(),$1,$2,1,15,1,now(),now(),now())`, [id(240), id(400)])
  const previo = (await c.query('select md5(string_agg(id||tipo::text||opciones_elegidas::text||ocurrido_en::text||enunciado,$1)) h from eventos_aprendizaje', ['|'])).rows[0].h
  for (let i = 1; i <= 2; i++) console.log(`--- prisma migrate deploy completo (${i} de 2)\n` + migrar(admin.href))
  console.log('curso anterior tras migrar:', JSON.stringify((await c.query(`select nota_minima,pesos_nota,redondeo_nota from capacitaciones where id=$1`, [id(400)])).rows[0]))
  const tras = (await c.query('select md5(string_agg(id||tipo::text||opciones_elegidas::text||ocurrido_en::text||enunciado,$1)) h, count(*)::int n from eventos_aprendizaje', ['|'])).rows[0]
  console.log('evento de HU-46 anterior a HT-19 tras migrar:', tras.n, 'fila,', tras.h === previo ? 'idéntica' : 'CAMBIÓ')
  const { versionConsentimiento: v, textoConsentimiento: tx } = require(api + '/dist/auth/consentimiento-biometrico.js')
  for (const r of (await c.query("select id,empresa_id from usuarios where rol='TRABAJADOR'")).rows) { await c.query('insert into consentimientos_biometricos(usuario_id,empresa_id,version,texto) values($1,$2,$3,$4)', [r.id, r.empresa_id, v, tx]); await c.query(`insert into envios_identidad(empresa_id,usuario_id,version,anverso,reverso,selfie,estado) values($1,$2,$3,'x','x','x','APROBADA')`, [r.empresa_id, r.id, v]) }
  await c.query('grant usage on schema public to qa_ht19_runtime; grant select,insert,update,delete on all tables in schema public to qa_ht19_runtime; grant usage,select on all sequences in schema public to qa_ht19_runtime; grant execute on all functions in schema public to qa_ht19_runtime'); await c.end()
})().catch((e) => { console.error((String(e.stdout || '') + String(e.stderr || '') + e.message).replaceAll(base.password, '***')); process.exit(1) })
