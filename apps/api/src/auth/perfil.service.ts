import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  textoConsentimiento as texto,
  versionConsentimiento as version,
} from './consentimiento-biometrico';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenFotosIdentidad, type FotosPreparadas } from './almacen-fotos-identidad';
import { CicloFotosIdentidad, type FotosS3 } from './ciclo-fotos-identidad';
import type { UsuarioSesion } from './decoradores';
import { prepararFotos, type FotosIdentidad } from './fotos-identidad';
import { verifyPassword } from './password';
import type { ActualizarPerfilDto, PreferenciasPerfilDto } from './perfil.dto';
import { bloquearSesionesUsuario } from './sesiones-lock';
import { requiereNuevoEnvio } from './vigencia-identidad';

function claveConsentimiento(usuario: UsuarioSesion) {
  if (usuario.rol !== 'TRABAJADOR' || !usuario.empresaId) throw new ForbiddenException();
  return { empresaId: usuario.empresaId, usuarioId: usuario.id, version };
}

const datosPerfil = {
  id: true,
  nombres: true,
  apellidos: true,
  usuario: true,
  email: true,
  tipoDocumento: true,
  numeroDocumento: true,
  telefono: true,
  regionPerfil: true,
  activo: true,
  rol: true,
  creadoEn: true,
  perfilActualizadoEn: true,
  passwordCambiadoEn: true,
  sesionesDesde: true,
  empresa: { select: { id: true, razonSocial: true, subdominio: true } },
  sede: { select: { id: true, nombre: true } },
  area: { select: { id: true, nombre: true } },
  puesto: { select: { id: true, nombre: true } },
  fotoPerfil: { select: { usuarioId: true } },
} satisfies Prisma.UsuarioSelect;

const camposPreferencias = {
  frecuencia: true,
  nuevosAccesos: true,
  intentosFallidos: true,
  cambiosSeguridad: true,
  nuevasEmpresas: true,
  estadoEmpresas: true,
  facturacion: true,
} satisfies Prisma.PreferenciasPerfilSelect;

const preferenciasIniciales: PreferenciasPerfilDto = {
  frecuencia: 'SEMANAL',
  nuevosAccesos: true,
  intentosFallidos: true,
  cambiosSeguridad: true,
  nuevasEmpresas: true,
  estadoEmpresas: true,
  facturacion: false,
};

export const MAX_FOTO_PERFIL = 2 * 1024 * 1024;

function tipoFoto(buffer: Buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
    return 'image/webp';
  throw new BadRequestException('Selecciona una imagen PNG, JPEG o WebP.');
}

