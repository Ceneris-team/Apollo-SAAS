import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { LimitesService } from '../limites/limites.service';
import { nombreCatalogoOcupado } from '../organizacion/clave-catalogo';
import { PrismaService } from '../prisma/prisma.service';
import { ActualizarSedeDto, GuardarSedeDto } from './sede.dto';

export const MSJ_SEDE_DUPLICADA = 'Ya existe una sede con ese nombre en tu empresa';
export const MSJ_SEDE_NO_EXISTE = 'La sede no existe en tu empresa';
export const MSJ_VIGENCIA_INVALIDA = 'La fecha de fin no puede ser anterior a la fecha de inicio';
export const MSJ_FECHA_INVALIDA = 'La fecha no existe en el calendario';
export const MSJ_SEDE_YA_INACTIVA = 'La sede ya está inactiva';
export const MSJ_SEDE_YA_ACTIVA = 'La sede ya está activa';
export const MSJ_EDITAR_INACTIVA = 'La sede está inactiva: reactívala antes de editarla';

/**
 * ACTIVA: admite usuarios nuevos. INACTIVA: desactivada a mano. PROGRAMADA: su
 * vigencia aún no empieza. VENCIDA: su vigencia ya terminó. Solo ACTIVA recibe
 * usuarios nuevos (HU-14 CA3); en todos los casos la sede y su historial se conservan.
 */
export type EstadoSede = 'ACTIVA' | 'INACTIVA' | 'PROGRAMADA' | 'VENCIDA';

/** Fecha de hoy (AAAA-MM-DD) en Perú, para comparar con la vigencia sin hora. */
export function hoyEnPeru(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(ahora);
}

const aTexto = (fecha: Date | null) => (fecha ? fecha.toISOString().slice(0, 10) : null);

export function estadoSede(
  sede: {
    activa: boolean;
    vigenciaDesde: Date | null;
    vigenciaHasta: Date | null;
  },
  hoy = hoyEnPeru(),
): EstadoSede {
  if (!sede.activa) return 'INACTIVA';
  const desde = aTexto(sede.vigenciaDesde);
  const hasta = aTexto(sede.vigenciaHasta);
  if (desde && hoy < desde) return 'PROGRAMADA';
  if (hasta && hoy > hasta) return 'VENCIDA';
  return 'ACTIVA';
}

/** Motivo visible cuando una sede no admite usuarios nuevos. */
export const MSJ_SEDE_NO_DISPONIBLE: Record<Exclude<EstadoSede, 'ACTIVA'>, string> = {
  INACTIVA: 'La sede seleccionada está inactiva y no admite usuarios nuevos',
  PROGRAMADA: 'La vigencia de la sede seleccionada aún no empieza: no admite usuarios nuevos',
  VENCIDA: 'La vigencia de la sede seleccionada ya terminó: no admite usuarios nuevos',
};

const SELECCION = {
  id: true,
  nombre: true,
  ubicacion: true,
  vigenciaDesde: true,
  vigenciaHasta: true,
  activa: true,
  creadoEn: true,
  _count: { select: { usuarios: true } },
} as const;

type SedeBD = Prisma.SedeGetPayload<{ select: typeof SELECCION }>;

function aRespuesta(sede: SedeBD, hoy = hoyEnPeru()) {
  const { _count, ...resto } = sede;
  return {
    ...resto,
    vigenciaDesde: aTexto(sede.vigenciaDesde),
    vigenciaHasta: aTexto(sede.vigenciaHasta),
    estado: estadoSede(sede, hoy),
    usuarios: _count.usuarios,
  };
}

