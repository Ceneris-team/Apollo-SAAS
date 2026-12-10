import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ordenarPorNombre } from '../sedes/sedes.service';
import { esDuplicado, esReferenciado, noExiste } from './areas.service';
import { nombreCatalogoOcupado } from './clave-catalogo';
import { ActualizarPuestoDto, GuardarPuestoDto } from './organizacion.dto';

export const MSJ_PUESTO_DUPLICADO = 'Ya existe un puesto con ese nombre';
export const MSJ_PUESTO_NO_EXISTE = 'El puesto no existe en tu empresa';
export const MSJ_PUESTO_YA_INACTIVO = 'El puesto ya está inactivo';
export const MSJ_PUESTO_YA_ACTIVO = 'El puesto ya está activo';
export const MSJ_EDITAR_PUESTO_INACTIVO = 'El puesto está inactivo: reactívalo antes de editarlo';
export const MSJ_AREA_DEL_PUESTO_NO_EXISTE = 'El área seleccionada no existe en tu empresa';
export const MSJ_AREA_DEL_PUESTO_INACTIVA =
  'El área seleccionada está inactiva: reactívala o elige otra';
export const MSJ_CAMBIAR_AREA_CON_TRABAJADORES =
  'El puesto tiene trabajadores asignados: no se puede mover a otra área';

/** HU-15 CA2: el mensaje dice cuántos trabajadores lo impiden y cuál es la salida. */
export function msjPuestoConTrabajadores(cantidad: number) {
  const quien =
    cantidad === 1
      ? '1 trabajador asignado'
      : `${cantidad.toLocaleString('es-PE')} trabajadores asignados`;
  return `El puesto tiene ${quien}: no se puede eliminar, solo desactivar`;
}

const SELECCION = {
  id: true,
  nombre: true,
  activo: true,
  creadoEn: true,
  area: { select: { id: true, nombre: true, activa: true } },
  _count: { select: { usuarios: true } },
} as const;

type PuestoBD = Prisma.PuestoGetPayload<{ select: typeof SELECCION }>;

/** Admite usuarios nuevos: puesto activo dentro de un área activa. */
export const puestoDisponible = (p: { activo: boolean; area: { activa: boolean } | null }) =>
  p.activo && !!p.area?.activa;

function aRespuesta({ _count, ...puesto }: PuestoBD) {
  return {
    ...puesto,
    disponible: puestoDisponible(puesto),
    usuarios: _count.usuarios,
  };
}

