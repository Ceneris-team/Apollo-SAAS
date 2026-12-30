import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { generarPasswordTemporal } from '../empresas/empresas.service';
import { PrismaService } from '../prisma/prisma.service';
import { BitacoraService } from '../bitacora/bitacora.service';
import {
  BuscarUsuariosDto,
  MSJ_SIN_FILTROS,
  palabrasNombre,
  tieneFiltros,
} from './dto/buscar-usuarios.dto';
import { CrearUsuarioDto, errorDocumento } from './dto/crear-usuario.dto';
import type { EditarUsuarioDto } from './dto/editar-usuario.dto';
import { elegirUsuarioLibre, normalizar } from './nombre-usuario';
import { hashPassword } from '../auth/password';
import { MSJ_SIN_PERMISO } from '../auth/mensajes';
import type { UsuarioSesion } from '../auth/decoradores';
import { estadoSede, MSJ_SEDE_NO_DISPONIBLE } from '../sedes/sedes.service';
import { LimitesService } from '../limites/limites.service';

export const msjDocumentoDuplicado = (tipo: 'DNI' | 'CE') =>
  tipo === 'DNI'
    ? 'El DNI ya está registrado en tu empresa'
    : 'El carné de extranjería ya está registrado en tu empresa';
export const MSJ_AREA_NO_DISPONIBLE =
  'El área seleccionada está inactiva y no admite usuarios nuevos';
export const MSJ_PUESTO_NO_DISPONIBLE =
  'El puesto seleccionado está inactivo y no admite usuarios nuevos';
export const MSJ_PUESTO_DE_OTRA_AREA = 'El puesto seleccionado no pertenece al área elegida';
export const MSJ_SEDE_NO_EXISTE = 'La sede seleccionada no existe en tu empresa';
export const MSJ_AREA_NO_EXISTE = 'El área seleccionada no existe en tu empresa';
export const MSJ_PUESTO_NO_EXISTE = 'El puesto seleccionado no existe en tu empresa';
export const MSJ_CATALOGO_NO_EXISTE =
  'La sede, el área o el puesto seleccionado ya no existe en tu empresa';

/**
 * DEF-31: la sede, el área o el puesto se eliminó entre la validación y el
 * guardado. La llave foránea lo detiene; se responde lo mismo que si la
 * petición hubiera llegado un instante después, en lugar de un 500.
 */
export function catalogoEliminado(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2003') {
    return null;
  }
  const detalle = JSON.stringify(error.meta ?? {});
  if (/sede_(nueva_)?id_fkey/.test(detalle)) return new BadRequestException(MSJ_SEDE_NO_EXISTE);
  if (/area_(nueva_)?id_fkey/.test(detalle)) return new BadRequestException(MSJ_AREA_NO_EXISTE);
  if (/puesto_(nuevo_)?id_fkey/.test(detalle)) {
    return new BadRequestException(MSJ_PUESTO_NO_EXISTE);
  }
  return new BadRequestException(MSJ_CATALOGO_NO_EXISTE);
}
export const MSJ_USUARIO_DUPLICADO = 'El nombre de usuario ya existe en tu empresa';
export const MSJ_EMAIL_DUPLICADO = 'El correo ya está registrado en tu empresa';
export const MSJ_YA_INACTIVO = 'El usuario ya está desactivado';
export const MSJ_YA_ACTIVO = 'El usuario ya está activo';
export const MSJ_REACTIVAR_PRIMERO =
  'El usuario está desactivado: reactívalo antes de restablecer su contraseña';
