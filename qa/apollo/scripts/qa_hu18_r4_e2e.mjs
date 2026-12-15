// QA HU-18 (APO-88) ronda 4 · E2E con subida real contra S3 local (SeaweedFS) en Edge: 17 casos de la ronda 3 + re-testing de DEF-63 (CP-415), DEF-64 y DEF-65 (CP-416).
// Base propia: QA_DB (por defecto apo88_hu18_r4) con las migraciones, preparar_hu18_r2_fixture.sql y preparar_hu18_r4_fixture.sql; DATABASE_URL de apps/api/.env debe apuntar a ella.
// Uso (desde la raíz): PLAYWRIGHT_PATH=... JWT_ACCESS_SECRET=... node qa/apollo/scripts/qa_hu18_r4_e2e.mjs <fixtures> <evidencias> [CP...]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, copyFileSync, createWriteStream, statSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const [fix, out, ...solo] = process.argv.slice(2).map((a, i) => (i < 2 ? resolve(a) : a));
const reqApi = createRequire(resolve('apps/api/package.json'));
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH);
const { S3Client, CreateBucketCommand, HeadBucketCommand, PutBucketCorsCommand, ListObjectsV2Command, HeadObjectCommand } = reqApi('@aws-sdk/client-s3');
const cred = JSON.parse(readFileSync('qa/apollo/_local/hu20-s3/s3.json', 'utf8')).identities[0].credentials[0];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const SU = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_USUARIO="?([^"\r\n]*)/m)[1];
const BUCKET = 'apollo-qa-hu18', ENDPOINT = 'http://s3.localhost.localstack.cloud:4567';
const envS3 = { AWS_ACCESS_KEY_ID: cred.accessKey, AWS_SECRET_ACCESS_KEY: cred.secretKey, AWS_REGION: 'us-east-1', AWS_ENDPOINT_URL_S3: ENDPOINT, S3_MATERIALES_BUCKET: BUCKET };
Object.assign(process.env, envS3);
const WEB = 'http://localhost:4183';
const id = (n) => `18180000-0000-4000-8000-000000000${n}`;
const CURSO = id(201);
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', process.env.QA_DB ?? 'apo88_hu18_r4', '-Atc', q]).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const espera = async (url) => { for (let i = 0; i < 80; i++) { try { await fetch(url); return; } catch { await sleep(500); } } throw new Error('No responde ' + url); };

const logApi = createWriteStream(join(out, solo.length ? `api-s3-${solo.join('-')}.log` : 'api-s3.log'));
let procApi;
async function arrancarApi() {
  procApi = spawn(process.execPath, ['dist/main.js'], { cwd: 'apps/api', env: { ...process.env, ...envS3, PORT: '3118', RENDER_WORKER: 'false' } });
  procApi.stdout.pipe(logApi, { end: false }); procApi.stderr.pipe(logApi, { end: false });
  await espera('http://127.0.0.1:3118/api');
}
const pararApi = async () => { const fin = new Promise((r) => procApi.once('exit', r)); procApi.kill('SIGKILL'); await fin; };

// Proxy TCP entre el navegador/API y S3 local: permite cortar de verdad las conexiones (CP-148) y limitar la velocidad.
const { createServer, connect } = await import('node:net');
const proxy = { cortado: false, bps: 0, abiertos: new Set(), cortadas: 0 };
createServer((c) => {
  if (proxy.cortado) return c.destroy();
  const u = connect(4566, '127.0.0.1'); proxy.abiertos.add(c);
  const fin = () => { proxy.abiertos.delete(c); c.destroy(); u.destroy(); };
  c.on('error', fin).on('close', fin); u.on('error', fin).on('close', fin); u.pipe(c);
  c.on('data', (d) => { u.write(d); if (proxy.bps) { c.pause(); setTimeout(() => c.resume(), (d.length / proxy.bps) * 1000); } });
}).listen(4567, '127.0.0.1');
const cortarS3 = () => { proxy.cortado = true; proxy.cortadas = proxy.abiertos.size; for (const c of proxy.abiertos) c.destroy(); };

