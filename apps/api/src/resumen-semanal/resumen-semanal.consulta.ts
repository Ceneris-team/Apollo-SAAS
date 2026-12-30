import type { PendienteResumenSemanalDto } from '@apollo/shared/src/dtos/resumen-semanal.dto';
import { Prisma } from '../generated/prisma/client';
import { diasEntre, estadoDe, porcentaje } from '../mis-capacitaciones/politica';

export interface AlcanceEquipoSupervisor {
  empresaId: string;
  sedeId?: string | null;
  areaId?: string | null;
}

export interface FilaPendienteResumenBD {
  trabajadorId: string;
  trabajador: string;
  sede: string | null;
  area: string | null;
  capacitacionId: string;
  capacitacion: string;
  tieneAvance: boolean;
  capsulasCompletadas: number;
  mejorNota: number | null;
  intentosUsados: number;
  iniciadoEn: Date | null;
  notaMinima: number;
  intentos: number;
  totalCapsulas: number;
  fechaLimite: string | null;
  creadoEn: string | null;
}

/**
 * HU-74 (CA-1): obtiene el listado actualizado de capacitaciones pendientes
 * únicamente para los trabajadores activos de la sede y/o área autorizada del
 * supervisor dentro de su empresa. Respeta RLS y la regla de vigencia de HU-77.
 */
export function consultaPendientesEquipo(alcance: AlcanceEquipoSupervisor, hoy: string) {
  const vencida = Prisma.sql`f.fecha_limite < ${hoy}::date`;
  return Prisma.sql`
    WITH trabajadores AS (
      SELECT id, puesto_id, sede_id, area_id, nombres, apellidos, creado_en
      FROM usuarios
      WHERE empresa_id = ${alcance.empresaId}::uuid
        AND rol = 'TRABAJADOR'
        AND activo = TRUE
        ${alcance.sedeId ? Prisma.sql`AND sede_id = ${alcance.sedeId}::uuid` : Prisma.empty}
        ${alcance.areaId ? Prisma.sql`AND area_id = ${alcance.areaId}::uuid` : Prisma.empty}
    ), asignadas AS (
      SELECT t.id AS usuario_id, a.capacitacion_id, a.fecha_limite
      FROM trabajadores t
      JOIN asignaciones_capacitacion a ON a.puesto_id = t.puesto_id
      UNION ALL
      SELECT t.id, a.capacitacion_id, NULL::date
      FROM trabajadores t
      JOIN asignaciones_trabajador a ON a.usuario_id = t.id
      WHERE a.empresa_id = ${alcance.empresaId}::uuid
    ), pares AS (
      SELECT usuario_id, capacitacion_id, MAX(fecha_limite) AS fecha_limite
      FROM asignadas
      GROUP BY usuario_id, capacitacion_id
    ), filas AS (
      SELECT
        t.id AS trabajador_id,
        CONCAT_WS(' ', t.nombres, t.apellidos) AS trabajador,
        s.nombre AS sede,
        ar.nombre AS area,
        c.id AS capacitacion_id,
        c.titulo AS capacitacion,
        (a.id IS NOT NULL) AS tiene_avance,
        COALESCE(a.capsulas_completadas, 0) AS capsulas_completadas,
        a.mejor_nota,
        COALESCE(a.intentos_usados, 0) AS intentos_usados,
        a.iniciado_en,
        c.nota_minima,
        c.intentos,
        CASE
          WHEN COALESCE(p.fecha_limite, c.fecha_limite) IS NOT NULL
           AND COALESCE(p.fecha_limite, c.fecha_limite) < GREATEST(
             (t.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima')::date,
             -- HU-77: una recertificación no hereda un plazo vencido anterior.
             (SELECT MAX(r.creado_en AT TIME ZONE 'America/Lima')::date FROM recertificaciones r
              WHERE r.usuario_id = t.id AND r.capacitacion_id = c.id)
           )
          THEN NULL
          ELSE COALESCE(p.fecha_limite, c.fecha_limite)
        END AS fecha_limite,
        t.creado_en
      FROM pares p
      JOIN trabajadores t ON t.id = p.usuario_id
      JOIN capacitaciones c ON c.id = p.capacitacion_id
      LEFT JOIN avances_capacitacion a
        ON a.usuario_id = p.usuario_id AND a.capacitacion_id = p.capacitacion_id
      LEFT JOIN sedes s ON s.id = t.sede_id AND s.empresa_id = c.empresa_id
      LEFT JOIN areas ar ON ar.id = t.area_id AND ar.empresa_id = c.empresa_id
      WHERE c.empresa_id = ${alcance.empresaId}::uuid
        AND c.estado = 'PUBLISHED'
        AND (a.mejor_nota IS NULL OR a.mejor_nota < c.nota_minima)
    )
    SELECT
      f.trabajador_id AS "trabajadorId",
      f.trabajador,
      f.sede,
      f.area,
      f.capacitacion_id AS "capacitacionId",
      f.capacitacion,
      f.tiene_avance AS "tieneAvance",
      f.capsulas_completadas AS "capsulasCompletadas",
      f.mejor_nota AS "mejorNota",
      f.intentos_usados AS "intentosUsados",
      f.iniciado_en AS "iniciadoEn",
      f.nota_minima AS "notaMinima",
      f.intentos,
      (SELECT COUNT(*)::int FROM capsulas WHERE capacitacion_id = f.capacitacion_id) AS "totalCapsulas",
      TO_CHAR(f.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite",
      TO_CHAR((f.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima')::date, 'YYYY-MM-DD') AS "creadoEn"
    FROM filas f
    ORDER BY (${vencida}) DESC NULLS LAST,
      f.fecha_limite ASC NULLS LAST,
      f.trabajador ASC,
      f.capacitacion ASC
  `;
}

export function mapearPendienteResumen(
  fila: FilaPendienteResumenBD,
  hoy: string,
): PendienteResumenSemanalDto | null {
  const fechaLimite =
    fila.fechaLimite && fila.creadoEn && fila.fechaLimite < fila.creadoEn ? null : fila.fechaLimite;

  const estadoBase = estadoDe(fila.tieneAvance ? fila : null, fila.notaMinima, fila.intentos);
  if (estadoBase === 'APROBADA') return null;

  const desaprobada =
    estadoBase === 'SIN_INTENTOS' &&
    fila.mejorNota !== null &&
    fila.mejorNota < fila.notaMinima &&
    fila.totalCapsulas > 0 &&
    fila.capsulasCompletadas >= fila.totalCapsulas;
  const estado = desaprobada ? 'DESAPROBADA' : estadoBase;
  const diasRestantes = fechaLimite ? diasEntre(hoy, fechaLimite) : null;

  return {
    trabajadorId: fila.trabajadorId,
    trabajador: fila.trabajador,
    sede: fila.sede,
    area: fila.area,
    capacitacionId: fila.capacitacionId,
    capacitacion: fila.capacitacion,
    estado,
    avance: porcentaje(fila.capsulasCompletadas, fila.totalCapsulas),
    fechaLimite,
    diasRestantes,
    vencida: diasRestantes !== null && diasRestantes < 0,
  };
}
