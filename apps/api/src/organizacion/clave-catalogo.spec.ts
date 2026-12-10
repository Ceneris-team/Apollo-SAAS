import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { claveCatalogo, LETRAS_CON_TILDE, LETRAS_SIN_TILDE } from './clave-catalogo';
import { claveNombre } from '../usuarios/carga/columnas';

describe('DEF-29 / DEF-30: clave de nombres de sedes, áreas y puestos', () => {
  it('ignora tildes, ñ, mayúsculas y espacios de más', () => {
    expect(claveCatalogo('Planta Lurín')).toBe(claveCatalogo('Planta Lurin'));
    expect(claveCatalogo('Producción')).toBe(claveCatalogo('PRODUCCION'));
    expect(claveCatalogo('  Almacén   Cañete ')).toBe('almacen canete');
    expect(claveCatalogo('Pingüino')).toBe('pinguino');
  });

  it('trata igual la tilde precompuesta y la combinada (NFC y NFD)', () => {
    const precompuesta = 'Lur\u00edn';
    const combinada = 'Luri\u0301n';
    expect(claveCatalogo(precompuesta)).toBe('lurin');
    expect(claveCatalogo(combinada)).toBe('lurin');
  });

  it('distingue nombres que de verdad son distintos', () => {
    expect(claveCatalogo('Planta Norte')).not.toBe(claveCatalogo('Planta Sur'));
    expect(claveCatalogo('Sede 1')).not.toBe(claveCatalogo('Sede 10'));
  });

  it('cada letra con tilde tiene su letra base', () => {
    expect([...LETRAS_CON_TILDE]).toHaveLength([...LETRAS_SIN_TILDE].length);
    [...LETRAS_CON_TILDE].forEach((c, i) => {
      expect(c.normalize('NFD')[0]).toBe(LETRAS_SIN_TILDE[i]);
    });
  });

  it('la carga Excel busca con la misma clave que el índice único', () => {
    expect(claveNombre).toBe(claveCatalogo);
  });

  it('la función SQL clave_catalogo() usa las mismas letras', () => {
    const sql = readFileSync(
      join(
        __dirname,
        '../../prisma/migrations/20261210120000_catalogos_nombre_sin_tildes/migration.sql',
      ),
      'utf8',
    );
    expect(sql).toContain(`'${LETRAS_CON_TILDE}'`);
    expect(sql).toContain(`'${LETRAS_SIN_TILDE}'`);
    expect(sql).toContain(`normalize(nombre, NFC)`);
    expect(sql).toMatch(/CREATE UNIQUE INDEX "sedes_empresa_id_nombre_key".*clave_catalogo/);
    expect(sql).toMatch(/CREATE UNIQUE INDEX "areas_empresa_id_nombre_key".*clave_catalogo/);
    expect(sql).toMatch(/CREATE UNIQUE INDEX "puestos_empresa_id_nombre_key".*clave_catalogo/);
  });
});
