import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { RecursoLimite } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ActualizarLimitesDto } from './limites.dto';
import { LimitesService } from './limites.service';
import { creditosDelPeriodo, periodoIa } from './politica';

export const MSJ_PLAN_INEXISTENTE = 'El plan seleccionado no existe';
const RECURSOS: RecursoLimite[] = ['USUARIOS', 'ALMACENAMIENTO', 'CREDITOS_IA', 'SEDES'];
const HISTORIAL = 10;

const SELECCION_EXCEPCIONES = {
  limiteUsuarios: true,
  limiteAlmacenamientoBytes: true,
  limiteCreditosIa: true,
  limiteSedes: true,
} as const;

type Excepciones = {
  limiteUsuarios: number | null;
  limiteAlmacenamientoBytes: bigint | number | null;
  limiteCreditosIa: number | null;
  /** Opcional: el historial anterior a DEF-59 no la tiene. */
  limiteSedes?: number | null;
};

/** En JSON los bytes viajan como número (seguro hasta 9 PB). */
const excepcionesJson = (e: Excepciones) => ({
  limiteUsuarios: e.limiteUsuarios,
  limiteAlmacenamientoBytes:
    e.limiteAlmacenamientoBytes === null ? null : Number(e.limiteAlmacenamientoBytes),
  limiteCreditosIa: e.limiteCreditosIa,
  limiteSedes: e.limiteSedes ?? null,
});