const s3 = new S3Client({ region: 'us-east-1' });
try { await s3.send(new HeadBucketCommand({ Bucket: BUCKET })); } catch { await s3.send(new CreateBucketCommand({ Bucket: BUCKET })); }
await s3.send(new PutBucketCorsCommand({ Bucket: BUCKET, CORSConfiguration: { CORSRules: [{ AllowedOrigins: [WEB], AllowedMethods: ['PUT'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'] }] } }));

sql(`delete from materiales_capacitacion where capacitacion_id='${CURSO}'`);
sql(`update empresas set max_archivo_bytes=5000000000 where id='${id('001')}'`); // el script de la ronda 1 deja la empresa A en 1 GB
await arrancarApi();
const vite = spawn(process.execPath, [resolve('apps/client/node_modules/vite/bin/vite.js'), 'preview', '--port', '4183', '--strictPort'], { cwd: 'apps/client', env: { ...process.env, APOLLO_API_URL: 'http://127.0.0.1:3118' } });
await espera(WEB);

const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const red = [];
ctx.on('request', (r) => {
  const u = new URL(r.url());
  if (['PUT', 'POST', 'PATCH'].includes(r.method())) red.push({ metodo: r.method(), host: u.host, ruta: u.pathname, parte: u.searchParams.get('partNumber'), cuerpo: Number(r.headers()['content-length'] ?? r.postDataBuffer()?.length ?? 0), t: Date.now() });
});
let page, cdp;
async function nuevaPagina() {
  page = await ctx.newPage();
  page.on('dialog', (d) => d.accept());
  cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
}
const velocidad = (bps) => cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 10, downloadThroughput: -1, uploadThroughput: bps });
const materiales = () => page.goto(`${WEB}/supervisor/capacitaciones/${CURSO}/materiales`).then(() => page.getByText('Archivos cargados').waitFor());
async function elegir(archivo) { await page.locator('#archivo-material').setInputFiles(archivo); }
const estadoBarra = () => page.evaluate(() => { const b = document.querySelector('progress'); return b ? { pct: b.value, texto: b.getAttribute('aria-label') } : null; });
const item = (nombre) => page.locator('li').filter({ hasText: nombre }).first();
const foto = (nombre) => page.screenshot({ path: join(out, `${nombre}.png`) });
async function hasta(fn, ms = 120000, paso = 150) { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('Tiempo agotado'); await sleep(paso); } }
const fila = (nombre) => sql(`select estado||'|'||coalesce(motivo,'')||'|'||coalesce(metadatos::text,'')||'|'||bytes from materiales_capacitacion where nombre='${nombre}' order by creado_en desc limit 1`).split('|');
const muestrasDe = async (hastaQue) => { const m = []; await hasta(async () => { const e = await estadoBarra(); if (e) m.push(e); return hastaQue(e, m); }); return m; };
async function final(nombre, ms = 120000) {
  const vistos = [];
  await hasta(async () => {
    await page.getByRole('button', { name: 'Actualizar materiales' }).click().catch(() => {});
    const e = fila(nombre)[0]; if (vistos.at(-1) !== e) vistos.push(e);
    return ['LISTO', 'ERROR'].includes(e);
  }, ms, 200);
  await item(nombre).getByText(/^(Listo|Error)$/).waitFor();
  return vistos;
}
const completado = () => page.getByText('Archivo recibido. El resultado').waitFor({ timeout: 900000 });

const resultados = [];
async function caso(cp, descripcion, fn) {
  if (solo.length && !solo.includes(cp)) return;
  const r = { cp, descripcion };
  try { Object.assign(r, await fn()); r.resultado = r.ok ? 'Aprobado' : 'Fallido'; }
  catch (e) { r.resultado = 'Error de ejecución'; r.detalle = e.message.split('\n')[0]; await foto(`error-${cp}`).catch(() => {}); }
  resultados.push(r); console.log(cp, r.resultado, JSON.stringify(r.obtenido ?? r.detalle));
  writeFileSync(join(out, `e2e-hu18${solo.length ? '-' + solo.join('-') : ''}.json`), JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
}
const copia = (origen, nombre) => { const d = join(fix, nombre); copyFileSync(join(fix, origen), d); return d; };
const subir = () => page.getByRole('button', { name: 'Iniciar subida' }).click();
const pcts = (m) => [...new Set(m.map((x) => x.pct))];

await nuevaPagina();
await page.goto(`${WEB}/login`);
await page.getByLabel('Subdominio de la empresa').fill('qa-hu18-a');
await page.getByLabel('Usuario', { exact: true }).fill('hu18.sup1.a');
await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/login')).catch(async (e) => { await foto('error-login'); console.log('LOGIN', (await page.locator('body').innerText()).slice(0, 600)); throw e; });
await materiales(); await foto('EV-CP-153-A_materiales-maximo-5gb');

async function subirYMedir(archivo, nombre, bps, captura) {
  await materiales(); await velocidad(bps); await elegir(archivo); await subir();
  let tomada = false;
  const m = await muestrasDe(async (e) => {
    if (captura && !tomada && e && e.pct >= 20 && e.pct < 95) { await foto(captura); tomada = true; }
    return !e && (await page.getByText('Archivo recibido. El resultado').count()) > 0;
  });
  await velocidad(-1);
  const estados = await final(nombre);
  return { porcentajes: pcts(m), estados, f: fila(nombre) };
}

await caso('CP-145', 'PDF: barra y porcentaje', async () => {
  const r = await subirYMedir(join(fix, 'clase.pdf'), 'clase.pdf', 1.5e6, 'EV-CP-145-A_barra-progreso-pdf');
  await foto('EV-CP-154-B_pdf-listo');
  const inter = r.porcentajes.filter((p) => p > 0 && p < 100);
  return { ok: inter.length >= 3 && r.f[0] === 'LISTO', obtenido: { porcentajes: r.porcentajes, estados: r.estados, metadatos: r.f[2] } };
});
await caso('CP-146', 'PPT, PPTX, MP4 y MOV con progreso', async () => {
  const o = {};
  for (const [n, bps] of [['clase.ppt', 1.5e5], ['clase.pptx', 4e3], ['clase.mp4', 2e6], ['clase.mov', 2e6]]) {
    const r = await subirYMedir(join(fix, n), n, bps, `EV-CP-146-A_barra-${n.split('.')[1]}`);
    o[n] = { porcentajes: r.porcentajes.filter((_, i, a) => i % Math.ceil(a.length / 6) === 0 || i === a.length - 1), muestras: r.porcentajes.length, final: r.f[0], motivo: r.f[1], metadatos: r.f[2] };
  }
  await materiales(); await foto('EV-CP-146-B_lista-formatos');
  return { ok: Object.values(o).every((x) => x.final === 'LISTO' && x.muestras >= 2), obtenido: o };
});
await caso('CP-148', 'Corte de red tras la 1.ª parte y recuperación', async () => {
  const a = copia('video-grande.mp4', 'corte.mp4');
  await materiales(); proxy.bps = 4e6; await elegir(a); const t0 = Date.now(); await subir();
  const confirmadas = () => red.filter((x) => x.metodo === 'PUT' && x.t >= t0).length;
  const antes = await hasta(async () => { const e = await estadoBarra(); return e && confirmadas() >= 2 && e.pct >= 28 ? e : null; });
  await ctx.setOffline(true); cortarS3(); const cortadas = proxy.cortadas;
  await sleep(8000);
  const durante = await estadoBarra(); await foto('EV-CP-148-A_sin-conexion');
  const enviadasEnCorte = confirmadas(); await sleep(8000);
  const sinAvance = await estadoBarra(); const putsDuranteCorte = confirmadas() - enviadasEnCorte;
  proxy.cortado = false; await ctx.setOffline(false); const t1 = Date.now();
  const m = await muestrasDe(async (e) => !e && (await page.getByText('Archivo recibido. El resultado').count()) > 0);
  proxy.bps = 0; await final('corte.mp4'); await foto('EV-CP-148-B_reanudado-listo');
  const tras = red.filter((x) => x.metodo === 'PUT' && x.t >= t1).map((x) => Number(x.parte));
  const minTras = Math.min(...m.map((x) => x.pct));
  return { ok: cortadas > 0 && /Sin conexión/.test(durante?.texto) && durante.pct > 0 && sinAvance.pct === durante.pct && putsDuranteCorte === 0 && minTras >= durante.pct && !tras.includes(1) && fila('corte.mp4')[0] === 'LISTO',
    obtenido: { antes, conexionesCortadas: cortadas, durante, a16s: sinAvance.pct, minimoTrasRecuperar: minTras, partesTrasRecuperar: tras, final: fila('corte.mp4')[0] } };
});
// La 1.ª parte (16,8 MB de 45,9) termina al 36,5 %: se pausa al 40 % para que ya esté confirmada.
await caso('CP-149', 'Pausar y reanudar', async () => {
  const a = copia('video-grande.mp4', 'pausa.mp4');
  await materiales(); await velocidad(4e6); await elegir(a); await subir();
  const antes = await hasta(async () => { const e = await estadoBarra(); return e && e.pct >= 40 ? e : null; });
  await page.getByRole('button', { name: 'Pausar' }).click();
  await page.getByText('Subida pausada').waitFor(); await foto('EV-CP-149-A_pausada');
  const t1 = Date.now();
  await page.getByRole('button', { name: 'Reanudar subida' }).click();
  const primera = await hasta(async () => { const e = await estadoBarra(); return e && e.pct > 0 ? e : null; }, 60000, 50);
  await completado(); await velocidad(-1); await final('pausa.mp4');
  const puts = red.filter((x) => x.metodo === 'PUT' && x.t >= t1).map((x) => Number(x.parte));
  return { ok: !puts.includes(1) && primera.pct >= 20 && fila('pausa.mp4')[0] === 'LISTO', obtenido: { alPausar: antes.pct, alReanudar: primera.pct, partesTrasReanudar: puts, final: fila('pausa.mp4')[0] } };
});
await caso('CP-150', 'Cerrar la página, reabrir y elegir el original', async () => {
  const a = copia('video-grande.mp4', 'cierre.mp4');
  await materiales(); await velocidad(4e6); await elegir(a); await subir();
  const antes = await hasta(async () => { const e = await estadoBarra(); return e && e.pct >= 45 ? e : null; });
  await page.close(); await nuevaPagina(); await materiales();
  await item('cierre.mp4').getByText('Subida pendiente').waitFor(); await foto('EV-CP-150-A_pendiente-al-reabrir');
  const pulsarReanudar = async (archivo) => {
    const fc = page.waitForEvent('filechooser');
    await item('cierre.mp4').getByRole('button', { name: 'Reanudar' }).click();
    await (await fc).setFiles(archivo);
    await page.getByRole('button', { name: 'Reanudar subida' }).click();
  };
  const otroDir = join(fix, 'otro'); (await import('node:fs')).mkdirSync(otroDir, { recursive: true });
  const buf = readFileSync(a); buf[buf.length - 1] ^= 1; writeFileSync(join(otroDir, 'cierre.mp4'), buf);
  await pulsarReanudar(join(otroDir, 'cierre.mp4'));
  await page.getByText('El archivo no coincide con la carga pendiente').waitFor({ timeout: 60000 }); await foto('EV-CP-150-B_archivo-distinto-rechazado');
  await materiales(); await velocidad(4e6);
  const t1 = Date.now(); await pulsarReanudar(a);
  const primera = await hasta(async () => { const e = await estadoBarra(); return e && e.pct > 0 ? e : null; }, 60000, 50);
  await foto('EV-CP-150-C_reanudando');
  await completado(); await velocidad(-1); await final('cierre.mp4');
  const puts = red.filter((x) => x.metodo === 'PUT' && x.t >= t1).map((x) => Number(x.parte));
  const filas = sql(`select count(*) from materiales_capacitacion where nombre='cierre.mp4'`);
  return { ok: !puts.includes(1) && primera.pct >= 20 && filas === '1' && fila('cierre.mp4')[0] === 'LISTO', obtenido: { alCerrar: antes.pct, alReanudar: primera.pct, partesTrasReanudar: puts, archivoDistinto: 'rechazado', registros: Number(filas), final: fila('cierre.mp4')[0] } };
});
await caso('CP-154', 'Procesando → Listo con metadatos', async () => {
  const a = copia('video-grande.mp4', 'estados.mp4');
  await materiales(); await elegir(a); await subir(); await completado();
  let visto = false; const vistos = [];
  await hasta(async () => {
    await page.getByRole('button', { name: 'Actualizar materiales' }).click().catch(() => {});
    const txt = await item('estados.mp4').locator('span').last().innerText().catch(() => '');
    const e = fila('estados.mp4')[0]; if (vistos.at(-1) !== e) vistos.push(e);
    if (!visto && (await item('estados.mp4').getByText('Procesando', { exact: true }).count())) { await foto('EV-CP-154-A_procesando'); visto = true; }
    return e === 'LISTO' || e === 'ERROR';
  }, 120000, 100);
  await item('estados.mp4').getByText('Listo', { exact: true }).waitFor();
  const f = fila('estados.mp4');
  return { ok: f[0] === 'LISTO' && /duracion/.test(f[2]), obtenido: { estadosEnBD: vistos, procesandoEnPantalla: visto, metadatos: f[2] } };
});
await caso('CP-155', 'Archivo renombrado → Error con motivo y reintento', async () => {
  await materiales(); await elegir(join(fix, 'renombrado.pdf')); await subir(); await completado();
  await final('renombrado.pdf'); await foto('EV-CP-155-A_error-con-motivo');
  const f = fila('renombrado.pdf');
  const enPantalla = await item('renombrado.pdf').getByText(f[1]).count();
  await item('renombrado.pdf').getByRole('button', { name: 'Reintentar verificación' }).click();
  await sleep(1000); const trasReintentar = fila('renombrado.pdf')[0];
  await final('renombrado.pdf');
  return { ok: f[0] === 'ERROR' && !!f[1] && enPantalla > 0 && trasReintentar !== 'ERROR' && fila('renombrado.pdf')[0] === 'ERROR', obtenido: { estado: f[0], motivo: f[1], trasReintentar, finalTrasReintento: fila('renombrado.pdf')[0] } };
});
await caso('CP-156', 'Reinicio de la API durante el procesamiento', async () => {
  const a = copia('video-grande.mp4', 'reinicio.mp4');
  await materiales(); await elegir(a);
  const resp = page.waitForResponse((r) => r.url().endsWith('/completar') && r.ok(), { timeout: 120000 });
  await subir(); await resp; await pararApi();
  const alCaer = fila('reinicio.mp4')[0];
  await arrancarApi();
  await hasta(() => fila('reinicio.mp4')[0] === 'LISTO', 90000, 1000);
  // Segundo escenario: la API cae a mitad del procesamiento y la reserva vence (se simula en la BD).
  await pararApi();
  sql(`update materiales_capacitacion set estado='PROCESANDO', lease_token=gen_random_uuid(), lease_hasta=now() - interval '1 minute' where nombre='reinicio.mp4'`);
  await arrancarApi();
  await hasta(() => fila('reinicio.mp4')[0] === 'LISTO', 90000, 1000);
  return { ok: true, obtenido: { estadoAlCaer: alCaer, finalTrasReinicio: 'LISTO', reservaVencida: 'recuperada → LISTO' } };
});
await caso('CP-157', 'Los bytes van del navegador a S3, no a la API', async () => {
  const puts = red.filter((x) => x.metodo === 'PUT');
  const hosts = [...new Set(puts.map((x) => x.host))];
  const aApi = red.filter((x) => x.host === 'localhost:4183' && x.ruta.startsWith('/api/capacitaciones'));
  const maxApi = Math.max(0, ...aApi.map((x) => x.cuerpo));
  const lista = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: `empresas/${id('001')}/capacitaciones/${CURSO}/` }));
  const enBd = new Map(sql(`select clave_s3||' '||bytes||' '||nombre from materiales_capacitacion where capacitacion_id='${CURSO}' and estado in ('LISTO','ERROR')`).split('\n').map((l) => { const [k, b, n] = l.split(' '); return [k, { b: Number(b), n }]; }));
  const objetos = [];
  for (const o of lista.Contents ?? []) {
    const bd = enBd.get(o.Key); if (!bd) continue;
    const h = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: o.Key }));
    objetos.push({ nombre: bd.n, clave: o.Key, bytesS3: o.Size, bytesBD: bd.b, sse: h.ServerSideEncryption });
  }
  writeFileSync(join(out, 'red-y-objetos.json'), JSON.stringify({ solicitudes: red, objetos }, null, 2));
  const ok = puts.length > 0 && hosts.every((h) => h.includes('s3.localhost.localstack.cloud:4567')) && maxApi < 200000 && objetos.length === enBd.size && objetos.every((o) => o.bytesS3 === o.bytesBD && o.sse === 'AES256');
  return { ok, obtenido: { PUT: puts.length, hostsPUT: hosts.map((h) => h.replace(BUCKET + '.', '<bucket>.')), mayorCuerpoHaciaLaApiBytes: maxApi, objetos: objetos.length, tamanosCoinciden: objetos.every((o) => o.bytesS3 === o.bytesBD), cifrado: [...new Set(objetos.map((o) => o.sse))] } };
});
await caso('CP-349', 'Modal del superadmin: 5000 MB se guarda, 5001 se rechaza', async () => {
  const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c2.newPage();
  await p.goto(`${WEB}/login`);
  await p.getByLabel('Subdominio de la empresa').fill('');
  await p.getByLabel('Usuario', { exact: true }).fill(SU);
  await p.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await p.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/login'));
  await p.goto(`${WEB}/superadmin/empresas`);
  const abrir = async () => {
    await p.locator('#buscar-empresas').fill('QA HU18 Empresa B');
    const f = p.locator('tr').filter({ hasText: 'QA HU18 Empresa B' });
    await f.locator('button').last().click();
    await p.getByText('Límite por archivo', { exact: true }).click();
    await p.waitForFunction(() => { const i = document.querySelector('#max-archivo'); return i && i.value !== '' && !i.disabled; });
  };
  await abrir();
  const inicial = await p.locator('#max-archivo').inputValue();
  await p.locator('#max-archivo').fill('5001');
  await p.getByRole('button', { name: 'Guardar límite' }).click();
  await sleep(700);
  const aviso = await p.evaluate(() => { const i = document.querySelector('#max-archivo'); return i ? i.validationMessage || document.querySelector('[role="alert"]')?.textContent : null; });
  await p.screenshot({ path: join(out, 'EV-CP-349-A_5001-rechazado.png') });
  const limite = () => Number(sql(`select max_archivo_bytes from empresas where id='${id('002')}'`));
  const tras5001 = limite();
  await p.locator('#max-archivo').fill('750');
  await p.getByRole('button', { name: 'Guardar límite' }).click(); await p.locator('#max-archivo').waitFor({ state: 'detached' });
  const tras750 = limite();
  await abrir(); await p.locator('#max-archivo').fill('5000');
  await p.screenshot({ path: join(out, 'EV-CP-349-B_5000-mb.png') });
  await p.getByRole('button', { name: 'Guardar límite' }).click(); await p.locator('#max-archivo').waitFor({ state: 'detached' });
  const tras5000 = limite();
  await c2.close();
  return { ok: inicial === '5000' && !!aviso && tras5001 === 5e9 && tras750 === 75e7 && tras5000 === 5e9, obtenido: { valorInicialMB: inicial, avisoCon5001: aviso, bytesTras5001: tras5001, bytesTras750: tras750, bytesTras5000: tras5000 } };
});

