import { BadRequestException } from '@nestjs/common';

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const MSJ_LOGO_MUY_GRANDE = 'El logo no puede superar los 2 MB';
export const MSJ_SVG_ACTIVO =
  'El SVG contiene scripts o contenido activo no permitido';

const PNG_FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Contenido activo que no aceptamos en un SVG (se sirve desde nuestro dominio). */
const SVG_PELIGROSO =
  /<script|<foreignobject|\son[a-z]+\s*=|<iframe|<embed|<object/i;

/** Esquemas de URL que ejecutan código (se buscan sin espacios ni controles). */
const ESQUEMA_PELIGROSO = /javascript:|vbscript:|data:text\/html/i;

/** Entidades con nombre que pueden usarse para disfrazar un esquema o etiqueta. */
const ENTIDADES: Record<string, string> = {
  colon: ':',
  tab: '\t',
  newline: '\n',
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
  sol: '/',
  lpar: '(',
  rpar: ')',
  equals: '=',
};

export type ExtensionLogo = 'png' | 'svg';

function desdeCodigo(n: number, original: string): string {
  return Number.isInteger(n) && n >= 0 && n <= 0x10ffff
    ? String.fromCodePoint(n)
    : original;
}

/**
 * Decodifica entidades (&#58; &#x3a; &colon;) como lo haría el navegador
 * antes de interpretar un atributo. Se repite para cubrir dobles
 * codificaciones como "&amp;#58;".
 */
export function decodificarEntidades(texto: string): string {
  let actual = texto;
  for (let vuelta = 0; vuelta < 5; vuelta += 1) {
    const siguiente = actual.replace(
      /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);?/gi,
      (entidad: string, cuerpo: string) => {
        const c = cuerpo.toLowerCase();
        if (c.startsWith('#x'))
          return desdeCodigo(parseInt(c.slice(2), 16), entidad);
        if (c.startsWith('#'))
          return desdeCodigo(parseInt(c.slice(1), 10), entidad);
        return ENTIDADES[c] ?? entidad;
      },
    );
    if (siguiente === actual) break;
    actual = siguiente;
  }
  return actual;
}

/** ¿El SVG tiene contenido activo, una vez leído como lo leería el navegador? */
export function tieneContenidoActivo(svg: string): boolean {
  const decodificado = decodificarEntidades(svg);
  // El navegador ignora tabs, saltos de línea y caracteres de control dentro
  // de "java\tscript:", así que se quitan antes de buscar el esquema.
  // eslint-disable-next-line no-control-regex
  const compacto = decodificado.replace(/[\u0000- ]+/g, '');
  return SVG_PELIGROSO.test(decodificado) || ESQUEMA_PELIGROSO.test(compacto);
}

/**
 * Valida el logo por su contenido real (no por la extensión ni el mimetype
 * que manda el navegador). Devuelve la extensión con la que se guardará.
 */
export function validarLogo(
  archivo: Express.Multer.File | undefined,
): ExtensionLogo {
  if (!archivo) {
    throw new BadRequestException('El logo es obligatorio');
  }
  if (archivo.size > LOGO_MAX_BYTES) {
    throw new BadRequestException(MSJ_LOGO_MUY_GRANDE);
  }

  const contenido = archivo.buffer;
  if (contenido.subarray(0, 8).equals(PNG_FIRMA)) {
    return 'png';
  }

  const texto = contenido.toString('utf8');
  if (/<svg[\s>]/i.test(texto.slice(0, 4096))) {
    if (tieneContenidoActivo(texto)) {
      throw new BadRequestException(MSJ_SVG_ACTIVO);
    }
    return 'svg';
  }

  throw new BadRequestException('El logo debe ser una imagen PNG o SVG');
}
