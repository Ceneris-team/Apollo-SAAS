import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Param,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from '@apollo/schemas';
import { Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { reportarError } from '../observabilidad/reportar';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenCertificados, hashPdf } from './almacen';

export type EstadoDescarga =
  { listo: true; pdf: Buffer } | { listo: false; estado: 'PENDIENTE' | 'ERROR' };

/** HU-57 (APO-261): entrega el PDF guardado del certificado. */
@Injectable()
export class PdfCertificadoService {
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenCertificados,
  ) {}

  async descargar(s: UsuarioSesion, codigo: string): Promise<EstadoDescarga> {
    if (!z.string().uuid().safeParse(codigo).success)
      throw new NotFoundException('Certificado no encontrado');
    if (
      s.rol !== 'SUPERADMIN' &&
      (!s.empresaId || !['ADMINISTRADOR_EMPRESA', 'TRABAJADOR'].includes(s.rol))
    )
      throw new ForbiddenException();
    // Mismo alcance que el documento: el titular, el administrador de su empresa o el superadmin.
    const certificado = await this.db.certificado.findFirst({
      where: {
        codigo,
        ...(s.rol !== 'SUPERADMIN' ? { empresaId: s.empresaId! } : {}),
        ...(s.rol === 'TRABAJADOR' ? { usuarioId: s.id } : {}),
      },
      select: { id: true, estadoPdf: true, pdfClave: true, pdfSha256: true, empresaId: true },
    });
    if (!certificado) throw new NotFoundException('Certificado no encontrado');
    if (certificado.estadoPdf !== 'GENERADO' || !certificado.pdfClave)
      return { listo: false, estado: certificado.estadoPdf === 'ERROR' ? 'ERROR' : 'PENDIENTE' };

    const pdf = await this.almacen.leer(certificado.pdfClave);
    // CA2: si el archivo no coincide con el hash registrado al emitirlo, no se entrega.
    if (hashPdf(pdf) !== certificado.pdfSha256) {
      reportarError(new Error('El PDF del certificado no coincide con su hash'), {
        etapa: 'certificado_integridad',
        certificado_id: certificado.id,
        empresa_id: certificado.empresaId,
      });
      throw new InternalServerErrorException(
        'No se pudo comprobar la integridad del certificado. El equipo ya fue avisado.',
      );
    }
    return { listo: true, pdf };
  }
}

@Controller('certificados')
export class PdfCertificadoController {
  constructor(private readonly pdf: PdfCertificadoService) {}

  /**
   * 200 con el PDF si ya se generó; 202 con `{ estado }` mientras se genera
   * (o si falló y se está reintentando o requiere revisión).
   */
  @Get(':codigo/pdf')
  @Roles('TRABAJADOR', 'ADMINISTRADOR_EMPRESA', 'SUPERADMIN')
  async descargar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('codigo') codigo: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const resultado = await this.pdf.descargar(s, codigo);
    res.setHeader('Cache-Control', 'private, no-store');
    if (!resultado.listo) {
      res.status(202);
      return { estado: resultado.estado };
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="certificado-${codigo}.pdf"`);
    return new StreamableFile(resultado.pdf);
  }
}
