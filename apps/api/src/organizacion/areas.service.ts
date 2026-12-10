import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ordenarPorNombre } from '../sedes/sedes.service';
import { nombreCatalogoOcupado } from './clave-catalogo';

export const MSJ_AREA_DUPLICADA = 'Ya existe un área con ese nombre';
export const MSJ_AREA_NO_EXISTE = 'El área no existe en tu empresa';
export const MSJ_AREA_YA_INACTIVA = 'El área ya está inactiva';
export const MSJ_AREA_YA_ACTIVA = 'El área ya está activa';
export const MSJ_EDITAR_AREA_INACTIVA = 'El área está inactiva: reactívala antes de editarla';
export const MSJ_AREA_CON_PUESTOS =
  'El área tiene puestos registrados: no se puede eliminar, solo desactivar';
export const MSJ_AREA_CON_USUARIOS =
  'El área tiene trabajadores asignados: no se puede eliminar, solo desactivar';

const SELECCION = {
  id: true,
  nombre: true,
  activa: true,
  creadoEn: true,
  _count: { select: { puestos: true, usuarios: true } },
} as const;

type AreaBD = Prisma.AreaGetPayload<{ select: typeof SELECCION }>;

function aRespuesta({ _count, ...area }: AreaBD) {
  return { ...area, puestos: _count.puestos, usuarios: _count.usuarios };
}

/** Dos guardados simultáneos pueden pasar el chequeo previo: el índice único tiene la última palabra. */
export function esDuplicado(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** DEF-31: el registro desapareció entre la lectura y la escritura (otro lo eliminó). */
export function noExiste(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025';
}

/** Borrado bloqueado por una llave foránea (alguien asignó un trabajador mientras tanto). */
export function esReferenciado(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

/** HU-15: áreas de la empresa. */
@Injectable()
export class AreasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(empresaId: string) {
    const areas = await this.prisma.area.findMany({
      where: { empresaId },
      select: SELECCION,
    });
    return ordenarPorNombre(areas).map(aRespuesta);
  }

  async crear(empresaId: string, nombre: string) {
    await this.exigirNombreLibre(empresaId, nombre);
    try {
      return aRespuesta(
        await this.prisma.area.create({
          data: { empresaId, nombre },
          select: SELECCION,
        }),
      );
    } catch (error) {
      if (esDuplicado(error)) throw new ConflictException(MSJ_AREA_DUPLICADA);
      throw error;
    }
  }

  async renombrar(empresaId: string, areaId: string, nombre: string) {
    const actual = await this.buscar(empresaId, areaId);
    if (!actual.activa) throw new ConflictException(MSJ_EDITAR_AREA_INACTIVA);
    await this.exigirNombreLibre(empresaId, nombre, areaId);
    try {
      return aRespuesta(
        await this.prisma.area.update({
          where: { id: areaId },
          data: { nombre },
          select: SELECCION,
        }),
      );
    } catch (error) {
      if (esDuplicado(error)) throw new ConflictException(MSJ_AREA_DUPLICADA);
      if (noExiste(error)) throw new NotFoundException(MSJ_AREA_NO_EXISTE);
      throw error;
    }
  }

  /**
   * Un área inactiva conserva sus puestos y trabajadores, pero ni ella ni sus
   * puestos admiten usuarios nuevos.
   */
  async cambiarActiva(empresaId: string, areaId: string, activa: boolean) {
    await this.buscar(empresaId, areaId);
    const { count } = await this.prisma.area.updateMany({
      where: { id: areaId, empresaId, activa: !activa },
      data: { activa },
    });
    if (count === 0)
      throw new ConflictException(activa ? MSJ_AREA_YA_ACTIVA : MSJ_AREA_YA_INACTIVA);
    const area = await this.prisma.area.findUnique({
      where: { id: areaId },
      select: SELECCION,
    });
    if (!area) throw new NotFoundException(MSJ_AREA_NO_EXISTE);
    return aRespuesta(area);
  }

  /** Solo un área vacía (sin puestos ni trabajadores) se elimina; si no, se desactiva. */
  async eliminar(empresaId: string, areaId: string) {
    const area = await this.prisma.area.findFirst({
      where: { id: areaId, empresaId },
      select: SELECCION,
    });
    if (!area) throw new NotFoundException(MSJ_AREA_NO_EXISTE);
    if (area._count.puestos > 0) throw new ConflictException(MSJ_AREA_CON_PUESTOS);
    if (area._count.usuarios > 0) throw new ConflictException(MSJ_AREA_CON_USUARIOS);
    try {
      await this.prisma.area.delete({ where: { id: areaId } });
    } catch (error) {
      if (esReferenciado(error)) throw new ConflictException(MSJ_AREA_CON_PUESTOS);
      if (noExiste(error)) throw new NotFoundException(MSJ_AREA_NO_EXISTE);
      throw error;
    }
  }

  /** 404 también para áreas de otra empresa: no se revela que existen. */
  async buscar(empresaId: string, areaId: string) {
    const area = await this.prisma.area.findFirst({
      where: { id: areaId, empresaId },
      select: { id: true, nombre: true, activa: true },
    });
    if (!area) throw new NotFoundException(MSJ_AREA_NO_EXISTE);
    return area;
  }

  /** DEF-30: sin distinguir mayúsculas ni tildes, contando también las áreas inactivas. */
  private async exigirNombreLibre(empresaId: string, nombre: string, excepto?: string) {
    if (await nombreCatalogoOcupado(this.prisma, 'areas', empresaId, nombre, excepto)) {
      throw new ConflictException(MSJ_AREA_DUPLICADA);
    }
  }
}
