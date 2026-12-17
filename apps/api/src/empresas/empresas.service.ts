import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { Prisma } from '../generated/prisma/client';
import type { AccionEmpresa, EstadoEmpresa } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { elegirUsuarioLibre } from '../usuarios/nombre-usuario';
import { CrearAdministradorDto } from './dto/crear-administrador.dto';
import { CrearEmpresaDto } from './dto/crear-empresa.dto';
import { ActualizarTemaDto } from './dto/actualizar-tema.dto';
import { validarLogo } from './logo.validator';
import { LOGOS_DIR, LOGOS_URL, guardarLogoEnS3 } from './logos';
import { errorColorTema } from './tema';
import { hashPassword } from '../auth/password';
import { bloquearIntentosLogin, bloquearSesionesUsuario } from '../auth/sesiones-lock';

export const MSJ_RUC_DUPLICADO = 'El RUC ya está registrado';
export const MSJ_SUBDOMINIO_DUPLICADO = 'El subdominio ya está registrado';
export const MSJ_YA_TIENE_ADMIN = 'La empresa ya tiene un administrador';
export const MSJ_YA_SUSPENDIDA = 'La empresa ya está suspendida';
export const MSJ_YA_ACTIVA = 'La empresa ya está activa';
export const MSJ_SIN_ADMIN = 'La empresa aún no tiene administrador';
export const MSJ_ADMIN_INACTIVO = 'El administrador está desactivado';
/** DEF-36: el motivo dice dónde no se leería el color, igual que el formulario. */
export const msjContrastePrimario = (motivo: string) => `Color primario: ${motivo}`;
export const msjContrasteAcento = (motivo: string) => `Color de acento: ${motivo}`;

export { LOGOS_DIR } from './logos';

const ALFABETO_PASSWORD = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** Contraseña temporal de 12 caracteres (sin 0/O/1/l/I para evitar confusiones). */
export function generarPasswordTemporal(longitud = 12): string {
  let password = '';
  for (let i = 0; i < longitud; i++) {
    password += ALFABETO_PASSWORD[randomInt(ALFABETO_PASSWORD.length)];
  }
  return password;
}

@Injectable()
export class EmpresasService {
  private readonly log = new Logger(EmpresasService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    const empresas = await this.prisma.empresa.findMany({
      orderBy: { creadoEn: 'desc' },
      include: {
        usuarios: {
          where: { rol: 'ADMINISTRADOR_EMPRESA' },
          select: {
            nombres: true,
            apellidos: true,
            email: true,
            usuario: true,
          },
          take: 1,
        },
      },
    });
    return empresas.map(({ usuarios, ...empresa }) => ({
      ...empresa,
      administrador: usuarios[0] ?? null,
    }));
  }

  async crear(dto: CrearEmpresaDto, logo: Express.Multer.File | undefined) {
    const extension = validarLogo(logo);

    const existente = await this.prisma.empresa.findFirst({
      where: { OR: [{ ruc: dto.ruc }, { subdominio: dto.subdominio }] },
      select: { ruc: true },
    });
    if (existente) {
      throw new ConflictException(
        existente.ruc === dto.ruc ? MSJ_RUC_DUPLICADO : MSJ_SUBDOMINIO_DUPLICADO,
      );
    }

    const empresa = await this.prisma.empresa.create({ data: dto }).catch((error: unknown) => {
      throw this.traducirDuplicado(error);
    });

    // El nombre del archivo es el id de la empresa: nada del usuario entra en la ruta.
    const nombreArchivo = `${empresa.id}.${extension}`;
    const ruta = join(LOGOS_DIR, nombreArchivo);
    try {
      await mkdir(LOGOS_DIR, { recursive: true });
      await writeFile(ruta, logo!.buffer);
      // DEF-94: el worker de certificados corre en otra tarea y no ve este disco.
      // Si S3 falla (permisos, red), la empresa se crea igual: el logo queda en
      // disco y el certificado reintenta leerlo. No se revierte por esto.
      await guardarLogoEnS3(nombreArchivo, logo!.buffer).catch((error: unknown) => {
        this.log.error(
          `No se pudo copiar a S3 el logo de la empresa ${empresa.id}: ` +
            `${error instanceof Error ? error.message : String(error)}`,
        );
      });
      return await this.prisma.empresa.update({
        where: { id: empresa.id },
        data: { logoUrl: `${LOGOS_URL}/${nombreArchivo}` },
      });
    } catch (error) {
      // Sin logo la empresa queda incompleta: se revierte todo.
      await unlink(ruta).catch(() => undefined);
      await this.prisma.empresa.delete({ where: { id: empresa.id } });
      throw error;
    }
  }

