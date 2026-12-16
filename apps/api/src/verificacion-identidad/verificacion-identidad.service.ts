import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { validarMotivoRechazoIdentidad } from '@apollo/schemas';
import type { UsuarioSesion } from '../auth/decoradores';
import { versionConsentimiento } from '../auth/consentimiento-biometrico';
import { AlmacenFotosIdentidad } from '../auth/almacen-fotos-identidad';
import { bloquearEmisionCertificados, emitirCertificadosRetenidos } from '../certificados/emision';
import type { FOTOS_IDENTIDAD } from '../auth/fotos-identidad';
import { MSJ_SIN_PERMISO } from '../auth/mensajes';
import { bloquearDatosIdentidad, requiereNuevoEnvio } from '../auth/vigencia-identidad';
import type { EnvioIdentidad, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { palabrasNombre } from '../usuarios/dto/buscar-usuarios.dto';
import type { BandejaIdentidadDto } from './verificacion-identidad.dto';
import { comprobarEnlaceFoto, firmarFoto } from './enlace-foto';

type EnvioRevisado = Pick<EnvioIdentidad, 'usuarioId' | 'version' | 'enviadoEn'>;
type CampoFoto = (typeof FOTOS_IDENTIDAD)[number];
type DecisionIdentidad = { estado: 'APROBADA' } | { estado: 'RECHAZADA'; motivoRechazo: string };

const datosBandeja = {
  usuarioId: true,
  version: true,
  enviadoEn: true,
  estado: true,
  versionDatos: true,
  consentimiento: {
    select: {
      usuario: {
        select: {
          nombres: true,
          apellidos: true,
          tipoDocumento: true,
          numeroDocumento: true,
          versionDatosIdentidad: true,
          sede: { select: { id: true, nombre: true } },
        },
      },
    },
  },
} satisfies Prisma.EnvioIdentidadSelect;

function presentar({
  consentimiento,
  usuarioId,
  version,
  enviadoEn,
  estado,
  versionDatos,
}: Prisma.EnvioIdentidadGetPayload<{ select: typeof datosBandeja }>) {
  const { versionDatosIdentidad, ...persona } = consentimiento.usuario;
  return {
    usuarioId,
    version,
    enviadoEn,
    estado,
    ...persona,
    ...(requiereNuevoEnvio({ estado, versionDatos }, versionDatosIdentidad)
      ? { requiereNuevoEnvio: true }
      : {}),
  };
}

function busqueda(q?: string): Prisma.UsuarioWhereInput {
  if (!q) return {};
  const palabras = palabrasNombre(q);
  if (!palabras.length) throw new BadRequestException('Escribe un nombre o número de documento.');
  const documento = { numeroDocumento: { contains: q.toUpperCase() } };
  if (/^\d+$/.test(q)) return documento;
  const nombre = { AND: palabras.map((p) => ({ busqueda: { contains: p } })) };
  return /^[a-z0-9]+$/i.test(q) ? { OR: [nombre, documento] } : nombre;
}

function alcanceVerificacion(sesion: UsuarioSesion) {
  if (!sesion.empresaId) throw new ForbiddenException(MSJ_SIN_PERMISO);
  const trabajador = { empresaId: sesion.empresaId, rol: 'TRABAJADOR' as const };
  if (sesion.rol === 'ADMINISTRADOR_EMPRESA') return trabajador;
  if (sesion.rol === 'SUPERVISOR' && sesion.sedeId) {
    return { ...trabajador, sedeId: sesion.sedeId };
  }
  throw new ForbiddenException(MSJ_SIN_PERMISO);
}

function envioVisible(sesion: UsuarioSesion, envio: EnvioRevisado) {
  const trabajador = alcanceVerificacion(sesion);
  return {
    empresaId: trabajador.empresaId,
    usuarioId: envio.usuarioId,
    version: envio.version,
    enviadoEn: envio.enviadoEn,
    consentimiento: { usuario: trabajador },
  };
}

function referenciaFoto(
  empresaId: string,
  sesion: UsuarioSesion,
  envio: EnvioRevisado,
  campo: CampoFoto,
) {
  return [
    empresaId,
    sesion.id,
    envio.usuarioId,
    envio.version,
    envio.enviadoEn.toISOString(),
    campo,
  ];
}

function validarDecision(decision: DecisionIdentidad) {
  if (decision.estado === 'APROBADA') return { estado: decision.estado, motivoRechazo: null };
  if (decision.estado !== 'RECHAZADA') throw new BadRequestException('Decisión no válida.');
  const { texto, error } = validarMotivoRechazoIdentidad(decision.motivoRechazo);
  if (error) throw new BadRequestException(error);
  return { estado: decision.estado, motivoRechazo: texto };
}

@Injectable()
export class VerificacionIdentidadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly almacen: AlmacenFotosIdentidad = new AlmacenFotosIdentidad(),
  ) {}

  async listar(sesion: UsuarioSesion, { q, estado, pagina, tamano }: BandejaIdentidadDto) {
    const trabajador = alcanceVerificacion(sesion);
    const where: Prisma.EnvioIdentidadWhereInput = {
      empresaId: trabajador.empresaId,
      estado,
      consentimiento: { usuario: { ...trabajador, ...busqueda(q) } },
    };
    return this.prisma.$transaction(async (tx) => {
      const total = await tx.envioIdentidad.count({ where });
      const envios = await tx.envioIdentidad.findMany({
        where,
        orderBy: [{ enviadoEn: 'desc' }, { usuarioId: 'asc' }, { version: 'asc' }],
        skip: (pagina - 1) * tamano,
        take: tamano,
        select: datosBandeja,
      });
      return {
        items: envios.map(presentar),
        total,
        pagina,
        tamano,
        paginas: Math.ceil(total / tamano),
      };
    });
  }

  async detalle(sesion: UsuarioSesion, envio: EnvioRevisado) {
    const registro = await this.prisma.envioIdentidad.findFirst({
      where: envioVisible(sesion, envio),
      select: {
        ...datosBandeja,
        motivoRechazo: true,
        verificaciones: {
          where: { enviadoEn: envio.enviadoEn },
          select: {
            verificadoEn: true,
            verificadoPor: { select: { id: true, nombres: true, apellidos: true } },
          },
        },
      },
    });
    if (!registro) throw new NotFoundException('No se encontró el envío de identidad.');
    return {
      ...presentar(registro),
      motivoRechazo: registro.motivoRechazo,
      verificacion: registro.verificaciones[0] ?? null,
    };
  }

  async enlaceFoto(sesion: UsuarioSesion, envio: EnvioRevisado, campo: CampoFoto) {
    const where = envioVisible(sesion, envio);
    const registro = await this.prisma.envioIdentidad.findFirst({
      where,
      select: { usuarioId: true },
    });
    if (!registro) throw new NotFoundException('No se encontró el envío de identidad.');
    return firmarFoto(referenciaFoto(where.empresaId, sesion, envio, campo));
  }

  async foto(sesion: UsuarioSesion, envio: EnvioRevisado, campo: CampoFoto, token: string) {
    const where = envioVisible(sesion, envio);
    comprobarEnlaceFoto(referenciaFoto(where.empresaId, sesion, envio, campo), token);
    const registro = await this.prisma.envioIdentidad.findFirst({
      where,
      select: {
        objetoId: true,
        anverso: campo === 'anverso',
        reverso: campo === 'reverso',
        selfie: campo === 'selfie',
      },
    });
    if (!registro) throw new NotFoundException('No se encontró el envío de identidad.');
    const contenido = registro.objetoId
      ? await this.almacen.obtener(where, registro.objetoId, campo)
      : registro[campo];
    if (!contenido) throw new NotFoundException('No se encontró la foto de identidad.');
    await this.prisma.accesoFotoIdentidad.create({
      data: { empresaId: where.empresaId, ...envio, actorId: sesion.id, foto: campo },
    });
    return contenido;
  }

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
      const aprobada = resultado.estado === 'APROBADA';
      const emitir = aprobada && version === versionConsentimiento;
      if (emitir) await bloquearEmisionCertificados(tx, clave.empresaId, usuarioId);
      await bloquearDatosIdentidad(tx, clave.empresaId, usuarioId);
      const persona = await tx.usuario.findFirst({
        where: { id: usuarioId, ...trabajador },
        select: {
          versionDatosIdentidad: true,
          nombres: true,
          apellidos: true,
          tipoDocumento: true,
          numeroDocumento: true,
        },
      });
      if (!persona) throw new NotFoundException('No se encontró el envío de identidad.');
      // HU-60 conserva la clave al reenviar. La fecha distingue las fotos que vio el revisor.
      const { count } = await tx.envioIdentidad.updateMany({
        where: {
          ...alcance,
          estado: 'PENDIENTE',
          enviadoEn,
          versionDatos: persona.versionDatosIdentidad,
        },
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
      const identidad = {
        nombreCompleto: `${persona.nombres} ${persona.apellidos}`.trim(),
        tipoDocumento: persona.tipoDocumento,
        numeroDocumento: persona.numeroDocumento,
      };
      const verificacion = await tx.verificacionIdentidad.create({
        data: {
          ...clave,
          enviadoEn,
          ...resultado,
          verificadoPorId: sesion.id,
          ...(aprobada
            ? {
                nombreVerificado: identidad.nombreCompleto,
                tipoDocumentoVerificado: identidad.tipoDocumento,
                numeroDocumentoVerificado: identidad.numeroDocumento,
              }
            : {}),
        },
        select: { estado: true, motivoRechazo: true, verificadoPorId: true, verificadoEn: true },
      });
      if (emitir) await emitirCertificadosRetenidos(tx, clave.empresaId, usuarioId, identidad);
      return verificacion;
    });
  }
}