/** HU-03 (APO-15): consulta y edición de plan y límites por el superadministrador. */
@Injectable()
export class LimitesEmpresaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limites: LimitesService,
  ) {}

  async planes() {
    const planes = await this.prisma.plan.findMany({ orderBy: { orden: 'asc' } });
    return planes.map(({ actualizadoEn: _, ...p }) => ({
      ...p,
      maxAlmacenamientoBytes: Number(p.maxAlmacenamientoBytes),
    }));
  }

  /** Uso de todas las empresas, en 3 consultas agregadas (no una por empresa). */
  async usoEmpresas() {
    const config = await this.prisma.configuracionIa.findUnique({ where: { id: 1 } });
    const tipo = config?.periodo ?? 'MENSUAL';
    const periodo = periodoIa(tipo);
    const [empresas, usuarios, bytes, creditos, sedes] = await Promise.all([
      this.prisma.empresa.findMany({
        select: {
          id: true,
          planId: true,
          ...SELECCION_EXCEPCIONES,
          plan: {
            select: {
              nombre: true,
              maxUsuarios: true,
              maxAlmacenamientoBytes: true,
              creditosIaMensuales: true,
              maxSedes: true,
            },
          },
        },
      }),
      this.prisma.usuario.groupBy({
        by: ['empresaId'],
        where: { activo: true, empresaId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<{ empresa_id: string; bytes: bigint }[]>`
        SELECT c.empresa_id, COALESCE(SUM(m.bytes), 0)::bigint AS bytes
        FROM materiales_capacitacion m
        JOIN capacitaciones c ON c.id = m.capacitacion_id
        WHERE m.estado <> 'CANCELADO'
        GROUP BY c.empresa_id`,
      this.prisma.movimientoCreditosIa.groupBy({
        by: ['empresaId'],
        where: { periodo },
        _sum: { creditos: true },
      }),
      this.prisma.sede.groupBy({
        by: ['empresaId'],
        where: { activa: true },
        _count: { _all: true },
      }),
    ]);
    const porSedes = new Map(sedes.map((s) => [s.empresaId, s._count._all]));
    const porUsuarios = new Map(usuarios.map((u) => [u.empresaId, u._count._all]));
    const porBytes = new Map(bytes.map((b) => [b.empresa_id, Number(b.bytes)]));
    const porCreditos = new Map(creditos.map((c) => [c.empresaId, c._sum.creditos ?? 0]));

    return empresas.map((e) => ({
      empresaId: e.id,
      planId: e.planId,
      plan: e.plan.nombre,
      personalizado:
        e.limiteUsuarios !== null ||
        e.limiteAlmacenamientoBytes !== null ||
        e.limiteCreditosIa !== null ||
        e.limiteSedes !== null,
      recursos: [
        {
          recurso: 'USUARIOS' as const,
          uso: porUsuarios.get(e.id) ?? 0,
          limite: e.limiteUsuarios ?? e.plan.maxUsuarios,
        },
        {
          recurso: 'ALMACENAMIENTO' as const,
          uso: porBytes.get(e.id) ?? 0,
          limite: Number(e.limiteAlmacenamientoBytes ?? e.plan.maxAlmacenamientoBytes),
        },
        {
          recurso: 'CREDITOS_IA' as const,
          uso: Math.max(0, porCreditos.get(e.id) ?? 0),
          limite: creditosDelPeriodo(e.limiteCreditosIa ?? e.plan.creditosIaMensuales, tipo),
        },
        {
          recurso: 'SEDES' as const,
          uso: porSedes.get(e.id) ?? 0,
          limite: e.limiteSedes ?? e.plan.maxSedes,
        },
      ],
    }));
  }

  async detalle(empresaId: string) {
    const empresa = await this.prisma.empresa.findUnique({
      where: { id: empresaId },
      select: { id: true, planId: true, ...SELECCION_EXCEPCIONES },
    });
    if (!empresa) throw new NotFoundException('La empresa no existe');

    const [usuarios, almacenamiento, creditos, sedes, config, planes, historial] =
      await Promise.all([
        this.limites.estado(this.prisma, empresaId, 'USUARIOS'),
        this.limites.estado(this.prisma, empresaId, 'ALMACENAMIENTO'),
        this.limites.estado(this.prisma, empresaId, 'CREDITOS_IA'),
        this.limites.estado(this.prisma, empresaId, 'SEDES'),
        this.prisma.configuracionIa.findUnique({ where: { id: 1 } }),
        this.planes(),
        this.prisma.cambioLimitesEmpresa.findMany({
          where: { empresaId },
          orderBy: { realizadoEn: 'desc' },
          take: HISTORIAL,
          include: { realizadoPor: { select: { nombres: true, apellidos: true, usuario: true } } },
        }),
      ]);

    return {
      empresaId,
      planId: empresa.planId,
      excepciones: excepcionesJson(empresa),
      uso: {
        usuarios: Number(usuarios.uso),
        almacenamientoBytes: Number(almacenamiento.uso),
        creditosIa: Number(creditos.uso),
        sedes: Number(sedes.uso),
      },
      periodoCreditos: { tipo: config?.periodo ?? 'MENSUAL', periodo: creditos.periodo! },
      planes,
      historial: historial.map((h) => ({
        id: h.id,
        planAnteriorId: h.planAnteriorId,
        planNuevoId: h.planNuevoId,
        anterior: h.anterior,
        nuevo: h.nuevo,
        realizadoPor: `${h.realizadoPor.nombres} ${h.realizadoPor.apellidos}`.trim(),
        realizadoEn: h.realizadoEn,
      })),
    };
  }

  /**
   * CA1: guarda el plan y las excepciones; el siguiente intento de la empresa ya
   * usa los nuevos límites (se leen de la BD en cada acción). Si el cambio deja a
   * la empresa en el 80 % o más, se avisa como en cualquier otra acción.
   */
  async actualizar(empresaId: string, dto: ActualizarLimitesDto, actorId: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id: dto.planId } });
    if (!plan) throw new BadRequestException(MSJ_PLAN_INEXISTENTE);

    const nuevo = {
      limiteUsuarios: dto.limiteUsuarios,
      limiteAlmacenamientoBytes:
        dto.limiteAlmacenamientoBytes === null ? null : BigInt(dto.limiteAlmacenamientoBytes),
      limiteCreditosIa: dto.limiteCreditosIa,
    };

    const cambio = await this.prisma.$transaction(async (tx) => {
      const actual = await tx.empresa.findUnique({
        where: { id: empresaId },
        select: { planId: true, ...SELECCION_EXCEPCIONES },
      });
      if (!actual) throw new NotFoundException('La empresa no existe');
      // Clientes anteriores a DEF-59 no envían limiteSedes: se conserva el valor.
      const datos = {
        ...nuevo,
        limiteSedes: dto.limiteSedes === undefined ? actual.limiteSedes : dto.limiteSedes,
      };
      const antes = excepcionesJson(actual);
      const despues = excepcionesJson(datos);
      const igual =
        actual.planId === dto.planId && JSON.stringify(antes) === JSON.stringify(despues);
      if (igual) return false;
      await tx.empresa.update({ where: { id: empresaId }, data: { planId: dto.planId, ...datos } });
      await tx.cambioLimitesEmpresa.create({
        data: {
          empresaId,
          planAnteriorId: actual.planId,
          planNuevoId: dto.planId,
          anterior: antes,
          nuevo: despues,
          realizadoPorId: actorId,
        },
      });
      return true;
    });

    if (cambio) {
      for (const recurso of RECURSOS) {
        await this.limites.avisar(
          empresaId,
          await this.limites.estado(this.prisma, empresaId, recurso),
        );
      }
    }
    return this.detalle(empresaId);
  }
}
