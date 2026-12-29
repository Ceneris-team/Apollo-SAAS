import { Prisma } from '../generated/prisma/client';
import { hoyEnPeru } from '../fecha-peru';

/** HU-77: meses que puede valer una aprobación. */
export const VIGENCIA_MIN_MESES = 1;
export const VIGENCIA_MAX_MESES = 120;

/**
 * HU-77: primer día sin vigencia (AAAA-MM-DD, calendario de Perú). Se cuenta
 * desde el día de la aprobación; si el mes no tiene ese día, es el último del mes.
 */
export function vencimientoDe(aprobadoEn: Date, meses: number) {
  const [anio, mes, dia] = hoyEnPeru(aprobadoEn).split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(anio, mes - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes - 1 + meses, Math.min(dia, ultimoDia)))
    .toISOString()
    .slice(0, 10);
}

export type EstadoCertificado = 'Vigente' | 'Vencido' | 'Reemplazado';

/** Lo que hace falta consultar de un certificado para saber su estado. */
export const datosEstadoCertificado = {
  reemplazadoPor: { select: { codigo: true } },
  recertificacion: { select: { id: true } },
  avance: { select: { aprobadoEn: true } },
  capacitacion: { select: { vigenciaMeses: true } },
} as const;

/**
 * HU-77: «Reemplazado» queda solo para reemisiones. «Vencido» desde el día en que
 * termina la vigencia, aunque el proceso diario todavía no haya corrido o el
 * trabajador ya tenga un certificado nuevo.
 */
export function estadoCertificado(
  c: {
    aprobadoEn: Date;
    reemplazadoPor?: object | null;
    recertificacion?: object | null;
    avance?: { aprobadoEn: Date | null } | null;
    capacitacion?: { vigenciaMeses: number | null } | null;
  },
  ahora = new Date(),
): EstadoCertificado {
  if (c.reemplazadoPor) return 'Reemplazado';
  if (c.recertificacion) return 'Vencido';
  const meses = c.capacitacion?.vigenciaMeses;
  // Tras una reactivación el certificado se conserva (HU-57) y vale desde la última aprobación.
  return meses && vencimientoDe(c.avance?.aprobadoEn ?? c.aprobadoEn, meses) <= hoyEnPeru(ahora)
    ? 'Vencido'
    : 'Vigente';
}

/**
 * HU-77: aprobaciones vencidas que toca reasignar. Solo trabajadores activos, con el
 * curso publicado y todavía asignado (puesto actual o asignación directa).
 * `meses` sustituye a la vigencia guardada para calcular el efecto antes de guardarla.
 */
export function consultaVencidas(
  empresaId: string,
  hoy: string,
  filtro: { cursoId?: string; avanceId?: string; meses?: number; despuesDe?: string },
  limite: number | null = null,
) {
  const meses =
    filtro.meses === undefined ? Prisma.sql`c.vigencia_meses` : Prisma.sql`${filtro.meses}::int`;
  return Prisma.sql`
    SELECT a.id, a.usuario_id AS "usuarioId", a.capacitacion_id AS "capacitacionId",
           c.vigencia_meses AS "vigenciaMeses"
    FROM avances_capacitacion a
    JOIN usuarios u ON u.id = a.usuario_id AND u.empresa_id = ${empresaId}::uuid
      AND u.rol = 'TRABAJADOR' AND u.activo
    JOIN capacitaciones c ON c.id = a.capacitacion_id AND c.empresa_id = ${empresaId}::uuid
      AND c.estado = 'PUBLISHED'
    WHERE a.aprobado_en IS NOT NULL
      AND (
        (a.aprobado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima')::date
        + make_interval(months => ${meses})
      )::date <= ${hoy}::date
      AND (
        EXISTS (SELECT 1 FROM asignaciones_capacitacion p
                WHERE p.capacitacion_id = a.capacitacion_id AND p.puesto_id = u.puesto_id)
        OR EXISTS (SELECT 1 FROM asignaciones_trabajador d
                   WHERE d.capacitacion_id = a.capacitacion_id AND d.usuario_id = a.usuario_id)
      )
      ${filtro.cursoId ? Prisma.sql`AND c.id = ${filtro.cursoId}::uuid` : Prisma.empty}
      ${filtro.avanceId ? Prisma.sql`AND a.id = ${filtro.avanceId}::uuid` : Prisma.empty}
      ${filtro.despuesDe ? Prisma.sql`AND a.id > ${filtro.despuesDe}::uuid` : Prisma.empty}
    ORDER BY a.id
    ${limite ? Prisma.sql`LIMIT ${limite}` : Prisma.empty}
  `;
}

export interface AprobacionVencida {
  id: string;
  usuarioId: string;
  capacitacionId: string;
  vigenciaMeses: number | null;
}
