// QA HU-20 R3 · genera un PDF de 101 diapositivas 16:9, lo sube al S3 local y lo agrega al curso 201 (CP-822).
// Uso (desde apps/api): PLAYWRIGHT_PATH=... node ../../qa/apollo/scripts/subir_hu20_r3_largo.mjs <carpeta-fixtures>
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const paginas = 101, dir = resolve(process.argv[2]), archivo = join(dir, 'qa-hu20-largo-101.pdf');
const html = `<style>@page{size:1280px 720px;margin:0}body{margin:0;font-family:Arial}section{width:1280px;height:720px;page-break-after:always;padding:48px;box-sizing:border-box}h1{font-size:52px}p{margin:6px 0}</style>` +
  Array.from({ length: paginas }, (_, i) => `<section><h1>Diapositiva ${i + 1} de ${paginas}</h1>${[16, 12, 9, 7, 5].map((t) => `<p style="font-size:${t}px">${t} px · Antes de ingresar verifique arnés, línea de vida y punto de anclaje. ABCDEFGHIJ 0123456789</p>`).join('')}</section>`).join('');
const b = await chromium.launch({ channel: 'msedge' });
const p = await b.newPage();
await p.setContent(html);
await p.pdf({ path: archivo, width: '1280px', height: '720px', printBackground: true });
await b.close();
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const clave = `empresas/${id(1)}/capacitaciones/${id(201)}/${id(306)}.pdf`;
const cuerpo = readFileSync(archivo);
await new S3Client({ region: 'us-east-1', forcePathStyle: true }).send(new PutObjectCommand({ Bucket: 'apollo-qa-hu20', Key: clave, Body: cuerpo }));
const sql = `INSERT INTO materiales_capacitacion (id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, metadatos, render_estado, actualizado_en, empresa_id)
 VALUES ('${id(306)}','${id(201)}','${id(102)}',gen_random_uuid(),'Largo 101.pdf','pdf',${cuerpo.length},'["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]','${clave}','LISTO','{"paginas":101}','PENDIENTE',now(),'${id(1)}');
 INSERT INTO capsulas (id, capacitacion_id, material_id, creado_por_id, tipo, titulo, orden, contenido, actualizado_en, empresa_id)
 VALUES ('${id(507)}','${id(201)}','${id(306)}','${id(102)}','DIAPOSITIVAS','PDF largo 101',7,'{"desde":1,"hasta":101}',now(),'${id(1)}');`;
execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apo97_r3', '-v', 'ON_ERROR_STOP=1', '-q'], { input: sql });
console.log('subido y sembrado', cuerpo.length, 'B');
