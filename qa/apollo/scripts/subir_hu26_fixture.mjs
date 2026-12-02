// QA HU-26 (APO-124) · sube los videos del fixture al S3 local con las claves de la BD.
// Uso (desde apps/api, para resolver @aws-sdk): node ../../qa/apollo/scripts/subir_hu26_fixture.mjs <carpeta-fixtures>
// Variables: S3_MATERIALES_BUCKET, AWS_REGION, AWS_ENDPOINT_URL_S3 y credenciales de prueba del S3 local.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(join(process.cwd(), 'package.json'));
const { S3Client, CreateBucketCommand, PutObjectCommand, HeadBucketCommand } = require('@aws-sdk/client-s3');

const dir = process.argv[2];
const Bucket = process.env.S3_MATERIALES_BUCKET;
const s3 = new S3Client({ region: process.env.AWS_REGION });
const id = (n) => `26260000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(1), B = id(2);
const MP4 = 'qa-hu26-reloj-120s.mp4', MOV = 'qa-hu26-reloj-30s.mov';
const archivos = [
  [A, 201, 301, 'mp4', MP4], [A, 201, 302, 'mov', MOV], [A, 202, 311, 'mp4', MP4], [A, 203, 321, 'mp4', MP4],
  [B, 204, 341, 'mp4', MP4], [A, 205, 351, 'mp4', MP4], [A, 208, 381, 'mp4', MP4], [A, 209, 391, 'mp4', MP4], [A, 209, 392, 'mov', MOV],
];
try { await s3.send(new HeadBucketCommand({ Bucket })); } catch { await s3.send(new CreateBucketCommand({ Bucket })); console.log('bucket creado', Bucket); }
for (const [empresa, curso, mat, ext, archivo] of archivos) {
  const Key = `empresas/${empresa}/capacitaciones/${id(curso)}/${id(mat)}.${ext}`;
  await s3.send(new PutObjectCommand({ Bucket, Key, Body: readFileSync(join(dir, archivo)), ContentType: ext === 'mov' ? 'video/quicktime' : 'video/mp4' }));
  console.log('subido', Key.replace(/[0-9a-f-]{36}/g, (u) => u.slice(-3)), '←', archivo);
}
