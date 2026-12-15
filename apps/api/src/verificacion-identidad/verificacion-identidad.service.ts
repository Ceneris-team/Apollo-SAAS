import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import { MSJ_SIN_PERMISO } from '../auth/mensajes';
import type { EnvioIdentidad } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type EnvioRevisado = Pick<EnvioIdentidad, 'usuarioId' | 'version' | 'enviadoEn'>;
type DecisionIdentidad = { estado: 'APROBADA' } | { estado: 'RECHAZADA'; motivoRechazo: string };

function alcanceVerificacion(sesion: UsuarioSesion) {
  if (!sesion.empresaId) throw new ForbiddenException(MSJ_SIN_PERMISO);
  const trabajador = { empresaId: sesion.empresaId, rol: 'TRABAJADOR' as const };
  if (sesion.rol === 'ADMINISTRADOR_EMPRESA') return trabajador;
  if (sesion.rol === 'SUPERVISOR' && sesion.sedeId) {
    return { ...trabajador, sedeId: sesion.sedeId };
  }
  throw new ForbiddenException(MSJ_SIN_PERMISO);
}

function validarDecision(decision: DecisionIdentidad) {
  if (decision.estado === 'APROBADA') return { estado: decision.estado, motivoRechazo: null };
  if (decision.estado !== 'RECHAZADA') throw new BadRequestException('Decisión no válida.');
  const motivo = decision.motivoRechazo;
  if (typeof motivo !== 'string' || !motivo.trim()) {
    throw new BadRequestException('Indica el motivo del rechazo para el trabajador.');
  }
  return { estado: decision.estado, motivoRechazo: motivo.trim() };
}

@Injectable()
export class VerificacionIdentidadService {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(sesion: UsuarioSesion, envio: EnvioRevisado, decision: DecisionIdentidad) {
    const trabajador = alcanceVerificacion(sesion);
    const resultado = validarDecision(decision);
    const { usuarioId, version, enviadoEn } = envio;
    if (
      !usuarioId ||
      !version ||
      !(enviadoEn instanceof Date) ||
      !Number.isFinite(enviadoEn.getTime())
    ) {
      throw new BadRequestException('Identifica el envío que revisaste.');
    }
    const clave = { empresaId: trabajador.empresaId, usuarioId, version };
    const alcance = { ...clave, consentimiento: { usuario: trabajador } };
    return this.prisma.$transaction(async (tx) => {
      // HU-60 conserva la clave al reenviar. La fecha distingue las fotos que vio el revisor.
      const { count } = await tx.envioIdentidad.updateMany({
        where: { ...alcance, estado: 'PENDIENTE', enviadoEn },
        data: resultado,
      });
      if (!count) {
        const visible = await tx.envioIdentidad.findFirst({
          where: alcance,
          select: { usuarioId: true },
        });
        if (!visible) throw new NotFoundException('No se encontró el envío de identidad.');
        throw new ConflictException('Este envío cambió o ya fue revisado. Actualiza la bandeja.');
      }
      return tx.verificacionIdentidad.create({
        data: { ...clave, enviadoEn, ...resultado, verificadoPorId: sesion.id },
        select: { estado: true, motivoRechazo: true, verificadoPorId: true, verificadoEn: true },
      });
    });
  }
}
