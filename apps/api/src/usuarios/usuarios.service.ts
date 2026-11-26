import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { generarPasswordTemporal } from '../empresas/empresas.service';
import { PrismaService } from '../prisma/prisma.service';
import { CE_REGEX, CrearUsuarioDto, DNI_REGEX } from './dto/crear-usuario.dto';
import { elegirUsuarioLibre, normalizar } from './nombre-usuario';
import { hashPassword } from '../auth/password';

export const msjDocumentoDuplicado = (tipo: 'DNI' | 'CE') =>
  tipo === 'DNI'
    ? 'El DNI ya está registrado en tu empresa'
    : 'El carné de extranjería ya está registrado en tu empresa';
export const MSJ_USUARIO_DUPLICADO = 'El nombre de usuario ya existe en tu empresa';
export const MSJ_EMAIL_DUPLICADO = 'El correo ya está registrado en tu empresa';

const SELECCION_LISTADO = {
  id: true,
  nombres: true,
  apellidos: true,
  usuario: true,
  email: true,
  tipoDocumento: true,
  numeroDocumento: true,
  rol: true,
  activo: true,
  debeCambiarPassword: true,
  creadoEn: true,
  sede: { select: { id: true, nombre: true } },
  area: { select: { id: true, nombre: true } },
  puesto: { select: { id: true, nombre: true } },
} as const;

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Todo se filtra por empresaId de la sesión: nunca se ve otra empresa. */
  listar(empresaId: string) {
    return this.prisma.usuario.findMany({
      where: { empresaId },
      orderBy: { creadoEn: 'desc' },
      select: SELECCION_LISTADO,
    });
  }

  async sugerirUsuario(empresaId: string, nombres: string, apellidos: string) {
    const [nombre = ''] = normalizar(nombres).split(/\s+/);
    const prefijo = nombre.charAt(0) || 'u';
    const existentes = await this.prisma.usuario.findMany({
      where: { empresaId, usuario: { startsWith: prefijo } },
      select: { usuario: true },
    });
    return elegirUsuarioLibre(nombres, apellidos, new Set(existentes.map((u) => u.usuario)));
  }

  async crear(empresaId: string, dto: CrearUsuarioDto) {
    const formato = dto.tipoDocumento === 'DNI' ? DNI_REGEX : CE_REGEX;
    if (!formato.test(dto.numeroDocumento)) {
      throw new BadRequestException(
        dto.tipoDocumento === 'DNI'
          ? 'El DNI debe tener 8 dígitos'
          : 'El carné de extranjería debe tener de 9 a 12 caracteres alfanuméricos',
      );
    }

    await this.validarCatalogos(empresaId, dto);

    const [documento, usuario, email] = await Promise.all([
      this.prisma.usuario.findFirst({
        where: { empresaId, tipoDocumento: dto.tipoDocumento, numeroDocumento: dto.numeroDocumento },
        select: { id: true },
      }),
      this.prisma.usuario.findFirst({ where: { empresaId, usuario: dto.usuario }, select: { id: true } }),
      dto.email
        ? this.prisma.usuario.findFirst({ where: { empresaId, email: dto.email }, select: { id: true } })
        : null,
    ]);
    if (documento) throw new ConflictException(msjDocumentoDuplicado(dto.tipoDocumento));
    if (usuario) throw new ConflictException(MSJ_USUARIO_DUPLICADO);
    if (email) throw new ConflictException(MSJ_EMAIL_DUPLICADO);

    const passwordTemporal = generarPasswordTemporal();
    try {
      const creado = await this.prisma.usuario.create({
        data: {
          ...dto,
          email: dto.email ?? null,
          empresaId,
          passwordHash: await hashPassword(passwordTemporal),
          debeCambiarPassword: true,
        },
        select: SELECCION_LISTADO,
      });
      // Se devuelve una sola vez para entregarla al trabajador; en BD queda el hash.
      return { usuario: creado, passwordTemporal };
    } catch (error) {
      throw this.traducirDuplicado(error, dto.tipoDocumento);
    }
  }

  /** La sede, el área y el puesto deben ser de la misma empresa que el administrador. */
  private async validarCatalogos(empresaId: string, dto: CrearUsuarioDto) {
    const [sede, area, puesto] = await Promise.all([
      this.prisma.sede.count({ where: { id: dto.sedeId, empresaId } }),
      this.prisma.area.count({ where: { id: dto.areaId, empresaId } }),
      this.prisma.puesto.count({ where: { id: dto.puestoId, empresaId } }),
    ]);
    if (!sede) throw new BadRequestException('La sede seleccionada no existe en tu empresa');
    if (!area) throw new BadRequestException('El área seleccionada no existe en tu empresa');
    if (!puesto) throw new BadRequestException('El puesto seleccionado no existe en tu empresa');
  }

  /** Dos altas simultáneas pueden pasar el chequeo previo: la BD tiene la última palabra. */
  private traducirDuplicado(error: unknown, tipo: 'DNI' | 'CE') {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      return error;
    }
    const detalle = JSON.stringify(error.meta ?? {});
    if (/numero_?documento|numeroDocumento/i.test(detalle)) {
      return new ConflictException(msjDocumentoDuplicado(tipo));
    }
    if (/email/i.test(detalle)) return new ConflictException(MSJ_EMAIL_DUPLICADO);
    return new ConflictException(MSJ_USUARIO_DUPLICADO);
  }
}
