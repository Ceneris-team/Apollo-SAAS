import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DELEGATES } from './prisma.service';

/**
 * Toda tabla con RLS debe estar en DELEGATES. Si falta, PrismaService no fija
 * `app.empresa_id` / `app.is_platform` para sus consultas y, con el rol
 * restringido de la API (sin BYPASSRLS ni dueño de las tablas), no ven filas.
 * En local no se nota porque la API suele conectarse con el superusuario.
 */
const PRISMA = join(__dirname, '..', '..', 'prisma');

function tablasConRls() {
  const carpeta = join(PRISMA, 'migrations');
  const tablas = new Set<string>();
  for (const migracion of readdirSync(carpeta, { withFileTypes: true })) {
    if (!migracion.isDirectory()) continue;
    const sql = readFileSync(join(carpeta, migracion.name, 'migration.sql'), 'utf8');
    for (const [, tabla] of sql.matchAll(
      /ALTER TABLE\s+"?(\w+)"?\s+(?:ENABLE|FORCE) ROW LEVEL SECURITY/gi,
    ))
      tablas.add(tabla);
  }
  return tablas;
}

/** tabla (@@map) → delegado de Prisma (nombre del modelo en camelCase). */
function delegadosPorTabla() {
  const esquema = readFileSync(join(PRISMA, 'schema.prisma'), 'utf8');
  const mapa = new Map<string, string>();
  for (const [, modelo, cuerpo] of esquema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const tabla = /@@map\("(\w+)"\)/.exec(cuerpo)?.[1] ?? modelo;
    mapa.set(tabla, modelo[0].toLowerCase() + modelo.slice(1));
  }
  return mapa;
}

test('toda tabla con RLS consulta dentro del contexto de la empresa', () => {
  const delegados = delegadosPorTabla();
  const tablas = [...tablasConRls()];
  expect(tablas).toEqual(expect.arrayContaining(['certificados', 'firmantes_certificado']));
  const faltan = tablas
    .filter((tabla) => delegados.has(tabla))
    .filter((tabla) => !DELEGATES.has(delegados.get(tabla)!));
  expect(faltan).toEqual([]);
});
