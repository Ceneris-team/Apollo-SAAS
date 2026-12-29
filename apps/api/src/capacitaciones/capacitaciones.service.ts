import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CrearCapacitacion } from '@apollo/schemas';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../auth/decoradores';
import { ESTADOS_EDITABLES, estadosConfigurables, filtroCapacitacion } from './acceso';
@Injectable()
export class CapacitacionesService {
  constructor(private readonly prisma: PrismaService) {}
  private empresa(sesion: UsuarioSesion) {
    if (!sesion.empresaId || !['ADMINISTRADOR_EMPRESA', 'SUPERVISOR'].includes(sesion.rol)) {
      throw new ForbiddenException('No tienes permiso para gestionar capacitaciones');
    }
    return sesion.empresaId;
  }
  listar(sesion: UsuarioSesion) {
    if (sesion.rol === 'TRABAJADOR') {
      if (!sesion.empresaId) {
        throw new ForbiddenException('No tienes permiso para consultar capacitaciones');
      }
      return this.prisma.capacitacion.findMany({
        omit: { observacionesRevision: true, publicadaPorId: true, publicadaEn: true },
        where: {
          empresaId: sesion.empresaId,
          estado: 'PUBLISHED',
          OR: [
            {
              asignacionesDirectas: { some: { empresaId: sesion.empresaId, usuarioId: sesion.id } },
            },
            {
              asignaciones: {
                some: {
                  puesto: {
                    empresaId: sesion.empresaId,
                    usuarios: { some: { id: sesion.id, empresaId: sesion.empresaId } },
                  },
                },
              },
            },
          ],
        },
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      });
    }

    const empresaId = this.empresa(sesion);
    return this.prisma.capacitacion.findMany({
      where: {
        empresaId,
        ...(sesion.rol === 'SUPERVISOR' ? { creadoPorId: sesion.id } : {}),
      },
      // HU-12: el administrador distingue lo que le envían sus supervisores.
      include: {
        creadoPor: { select: { nombres: true, apellidos: true, rol: true } },
        _count: { select: { preguntas: { where: { capsulaId: null } } } },
      },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
    });
  }