export const MSJ_NO_A_SI_MISMO = 'No puedes realizar esta acción sobre tu propio usuario';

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly limites: LimitesService,
    @Optional() private readonly bitacora?: BitacoraService,
  ) {}

  /**
   * HU-10: búsqueda paginada. Todos los filtros se combinan con Y y siempre
   * dentro de la empresa de la sesión: nunca se ve otra empresa.
   */
  async buscar(
    empresaId: string,
    dto: BuscarUsuariosDto,
    actor: Pick<UsuarioSesion, 'rol' | 'sedeId' | 'areaId'>,
  ) {
    if (actor.rol !== 'SUPERADMIN' && !tieneFiltros(dto)) {
      throw new BadRequestException(MSJ_SIN_FILTROS);
    }

    let alcance: Pick<Prisma.UsuarioWhereInput, 'sedeId' | 'areaId' | 'rol'> = {};
    if (actor.rol === 'SUPERVISOR') {
      const { sedeId, areaId } = actor;
      if (!sedeId || !areaId) throw new ForbiddenException(MSJ_SIN_PERMISO);
      if ((dto.sedeId && dto.sedeId !== sedeId) || (dto.areaId && dto.areaId !== areaId)) {
        throw new ForbiddenException(MSJ_SIN_PERMISO);
      }
      alcance = { sedeId, areaId, rol: 'TRABAJADOR' };
    }

    // Cada palabra del nombre debe aparecer (en nombres, apellidos o usuario).
    const palabras = palabrasNombre(dto.nombre);
    const where: Prisma.UsuarioWhereInput = {
      empresaId,
      AND: palabras.map((p) => ({ busqueda: { contains: p } })),
      ...(dto.documento && { numeroDocumento: { contains: dto.documento } }),
      ...(dto.sedeId && { sedeId: dto.sedeId }),
      ...(dto.areaId && { areaId: dto.areaId }),
      ...(dto.puestoId && { puestoId: dto.puestoId }),
      ...(dto.estado && { activo: dto.estado === 'activo' }),
      ...alcance,
    };
    const { pagina, tamano } = dto;
    const [total, items] = await this.prisma.$transaction((tx) =>
      Promise.all([
        tx.usuario.count({ where }),
        tx.usuario.findMany({
          where,
          orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
          skip: (pagina - 1) * tamano,
          take: tamano,
          select: SELECCION_LISTADO,
        }),
      ]),
    );
    return { items, total, pagina, tamano, paginas: Math.ceil(total / tamano) };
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

  /** HU-08: avisa en el formulario si el nombre de usuario ya está en uso en la empresa. */
  async usuarioDisponible(empresaId: string, usuario: string) {
    const existente = await this.prisma.usuario.findFirst({
      where: { empresaId, usuario: usuario.trim().toLowerCase() },
      select: { id: true },
    });
    return !existente;
  }

  /**
   * HU-08: personas de la empresa con los mismos nombres y apellidos. Solo es un
   * aviso (dos personas distintas pueden llamarse igual), no bloquea el alta.
   */
  async homonimos(empresaId: string, nombres: string, apellidos: string) {
    const limpiar = (texto: string) => texto.trim().replace(/\s+/g, ' ');
    const [n, a] = [limpiar(nombres), limpiar(apellidos)];
    if (!n || !a) return [];
    return this.prisma.usuario.findMany({
      where: {
        empresaId,
        nombres: { equals: n, mode: 'insensitive' },
        apellidos: { equals: a, mode: 'insensitive' },
      },
      select: { usuario: true, tipoDocumento: true, numeroDocumento: true, activo: true },
      orderBy: { usuario: 'asc' },
      take: 5,
    });
  }

  async crear(empresaId: string, dto: CrearUsuarioDto, actor?: UsuarioSesion) {
    const error = errorDocumento(dto.tipoDocumento, dto.numeroDocumento);
    if (error) throw new BadRequestException(error);

    await this.validarCatalogos(empresaId, dto);

    const [documento, usuario, email] = await Promise.all([
      this.prisma.usuario.findFirst({
        where: {
          empresaId,
          tipoDocumento: dto.tipoDocumento,
          numeroDocumento: dto.numeroDocumento,
        },
        select: { id: true },
      }),
      this.prisma.usuario.findFirst({
        where: { empresaId, usuario: dto.usuario },
        select: { id: true },
      }),
      dto.email
        ? this.prisma.usuario.findFirst({
            where: { empresaId, email: dto.email },
            select: { id: true },
          })
        : null,
    ]);
    if (documento) throw new ConflictException(msjDocumentoDuplicado(dto.tipoDocumento));
    if (usuario) throw new ConflictException(MSJ_USUARIO_DUPLICADO);
    if (email) throw new ConflictException(MSJ_EMAIL_DUPLICADO);

    const passwordTemporal = generarPasswordTemporal();
    try {
      const passwordHash = await hashPassword(passwordTemporal);
      // HU-03 y DEF-270: el alta del usuario y su evento de bitácora van en la misma transacción.
      const creado = await this.limites.conLimite(empresaId, 'USUARIOS', 1, async (tx) => {
        const nuevo = await tx.usuario.create({
          data: {
            ...dto,
            email: dto.email ?? null,
            empresaId,
            passwordHash,
            debeCambiarPassword: true,
          },
          select: SELECCION_LISTADO,
        });
        if (actor && this.bitacora) {
          await this.bitacora.registrar(
            {
              ambito: actor.rol === 'SUPERADMIN' ? 'PLATAFORMA' : 'EMPRESA',
              empresaId,
              actor,
              accion: 'USUARIO_CREADO',
              recursoTipo: 'USUARIO',
              recursoId: nuevo.id,
              recursoEtiqueta: `${nuevo.nombres} ${nuevo.apellidos} (${nuevo.usuario})`,
              detalle: `Alta de usuario con rol ${nuevo.rol === 'SUPERVISOR' ? 'Supervisor' : 'Trabajador'}`,
            },
            tx,
          );
        }
        return nuevo;
      });
      // Se devuelve una sola vez para entregarla al trabajador; en BD queda el hash.
      return { usuario: creado, passwordTemporal };
    } catch (error) {
      throw catalogoEliminado(error) ?? this.traducirDuplicado(error, dto.tipoDocumento);
    }
  }

  async editar(empresaId: string, id: string, dto: EditarUsuarioDto, actor?: UsuarioSesion) {
    const { dni, ce, numeroDocumentoAnterior, nombres, apellidos, email } = dto;
    if (dni !== undefined && ce !== undefined)
      throw new BadRequestException('Selecciona un solo tipo de documento');
    const tipo = ce !== undefined ? 'CE' : 'DNI';
    const numero = ce ?? dni;
    const donde = { id, empresaId };
    const actual = await this.prisma.usuario.findFirst({
      where: donde,
      select: SELECCION_LISTADO,
    });
    if (!actual) throw new NotFoundException('El usuario no existe en esta empresa');

    const cambioDocumento = numero !== undefined;
    if (cambioDocumento && numeroDocumentoAnterior !== actual.numeroDocumento) {
      throw new ConflictException('El documento cambió. Vuelve a abrir la edición.');
    }
    if (
      !cambioDocumento &&
      nombres === undefined &&
      apellidos === undefined &&
      email === undefined
    ) {
      return actual;
    }

    const ejecutarActualizacion = (db: Prisma.TransactionClient | PrismaService) =>
      db.usuario.update({
        where: {
          ...donde,
          ...(cambioDocumento && {
            tipoDocumento: actual.tipoDocumento,
            numeroDocumento: numeroDocumentoAnterior,
          }),
        },
        data: {
          nombres,
          apellidos,
          email,
          ...(cambioDocumento && { tipoDocumento: tipo, numeroDocumento: numero }),
          perfilActualizadoEn: new Date(),
        },
        select: SELECCION_LISTADO,
      });

    try {
      // DEF-268 y DEF-270: edición y evento de bitácora son atómicos en la misma transacción.
      if (actor && this.bitacora) {
        return await this.prisma.$transaction(async (tx) => {
          const actualizado = await ejecutarActualizacion(tx);
          await this.bitacora!.registrar(
            {
              ambito: actor.rol === 'SUPERADMIN' ? 'PLATAFORMA' : 'EMPRESA',
              empresaId,
              actor,
              accion: 'USUARIO_EDITADO',
              recursoTipo: 'USUARIO',
              recursoId: actualizado.id,
              recursoEtiqueta: `${actualizado.nombres} ${actualizado.apellidos} (${actualizado.usuario})`,
              detalle: 'Actualización de datos personales de usuario',
            },
            tx,
          );
          return actualizado;
        });
      }
      return await ejecutarActualizacion(this.prisma);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new ConflictException('Los datos cambiaron. Vuelve a abrir la edición.');
      }
      throw this.traducirDuplicado(error, tipo);
    }
  }

  /**
   * HU-11: desactivación lógica. Solo cambia `activo`; el usuario y todo su
   * historial se conservan. El login y el guard de sesión ya niegan el acceso a
   * usuarios inactivos (también a sesiones abiertas).
   */
  async cambiarActivo(
    empresaId: string,
    adminId: string,
    usuarioId: string,
    activo: boolean,
    actor?: UsuarioSesion,
  ) {
    const actual = await this.buscarGestionable(empresaId, adminId, usuarioId);
    if (activo && actual.activo) throw new ConflictException(MSJ_YA_ACTIVO);
    const cambiar = (db: Prisma.TransactionClient | PrismaService) =>
      db.usuario.updateMany({
        where: { id: usuarioId, empresaId, activo: !activo },
        data: { activo },
      });

    const registrarCambio = async (
      tx: Prisma.TransactionClient,
      usuario: { id: string; nombres: string; apellidos: string; usuario: string },
    ) => {
      if (!actor || !this.bitacora) return;
      await this.bitacora.registrar(
        {
          ambito: actor.rol === 'SUPERADMIN' ? 'PLATAFORMA' : 'EMPRESA',
          empresaId,
          actor,
          accion: activo ? 'USUARIO_REACTIVADO' : 'USUARIO_DESACTIVADO',
          recursoTipo: 'USUARIO',
          recursoId: usuario.id,
          recursoEtiqueta: `${usuario.nombres} ${usuario.apellidos} (${usuario.usuario})`,
          detalle: activo ? 'Cuenta reactivada' : 'Cuenta desactivada y acceso bloqueado',
        },
        tx,
      );
    };

    // HU-03, DEF-268 y DEF-270: cambio de estado y evento en la misma transacción.
    if (activo) {
      return this.limites.conLimite(empresaId, 'USUARIOS', 1, async (tx) => {
        const r = await cambiar(tx);
        if (r.count === 0) throw new ConflictException(MSJ_YA_ACTIVO);
        const actualizado = await tx.usuario.findUniqueOrThrow({
          where: { id: usuarioId },
          select: SELECCION_LISTADO,
        });
        await registrarCambio(tx, actualizado);
        return actualizado;
      });
    }

    if (actor && this.bitacora) {
      return this.prisma.$transaction(async (tx) => {
        const r = await cambiar(tx);
        if (r.count === 0) throw new ConflictException(MSJ_YA_INACTIVO);
        const actualizado = await tx.usuario.findUniqueOrThrow({
          where: { id: usuarioId },
          select: SELECCION_LISTADO,
        });
        await registrarCambio(tx, actualizado);
        return actualizado;
      });
    }

    const { count } = await cambiar(this.prisma);
    if (count === 0) throw new ConflictException(MSJ_YA_INACTIVO);
    return this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: SELECCION_LISTADO,
    });
  }

  /** HU-11: nueva contraseña temporal que el usuario deberá cambiar en su próximo ingreso. */
  async restablecerPassword(
    empresaId: string,
    adminId: string,
    usuarioId: string,
    actor?: UsuarioSesion,
  ) {
    await this.buscarGestionable(empresaId, adminId, usuarioId);
    const passwordTemporal = generarPasswordTemporal();
    const passwordHash = await hashPassword(passwordTemporal);
    const datosActualizacion = {
      passwordHash,
      debeCambiarPassword: true,
      // Cierra todas las sesiones abiertas con la contraseña anterior.
      sesionesDesde: new Date(),
    };

    // DEF-270: cambio de contraseña y registro de bitácora son atómicos en la misma transacción.
    if (actor && this.bitacora) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.usuario.updateMany({
          where: { id: usuarioId, empresaId, activo: true },
          data: datosActualizacion,
        });
        if (count === 0) throw new ConflictException(MSJ_REACTIVAR_PRIMERO);
        const objetivo = await tx.usuario.findFirst({
          where: { id: usuarioId, empresaId },
          select: { nombres: true, apellidos: true, usuario: true },
        });
        const etiqueta = objetivo
          ? `${objetivo.nombres} ${objetivo.apellidos} (${objetivo.usuario})`
          : 'Usuario de la empresa';
        await this.bitacora!.registrar(
          {
            ambito: actor.rol === 'SUPERADMIN' ? 'PLATAFORMA' : 'EMPRESA',
            empresaId,
            actor,
            accion: 'PASSWORD_USUARIO_RESTABLECIDO',
            recursoTipo: 'USUARIO',
            recursoId: usuarioId,
            recursoEtiqueta: etiqueta,
            detalle: 'Emisión de nueva contraseña temporal y cierre de sesiones activas',
          },
          tx,
        );
      });
      return { passwordTemporal };
    }

    // Solo usuarios activos: a uno desactivado no se le entrega una clave nueva
    // (la pantalla también deshabilita el botón).
    const { count } = await this.prisma.usuario.updateMany({
      where: { id: usuarioId, empresaId, activo: true },
      data: datosActualizacion,
    });
    if (count === 0) throw new ConflictException(MSJ_REACTIVAR_PRIMERO);
    // Se devuelve una sola vez; en BD solo queda el hash.
    return { passwordTemporal };
  }

  /** El usuario debe ser de la empresa del administrador y no puede ser él mismo. */
  private async buscarGestionable(empresaId: string, adminId: string, usuarioId: string) {
    if (usuarioId === adminId) throw new BadRequestException(MSJ_NO_A_SI_MISMO);
    const usuario = await this.prisma.usuario.findFirst({
      where: { id: usuarioId, empresaId },
      select: { id: true, activo: true },
    });
    // 404 también para usuarios de otra empresa: no se revela que existen.
    if (!usuario) throw new NotFoundException('El usuario no existe en tu empresa');
    return usuario;
  }

  /**
   * La sede, el área y el puesto deben ser de la misma empresa que el administrador.
   * HU-14 CA3: la sede además debe estar activa y dentro de su vigencia.
   * HU-15: el área y el puesto deben estar activos y el puesto pertenecer a esa área.
   */
  /** También lo usa el cambio de puesto (HU-16): las mismas reglas que al crear. */
  async validarCatalogos(
    empresaId: string,
    dto: Pick<CrearUsuarioDto, 'sedeId' | 'areaId' | 'puestoId'>,
  ) {
    const [sede, area, puesto] = await Promise.all([
      this.prisma.sede.findFirst({
        where: { id: dto.sedeId, empresaId },
        select: { activa: true, vigenciaDesde: true, vigenciaHasta: true },
      }),
      this.prisma.area.findFirst({
        where: { id: dto.areaId, empresaId },
        select: { activa: true },
      }),
      this.prisma.puesto.findFirst({
        where: { id: dto.puestoId, empresaId },
        select: { activo: true, areaId: true },
      }),
    ]);
    if (!sede) throw new BadRequestException(MSJ_SEDE_NO_EXISTE);
    const estado = estadoSede(sede);
    if (estado !== 'ACTIVA') throw new BadRequestException(MSJ_SEDE_NO_DISPONIBLE[estado]);
    if (!area) throw new BadRequestException(MSJ_AREA_NO_EXISTE);
    if (!area.activa) throw new BadRequestException(MSJ_AREA_NO_DISPONIBLE);
    if (!puesto) throw new BadRequestException(MSJ_PUESTO_NO_EXISTE);
    if (!puesto.activo) throw new BadRequestException(MSJ_PUESTO_NO_DISPONIBLE);
    if (puesto.areaId !== dto.areaId) throw new BadRequestException(MSJ_PUESTO_DE_OTRA_AREA);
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