@Injectable()
export class PerfilService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly almacen: AlmacenFotosIdentidad = new AlmacenFotosIdentidad(),
    private readonly cicloFotos: CicloFotosIdentidad = new CicloFotosIdentidad(prisma, almacen),
  ) {}

  async consentimiento(usuario: UsuarioSesion) {
    const registro = await this.prisma.consentimientoBiometrico.findUnique({
      where: { empresaId_usuarioId_version: claveConsentimiento(usuario) },
      select: {
        aceptadoEn: true,
        usuario: { select: { versionDatosIdentidad: true } },
        envio: {
          select: { estado: true, enviadoEn: true, motivoRechazo: true, versionDatos: true },
        },
      },
    });
    return {
      texto,
      version,
      aceptadoEn: registro?.aceptadoEn ?? null,
      envio: registro?.envio
        ? {
            estado: registro.envio.estado,
            enviadoEn: registro.envio.enviadoEn,
            motivoRechazo: registro.envio.motivoRechazo,
            ...(requiereNuevoEnvio(registro.envio, registro.usuario.versionDatosIdentidad)
              ? { requiereNuevoEnvio: true }
              : {}),
          }
        : null,
    };
  }

  async enviarIdentidad(usuario: UsuarioSesion, archivos?: FotosIdentidad) {
    const clave = claveConsentimiento(usuario);
    const anterior = await this.prisma.envioIdentidad.findUnique({
      where: { empresaId_usuarioId_version: clave },
      select: { estado: true, enviadoEn: true, objetoId: true, versionDatos: true },
    });
    const { versionDatosIdentidad: versionDatos } = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: clave.usuarioId, empresaId: clave.empresaId },
      select: { versionDatosIdentidad: true },
    });
    if (
      anterior &&
      anterior.estado !== 'RECHAZADA' &&
      !requiereNuevoEnvio(anterior, versionDatos)
    ) {
      throw new ConflictException('Ya recibimos tus fotos. Actualiza la página para ver el envío.');
    }
    const fotos = await prepararFotos(archivos);
    // Si otra pestaña ya reenvió las fotos, no reemplazar el nuevo envío.
    const escribir = (db: Prisma.TransactionClient, datos: FotosPreparadas | FotosS3) =>
      anterior
        ? db.envioIdentidad.updateMany({
            where: { ...clave, estado: anterior.estado, enviadoEn: anterior.enviadoEn },
            data: {
              ...datos,
              versionDatos,
              estado: 'PENDIENTE',
              motivoRechazo: null,
              enviadoEn: new Date(Math.max(Date.now(), anterior.enviadoEn.getTime() + 1)),
            },
          })
        : db.envioIdentidad.createMany({
            data: [{ ...clave, ...datos, versionDatos }],
            skipDuplicates: true,
          });
    if (this.almacen.usaS3 || anterior?.objetoId) {
      await this.cicloFotos.guardar(clave, fotos, anterior?.objetoId ?? null, escribir);
    } else {
      const { count } = await escribir(this.prisma, fotos);
      if (!count)
        throw new ConflictException('El estado de tu solicitud cambió. Actualiza la página.');
    }
    return this.consentimiento(usuario);
  }

  async aceptarConsentimiento(usuario: UsuarioSesion, cuerpo: unknown) {
    const clave = claveConsentimiento(usuario);
    if (!cuerpo || typeof cuerpo !== 'object' || !('acepto' in cuerpo) || cuerpo.acepto !== true) {
      throw new BadRequestException('Se requiere tu consentimiento explícito.');
    }
    if (!('version' in cuerpo) || cuerpo.version !== version) {
      throw new ConflictException('El consentimiento cambió. Recarga la página y revisa el texto.');
    }
    // Conservar la fecha original incluso ante dos solicitudes simultáneas.
    await this.prisma.consentimientoBiometrico.createMany({
      data: [{ ...clave, texto }],
      skipDuplicates: true,
    });
    return this.consentimiento(usuario);
  }

  private presentar(datos: Prisma.UsuarioGetPayload<{ select: typeof datosPerfil }>) {
    const { fotoPerfil, sesionesDesde, ...perfil } = datos;
    return {
      ...perfil,
      passwordCambiadoEn:
        sesionesDesde && (!perfil.passwordCambiadoEn || sesionesDesde > perfil.passwordCambiadoEn)
          ? sesionesDesde
          : perfil.passwordCambiadoEn,
      fotoUrl: fotoPerfil ? '/api/perfil/foto' : null,
    };
  }

  async obtener(usuarioId: string) {
    const datos = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: datosPerfil,
    });
    return this.presentar(datos);
  }

  async actualizar(usuarioId: string, dto: ActualizarPerfilDto) {
    const { nombres, apellidos, telefono, regionPerfil, passwordActual } = dto;
    const datos = {
      nombres,
      apellidos,
      telefono,
      regionPerfil,
      email: dto.email,
    };
    if (Object.values(datos).every((valor) => valor === undefined)) return this.obtener(usuarioId);

    const cuenta = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { empresaId: true, email: true, passwordHash: true },
    });
    // Conserva el correo existente si el formulario solo cambió otros campos.
    const email =
      datos.email === cuenta.email ? cuenta.email : (datos.email?.toLowerCase() ?? datos.email);
    const cambioEmail = email !== undefined && email !== cuenta.email;
    if (
      cambioEmail &&
      (!passwordActual || !(await verifyPassword(passwordActual, cuenta.passwordHash)))
    ) {
      throw new BadRequestException('Confirma tu contraseña actual para cambiar el correo.');
    }

    try {
      const perfil = await this.prisma.$transaction(async (tx) => {
        if (cambioEmail && email && cuenta.empresaId === null) {
          // El índice compuesto de empresa y correo no cubre las cuentas de plataforma.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('correo-perfil:' || ${email}, 0))`;
          const existente = await tx.usuario.findFirst({
            where: {
              id: { not: usuarioId },
              empresaId: null,
              email: { equals: email, mode: 'insensitive' },
            },
            select: { id: true },
          });
          if (existente) throw new ConflictException('El correo ya está registrado.');
        }

        return tx.usuario.update({
          where: {
            id: usuarioId,
            activo: true,
            ...(email !== undefined ? { email: cuenta.email } : {}),
            ...(cambioEmail
              ? {
                  passwordHash: cuenta.passwordHash,
                  debeCambiarPassword: false,
                }
              : {}),
          },
          data: { ...datos, email, perfilActualizadoEn: new Date() },
          select: datosPerfil,
        });
      });
      return this.presentar(perfil);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException('El correo ya está registrado.');
        if (error.code === 'P2025')
          throw new ConflictException('Tu cuenta cambió. Vuelve a cargar el perfil.');
      }
      throw error;
    }
  }

  async obtenerFoto(usuarioId: string) {
    const foto = await this.prisma.fotoPerfil.findUnique({
      where: { usuarioId },
    });
    if (!foto) throw new NotFoundException('Aún no hay una foto de perfil.');
    return foto;
  }

  async guardarFoto(usuario: UsuarioSesion, archivo: Express.Multer.File | undefined) {
    if (!archivo?.buffer?.length) throw new BadRequestException('Selecciona una imagen.');
    const tipo = tipoFoto(archivo.buffer);
    const contenido = new Uint8Array(archivo.buffer);
    await this.prisma.$transaction(async (tx) => {
      await tx.fotoPerfil.upsert({
        where: { usuarioId: usuario.id },
        create: {
          usuarioId: usuario.id,
          empresaId: usuario.empresaId,
          tipo,
          contenido,
        },
        update: { tipo, contenido },
      });
      await tx.usuario.update({
        where: { id: usuario.id },
        data: { perfilActualizadoEn: new Date() },
        select: { id: true },
      });
    });
    return this.obtener(usuario.id);
  }

  async quitarFoto(usuarioId: string) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.fotoPerfil.deleteMany({
        where: { usuarioId },
      });
      if (count)
        await tx.usuario.update({
          where: { id: usuarioId },
          data: { perfilActualizadoEn: new Date() },
          select: { id: true },
        });
    });
    return this.obtener(usuarioId);
  }

  async preferencias(usuario: UsuarioSesion) {
    const guardadas = await this.prisma.preferenciasPerfil.findUnique({
      where: { usuarioId: usuario.id },
      select: camposPreferencias,
    });
    return this.aplicarPolitica(usuario, guardadas ?? preferenciasIniciales);
  }

  guardarPreferencias(usuario: UsuarioSesion, dto: PreferenciasPerfilDto) {
    const preferencias = this.aplicarPolitica(usuario, dto);
    return this.prisma.preferenciasPerfil.upsert({
      where: { usuarioId: usuario.id },
      create: {
        usuarioId: usuario.id,
        empresaId: usuario.empresaId,
        ...preferencias,
      },
      update: preferencias,
      select: camposPreferencias,
    });
  }

  private aplicarPolitica(usuario: UsuarioSesion, preferencias: PreferenciasPerfilDto) {
    return usuario.rol === 'SUPERADMIN'
      ? { ...preferencias, cambiosSeguridad: true }
      : {
          ...preferencias,
          nuevasEmpresas: false,
          estadoEmpresas: false,
          facturacion: false,
        };
  }

  async sesiones(usuarioId: string, familiaId: string) {
    const cuenta = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { sesionesDesde: true },
    });
    const sesiones = await this.prisma.sesion.findMany({
      where: {
        usuarioId,
        reemplazadaPorId: null,
        revocadaEn: null,
        expiraEn: { gt: new Date() },
        ...(cuenta.sesionesDesde ? { familiaCreadaEn: { gt: cuenta.sesionesDesde } } : {}),
      },
      select: { familiaId: true, agente: true, ultimaActividad: true },
      orderBy: { ultimaActividad: 'desc' },
    });
    return sesiones.map(({ familiaId: id, ...sesion }) => ({
      id,
      actual: id === familiaId,
      ...sesion,
    }));
  }

  async revocarSesiones(usuarioId: string, actual: string, objetivo?: string) {
    if (actual === objetivo)
      throw new BadRequestException('Usa Cerrar sesión para salir de este dispositivo.');
    await this.prisma.$transaction(async (tx) => {
      await bloquearSesionesUsuario(tx, usuarioId);
      await tx.sesion.updateMany({
        where: {
          usuarioId,
          revocadaEn: null,
          familiaId: objetivo ?? { not: actual },
        },
        data: { revocadaEn: new Date() },
      });
    });
  }
}