/** HU-15: puestos de la empresa; cada uno pertenece a una sola área. */
@Injectable()
export class PuestosService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(empresaId: string) {
    const puestos = await this.prisma.puesto.findMany({
      where: { empresaId },
      select: SELECCION,
    });
    return ordenarPorNombre(puestos).map(aRespuesta);
  }

  /** HU-15 CA1: el puesto se registra dentro del área elegida. */
  async crear(empresaId: string, dto: GuardarPuestoDto) {
    await this.exigirAreaActiva(empresaId, dto.areaId);
    await this.exigirNombreLibre(empresaId, dto.nombre);
    try {
      return aRespuesta(
        await this.prisma.puesto.create({
          data: { empresaId, nombre: dto.nombre, areaId: dto.areaId },
          select: SELECCION,
        }),
      );
    } catch (error) {
      if (esDuplicado(error)) throw new ConflictException(MSJ_PUESTO_DUPLICADO);
      // DEF-31: el área se eliminó entre la validación y el guardado.
      if (esReferenciado(error)) throw new BadRequestException(MSJ_AREA_DEL_PUESTO_NO_EXISTE);
      throw error;
    }
  }

  async actualizar(empresaId: string, puestoId: string, dto: ActualizarPuestoDto) {
    const actual = await this.buscar(empresaId, puestoId);
    if (!actual.activo) throw new ConflictException(MSJ_EDITAR_PUESTO_INACTIVO);
    const datos: Prisma.PuestoUncheckedUpdateInput = {};
    if (dto.nombre !== undefined) {
      await this.exigirNombreLibre(empresaId, dto.nombre, puestoId);
      datos.nombre = dto.nombre;
    }
    if (dto.areaId !== undefined && dto.areaId !== actual.areaId) {
      await this.exigirAreaActiva(empresaId, dto.areaId);
      // Los trabajadores guardan su propia área: moverlos de área en silencio
      // los dejaría con un puesto que no pertenece a su área. Un puesto anterior
      // a HU-15 (sin área) sí puede recibir la suya, siempre que no deje a un
      // trabajador con un puesto de otra área (DEF-33).
      if (actual.areaId && actual._count.usuarios > 0)
        throw new ConflictException(MSJ_CAMBIAR_AREA_CON_TRABAJADORES);
      if (!actual.areaId && actual._count.usuarios > 0) {
        const deOtraArea = await this.prisma.usuario.count({
          where: { puestoId, areaId: { not: dto.areaId } },
        });
        if (deOtraArea > 0) throw new ConflictException(MSJ_CAMBIAR_AREA_CON_TRABAJADORES);
      }
      datos.areaId = dto.areaId;
    }
    try {
      return aRespuesta(
        await this.prisma.puesto.update({
          where: { id: puestoId },
          data: datos,
          select: SELECCION,
        }),
      );
    } catch (error) {
      if (esDuplicado(error)) throw new ConflictException(MSJ_PUESTO_DUPLICADO);
      if (esReferenciado(error)) throw new BadRequestException(MSJ_AREA_DEL_PUESTO_NO_EXISTE);
      if (noExiste(error)) throw new NotFoundException(MSJ_PUESTO_NO_EXISTE);
      throw error;
    }
  }

  /** HU-15 CA2: la salida para un puesto con trabajadores es desactivarlo. */
  async cambiarActivo(empresaId: string, puestoId: string, activo: boolean) {
    await this.buscar(empresaId, puestoId);
    const { count } = await this.prisma.puesto.updateMany({
      where: { id: puestoId, empresaId, activo: !activo },
      data: { activo },
    });
    if (count === 0)
      throw new ConflictException(activo ? MSJ_PUESTO_YA_ACTIVO : MSJ_PUESTO_YA_INACTIVO);
    const puesto = await this.prisma.puesto.findUnique({
      where: { id: puestoId },
      select: SELECCION,
    });
    if (!puesto) throw new NotFoundException(MSJ_PUESTO_NO_EXISTE);
    return aRespuesta(puesto);
  }

  /**
   * HU-15 CA2 (APO-75): con trabajadores asignados (activos o inactivos) no se
   * elimina. La llave foránea de usuarios también lo impide si alguien lo
   * asigna mientras tanto.
   */
  async eliminar(empresaId: string, puestoId: string) {
    const puesto = await this.buscar(empresaId, puestoId);
    if (puesto._count.usuarios > 0)
      throw new ConflictException(msjPuestoConTrabajadores(puesto._count.usuarios));
    try {
      await this.prisma.puesto.delete({ where: { id: puestoId } });
    } catch (error) {
      if (esReferenciado(error)) {
        const usuarios = await this.prisma.usuario.count({
          where: { puestoId },
        });
        throw new ConflictException(msjPuestoConTrabajadores(Math.max(usuarios, 1)));
      }
      if (noExiste(error)) throw new NotFoundException(MSJ_PUESTO_NO_EXISTE);
      throw error;
    }
  }

  /** 404 también para puestos de otra empresa: no se revela que existen. */
  private async buscar(empresaId: string, puestoId: string) {
    const puesto = await this.prisma.puesto.findFirst({
      where: { id: puestoId, empresaId },
      select: {
        id: true,
        activo: true,
        areaId: true,
        _count: { select: { usuarios: true } },
      },
    });
    if (!puesto) throw new NotFoundException(MSJ_PUESTO_NO_EXISTE);
    return puesto;
  }

  private async exigirAreaActiva(empresaId: string, areaId: string) {
    const area = await this.prisma.area.findFirst({
      where: { id: areaId, empresaId },
      select: { activa: true },
    });
    if (!area) throw new BadRequestException(MSJ_AREA_DEL_PUESTO_NO_EXISTE);
    if (!area.activa) throw new BadRequestException(MSJ_AREA_DEL_PUESTO_INACTIVA);
  }

  /** DEF-30: único por empresa sin distinguir mayúsculas ni tildes, contando los inactivos. */
  private async exigirNombreLibre(empresaId: string, nombre: string, excepto?: string) {
    if (await nombreCatalogoOcupado(this.prisma, 'puestos', empresaId, nombre, excepto)) {
      throw new ConflictException(MSJ_PUESTO_DUPLICADO);
    }
  }
}
