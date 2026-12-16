import { Controller, Get, Header, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Alcances, Roles, UsuarioActual, type UsuarioSesion } from '../auth/decoradores';
import { CierreCursoService } from './cierre-curso.service';

@Roles('ADMINISTRADOR_EMPRESA', 'SUPERADMIN')
@Alcances({ ADMINISTRADOR_EMPRESA: 'EMPRESA', SUPERADMIN: 'PLATAFORMA' })
@Controller('capacitaciones/:cursoId/intentos')
export class IntentosCursoController {
  constructor(private readonly cierre: CierreCursoService) {}

  @Get()
  listar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Query('empresa', new ParseUUIDPipe({ optional: true })) empresaId?: string,
    @Query('q') q?: string,
  ) {
    return this.cierre.trabajadores(s, cursoId, typeof q === 'string' ? q : '', empresaId);
  }

  @Get('resultados')
  resultados(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Query('pagina') pagina?: string,
    @Query('empresa', new ParseUUIDPipe({ optional: true })) empresaId?: string,
  ) {
    const numero = typeof pagina === 'string' ? Number(pagina) : 1;
    return this.cierre.resultados(s, cursoId, Number.isSafeInteger(numero) ? numero : 1, empresaId);
  }

  @Post(':usuarioId/reactivar')
  reactivar(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query('empresa', new ParseUUIDPipe({ optional: true })) empresaId?: string,
  ) {
    return this.cierre.reactivar(s, cursoId, usuarioId, empresaId);
  }

  @Get(':usuarioId/recalcular-nota')
  @Header('Cache-Control', 'private, no-store')
  recalcularNota(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query('empresa', new ParseUUIDPipe({ optional: true })) empresaId?: string,
  ) {
    return this.cierre.recalcularNota(s, cursoId, usuarioId, empresaId);
  }

  /** HU-54 CA2: habilita un intento más a quien agotó los suyos sin aprobar. */
  @Post(':usuarioId/intento-adicional')
  habilitarIntento(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query('empresa', new ParseUUIDPipe({ optional: true })) empresaId?: string,
  ) {
    return this.cierre.habilitarIntento(s, cursoId, usuarioId, empresaId);
  }

  @Post(':usuarioId/reemitir-certificado')
  reemitir(
    @UsuarioActual() s: UsuarioSesion,
    @Param('cursoId', ParseUUIDPipe) cursoId: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query('empresa', new ParseUUIDPipe({ optional: true })) empresaId?: string,
  ) {
    return this.cierre.reemitir(s, cursoId, usuarioId, empresaId);
  }
}
