import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { hoyEnPeru } from '../sedes/sedes.service';
import {
  comparar,
  diasEntre,
  estadoDe,
  porcentaje,
  urgenciaDe,
  type Estado,
} from './politica';

type AsignacionVisible = {
  fechaLimite: Date | null;
  capacitacion: {
    id: string;
    titulo: string;
    descripcion: string;
    categoria: string;
    duracionMinutos: number;
    notaMinima: number;
    intentos: number;
    _count: { capsulas: number };
  };
};

const aTexto = (fecha: Date | null) =>
  fecha ? fecha.toISOString().slice(0, 10) : null;

const capacitacionVisible = {
  id: true,
  titulo: true,
  descripcion: true,
  categoria: true,
  duracionMinutos: true,
  notaMinima: true,
  intentos: true,
  _count: { select: { capsulas: true } },
} as const;

@Injectable()
export class MisCapacitacionesService {
  constructor(private readonly db: PrismaService) {}

  /**
   * CA1 y CA2 de HU-44. Solo capacitaciones publicadas y asignadas al puesto
   * actual del trabajador. Las que aprobó en un puesto anterior se conservan
   * como historial (su certificado no desaparece al cambiar de puesto).
   */
  async listar(s: UsuarioSesion, ahora = new Date()) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    const usuario = await this.db.usuario.findFirst({
      where: { id: s.id, empresaId: s.empresaId },
      select: {
        nombres: true,
        puestoId: true,
        puesto: { select: { nombre: true } },
      },
    });
    if (!usuario) throw new ForbiddenException();
    const hoy = hoyEnPeru(ahora);

    const puestoId = usuario.puestoId;
    const [asignaciones, avances] = await Promise.all([
      puestoId
        ? this.db.asignacionCapacitacion.findMany({
            where: {
              puestoId,
              capacitacion: { empresaId: s.empresaId, estado: 'PUBLISHED' },
            },
            select: {
              fechaLimite: true,
              capacitacion: { select: capacitacionVisible },
            },
          })
        : Promise.resolve([] as AsignacionVisible[]),
      this.db.avanceCapacitacion.findMany({
        where: { usuarioId: s.id, capacitacion: { empresaId: s.empresaId } },
        select: {
          capacitacionId: true,
          capsulasCompletadas: true,
          mejorNota: true,
          intentosUsados: true,
          iniciadoEn: true,
          aprobadoEn: true,
          actualizadoEn: true,
          capacitacion: { select: capacitacionVisible },
        },
      }),
    ]);
    const avancePor = new Map(avances.map((a) => [a.capacitacionId, a]));

    type Cap = (typeof asignaciones)[number]['capacitacion'];
    const armar = (c: Cap, fechaLimite: Date | null, historial: boolean) => {
      const avance = avancePor.get(c.id) ?? null;
      const estado: Estado = estadoDe(avance, c.notaMinima, c.intentos);
      const total = c._count.capsulas;
      const completadas = Math.min(avance?.capsulasCompletadas ?? 0, total);
      const limite = aTexto(fechaLimite);
      const diasRestantes = limite ? diasEntre(hoy, limite) : null;
      const intentosUsados = avance?.intentosUsados ?? 0;
      return {
        id: c.id,
        titulo: c.titulo,
        descripcion: c.descripcion,
        categoria: c.categoria,
        duracionMinutos: c.duracionMinutos,
        estado,
        avance: {
          // Aprobada cuenta como completa aunque el registro de cápsulas quede atrás.
          porcentaje:
            estado === 'APROBADA' ? 100 : porcentaje(completadas, total),
          completadas: estado === 'APROBADA' ? total : completadas,
          total,
        },
        nota: {
          mejor: avance?.mejorNota ?? null,
          minima: c.notaMinima,
          intentosUsados,
          intentosMaximos: c.intentos,
          intentosRestantes: Math.max(0, c.intentos - intentosUsados),
        },
        fechaLimite: limite,
        diasRestantes,
        urgencia: urgenciaDe(estado, diasRestantes),
        aprobadoEn: avance?.aprobadoEn?.toISOString() ?? null,
        historial,
        actualizadoEn: avance?.actualizadoEn ?? null,
      };
    };

    const items = asignaciones.map((a) =>
      armar(a.capacitacion, a.fechaLimite, false),
    );
    const asignadas = new Set(items.map((i) => i.id));
    for (const a of avances) {
      if (asignadas.has(a.capacitacionId)) continue;
      const item = armar(a.capacitacion, null, true);
      if (item.estado === 'APROBADA') items.push(item);
    }
    items.sort(comparar);

    const cuenta = (e: Estado) => items.filter((i) => i.estado === e).length;
    const porVencer = items
      .filter((i) => i.estado !== 'APROBADA' && i.diasRestantes !== null)
      .sort((a, b) => a.diasRestantes! - b.diasRestantes!)[0];
    const continuar = items
      .filter((i) => i.estado === 'EN_CURSO' && i.actualizadoEn)
      .sort(
        (a, b) => b.actualizadoEn!.getTime() - a.actualizadoEn!.getTime(),
      )[0];

    return {
      trabajador: {
        nombres: usuario.nombres,
        puesto: usuario.puesto?.nombre ?? null,
      },
      hoy,
      sinPuesto: !usuario.puestoId,
      resumen: {
        total: items.length,
        pendientes: cuenta('PENDIENTE'),
        enCurso: cuenta('EN_CURSO'),
        sinIntentos: cuenta('SIN_INTENTOS'),
        aprobadas: cuenta('APROBADA'),
        proximoVencimiento: porVencer
          ? {
              id: porVencer.id,
              titulo: porVencer.titulo,
              diasRestantes: porVencer.diasRestantes!,
            }
          : null,
      },
      continuarId: continuar?.id ?? null,
      capacitaciones: items.map((i) => {
        const { actualizadoEn, ...publico } = i;
        void actualizadoEn;
        return publico;
      }),
    };
  }
}