  async crearAdministrador(empresaId: string, dto: CrearAdministradorDto) {
    const empresa = await this.prisma.empresa.findUnique({
      where: { id: empresaId },
      select: { id: true },
    });
    if (!empresa) {
      throw new NotFoundException('La empresa no existe');
    }

    const yaTieneAdmin = await this.prisma.usuario.count({
      where: { empresaId, rol: 'ADMINISTRADOR_EMPRESA' },
    });
    if (yaTieneAdmin > 0) {
      throw new ConflictException(MSJ_YA_TIENE_ADMIN);
    }

    const passwordTemporal = generarPasswordTemporal();
    try {
      const usuario = await this.prisma.usuario.create({
        data: {
          ...dto,
          tipoDocumento: 'DNI',
          // Es el primer usuario de la empresa: el candidato preferido siempre está libre.
          usuario: elegirUsuarioLibre(dto.nombres, dto.apellidos, new Set()),
          empresaId,
          rol: 'ADMINISTRADOR_EMPRESA',
          passwordHash: await hashPassword(passwordTemporal),
          debeCambiarPassword: true,
        },
        select: {
          id: true,
          empresaId: true,
          nombres: true,
          apellidos: true,
          usuario: true,
          email: true,
          rol: true,
          debeCambiarPassword: true,
        },
      });
      // La contraseña temporal solo se devuelve en esta respuesta; en BD queda el hash.
      return { usuario, passwordTemporal };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        if (/numero_?documento/i.test(JSON.stringify(error.meta ?? {}))) {
          throw new ConflictException('El DNI ya está registrado en esta empresa');
        }
        throw new ConflictException('El correo ya está registrado en esta empresa');
      }
      throw error;
    }
  }

  /**
   * El superadmin restablece la contraseña del administrador de una empresa
   * (el administrador no puede hacerlo sobre sí mismo en HU-11). Igual que en
   * HU-11: nueva temporal, obligación de cambiarla y cierre de sus sesiones.
   */
  async restablecerPasswordAdministrador(empresaId: string) {
    const empresa = await this.prisma.empresa.findUnique({
      where: { id: empresaId },
      select: {
        subdominio: true,
        usuarios: {
          where: { rol: 'ADMINISTRADOR_EMPRESA' },
          select: { id: true, nombres: true, apellidos: true, usuario: true },
          take: 1,
        },
      },
    });
    if (!empresa) throw new NotFoundException('La empresa no existe');
    const administrador = empresa.usuarios[0];
    if (!administrador) throw new NotFoundException(MSJ_SIN_ADMIN);

    const passwordTemporal = generarPasswordTemporal();
    const passwordHash = await hashPassword(passwordTemporal);
    await this.prisma.$transaction(async (tx) => {
      await bloquearIntentosLogin(tx, empresa.subdominio, administrador.usuario);
      await bloquearSesionesUsuario(tx, administrador.id);
      const { count } = await tx.usuario.updateMany({
        where: { id: administrador.id, empresaId, rol: 'ADMINISTRADOR_EMPRESA', activo: true },
        data: { passwordHash, debeCambiarPassword: true, sesionesDesde: new Date() },
      });
      if (count === 0) throw new ConflictException(MSJ_ADMIN_INACTIVO);

      await tx.intentoLogin.deleteMany({
        where: { claveEmpresa: empresa.subdominio, usuario: administrador.usuario },
      });
    });
    // Solo se devuelve en esta respuesta; en BD queda el hash.
    return { usuario: administrador, passwordTemporal };
  }

  /**
   * Suspender/reactivar solo cambia el estado (no borra datos) y deja registro
   * en la auditoría dentro de la misma transacción.
   */
  async cambiarEstado(
    empresaId: string,
    accion: AccionEmpresa,
    realizadoPorId: string,
    motivo?: string,
  ) {
    const estadoNuevo: EstadoEmpresa = accion === 'SUSPENDER' ? 'SUSPENDIDA' : 'ACTIVA';
    const estadoAnterior: EstadoEmpresa = accion === 'SUSPENDER' ? 'ACTIVA' : 'SUSPENDIDA';

    return this.prisma.$transaction(async (tx) => {
      // updateMany con el estado esperado en el filtro: si dos superadmins actúan
      // a la vez, solo uno cambia la fila y solo uno registra auditoría.
      const { count } = await tx.empresa.updateMany({
        where: { id: empresaId, estado: estadoAnterior },
        data: { estado: estadoNuevo },
      });
      if (count === 0) {
        const empresa = await tx.empresa.findUnique({
          where: { id: empresaId },
          select: { estado: true },
        });
        if (!empresa) throw new NotFoundException('La empresa no existe');
        throw new ConflictException(
          estadoNuevo === 'SUSPENDIDA' ? MSJ_YA_SUSPENDIDA : MSJ_YA_ACTIVA,
        );
      }
      await tx.auditoriaEmpresa.create({
        data: {
          empresaId,
          accion,
          estadoAnterior,
          estadoNuevo,
          motivo,
          realizadoPorId,
        },
      });
      return tx.empresa.findUniqueOrThrow({ where: { id: empresaId } });
    });
  }

  /**
   * HT-08: colores de marca. Un campo ausente no se modifica; null vuelve al color
   * por defecto de Apollo. DEF-36: se rechazan colores que no contrastan en los
   * fondos donde se usan (blanco, lienzo y el tinte del menú activo).
   */
  async actualizarTema(empresaId: string, dto: ActualizarTemaDto) {
    const { colorPrimario, colorAcento } = dto;
    const errorPrimario = colorPrimario ? errorColorTema('colorPrimario', colorPrimario) : null;
    if (errorPrimario) throw new BadRequestException(msjContrastePrimario(errorPrimario));
    const errorAcento = colorAcento ? errorColorTema('colorAcento', colorAcento) : null;
    if (errorAcento) throw new BadRequestException(msjContrasteAcento(errorAcento));
    try {
      return await this.prisma.empresa.update({
        where: { id: empresaId },
        data: {
          ...(colorPrimario !== undefined && { colorPrimario }),
          ...(colorAcento !== undefined && { colorAcento }),
        },
        select: { id: true, colorPrimario: true, colorAcento: true },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025')
        throw new NotFoundException('La empresa no existe');
      throw e;
    }
  }

  auditoria(empresaId: string) {
    return this.prisma.auditoriaEmpresa.findMany({
      where: { empresaId },
      orderBy: { realizadoEn: 'desc' },
      select: {
        id: true,
        accion: true,
        estadoAnterior: true,
        estadoNuevo: true,
        motivo: true,
        realizadoEn: true,
        realizadoPor: {
          select: { nombres: true, apellidos: true, email: true },
        },
      },
    });
  }

  private esDuplicado(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  /** Dos altas simultáneas pueden pasar el chequeo previo: la BD es la última palabra. */
  private traducirDuplicado(error: unknown) {
    if (!this.esDuplicado(error)) return error;
    const detalle = JSON.stringify((error as Prisma.PrismaClientKnownRequestError).meta ?? {});
    return new ConflictException(
      detalle.includes('subdominio') ? MSJ_SUBDOMINIO_DUPLICADO : MSJ_RUC_DUPLICADO,
    );
  }
}
