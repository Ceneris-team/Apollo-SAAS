import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { basename, join } from 'node:path';

/** HU-57 / DEF-94: logos de empresa en disco local y en S3 para que sobrevivan al worker. */

export const LOGOS_DIR = join(process.cwd(), 'uploads', 'logos');
export const LOGOS_URL = '/api/uploads/logos';

/** Nombre de archivo seguro del logo a partir de su URL pública. */
export function archivoLogo(logoUrl: string) {
  const archivo = basename(logoUrl.split(/[?#]/)[0]);
  return /^[\w.-]+\.(png|svg)$/i.test(archivo) ? archivo : null;
}

/** URL del logo (HT-08: `/api/uploads/logos/<archivo>`) → ruta en disco, sin salir de LOGOS_DIR. */
export function rutaLogo(logoUrl: string) {
  const archivo = archivoLogo(logoUrl);
  return archivo ? join(LOGOS_DIR, archivo) : null;
}

function configS3() {
  // El worker de certificados lee el logo desde aqui: debe ser el MISMO bucket
  // que usa almacen.ts (S3_MATERIALES_BUCKET), no otro.
  const Bucket = process.env.S3_MATERIALES_BUCKET?.trim() || process.env.S3_BUCKET?.trim();
  const region = (process.env.AWS_REGION || process.env.S3_REGION)?.trim();
  if (!Bucket || !region) return null;
  return {
    Bucket,
    region,
    endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  };
}

function cliente(config: NonNullable<ReturnType<typeof configS3>>) {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
  });
}

/**
 * El logo se guarda bajo `empresas/`, el unico prefijo donde el usuario IAM
 * puede escribir (igual que los materiales y los PDF de certificados). El
 * nombre del archivo es `<empresaId>.<ext>`, asi que la carpeta sale de ahi.
 */
export function claveLogo(archivo: string) {
  const empresaId = archivo.replace(/\.[^.]+$/, '');
  return `empresas/${empresaId}/logos/${archivo}`;
}

function esNoEncontrado(error: unknown) {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404;
}

/** Guarda el logo en S3 si está configurado; devuelve false cuando se usa solo disco local. */
export async function guardarLogoEnS3(archivo: string, contenido: Buffer) {
  const config = configS3();
  if (!config) return false;
  await cliente(config).send(
    new PutObjectCommand({
      Bucket: config.Bucket,
      Key: claveLogo(archivo),
      Body: contenido,
      ContentType: archivo.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png',
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );
  return true;
}

/**
 * Lee el logo desde S3. Devuelve null si no hay S3 configurado o si el objeto no
 * existe; otros errores (red, permisos) se propagan para reintentar la generación.
 */
export async function leerLogoDeS3(archivo: string): Promise<Buffer | null> {
  const config = configS3();
  if (!config) return null;
  try {
    const respuesta = await cliente(config).send(
      new GetObjectCommand({ Bucket: config.Bucket, Key: claveLogo(archivo) }),
    );
    return Buffer.from(await respuesta.Body!.transformToByteArray());
  } catch (error) {
    if (esNoEncontrado(error)) return null;
    throw error;
  }
}
