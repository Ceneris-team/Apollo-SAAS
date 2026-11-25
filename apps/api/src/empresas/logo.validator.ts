import { BadRequestException } from '@nestjs/common';

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

const PNG_FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Contenido activo que no aceptamos en un SVG (se sirve desde nuestro dominio). */
const SVG_PELIGROSO =
  /<script|<foreignobject|\son[a-z]+\s*=|javascript:|<iframe|<embed|<object/i;

export type ExtensionLogo = 'png' | 'svg';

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
    throw new BadRequestException('El logo no puede superar los 2 MB');
  }

  const contenido = archivo.buffer;
  if (contenido.subarray(0, 8).equals(PNG_FIRMA)) {
    return 'png';
  }

  const texto = contenido.toString('utf8');
  if (/<svg[\s>]/i.test(texto.slice(0, 4096))) {
    if (SVG_PELIGROSO.test(texto)) {
      throw new BadRequestException(
        'El SVG contiene scripts o contenido activo no permitido',
      );
    }
    return 'svg';
  }

  throw new BadRequestException('El logo debe ser una imagen PNG o SVG');
}