/** Fecha de calendario real (rechaza 2026-02-31) como Date a medianoche UTC, igual que guarda Postgres. */
function aFecha(texto: string | null | undefined) {
  if (!texto) return null;
  const fecha = new Date(`${texto}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime()) || aTexto(fecha) !== texto) {
    throw new BadRequestException(MSJ_FECHA_INVALIDA);
  }
  return fecha;
}

@Injectable()
export class SedesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limites: LimitesService,
  ) {}

  async listar(empresaId: string) {
    const sedes = await this.prisma.sede.findMany({
      where: { empresaId },
      select: SELECCION,
    });
    const hoy = hoyEnPeru();
    return ordenarPorNombre(sedes).map((s) => aRespuesta(s, hoy));
  }

  /** HU-14 CA1. DEF-59: la sede nueva ocupa un cupo de sedes activas del plan. */
  async crear(empresaId: string, dto: GuardarSedeDto) {
    const vigenciaDesde = aFecha(dto.vigenciaDesde);
    const vigenciaHasta = aFecha(dto.vigenciaHasta);
    validarVigencia(vigenciaDesde, vigenciaHasta);
    await this.exigirNombreLibre(empresaId, dto.nombre);
    try {
      const sede = await this.limites.conLimite(empresaId, 'SEDES', 1, (tx) =>
        tx.sede.create({
          data: {
            empresaId,
            nombre: dto.nombre,
            ubicacion: dto.ubicacion || null,
            vigenciaDesde,
            vigenciaHasta,
          },
          select: SELECCION,
        }),
      );
      return aRespuesta(sede);
    } catch (error) {
      throw traducirDuplicado(error);
    }
  }

  /** Edición parcial: los campos que no se envían se conservan. */
  async actualizar(empresaId: string, sedeId: string, dto: ActualizarSedeDto) {
    const actual = await this.buscar(empresaId, sedeId);
    // Una sede inactiva no recibe datos nuevos: primero hay que reactivarla.
    if (!actual.activa) throw new ConflictException(MSJ_EDITAR_INACTIVA);
    const datos: Prisma.SedeUpdateInput = {};
    if (dto.nombre !== undefined) datos.nombre = dto.nombre;
    if (dto.ubicacion !== undefined) datos.ubicacion = dto.ubicacion || null;
    let vigenciaDesde = actual.vigenciaDesde;
    let vigenciaHasta = actual.vigenciaHasta;
    if (dto.vigenciaDesde !== undefined) {
      vigenciaDesde = datos.vigenciaDesde = aFecha(dto.vigenciaDesde);
    }
    if (dto.vigenciaHasta !== undefined) {
      vigenciaHasta = datos.vigenciaHasta = aFecha(dto.vigenciaHasta);
    }
    // Si solo llega una de las dos fechas, se valida contra la que ya estaba guardada.
    validarVigencia(vigenciaDesde, vigenciaHasta);
    if (dto.nombre !== undefined) {
      await this.exigirNombreLibre(empresaId, dto.nombre, sedeId);
    }
    try {
      const sede = await this.prisma.sede.update({
        where: { id: sedeId },
        data: datos,
        select: SELECCION,
      });
      return aRespuesta(sede);
    } catch (error) {
      throw traducirDuplicado(error);
    }
  }

  /** Desactivación lógica: las sedes nunca se eliminan y sus usuarios siguen asignados. */
  async cambiarActiva(empresaId: string, sedeId: string, activa: boolean) {
    const actual = await this.buscar(empresaId, sedeId);
    if (actual.activa === activa) {
      throw new ConflictException(activa ? MSJ_SEDE_YA_ACTIVA : MSJ_SEDE_YA_INACTIVA);
    }
    const cambiar = (db: Prisma.TransactionClient | PrismaService) =>
      db.sede.updateMany({
        where: { id: sedeId, empresaId, activa: !activa },
        data: { activa },
      });
    // DEF-59: reactivar vuelve a ocupar un cupo de sedes activas; desactivar lo libera.
    const { count } = activa
      ? await this.limites.conLimite(empresaId, 'SEDES', 1, (tx) => cambiar(tx))
      : await cambiar(this.prisma);
    if (count === 0)
      throw new ConflictException(activa ? MSJ_SEDE_YA_ACTIVA : MSJ_SEDE_YA_INACTIVA);
    return aRespuesta(
      await this.prisma.sede.findUniqueOrThrow({
        where: { id: sedeId },
        select: SELECCION,
      }),
    );
  }

  /** 404 también para sedes de otra empresa: no se revela que existen. */
  private async buscar(empresaId: string, sedeId: string) {
    const sede = await this.prisma.sede.findFirst({
      where: { id: sedeId, empresaId },
      select: {
        id: true,
        activa: true,
        vigenciaDesde: true,
        vigenciaHasta: true,
      },
    });
    if (!sede) throw new NotFoundException(MSJ_SEDE_NO_EXISTE);
    return sede;
  }

  /** HU-14 CA2 (DEF-29): sin distinguir mayúsculas ni tildes, contando también las inactivas. */
  private async exigirNombreLibre(empresaId: string, nombre: string, excepto?: string) {
    if (await nombreCatalogoOcupado(this.prisma, 'sedes', empresaId, nombre, excepto)) {
      throw new ConflictException(MSJ_SEDE_DUPLICADA);
    }
  }
}

function validarVigencia(desde: Date | null, hasta: Date | null) {
  if (desde && hasta && hasta < desde) {
    throw new BadRequestException(MSJ_VIGENCIA_INVALIDA);
  }
}

const collator = new Intl.Collator('es', {
  sensitivity: 'base',
  numeric: true,
});

/** Orden alfabético en español (la Ñ tras la N, sin separar tildes ni mayúsculas). */
export function ordenarPorNombre<T extends { nombre: string }>(items: T[]) {
  return [...items].sort((a, b) => collator.compare(a.nombre, b.nombre));
}

/** Dos guardados simultáneos pueden pasar el chequeo previo: el índice único tiene la última palabra. */
function traducirDuplicado(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    return new ConflictException(MSJ_SEDE_DUPLICADA);
  }
  return error;
}