  /** HU-29: consumo real registrado por el AiGateway para esta capacitación. */
  async consumoIa(sesion: UsuarioSesion, id: string) {
    const curso = await this.prisma.capacitacion.findFirst({
      where: filtroCapacitacion(sesion, id),
      select: { id: true, titulo: true },
    });
    if (!curso) throw new NotFoundException('No se encontró la capacitación.');

    const usos = await this.prisma.usoIaModelo.findMany({
      where: { empresaId: this.empresa(sesion), capacitacionId: curso.id },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        generacionId: true,
        propuestaId: true,
        proveedor: true,
        modelo: true,
        operacion: true,
        tokensEntrada: true,
        tokensSalida: true,
        tokensCacheLectura: true,
        tokensCacheEscritura: true,
        costoUsd: true,
        creadoEn: true,
      },
    });
    const generaciones = usos.map((uso) => {
      const tokensEntrada = uso.tokensEntrada;
      const tokensSalida = uso.tokensSalida;
      const tokensCacheLectura = uso.tokensCacheLectura;
      const tokensCacheEscritura = uso.tokensCacheEscritura;
      return {
        id: uso.id,
        generacionId: uso.generacionId,
        propuestaId: uso.propuestaId,
        proveedor: uso.proveedor,
        modelo: uso.modelo,
        operacion: uso.operacion,
        tokensEntrada,
        tokensSalida,
        tokensCacheLectura,
        tokensCacheEscritura,
        tokensTotales: tokensEntrada + tokensSalida + tokensCacheLectura + tokensCacheEscritura,
        costoEstimadoUsd: Number(uso.costoUsd),
        creadoEn: uso.creadoEn.toISOString(),
      };
    });
    const totales = generaciones.reduce(
      (suma, uso) => ({
        llamadas: suma.llamadas + 1,
        tokensEntrada: suma.tokensEntrada + uso.tokensEntrada,
        tokensSalida: suma.tokensSalida + uso.tokensSalida,
        tokensCacheLectura: suma.tokensCacheLectura + uso.tokensCacheLectura,
        tokensCacheEscritura: suma.tokensCacheEscritura + uso.tokensCacheEscritura,
        tokensTotales: suma.tokensTotales + uso.tokensTotales,
        costoEstimadoUsd: suma.costoEstimadoUsd + uso.costoEstimadoUsd,
      }),
      {
        llamadas: 0,
        tokensEntrada: 0,
        tokensSalida: 0,
        tokensCacheLectura: 0,
        tokensCacheEscritura: 0,
        tokensTotales: 0,
        costoEstimadoUsd: 0,
      },
    );
    totales.costoEstimadoUsd = Number(totales.costoEstimadoUsd.toFixed(12));
    return { capacitacion: curso, generaciones, totales };
  }

  crear(sesion: UsuarioSesion, dto: CrearCapacitacion) {
    const empresaId = this.empresa(sesion);
    const creada = this.prisma.capacitacion.create({
      data: {
        empresaId,
        creadoPorId: sesion.id,
        estado: 'DRAFT',
        titulo: dto.titulo,
        descripcion: dto.descripcion,
        categoria: dto.categoria,
        duracionMinutos: dto.duracionMinutos,
        notaMinima: dto.notaMinima ?? 11,
        intentos: dto.intentos,
      },
    });
    if (!dto.propuestaId) return creada;
    return creada.then(async (capacitacion) => {
      await this.prisma.usoIaModelo.updateMany({
        where: { empresaId, propuestaId: dto.propuestaId, usuarioId: sesion.id },
        data: { capacitacionId: capacitacion.id },
      });
      return capacitacion;
    });
  }

  /**
   * HU-12 (CA1) / DEF-167: el creador corrige los datos de la ficha (título,
   * descripción, categoría y duración) mientras la capacitación sea editable.
   * El supervisor solo toca las que creó (lo aplica `filtroCapacitacion`).
   */
  async editar(
    sesion: UsuarioSesion,
    id: string,
    dto: {
      titulo?: string;
      descripcion?: string;
      categoria?: string;
      duracionMinutos?: number;
    },
  ) {
    const where = filtroCapacitacion(sesion, id);
    // DEF-167: es un PATCH; se guardan solo los campos enviados.
    const data = {
      ...(dto.titulo !== undefined ? { titulo: dto.titulo } : {}),
      ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion } : {}),
      ...(dto.categoria !== undefined ? { categoria: dto.categoria } : {}),
      ...(dto.duracionMinutos !== undefined ? { duracionMinutos: dto.duracionMinutos } : {}),
    };
    if (!Object.keys(data).length) throw new BadRequestException('No enviaste ningún cambio.');
    const actualizado = await this.prisma.capacitacion.updateMany({
      where: { ...where, estado: { in: [...ESTADOS_EDITABLES] } },
      data,
    });
    if (actualizado.count) return data;
    if (!(await this.prisma.capacitacion.findFirst({ where, select: { id: true } })))
      throw new NotFoundException('No se encontró la capacitación.');
    throw new ConflictException('Solo puedes editar capacitaciones en borrador u observadas.');
  }

  /**
   * HU-53: `preguntasEvaluacion` sin enviar no cambia; null deja la cantidad sin configurar.
   * HU-54: `intentos` y `esperaIntentosHoras` sin enviar no cambian.
   * HU-12 / DEF-197: el administrador también la configura con el curso en revisión,
   * porque es el pendiente que debe resolver antes de publicar lo que le envía el
   * supervisor (el supervisor no llega aquí: el endpoint es solo del administrador).
   */
  async evaluar(
    sesion: UsuarioSesion,
    id: string,
    notaMinima: number,
    preguntasEvaluacion?: number | null,
    reintentos: {
      intentos?: number;
      esperaIntentosHoras?: number;
      tiempoExamenMinutos?: number | null;
    } = {},
  ) {
    if (sesion.rol !== 'ADMINISTRADOR_EMPRESA') throw new ForbiddenException();
    const where = { id, empresaId: this.empresa(sesion) };
    const data = {
      notaMinima,
      ...(preguntasEvaluacion !== undefined ? { preguntasEvaluacion } : {}),
      ...(reintentos.tiempoExamenMinutos !== undefined
        ? { tiempoExamenMinutos: reintentos.tiempoExamenMinutos }
        : {}),
      ...(reintentos.intentos !== undefined ? { intentos: reintentos.intentos } : {}),
      ...(reintentos.esperaIntentosHoras !== undefined
        ? { esperaIntentosHoras: reintentos.esperaIntentosHoras }
        : {}),
    };
    const actualizado = await this.prisma.capacitacion.updateMany({
      where: { ...where, estado: { in: [...estadosConfigurables(sesion.rol)] } },
      data,
    });
    if (actualizado.count) return data;
    if (!(await this.prisma.capacitacion.findFirst({ where, select: { id: true } })))
      throw new NotFoundException('No se encontró la capacitación.');
    throw new ConflictException(
      'Solo puedes actualizar la evaluación de capacitaciones en borrador, observadas o en revisión.',
    );
  }
}
