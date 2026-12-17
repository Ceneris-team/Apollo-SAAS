import { Controller, Get, NotFoundException, Param, Res, StreamableFile } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Response } from 'express';
import { Publico } from '../auth/decoradores';
import { LOGOS_DIR, archivoLogo, leerLogoDeS3 } from './logos';

/**
 * DEF-94: sirve el logo desde disco o, si la tarea actual no tiene el archivo
 * (reinicio/redeploy en contenedores), lo recupera de S3.
 */
@Publico()
@Controller('uploads/logos')
export class LogosController {
  @Get(':archivo')
  async obtener(@Param('archivo') nombre: string, @Res({ passthrough: true }) res: Response) {
    const archivo = archivoLogo(nombre);
    if (!archivo || archivo !== nombre) throw new NotFoundException('Logo no encontrado');
    let contenido: Buffer | null = null;
    try {
      contenido = await readFile(join(LOGOS_DIR, archivo));
    } catch {
      contenido = await leerLogoDeS3(archivo);
    }
    if (!contenido) throw new NotFoundException('Logo no encontrado');
    res.setHeader(
      'Content-Type',
      archivo.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'image/png',
    );
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(contenido);
  }
}
