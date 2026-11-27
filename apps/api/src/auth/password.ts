import * as bcrypt from 'bcryptjs';
import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

const MEMORY_KIB = 19_456;
const ITERATIONS = 2;
const PARALLELISM = 1;
const HASH_LENGTH = 32;

export function hashPassword(password: string) {
  const salt = randomBytes(16);
  return derive(
    password,
    salt,
    MEMORY_KIB,
    ITERATIONS,
    PARALLELISM,
    HASH_LENGTH,
  ).then(
    (hash) =>
      `$argon2id$v=19$m=${MEMORY_KIB},t=${ITERATIONS},p=${PARALLELISM}$${salt.toString('base64').replace(/=+$/, '')}$${hash.toString('base64').replace(/=+$/, '')}`,
  );
}

/**
 * Hashes creados antes de HU-06 (bcrypt). Se siguen aceptando para que nadie
 * pierda el acceso; al entrar con éxito se vuelven a guardar con argon2id.
 */
export function esHashAntiguo(encoded: string) {
  return /^\$2[aby]\$\d{2}\$/.test(encoded);
}

export async function verifyPassword(password: string, encoded: string) {
  if (esHashAntiguo(encoded)) return bcrypt.compare(password, encoded);
  const parsed =
    /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+={0,2})\$([A-Za-z0-9+/]+={0,2})$/.exec(
      encoded,
    );
  if (!parsed) return false;
  const [, memory, iterations, parallelism, salt64, hash64] = parsed;
  const expected = Buffer.from(hash64, 'base64');
  const actual = await derive(
    password,
    Buffer.from(salt64, 'base64'),
    Number(memory),
    Number(iterations),
    Number(parallelism),
    expected.length,
  );
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function derive(
  password: string,
  salt: Buffer,
  memory: number,
  passes: number,
  parallelism: number,
  tagLength: number,
) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: Buffer.from(password),
        nonce: salt,
        memory,
        passes,
        parallelism,
        tagLength,
      },
      (error, hash) => (error ? reject(error) : resolve(hash)),
    );
  });
}
