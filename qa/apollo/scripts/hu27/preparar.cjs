// QA HU-27 · base nueva apollo_hu27_qa con todas las migraciones y datos mínimos (prefijo 2727…).
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const raiz = path.resolve(__dirname, '../../../..'), api = path.join(raiz, 'apps/api');
const req = require('module').createRequire(path.join(api, 'package.json'));
const env = fs.readFileSync(path.join(api, '.env'), 'utf8');
const DB = 'apollo_hu27_qa';
const url = new URL(env.match(/^DATABASE_URL="?([^"\r\n]+)/m)[1]); url.pathname = '/' + DB;
const run = (c, a, o = {}) => cp.execFileSync(c, a, { encoding: 'utf8', ...o });
const psql = (sql, db = DB) => run('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', db, '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql });
const id = n => `27270000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const sec = path.join(__dirname, 'secreto.txt');
const pass = fs.existsSync(sec) ? fs.readFileSync(sec, 'utf8') : 'Qa!' + crypto.randomBytes(9).toString('base64url');
fs.writeFileSync(sec, pass);
const hash = req('bcryptjs').hashSync(pass, 10);

psql(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE);`, 'postgres');
psql(`CREATE DATABASE ${DB};`, 'postgres');
const prisma = a => run(process.execPath, [req.resolve('prisma/build/index.js'), ...a], { cwd: api, env: { ...process.env, DATABASE_URL: url.href } });
const log = [];
log.push('$ prisma migrate deploy (base vacía)\n' + prisma(['migrate', 'deploy']).split('\n').slice(-5).join('\n'));
log.push('$ prisma migrate deploy (segunda vez)\n' + prisma(['migrate', 'deploy']).split('\n').slice(-3).join('\n'));
log.push('$ prisma migrate status\n' + prisma(['migrate', 'status']).split('\n').slice(-3).join('\n'));

const A = id(1), B = id(2);
const U = { admin: id(101), sup: id(102), sup2: id(103), trab: id(104), adminb: id(105), superadmin: id(106) };
let s = `INSERT INTO empresas (id,razon_social,ruc,subdominio,actualizado_en) VALUES (${q(A)},'QA HU27 Empresa A SAC','20272700001','qa-hu27-a',now()),(${q(B)},'QA HU27 Empresa B SAC','20272700002','qa-hu27-b',now());\n`;
for (const [k, emp, rol, nom] of [['admin', A, 'ADMINISTRADOR_EMPRESA', 'Admin A'], ['sup', A, 'SUPERVISOR', 'Supervisor A'], ['sup2', A, 'SUPERVISOR', 'Supervisor A2'], ['trab', A, 'TRABAJADOR', 'Trabajador A'], ['adminb', B, 'ADMINISTRADOR_EMPRESA', 'Admin B'], ['superadmin', null, 'SUPERADMIN', 'Superadmin']])
  s += `INSERT INTO usuarios (id,empresa_id,nombres,apellidos,email,password_hash,rol,debe_cambiar_password,usuario) VALUES (${q(U[k])},${emp ? q(emp) : 'NULL'},${q(nom)},'QA HU27','${k}@qa-hu27.test',${q(hash)},'${rol}',false,'hu27.${k}');\n`;
const curso = (n, emp, autor, t) => s += `INSERT INTO capacitaciones (id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) VALUES (${q(id(n))},${q(emp)},${q(autor)},${q(t)},'Curso QA HU-27 sobre riesgos eléctricos y trabajo seguro','Seguridad',30,3,'DRAFT');\n`;
curso(271, A, U.sup, 'QA HU27 Riesgo eléctrico');
curso(272, B, U.adminb, 'QA HU27 Curso empresa B');
const cap = (n, cur, emp, autor, tipo, t, o) => s += `INSERT INTO capsulas (empresa_id,id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) VALUES (${q(emp)},${q(id(n))},${q(id(cur))},${q(autor)},'${tipo}',${q(t)},${o},'{}'::jsonb,now());\n`;
cap(2701, 271, A, U.sup, 'JUEGO', 'Escenario: enchufe dañado', 1);       // vacío: generar desde cero
cap(2702, 271, A, U.sup, 'JUEGO', 'Juego existente para sobrescribir', 2); // tendrá borrador match_pairs
cap(2703, 271, A, U.sup, 'JUEGO', 'Escenario en revisión', 3);           // tendrá IN_REVIEW
cap(2704, 271, A, U.sup, 'JUEGO', 'Escenario para editar', 4);           // edición CA-02
cap(2705, 271, A, U.sup, 'JUEGO', 'Escenario casos borde', 5);
cap(2721, 272, B, U.adminb, 'JUEGO', 'Juego empresa B', 1);
psql(s);
log.push('Fixture: 2 empresas, 6 usuarios, 2 capacitaciones, 6 cápsulas JUEGO.');
fs.writeFileSync(path.join(__dirname, 'ids.json'), JSON.stringify({ A, B, U, curso: id(271), cursoB: id(272), cap: { vacia: id(2701), existente: id(2702), revision: id(2703), editar: id(2704), borde: id(2705), b: id(2721) } }, null, 2));
console.log(log.join('\n\n'));
