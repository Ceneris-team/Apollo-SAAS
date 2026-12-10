import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * DEF-29 / DEF-30: clave con la que se comparan los nombres de sedes, áreas y
 * puestos. «Planta Lurín», «planta lurin» y « PLANTA  LURIN » son el mismo
 * nombre: sin tildes ni diéresis, la ñ como n, sin mayúsculas y sin espacios
 * de más.
 *
 * La base de datos usa exactamente la misma regla en la función SQL
 * `clave_catalogo(nombre)` (migración 20261210120000_catalogos_nombre_sin_tildes),
 * que respalda los índices únicos. La carga Excel busca con esta misma clave:
 * así nunca confunde dos nombres que la base de datos considere distintos.
 * Si cambian estas letras, hay que cambiarlas también en una migración nueva.
 */
export const LETRAS_CON_TILDE =
  'ÁÀÂÄÃÅĀĂĄÉÈÊËĒĔĖĘĚÍÌÎÏĨĪĬĮÓÒÔÖÕŌŎŐÚÙÛÜŨŪŬŮŰŲÝŸÑŃŅŇÇĆĈĊČŚŜŞŠŹŻŽĜĞĠĢĎĹĻĽŔŖŘŢŤ' +
  'áàâäãåāăąéèêëēĕėęěíìîïĩīĭįóòôöõōŏőúùûüũūŭůűųýÿñńņňçćĉċčśŝşšźżžĝğġģďĺļľŕŗřţť';
export const LETRAS_SIN_TILDE =
  'AAAAAAAAAEEEEEEEEEIIIIIIIIOOOOOOOOUUUUUUUUUUYYNNNNCCCCCSSSSZZZGGGGDLLLRRRTT' +
  'aaaaaaaaaeeeeeeeeeiiiiiiiioooooooouuuuuuuuuuyynnnncccccsssszzzggggdlllrrrtt';

const SIN_TILDE = new Map([...LETRAS_CON_TILDE].map((c, i) => [c, LETRAS_SIN_TILDE[i]]));

/** Igual que `clave_catalogo(nombre)` en SQL: normalize NFC, espacios, translate y lower. */
export function claveCatalogo(nombre: string) {
  return [...nombre.normalize('NFC')]
    .map((c) => SIN_TILDE.get(c) ?? c)
    .join('')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export type TablaCatalogo = 'sedes' | 'areas' | 'puestos';

/**
 * ¿Otro registro de la empresa ya usa ese nombre? Misma comparación que el índice
 * único (`clave_catalogo`), contando también los inactivos. `excepto`: el que se
 * está editando, que sí puede conservar su nombre.
 */
export async function nombreCatalogoOcupado(
  prisma: PrismaService,
  tabla: TablaCatalogo,
  empresaId: string,
  nombre: string,
  excepto?: string,
) {
  const filas = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM ${Prisma.raw(`"${tabla}"`)}
    WHERE "empresa_id" = ${empresaId}::uuid
      AND clave_catalogo("nombre") = clave_catalogo(${nombre})
      AND "id" IS DISTINCT FROM ${excepto ?? null}::uuid
    LIMIT 1`;
  return filas.length > 0;
}
