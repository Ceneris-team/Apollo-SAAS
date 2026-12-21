// QA HU-50 · base nueva apollo_hu50_qa con todas las migraciones y datos mínimos (prefijo 5050…).
// Matriz por puesto (HU-49) armada en la base; las altas de trabajadores se hacen por la API/UI.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const raiz = path.resolve(__dirname, '../../../..'), api = path.join(raiz, 'apps/api');
const req = require('module').createRequire(path.join(api, 'package.json'));
const env = fs.readFileSync(path.join(api, '.env'), 'utf8');
const DB = 'apollo_hu50_qa';
const url = new URL(env.match(/^DATABASE_URL="?([^"\r\n]+)/m)[1]); url.pathname = '/' + DB;
const run = (c, a, o = {}) => cp.execFileSync(c, a, { encoding: 'utf8', ...o });
const psql = (sql, db = DB) => run('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', db, '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql });
const id = n => `50500000-0000-4000-8000-${String(n).padStart(12, '0')}`;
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
const U = { admin: id(101), adminb: id(102), sup: id(103) };
let s = `INSERT INTO empresas (id,razon_social,ruc,subdominio,limite_usuarios,actualizado_en) VALUES (${q(A)},'QA HU50 Empresa A SAC','20505000001','qa-hu50-a',500,now()),(${q(B)},'QA HU50 Empresa B SAC','20505000002','qa-hu50-b',500,now());\n`;
// Catálogos
const sede = { A: id(11), B: id(12) }, area = { A: id(21), A2: id(22), B: id(23) };
const P = { operario: id(31), electricista: id(32), almacenero: id(33), mecanico: id(34), inactivo: id(35), operarioB: id(36) };
s += `INSERT INTO sedes (id,empresa_id,nombre,activa) VALUES (${q(sede.A)},${q(A)},'Sede Principal QA',true),(${q(sede.B)},${q(B)},'Sede B QA',true);\n`;
s += `INSERT INTO areas (id,empresa_id,nombre,activa) VALUES (${q(area.A)},${q(A)},'Operaciones',true),(${q(area.A2)},${q(A)},'Mantenimiento',true),(${q(area.B)},${q(B)},'Operaciones',true);\n`;
for (const [k, emp, ar, nom, act] of [['operario', A, area.A, 'Operario de planta', true], ['electricista', A, area.A2, 'Electricista', true], ['almacenero', A, area.A, 'Almacenero', true], ['mecanico', A, area.A2, 'Mecánico', true], ['inactivo', A, area.A, 'Puesto inactivo QA', false], ['operarioB', B, area.B, 'Operario de planta', true]])
  s += `INSERT INTO puestos (id,empresa_id,area_id,nombre,activo) VALUES (${q(P[k])},${q(emp)},${q(ar)},${q(nom)},${act});\n`;
for (const [k, emp, rol, nom] of [['admin', A, 'ADMINISTRADOR_EMPRESA', 'Admin A'], ['adminb', B, 'ADMINISTRADOR_EMPRESA', 'Admin B'], ['sup', A, 'SUPERVISOR', 'Supervisor A']])
  s += `INSERT INTO usuarios (id,empresa_id,nombres,apellidos,email,password_hash,rol,debe_cambiar_password,usuario,sede_id,area_id,puesto_id) VALUES (${q(U[k])},${q(emp)},${q(nom)},'QA HU50','${k}@qa-hu50.test',${q(hash)},'${rol}',false,'hu50.${k}',${k === 'sup' ? q(sede.A) : 'NULL'},${k === 'sup' ? q(area.A) : 'NULL'},${k === 'sup' ? q(P.operario) : 'NULL'});\n`;
// Capacitaciones
const C = { bloqueo: id(41), epp: id(42), borrador: id(43), electrico: id(44), izaje: id(45), cursoB: id(46), sinPuesto: id(47) };
const curso = (k, emp, autor, t, estado) => s += `INSERT INTO capacitaciones (id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado,publicada_en,publicada_por_id) VALUES (${q(C[k])},${q(emp)},${q(autor)},${q(t)},'Curso QA HU-50 para validar la asignación automática por puesto','Seguridad',20,3,'${estado}',${estado === 'PUBLISHED' ? 'now()' : 'NULL'},${estado === 'PUBLISHED' ? q(autor) : 'NULL'});\n`;
curso('bloqueo', A, U.admin, 'QA HU50 Bloqueo y etiquetado', 'PUBLISHED');
curso('epp', A, U.admin, 'QA HU50 Uso de EPP', 'PUBLISHED');
curso('borrador', A, U.admin, 'QA HU50 Curso en borrador', 'DRAFT');
curso('electrico', A, U.admin, 'QA HU50 Trabajo eléctrico seguro', 'PUBLISHED');
curso('izaje', A, U.admin, 'QA HU50 Izaje de cargas', 'PUBLISHED');
curso('cursoB', B, U.adminb, 'QA HU50 Curso solo empresa B', 'PUBLISHED');
curso('sinPuesto', A, U.admin, 'QA HU50 Curso sin puesto', 'PUBLISHED');
// Matriz por puesto (HU-49). El borrador asignado simula un curso que se despublicó o quedó en borrador.
const asig = (c, p, fecha, autor = U.admin) => s += `INSERT INTO asignaciones_capacitacion (id,capacitacion_id,puesto_id,fecha_limite,asignado_por_id) VALUES (gen_random_uuid(),${q(C[c])},${q(P[p])},${fecha ? q(fecha) : 'NULL'},${q(autor)});\n`;
asig('bloqueo', 'operario', null);
asig('epp', 'operario', '2027-03-31');
asig('borrador', 'operario', null);
asig('electrico', 'electricista', '2026-12-10'); // fecha ya pasada (hoy 21/12/2026)
asig('izaje', 'mecanico', '2027-01-31');
asig('cursoB', 'operarioB', null, U.adminb);
psql(s);
log.push('Fixture: 2 empresas, 3 usuarios (admin A, admin B, supervisor A), 6 puestos, 7 capacitaciones, 6 asignaciones de matriz.');
fs.writeFileSync(path.join(__dirname, 'ids.json'), JSON.stringify({ A, B, U, sede, area, P, C }, null, 2));
console.log(log.join('\n\n'));
