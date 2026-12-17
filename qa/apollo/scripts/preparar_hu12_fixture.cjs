// QA HU-12: datos ficticios en la base aislada apo58_hu12. Imprime SQL por stdout.
const path = require('path');
const api = path.resolve(__dirname, '../../../apps/api');
const { hashPassword } = require(path.join(api, 'dist/auth/password.js'));
const id = (n) => `12120000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const q = (v) => (v === null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

(async () => {
  const hash = await hashPassword('QaHu12-Clave#2026');
  const sql = ['begin;'];
  const ins = (t, o) =>
    sql.push(`insert into ${t} (${Object.keys(o)}) values (${Object.values(o).map(q)});`);
  ins('empresas', { id: id(1), razon_social: 'QA HU12 Empresa A', ruc: '20121200001', subdominio: 'qa12a', actualizado_en: 'now()' });
  ins('empresas', { id: id(2), razon_social: 'QA HU12 Empresa B', ruc: '20121200002', subdominio: 'qa12b', actualizado_en: 'now()' });
  ins('sedes', { id: id(11), empresa_id: id(1), nombre: 'Lima' });
  ins('sedes', { id: id(12), empresa_id: id(1), nombre: 'Arequipa' });
  ins('sedes', { id: id(13), empresa_id: id(2), nombre: 'Sede B' });
  ins('areas', { id: id(21), empresa_id: id(1), nombre: 'Operaciones' });
  ins('areas', { id: id(22), empresa_id: id(1), nombre: 'Calidad' });
  ins('areas', { id: id(23), empresa_id: id(2), nombre: 'Area B' });
  ins('puestos', { id: id(31), empresa_id: id(1), area_id: id(21), nombre: 'Operario' });
  let doc = 12120000;
  const usuario = (n, emp, user, nombres, apellidos, rol, sede, area) =>
    ins('usuarios', {
      id: id(n), empresa_id: id(emp), nombres, apellidos, usuario: user, rol,
      sede_id: sede && id(sede), area_id: area && id(area),
      puesto_id: rol === 'TRABAJADOR' && area === 21 ? id(31) : null,
      tipo_documento: 'DNI', numero_documento: String(++doc),
      password_hash: hash, debe_cambiar_password: 'false',
    });
  usuario(101, 1, 'admin', 'Ana', 'Admin', 'ADMINISTRADOR_EMPRESA', null, null);
  usuario(102, 1, 'sup.ambos', 'Sara', 'Quispe', 'SUPERVISOR', 11, 21);
  usuario(103, 1, 'sup.sede', 'Saul', 'Sede', 'SUPERVISOR', 11, null);
  usuario(104, 1, 'sup.area', 'Silvia', 'Area', 'SUPERVISOR', null, 21);
  usuario(105, 1, 'sup.nada', 'Sergio', 'Nada', 'SUPERVISOR', null, null);
  usuario(106, 1, 'sup.otro', 'Sonia', 'Otra', 'SUPERVISOR', 11, 21);
  usuario(111, 1, 't.lima.ops', 'Tito', 'LimaOps', 'TRABAJADOR', 11, 21);
  usuario(112, 1, 't.lima.ops2', 'Teresa', 'LimaOps', 'TRABAJADOR', 11, 21);
  usuario(113, 1, 't.lima.cal', 'Tomas', 'LimaCalidad', 'TRABAJADOR', 11, 22);
  usuario(114, 1, 't.aqp.ops', 'Tania', 'AqpOps', 'TRABAJADOR', 12, 21);
  usuario(115, 1, 't.aqp.cal', 'Teo', 'AqpCalidad', 'TRABAJADOR', 12, 22);
  usuario(116, 1, 't.sin', 'Trini', 'SinSedeArea', 'TRABAJADOR', null, null);
  usuario(117, 1, 't.sinavance', 'Tulio', 'SinAvance', 'TRABAJADOR', 11, 21);
  usuario(201, 2, 'admin', 'Berta', 'AdminB', 'ADMINISTRADOR_EMPRESA', null, null);
  usuario(202, 2, 'sup.b', 'Bruno', 'SupB', 'SUPERVISOR', 13, 23);
  usuario(211, 2, 't.b', 'Beto', 'TrabB', 'TRABAJADOR', 13, 23);
  // Capacitación publicada con avance de cada trabajador (salvo t.sinavance) para los reportes.
  const curso = (n, emp, autor, titulo) => {
    ins('capacitaciones', { id: id(n), empresa_id: id(emp), creado_por_id: id(autor), titulo, descripcion: 'Curso QA', categoria: 'Seguridad', duracion_minutos: 10, nota_minima: 11, intentos: 3, estado: 'PUBLISHED', publicada_en: 'now()' });
    ins('capsulas', { id: id(n + 1), empresa_id: id(emp), capacitacion_id: id(n), creado_por_id: id(autor), tipo: 'DIAPOSITIVAS', titulo: 'Intro', orden: 1, contenido: JSON.stringify({ texto: 'Contenido QA' }), actualizado_en: 'now()' });
    ins('asignaciones_trabajador', { empresa_id: id(emp), capacitacion_id: id(n), usuario_id: id(emp === 1 ? 117 : 211) });
  };
  curso(301, 1, 101, 'Reporte QA publicado');
  curso(401, 2, 201, 'Reporte empresa B');
  let a = 500;
  for (const u of [111, 112, 113, 114, 115, 116])
    ins('avances_capacitacion', { id: id(++a), usuario_id: id(u), capacitacion_id: id(301), capsulas_completadas: 1, mejor_nota: u % 2 ? 15 : 8, actualizado_en: 'now()' });
  ins('avances_capacitacion', { id: id(++a), usuario_id: id(211), capacitacion_id: id(401), capsulas_completadas: 1, actualizado_en: 'now()' });
  sql.push('commit;');
  console.log(sql.join('\n'));
})();
