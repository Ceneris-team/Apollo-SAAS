// QA HU-18 (APO-88) · casos de API que no requieren S3: formato, límite por empresa, permisos y aislamiento.
// Uso: node qa/apollo/scripts/verificar_hu18_api.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu18_fixture.sql y la API con S3 sin configurar (503 ALMACEN_NO_CONFIGURADO
// en una solicitud válida prueba que la validación de formato/tamaño la dejó pasar).
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const [base = 'http://127.0.0.1:3118', salida = 'hu18-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const ui = leerEnv('.env.qa.ui');
const PASS = ui.QA_UI_PASSWORD;
const EMP_A = '18180000-0000-4000-8000-000000000001';
const EMP_B = '18180000-0000-4000-8000-000000000002';
const C = { a1: '18180000-0000-4000-8000-000000000201', a2: '18180000-0000-4000-8000-000000000202', rev: '18180000-0000-4000-8000-000000000203', b: '18180000-0000-4000-8000-000000000204', obs: '18180000-0000-4000-8000-000000000205' };
const MAT = '18180000-0000-4000-8000-000000000301';
const PARTE = 16 * 1024 * 1024;
const H = 'A'.repeat(43) + '=';

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  const cookies = r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_'));
  return cookies.join('; ');
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const iniciar = (nombre, bytes, extra = {}) => ({ clienteId: randomUUID(), nombre, bytes, hashes: Array(Math.ceil(bytes / PARTE)).fill(H), ...extra });

const resultados = [];
function caso(cp, id, descripcion, esperado, r, ok) {
  const fila = { cp, id, descripcion, esperado, status: r.status, respuesta: typeof r.body === 'string' ? r.body.slice(0, 300) : r.body, resultado: ok ? 'Aprobado' : 'Fallido' };
  resultados.push(fila);
  console.log(`${ok ? 'PASA ' : 'FALLA'} ${cp} ${id} · ${descripcion} → ${r.status} ${JSON.stringify(fila.respuesta).slice(0, 160)}`);
}
const msg = r => (typeof r.body === 'object' && r.body ? [].concat(r.body.message ?? '').join(' ') : String(r.body));
const almacen = r => r.status === 503 && r.body?.code === 'ALMACEN_NO_CONFIGURADO';

const s = {
  su: await login(ui.QA_UI_USUARIO),
  adminA: await login('hu18.admin.a', 'qa-hu18-a'),
  sup1: await login('hu18.sup1.a', 'qa-hu18-a'),
  sup2: await login('hu18.sup2.a', 'qa-hu18-a'),
  trab: await login('hu18.trab.a', 'qa-hu18-a'),
  adminB: await login('hu18.admin.b', 'qa-hu18-b'),
};
const mat = c => `/capacitaciones/${c}/materiales`;

// ---- CP-153 · Detalle 1: límite por defecto 5 GB configurable ----
let r = await api(s.su, 'GET', `/empresas/${EMP_B}/limite-material`);
caso('CP-153', 'a', 'Límite por defecto de una empresa nueva', 'maxArchivoBytes = 5 000 000 000 (5 GB, HU-18 detalle 1)', r, r.body?.maxArchivoBytes === 5_000_000_000);
r = await api(s.su, 'PATCH', `/empresas/${EMP_B}/limite-material`, { maxArchivoBytes: 5_000_000_000 });
caso('CP-153', 'b', 'Superadmin configura 5 GB para una empresa', '200 y límite = 5 GB', r, r.status === 200);
r = await api(s.adminB, 'POST', mat(C.b), iniciar('video-2gb.mp4', 2_000_000_000));
caso('CP-153', 'c', 'Archivo de 2 GB con el límite por defecto de la HU (5 GB)', 'Pasa validación (503 almacén sin configurar)', r, almacen(r));

// ---- CP-152 · configuración por empresa y solo superadmin ----
r = await api(s.su, 'PATCH', `/empresas/${EMP_A}/limite-material`, { maxArchivoBytes: 50_000_000 });
caso('CP-152', 'a', 'Superadmin fija 50 MB a la empresa A', '200 · maxArchivoBytes 50 000 000', r, r.status === 200 && r.body?.maxArchivoBytes === 50_000_000);
r = await api(s.adminA, 'PATCH', `/empresas/${EMP_A}/limite-material`, { maxArchivoBytes: 900_000_000 });
caso('CP-152', 'b', 'Administrador de empresa intenta cambiar su límite', '403', r, r.status === 403);
r = await api(s.sup1, 'GET', `/empresas/${EMP_A}/limite-material`);
caso('CP-152', 'c', 'Supervisor consulta el endpoint de límite', '403', r, r.status === 403);
r = await api(s.su, 'PATCH', `/empresas/${EMP_A}/limite-material`, { maxArchivoBytes: 0 });
caso('CP-152', 'd', 'Superadmin envía límite 0', '400', r, r.status === 400);
r = await api(s.su, 'PATCH', `/empresas/${randomUUID()}/limite-material`, { maxArchivoBytes: 1000 });
caso('CP-152', 'e', 'Superadmin configura una empresa inexistente', '404', r, r.status === 404);
r = await api(s.adminA, 'GET', mat(C.obs));
caso('CP-152', 'f', 'Admin A ve el límite de su empresa en la vista de materiales', 'maxArchivoBytes 50 000 000', r, r.status === 200 && r.body?.maxArchivoBytes === 50_000_000);
r = await api(s.adminB, 'GET', mat(C.b));
caso('CP-152', 'g', 'Empresa B no se ve afectada por el límite de A', 'maxArchivoBytes distinto de 50 000 000', r, r.status === 200 && r.body?.maxArchivoBytes !== 50_000_000);

// ---- CP-151 · CA3: valor exacto, +1 byte, vacío ----
r = await api(s.sup1, 'POST', mat(C.a1), iniciar('limite-exacto.pdf', 50_000_000));
caso('CP-151', 'a', 'PDF de exactamente 50 000 000 bytes (= límite)', 'Pasa validación (503 almacén sin configurar)', r, almacen(r));
r = await api(s.sup1, 'POST', mat(C.a1), iniciar('limite-mas-uno.pdf', 50_000_001));
caso('CP-151', 'b', 'PDF de 50 000 001 bytes (límite + 1)', '413 e indica el tamaño máximo', r, r.status === 413 && /50/.test(msg(r)));
r = await api(s.sup1, 'POST', mat(C.a1), { ...iniciar('vacio.pdf', 1), bytes: 0, hashes: [] });
caso('CP-151', 'c', 'Archivo vacío (0 bytes)', '400', r, r.status === 400);
r = await api(s.sup1, 'POST', mat(C.a1), iniciar('mal-hash.pdf', 40_000_000, { hashes: [H] }));
caso('CP-151', 'd', 'Cantidad de hashes no coincide con las partes', '400', r, r.status === 400);
r = await api(s.adminB, 'POST', mat(C.b), iniciar('b-60mb.mp4', 60_000_000));
caso('CP-151', 'e', 'Empresa B sube 60 MB (supera el límite de A, no el de B)', 'Pasa validación (503)', r, almacen(r));

// ---- CP-147 · formatos ----
for (const nombre of ['clase.ppt', 'clase.pptx', 'clase.pdf', 'clase.mp4', 'clase.mov', 'CLASE.MP4']) {
  r = await api(s.sup1, 'POST', mat(C.a1), iniciar(nombre, 1_000_000));
  caso('CP-147', nombre, `Formato permitido ${nombre}`, 'Pasa validación (503)', r, almacen(r));
}
for (const nombre of ['clase.docx', 'malware.exe', 'clase.pdf.exe', 'sin-extension', 'clase.mkv']) {
  r = await api(s.sup1, 'POST', mat(C.a1), iniciar(nombre, 1_000_000));
  caso('CP-147', nombre, `Formato no permitido ${nombre}`, '400 Formato no permitido', r, r.status === 400 && /Formato/.test(msg(r)));
}

// ---- CP-158 · permisos y aislamiento ----
r = await api(s.trab, 'GET', mat(C.a1));
caso('CP-158', 'a', 'Trabajador lista materiales', '403', r, r.status === 403);
r = await api(s.trab, 'POST', mat(C.a1), iniciar('t.pdf', 1000));
caso('CP-158', 'b', 'Trabajador inicia una subida', '403', r, r.status === 403);
r = await api(s.sup2, 'GET', mat(C.a1));
caso('CP-158', 'c', 'Supervisor A2 lista material del curso de A1', '404 (no tiene acceso)', r, r.status === 404);
r = await api(s.sup2, 'POST', mat(C.a1), iniciar('ajeno.pdf', 1000));
caso('CP-158', 'd', 'Supervisor A2 sube a un curso de A1', '404', r, r.status === 404);
r = await api(s.adminA, 'GET', mat(C.a1));
caso('CP-158', 'e', 'Admin A lista material del curso de su supervisor', '200', r, r.status === 200);
r = await api(s.adminB, 'GET', mat(C.a1));
caso('CP-158', 'f', 'Admin B (otra empresa) lista material de la empresa A', '404', r, r.status === 404);
r = await api(s.adminB, 'GET', `${mat(C.a1)}/${MAT}`);
caso('CP-158', 'g', 'Admin B consulta un material de la empresa A', '404', r, r.status === 404);
r = await api(s.adminB, 'GET', `${mat(C.b)}/${MAT}`);
caso('CP-158', 'h', 'Admin B usa su curso con el id de material de A', '404', r, r.status === 404);
r = await api(s.adminB, 'POST', `${mat(C.a1)}/${MAT}/cancelar`);
caso('CP-158', 'i', 'Admin B cancela un material de la empresa A', '404', r, r.status === 404);
r = await api(s.su, 'GET', mat(C.a1));
caso('CP-158', 'j', 'Superadmin lista materiales de un curso de empresa', '403', r, r.status === 403);
r = await api(s.adminA, 'POST', mat(C.rev), iniciar('rev.pdf', 1000));
caso('CP-158', 'k', 'Subir material a un curso En revisión', '409', r, r.status === 409);
r = await api(s.adminA, 'GET', mat(C.rev));
caso('CP-158', 'l', 'Consultar material de un curso En revisión', '200 (solo lectura)', r, r.status === 200);
r = await api(s.adminA, 'POST', mat(C.obs), iniciar('obs.pdf', 1000));
caso('CP-158', 'm', 'Subir material a un curso Observado', 'Pasa validación (503)', r, almacen(r));
r = await api('', 'GET', mat(C.a1));
caso('CP-158', 'n', 'Sin sesión', '401', r, r.status === 401);

// ---- CP-159 · no se exponen datos internos de S3 ----
r = await api(s.sup1, 'GET', mat(C.a1));
const m = r.body?.materiales?.find(x => x.id === MAT);
caso('CP-159', 'a', 'La respuesta pública no expone claveS3, uploadId ni lease', 'Sin claveS3/uploadId/lease*', r, !!m && !('claveS3' in m) && !('uploadId' in m) && !('leaseToken' in m) && !JSON.stringify(r.body).includes('empresas/'));
r = await api(s.sup1, 'POST', `${mat(C.a1)}/${MAT}/partes/0`);
caso('CP-159', 'b', 'Firmar la parte 0', '400 número de parte inválido', r, r.status === 400);
r = await api(s.sup1, 'POST', `${mat(C.a1)}/${MAT}/partes/2`);
caso('CP-159', 'c', 'Firmar una parte mayor al total', '400', r, r.status === 400);

// Restaurar límite de A para no contaminar otras pruebas
await api(s.su, 'PATCH', `/empresas/${EMP_A}/limite-material`, { maxArchivoBytes: 1_000_000_000 });

const resumen = { fecha: new Date().toISOString(), base, total: resultados.length, aprobados: resultados.filter(x => x.resultado === 'Aprobado').length };
resumen.fallidos = resumen.total - resumen.aprobados;
writeFileSync(salida, JSON.stringify({ resumen, resultados }, null, 2));
console.log(JSON.stringify(resumen));