await caso('CP-159', 'URL firmada, integridad y acceso al objeto', async () => {
  const crypto = await import('node:crypto');
  const datos = Buffer.from('%PDF-1.7 contenido original QA'), sha = crypto.createHash('sha256').update(datos).digest('base64');
  const base = `${WEB}/api/capacitaciones/${CURSO}/materiales`;
  const ini = await (await ctx.request.post(base, { data: { clienteId: crypto.randomUUID(), nombre: 'firma.pdf', bytes: datos.length, hashes: [sha] } })).json();
  const firma = await (await ctx.request.post(`${base}/${ini.id}/partes/1`)).json();
  const u = new URL(firma.url);
  const put = async (url, cuerpo) => (await fetch(url, { method: 'PUT', body: cuerpo, headers: { 'x-amz-checksum-sha256': firma.checksum } })).status;
  const alterado = Buffer.from(datos); alterado[alterado.length - 1] ^= 1;
  const mala = new URL(firma.url); mala.searchParams.set('X-Amz-Signature', '0'.repeat(64));
  const o = { expiraSegundos: Number(u.searchParams.get('X-Amz-Expires')), checksumFirmado: u.searchParams.get('X-Amz-SignedHeaders').includes('x-amz-checksum-sha256'), secretoEnUrl: [...u.searchParams].some(([k, v]) => k !== 'X-Amz-Credential' && v.includes(cred.secretKey)), parametros: [...u.searchParams.keys()],
    putFirmaAlterada: await put(mala, datos), putContenidoAlterado: await put(firma.url, alterado), putCorrecto: await put(firma.url, datos), lecturaAnonima: (await fetch(u.origin + u.pathname)).status };
  await ctx.request.post(`${base}/${ini.id}/cancelar`);
  return { ok: o.expiraSegundos === 300 && o.checksumFirmado && !o.secretoEnUrl && o.putFirmaAlterada >= 400 && o.putContenidoAlterado >= 400 && o.putCorrecto === 200 && o.lecturaAnonima === 403, obtenido: o };
});
async function grande(nombre, captura) {
  await materiales(); await elegir(join(fix, nombre)); const t0 = Date.now(); await subir();
  await hasta(async () => { const e = await estadoBarra(); return e && e.pct >= 20 ? e : null; }, 900000, 200); await foto(captura + '-A_subiendo');
  await completado(); const tSubida = Math.round((Date.now() - t0) / 1000);
  const estados = await final(nombre, 900000); await foto(captura + '-B_resultado');
  const f = fila(nombre);
  return { estado: f[0], motivo: f[1], metadatos: f[2], bytes: Number(f[3]), partes: red.filter((x) => x.metodo === 'PUT' && x.t >= t0).length, estados, segundosSubida: tSubida };
}
await caso('CP-350', 'Video de 2,2 GB: sube y queda Listo', async () => { const o = await grande('video-2gb.mp4', 'EV-CP-350'); return { ok: o.estado === 'LISTO' && o.bytes > 2 ** 31, obtenido: o }; });
await caso('CP-351', 'PDF válido de 2,2 GB: sube y queda Listo', async () => { const o = await grande('manual-2gb.pdf', 'EV-CP-351'); return { ok: o.estado === 'LISTO' && o.bytes > 2 ** 31, obtenido: o }; });
// Ronda 3 (DEF-39): PPTX y PPT de más de 2 GiB por el flujo real, y un documento dañado grande.
await caso('CP-412', 'PPTX de 2,2 GB con video: sube y queda Listo', async () => { const o = await grande('presentacion-2gb.pptx', 'EV-CP-412'); return { ok: o.estado === 'LISTO' && o.bytes > 2 ** 31, obtenido: o }; });
await caso('CP-413', 'PPT de 2,2 GB: sube y queda Listo', async () => { const o = await grande('presentacion-2gb.ppt', 'EV-CP-413'); return { ok: o.estado === 'LISTO' && o.bytes > 2 ** 31, obtenido: o }; });
await caso('CP-414', 'PDF dañado de 300 MB: Error con motivo en español', async () => {
  const o = await grande('pdf-startxref-roto-300mb.pdf', 'EV-CP-414');
  return { ok: o.estado === 'ERROR' && /^El PDF/.test(o.motivo) && !/[Ff]ile size|GiB|Error:/.test(o.motivo), obtenido: o };
});
// Ronda 4 · re-testing: DEF-63 (bomba ZIP pequeña), DEF-64 (singular) y DEF-65 (tamaño distinto de cero).
await caso('CP-415', 'PPTX de 5 MB que declara 5 GB descomprimidos (bomba ZIP): Error', async () => {
  const n = 'pptx-bomba-5gb.pptx'; await materiales(); await elegir(join(fix, n)); await subir(); await completado();
  const estados = await final(n); await item(n).scrollIntoViewIfNeeded(); await foto('EV-CP-415-A_bomba-zip'); const f = fila(n);
  const motivoEnPantalla = f[1] ? await item(n).getByText(f[1]).count() : 0;
  return { ok: f[0] === 'ERROR' && /descomprimido/.test(f[1]) && motivoEnPantalla > 0, obtenido: { motivoEnPantalla: motivoEnPantalla > 0, estado: f[0], motivo: f[1], metadatos: f[2], bytes: Number(f[3]), estados } };
});
await caso('CP-416', 'Conteo en singular: «1 página» y «1 diapositiva»', async () => {
  for (const n of ['una-pagina.pdf', 'una-diapositiva.pptx']) { await materiales(); await elegir(join(fix, n)); await subir(); await completado(); await final(n); }
  await materiales();
  const linea = async (n) => (await item(n).innerText()).match(/[\d.,]+ (?:GB|MB|KB|bytes)[^\n]*/)?.[0] ?? '';
  const t = { pdf: await linea('una-pagina.pdf'), pptx: await linea('una-diapositiva.pptx'), bytesPptx: 1731 };
  await item('una-pagina.pdf').scrollIntoViewIfNeeded(); await foto('EV-CP-416-A_singular');
  return { ok: /· 1 página(\s|$)/.test(t.pdf) && /· 1 diapositiva(\s|$)/.test(t.pptx) && /^2 KB/.test(t.pptx) && /^300 KB/.test(t.pdf), obtenido: t };
});
// DEF-40: tamaño redondeado a 2 decimales (es-PE) en la lista, al seleccionar y durante la subida.
await caso('CP-352', 'Tamaño redondeado en la lista, la selección y el progreso', async () => {
  await materiales(); await page.getByText('Archivos cargados').scrollIntoViewIfNeeded();
  const lista = {};
  for (const n of ['video-2gb.mp4', 'manual-2gb.pdf', 'presentacion-2gb.pptx', 'presentacion-2gb.ppt', 'clase.pdf']) {
    lista[n] = (await item(n).innerText().catch(() => '')).match(/[\d.,]+\s*(GB|MB)/)?.[0] ?? null;
  }
  await item('video-2gb.mp4').scrollIntoViewIfNeeded(); await foto('EV-CP-352-A_lista-tamanos');
  await elegir(join(fix, 'video-2gb.mp4'));
  const seleccion = (await page.locator('#archivo-material').locator('xpath=ancestor::section[1]').innerText()).match(/·\s*([\d.,]+\s*GB)/)?.[1] ?? null;
  await foto('EV-CP-352-B_seleccion');
  await velocidad(4e7); await subir();
  const prog = await hasta(async () => { const t = await page.getByText(/ de [\d.,]+ GB$/).first().innerText().catch(() => null); return t && /^[\d.,]+ (GB|MB) de/.test(t) && !t.startsWith('0 ') ? t : null; }, 120000, 200);
  await foto('EV-CP-352-C_progreso');
  await page.getByRole('button', { name: /cancelar/i }).first().click().catch(() => {});
  await velocidad(-1);
  const textos = [...Object.values(lista), seleccion, ...prog.split(' de ')];
  const ok = textos.every((t) => t && !/\d[.,]\d{3,}/.test(t)) && lista['video-2gb.mp4'] === '2.2 GB' && seleccion === '2.2 GB';
  return { ok, obtenido: { lista, seleccion, progreso: prog } };
});

