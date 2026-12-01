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

/**
 * Candidatos en orden de preferencia para "Juan Carlos" "Pérez Rojas":
 * jperez, jperezr, juan.perez, jperez2, jperez3, ...
 */
export function* candidatosUsuario(nombres: string, apellidos: string): Generator<string> {
  const [nombre = ''] = normalizar(nombres).split(/\s+/);
  const [apellido1 = '', apellido2 = ''] = normalizar(apellidos).split(/\s+/);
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
