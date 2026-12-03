/** 3 a 50 caracteres: minúsculas, números, punto, guion y guion bajo; empieza y termina en letra o número. */
export const USUARIO_REGEX = /^[a-z0-9](?:[a-z0-9._-]{1,48})[a-z0-9]$/;

/** "Pérez Ñaupari" → "perez naupari": sin tildes, ñ → n, solo [a-z0-9 ]. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
}

/** Partículas que forman parte del apellido: «De la Cruz», «Del Río», «San Martín». */
const PARTICULAS = new Set([
  'de',
  'del',
  'la',
  'las',
  'los',
  'y',
  'san',
  'da',
  'das',
  'do',
  'dos',
  'van',
  'von',
]);

/**
 * Apellidos ya agrupados: "De la Cruz Huamán" → ["delacruz", "huaman"] y
 * "Ortega y Gasset Pérez" → ["ortegaygasset", "perez"]. Las partículas se
 * unen a la palabra siguiente y la «y» además une el apellido anterior.
 */
export function apellidosAgrupados(apellidos: string): string[] {
  const grupos: string[] = [];
  let prefijo = '';
  let unirConAnterior = false;
  for (const palabra of normalizar(apellidos).split(/\s+/).filter(Boolean)) {
    if (palabra === 'y' && grupos.length > 0 && !prefijo) {
      unirConAnterior = true;
      continue;
    }
    if (PARTICULAS.has(palabra)) {
      prefijo += palabra;
      continue;
    }
    const apellido = `${prefijo}${palabra}`;
    prefijo = '';
    if (unirConAnterior) grupos[grupos.length - 1] += `y${apellido}`;
    else grupos.push(apellido);
    unirConAnterior = false;
  }
  // Partículas sueltas al final («Pérez de»): se conservan antes que perderlas.
  if (prefijo) grupos.push(prefijo);
  return grupos;
}

/**
 * Candidatos en orden de preferencia para "Juan Carlos" "Pérez Rojas":
 * jperez, jperezr, juan.perez, jperez2, jperez3, ...
 */
export function* candidatosUsuario(nombres: string, apellidos: string): Generator<string> {
  const [nombre = ''] = normalizar(nombres).split(/\s+/);
  const [apellido1 = '', apellido2 = ''] = apellidosAgrupados(apellidos);
  const base = `${nombre.charAt(0)}${apellido1}`.slice(0, 45) || 'usuario';
  const relleno = (u: string) => (u.length >= 3 ? u : u.padEnd(3, '0'));

  const vistos = new Set<string>();
  const fijos = [
    base,
    `${base}${apellido2.charAt(0)}`,
    nombre && apellido1 ? `${nombre}.${apellido1}`.slice(0, 50) : base,
  ];
  for (const c of fijos.map(relleno)) {
    if (!vistos.has(c)) {
      vistos.add(c);
      yield c;
    }
  }
  for (let n = 2; ; n++) yield relleno(`${base}${n}`);
}

/** Primer candidato que no esté en `ocupados`. */
export function elegirUsuarioLibre(
  nombres: string,
  apellidos: string,
  ocupados: Set<string>,
): string {
  for (const candidato of candidatosUsuario(nombres, apellidos)) {
    if (!ocupados.has(candidato)) return candidato;
  }
  /* istanbul ignore next */ throw new Error('inalcanzable');
}
