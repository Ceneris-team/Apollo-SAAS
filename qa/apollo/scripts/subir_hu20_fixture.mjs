// QA HU-20 (APO-97) · crea el bucket local (LocalStack S3) y sube los archivos del fixture a las claves de la BD.
// Uso (desde apps/api, para resolver @aws-sdk): node ../../qa/apollo/scripts/subir_hu20_fixture.mjs <carpeta-fixtures>
// Variables: S3_MATERIALES_BUCKET, AWS_REGION, AWS_ENDPOINT_URL_S3 y credenciales de prueba de LocalStack.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(join(process.cwd(), 'package.json'));
const { S3Client, CreateBucketCommand, PutObjectCommand, HeadBucketCommand } = require('@aws-sdk/client-s3');

const dir = process.argv[2];
const Bucket = process.env.S3_MATERIALES_BUCKET;
const s3 = new S3Client({ region: process.env.AWS_REGION });
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(1), B = id(2);
const archivos = [
  [A, 201, 301, 'pdf', 'qa-hu20-detalle-12.pdf'],
  [A, 201, 302, 'pptx', 'qa-50-diapositivas.pptx'],
  [A, 201, 303, 'ppt', 'qa-50-diapositivas.ppt'],
  [A, 201, 304, 'pdf', 'fixture-pdf-danado.pdf'],
  [A, 202, 311, 'pdf', 'qa-hu20-detalle-12.pdf'],
  [B, 204, 341, 'pdf', 'qa-hu20-detalle-12.pdf'],
];
try { await s3.send(new HeadBucketCommand({ Bucket })); } catch { await s3.send(new CreateBucketCommand({ Bucket })); console.log('bucket creado', Bucket); }
for (const [empresa, curso, mat, ext, archivo] of archivos) {
  const Key = `empresas/${empresa}/capacitaciones/${id(curso)}/${id(mat)}.${ext}`;
  await s3.send(new PutObjectCommand({ Bucket, Key, Body: readFileSync(join(dir, archivo)) }));
  console.log('subido', Key.replace(/[0-9a-f-]{36}/g, (u) => u.slice(-3)), '←', archivo);
}