// Solo si se piden por nombre: hallazgos fuera de los criterios de HU-18 (DEF-110, de HU-19; OBS-101, de HU-23).
if (solo.includes('DEF-110')) await caso('DEF-110', 'Modal de cápsulas con un PDF de 1 página', async () => {
  const n = 'una-pagina.pdf'; await materiales(); await elegir(join(fix, n)); await subir(); await completado(); await final(n);
  await page.goto(`${WEB}/supervisor/capacitaciones/${CURSO}/capsulas`);
  await page.getByRole('button', { name: /(agregar|nueva|crear).*cápsula/i }).first().click();
  await page.getByRole('button', { name: /^Diapositivas/ }).click();
  await page.locator('#capsula-material').waitFor();
  const t = await page.getByText(/^El archivo tiene/).innerText({ timeout: 10000 }); await page.getByText(/^El archivo tiene/).scrollIntoViewIfNeeded(); await foto('EV-DEF-110_capsula-1-paginas');
  return { ok: t === 'El archivo tiene 1 página', obtenido: t };
});
if (solo.includes('OBS-101')) await caso('OBS-101', 'Materiales cuando falla solo GET /paquete-ia (500 simulado en el navegador)', async () => {
  await page.route('**/paquete-ia', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Error interno simulado por QA' }) }));
  await page.goto(`${WEB}/supervisor/capacitaciones/${CURSO}/materiales`); await sleep(3000);
  const zona = await page.locator('#archivo-material').count(), lista = await page.getByText('Archivos cargados').count();
  await foto('EV-OBS-101_materiales-sin-paquete-ia'); await page.unroute('**/paquete-ia');
  return { ok: zona > 0 && lista > 0, obtenido: { zonaDeSubida: zona > 0, listaDeArchivos: lista > 0 } };
});

await browser.close(); vite.kill(); await pararApi(); logApi.end();
const ok = resultados.filter((r) => r.resultado === 'Aprobado').length;
console.log(`${ok}/${resultados.length} aprobados`);
process.exit(0);
