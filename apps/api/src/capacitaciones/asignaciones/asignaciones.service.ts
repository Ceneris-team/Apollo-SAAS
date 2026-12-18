import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { UsuarioSesion } from '../../auth/decoradores';
import { hoyEnPeru } from '../../sedes/sedes.service';
import { Prisma } from '../../generated/prisma/client';
import type { AsignarPuestosDto, GuardarMatrizDto } from './asignaciones.dto';

export const MSJ_PUESTO_REPETIDO = 'Un puesto aparece más de una vez.';
export const MSJ_PUESTO_AJENO = 'Alguno de los puestos no existe en tu empresa.';
export const MSJ_PUESTO_NO_DISPONIBLE =
  'Solo se pueden asignar puestos activos dentro de un área activa.';
export const MSJ_FECHA_PASADA = 'La fecha límite no puede ser anterior a hoy.';
export const MSJ_FECHA_INVALIDA = 'La fecha límite no es una fecha válida.';

const aTexto = (fecha: Date | null) => (fecha ? fecha.toISOString().slice(0, 10) : null);

export function fechaValida(texto: string) {
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

/**
 * APO-43 (HU-09, RQ-50): el administrador asigna una capacitación a puestos.
 * La asignación es por puesto: todo trabajador con ese puesto la recibe, también
 * los que se crean o importan después (HU-08/HU-09) y los que cambian de puesto
 * (HU-16). Se ve en «Mis capacitaciones» cuando la capacitación está publicada.
 */
@Injectable()
export class AsignacionesService {
  constructor(private readonly db: PrismaService) {}

  async listarMatriz(s: UsuarioSesion) {
    const empresaId = this.empresaAdministrada(s);
    const [capacitaciones, puestos] = await Promise.all([
      this.db.capacitacion.findMany({
        where: { empresaId, estado: 'PUBLISHED' },
        select: { id: true, titulo: true },
        orderBy: [{ titulo: 'asc' }, { id: 'asc' }],
      }),
      this.db.puesto.findMany({
        where: {
          empresaId,
          OR: [
            { activo: true, area: { activa: true } },
            { asignaciones: { some: { capacitacion: { empresaId, estado: 'PUBLISHED' } } } },
          ],
        },
        select: {
          id: true,
          nombre: true,
          activo: true,
          area: { select: { nombre: true, activa: true } },
          asignaciones: {
            where: { capacitacion: { empresaId, estado: 'PUBLISHED' } },
            select: { capacitacionId: true, fechaLimite: true },
          },
        },
        orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return {
      capacitaciones,
      puestos: puestos.map(({ id, nombre, activo, area, asignaciones }) => ({
        id,
        nombre,
        area: area?.nombre ?? null,
        disponible: activo && Boolean(area?.activa),
        obligatorias: asignaciones.map((a) => a.capacitacionId),
        fechasLimite: Object.fromEntries(
          asignaciones.map((a) => [a.capacitacionId, aTexto(a.fechaLimite)]),
        ),
      })),
    };
  }

  async guardarMatriz(s: UsuarioSesion, dto: GuardarMatrizDto, ahora = new Date()) {
    const empresaId = this.empresaAdministrada(s);
    const cambios = dto.cambios.map(({ puestoId, capacitacionId, obligatoria, fechaLimite }) => ({
      puestoId: puestoId.toLowerCase(),
      capacitacionId: capacitacionId.toLowerCase(),
      obligatoria,
      fechaLimite,
    }));
    if (!cambios.length) return;
    const claves = new Set(
      cambios.map(({ puestoId, capacitacionId }) => `${puestoId}:${capacitacionId}`),
    );
    if (claves.size !== cambios.length)
      throw new BadRequestException('Una casilla aparece más de una vez.');
    const cursos = [...new Set(cambios.map((c) => c.capacitacionId))];
    const puestosIds = [...new Set(cambios.map((c) => c.puestoId))];

    await this.db.$transaction(async (tx) => {
      // Comparte el bloqueo por curso con el editor individual de asignaciones.
      const publicadas = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM capacitaciones
        WHERE empresa_id = ${empresaId}::uuid AND estado = 'PUBLISHED'
          AND id IN (${Prisma.join(cursos.map((id) => Prisma.sql`${id}::uuid`))})
        ORDER BY id FOR UPDATE
      `;
      if (publicadas.length !== cursos.length)
        throw new BadRequestException(
          'Solo se pueden modificar capacitaciones publicadas de tu empresa.',
        );

      const puestos = await tx.puesto.findMany({
        where: { id: { in: puestosIds }, empresaId },
        select: { id: true, activo: true, area: { select: { activa: true } } },
      });
      if (puestos.length !== puestosIds.length) throw new BadRequestException(MSJ_PUESTO_AJENO);
      const disponibles = new Set(
        puestos.filter((p) => p.activo && p.area?.activa).map((p) => p.id),
      );
      const altas = cambios.filter((c) => c.obligatoria);
      const conFecha = altas.filter((c) => c.fechaLimite !== undefined);
      const existentes = conFecha.length
        ? await tx.asignacionCapacitacion.findMany({
            where: {
              OR: conFecha.map(({ puestoId, capacitacionId }) => ({ puestoId, capacitacionId })),
            },
            select: { puestoId: true, capacitacionId: true, fechaLimite: true },
          })
        : [];
      const previas = new Map(
        existentes.map((a) => [`${a.puestoId}:${a.capacitacionId}`, aTexto(a.fechaLimite)]),
      );
      if (
        altas.some(
          (c) => !disponibles.has(c.puestoId) && !previas.has(`${c.puestoId}:${c.capacitacionId}`),
        )
      )
        throw new BadRequestException(MSJ_PUESTO_NO_DISPONIBLE);
      const hoy = hoyEnPeru(ahora);
      for (const c of conFecha) {
        const fecha = c.fechaLimite;
        if (fecha && !fechaValida(fecha)) throw new BadRequestException(MSJ_FECHA_INVALIDA);
        if (fecha && fecha !== previas.get(`${c.puestoId}:${c.capacitacionId}`) && fecha < hoy)
          throw new BadRequestException(MSJ_FECHA_PASADA);
      }

      const bajas = cambios.filter((c) => !c.obligatoria);
      if (bajas.length)
        await tx.asignacionCapacitacion.deleteMany({
          where: {
            OR: bajas.map(({ puestoId, capacitacionId }) => ({ puestoId, capacitacionId })),
          },
        });
      const sinFecha = altas.filter((c) => c.fechaLimite === undefined);
      if (sinFecha.length)
        await tx.asignacionCapacitacion.createMany({
          data: sinFecha.map(({ puestoId, capacitacionId }) => ({
            puestoId,
            capacitacionId,
            asignadoPorId: s.id,
          })),
          skipDuplicates: true,
        });
      for (const { puestoId, capacitacionId, fechaLimite: fecha } of conFecha) {
        const fechaLimite = fecha ? new Date(`${fecha}T00:00:00Z`) : null;
        await tx.asignacionCapacitacion.upsert({
          where: { capacitacionId_puestoId: { capacitacionId, puestoId } },
          create: { capacitacionId, puestoId, fechaLimite, asignadoPorId: s.id },
          update: { fechaLimite },
        });
      }
    });
  }

  private empresaAdministrada(s: UsuarioSesion) {
    if (s.rol !== 'ADMINISTRADOR_EMPRESA' || !s.empresaId) throw new ForbiddenException();
    return s.empresaId;
  }

  private async curso(s: UsuarioSesion, id: string) {
    const empresaId = this.empresaAdministrada(s);
    const curso = await this.db.capacitacion.findFirst({
      where: { id, empresaId },
      select: { id: true, titulo: true, estado: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    return curso;
  }

  async listar(s: UsuarioSesion, id: string) {
    const capacitacion = await this.curso(s, id);
    const asignaciones = await this.db.asignacionCapacitacion.findMany({
      where: { capacitacionId: id },
      orderBy: { creadoEn: 'asc' },
      select: {
        puestoId: true,
        fechaLimite: true,
        puesto: {
          select: {
            nombre: true,
            area: { select: { nombre: true } },
            _count: { select: { usuarios: { where: { activo: true, rol: 'TRABAJADOR' } } } },
          },
        },
      },
    });
    return {
      capacitacion,
      asignaciones: asignaciones.map((a) => ({
        puestoId: a.puestoId,
        puesto: a.puesto.nombre,
        area: a.puesto.area?.nombre ?? null,
        fechaLimite: aTexto(a.fechaLimite),
        trabajadores: a.puesto._count.usuarios,
      })),
    };
  }

  /** Reemplaza el conjunto de puestos asignados (agrega, actualiza la fecha y quita). */
  async guardar(s: UsuarioSesion, id: string, dto: AsignarPuestosDto, ahora = new Date()) {
    await this.curso(s, id);
    const ids = dto.puestos.map((p) => p.puestoId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException(MSJ_PUESTO_REPETIDO);

    const [puestos, actuales] = await Promise.all([
      this.db.puesto.findMany({
        where: { id: { in: ids }, empresaId: s.empresaId! },
        select: { id: true, activo: true, area: { select: { activa: true } } },
      }),
      this.db.asignacionCapacitacion.findMany({
        where: { capacitacionId: id },
        select: { puestoId: true, fechaLimite: true },
      }),
    ]);
    if (puestos.length !== ids.length) throw new BadRequestException(MSJ_PUESTO_AJENO);
    const previa = new Map(actuales.map((a) => [a.puestoId, aTexto(a.fechaLimite)]));
    const hoy = hoyEnPeru(ahora);
    for (const p of dto.puestos) {
      const puesto = puestos.find((x) => x.id === p.puestoId)!;
      // Los ya asignados se conservan aunque su puesto se haya desactivado después.
      if (!previa.has(p.puestoId) && (!puesto.activo || !puesto.area?.activa))
        throw new BadRequestException(MSJ_PUESTO_NO_DISPONIBLE);
      const fecha = p.fechaLimite ?? null;
      if (fecha && !fechaValida(fecha)) throw new BadRequestException(MSJ_FECHA_INVALIDA);
      if (fecha && fecha !== previa.get(p.puestoId) && fecha < hoy)
        throw new BadRequestException(MSJ_FECHA_PASADA);
    }

    await this.db.$transaction(async (tx) => {
      const filas = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM capacitaciones WHERE id = ${id}::uuid AND empresa_id = ${s.empresaId}::uuid FOR UPDATE`;
      if (!filas.length)
        throw new NotFoundException('La capacitación no existe o no tienes acceso.');
      await tx.asignacionCapacitacion.deleteMany({
        where: { capacitacionId: id, puestoId: { notIn: ids } },
      });
      for (const p of dto.puestos) {
        const fechaLimite = p.fechaLimite ? new Date(`${p.fechaLimite}T00:00:00Z`) : null;
        await tx.asignacionCapacitacion.upsert({
          where: { capacitacionId_puestoId: { capacitacionId: id, puestoId: p.puestoId } },
          create: { capacitacionId: id, puestoId: p.puestoId, fechaLimite, asignadoPorId: s.id },
          update: { fechaLimite },
        });
      }
    });
    return this.listar(s, id);
  }
}
