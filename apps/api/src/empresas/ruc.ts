/**
 * APO-2: reglas del RUC y del subdominio que van más allá del formato.
 * Copia en packages/shared/src/dtos/empresa.dto.ts para la pantalla: mantener iguales.
 */

const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Dígito verificador del RUC (módulo 11 de SUNAT) para 11 dígitos. */
export function rucValido(ruc: string): boolean {
  if (!/^\d{11}$/.test(ruc)) return false;
  const suma = PESOS_RUC.reduce((total, peso, i) => total + peso * Number(ruc[i]), 0);
  const verificador = (11 - (suma % 11)) % 10;
  return verificador === Number(ruc[10]);
}

/**
 * Subdominios que usa la plataforma o que se prestan a suplantación: no se
 * pueden asignar a una empresa.
 */
export const SUBDOMINIOS_RESERVADOS: ReadonlySet<string> = new Set([
  'admin',
  'administrador',
  'api',
  'app',
  'apollo',
  'assets',
  'auth',
  'blog',
  'cdn',
  'dashboard',
  'dev',
  'docs',
  'ftp',
  'help',
  'imap',
  'localhost',
  'login',
  'mail',
  'ns1',
  'ns2',
  'panel',
  'pop',
  'qa',
  'root',
  'smtp',
  'soporte',
  'sso',
  'staging',
  'static',
  'status',
  'superadmin',
  'support',
  'test',
  'webmail',
  'www',
]);

export const MSJ_RUC_INVALIDO = 'El RUC no es válido: revisa el dígito verificador';
export const MSJ_SUBDOMINIO_RESERVADO = 'El subdominio está reservado por la plataforma';
