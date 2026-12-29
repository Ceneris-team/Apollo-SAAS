import type { FilaReporteFormacionDto } from '@apollo/shared/src/dtos/reporte-formacion.dto';
import { Prisma } from '../generated/prisma/client';
import { diasEntre, estadoDe, porcentaje, urgenciaDe } from '../mis-capacitaciones/politica';

export interface FilaFormacionBD {
  id: string;
  trabajador: string;
  sede: string | null;
  area: string | null;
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
  creadoEn?: string | null;
}

/** Una fila por trabajador y curso, incluso cuando nunca se creó un avance.
 * Se conserva el historial anterior, pero su plazo solo cuenta si tiene una asignación vigente.
 * La unión y paginación se ejecutan en PostgreSQL y respetan el contexto RLS de la petición.
 */
export function consultaFormacion(
  usuario: { empresaId: string; sedeId?: string; areaId?: string },
  hoy: string,
  pagina: number,
  porPagina: number,
  soloVencidas: boolean,
) {
  const vencida = Prisma.sql`f.fecha_limite < ${hoy}::date AND (f.mejor_nota IS NULL OR f.mejor_nota < f.nota_minima)`;
  return Prisma.sql`
    WITH trabajadores AS (
      SELECT id, puesto_id, sede_id, area_id, nombres, apellidos, activo, creado_en
      FROM usuarios
      WHERE empresa_id = ${usuario.empresaId}::uuid AND rol = 'TRABAJADOR'
        ${usuario.sedeId ? Prisma.sql`AND sede_id = ${usuario.sedeId}::uuid` : Prisma.empty}
        ${usuario.areaId ? Prisma.sql`AND area_id = ${usuario.areaId}::uuid` : Prisma.empty}
    ), asignadas AS (
      SELECT t.id AS usuario_id, a.capacitacion_id, a.fecha_limite
      FROM trabajadores t JOIN asignaciones_capacitacion a ON a.puesto_id = t.puesto_id
      WHERE t.activo
      UNION ALL
      SELECT t.id, a.capacitacion_id, NULL::date
      FROM trabajadores t JOIN asignaciones_trabajador a ON a.usuario_id = t.id
      WHERE t.activo AND a.empresa_id = ${usuario.empresaId}::uuid
    ), pares AS (
      SELECT usuario_id, capacitacion_id, MAX(fecha_limite) AS fecha_limite, BOOL_OR(vigente) AS vigente
      FROM (
        SELECT usuario_id, capacitacion_id, fecha_limite, TRUE AS vigente FROM asignadas
        UNION ALL
        SELECT a.usuario_id, a.capacitacion_id, NULL::date, FALSE
        FROM avances_capacitacion a JOIN trabajadores t ON t.id = a.usuario_id
      ) fuentes
      GROUP BY usuario_id, capacitacion_id
    ), filas AS (
      SELECT COALESCE(a.id::text, t.id::text || ':' || c.id::text) AS id,
        CONCAT_WS(' ', t.nombres, t.apellidos) AS trabajador,
        s.nombre AS sede, ar.nombre AS area, c.titulo AS capacitacion,
        (a.id IS NOT NULL) AS tiene_avance,
        COALESCE(a.capsulas_completadas, 0) AS capsulas_completadas,
        a.mejor_nota, COALESCE(a.intentos_usados, 0) AS intentos_usados, a.iniciado_en,
        c.nota_minima, c.intentos, c.id AS curso_id, t.id AS trabajador_id,
        a.actualizado_en,
        CASE
          WHEN p.vigente THEN
            CASE
              WHEN COALESCE(p.fecha_limite, c.fecha_limite) IS NOT NULL
               AND COALESCE(p.fecha_limite, c.fecha_limite) < GREATEST(
                 (t.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima')::date,
                 -- HU-77: una recertificación no hereda el plazo que venció antes de asignarse.
                 (SELECT MAX(r.creado_en AT TIME ZONE 'America/Lima')::date FROM recertificaciones r
                  WHERE r.usuario_id = t.id AND r.capacitacion_id = c.id)
               )
              THEN NULL
              ELSE COALESCE(p.fecha_limite, c.fecha_limite)
            END
        END AS fecha_limite,
        t.creado_en
      FROM pares p JOIN trabajadores t ON t.id = p.usuario_id
      JOIN capacitaciones c ON c.id = p.capacitacion_id
      LEFT JOIN avances_capacitacion a ON a.usuario_id = p.usuario_id AND a.capacitacion_id = p.capacitacion_id
      LEFT JOIN sedes s ON s.id = t.sede_id AND s.empresa_id = c.empresa_id
      LEFT JOIN areas ar ON ar.id = t.area_id AND ar.empresa_id = c.empresa_id
      WHERE c.empresa_id = ${usuario.empresaId}::uuid AND c.estado = 'PUBLISHED'
    )
    SELECT f.id, f.trabajador, f.sede, f.area, f.capacitacion,
      f.tiene_avance AS "tieneAvance", f.capsulas_completadas AS "capsulasCompletadas",
      f.mejor_nota AS "mejorNota", f.intentos_usados AS "intentosUsados", f.iniciado_en AS "iniciadoEn",
      f.nota_minima AS "notaMinima", f.intentos,
      (SELECT COUNT(*)::int FROM capsulas WHERE capacitacion_id = f.curso_id) AS "totalCapsulas",
      TO_CHAR(f.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite",
      TO_CHAR((f.creado_en AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima')::date, 'YYYY-MM-DD') AS "creadoEn"
    FROM filas f
    ${soloVencidas ? Prisma.sql`WHERE ${vencida}` : Prisma.empty}
    ORDER BY (${vencida}) DESC NULLS LAST, f.fecha_limite ASC NULLS LAST,
      f.actualizado_en DESC NULLS LAST, f.trabajador_id, f.curso_id
    LIMIT ${porPagina + 1} OFFSET ${(pagina - 1) * porPagina}
  `;
}

export function filaFormacion(fila: FilaFormacionBD, hoy: string): FilaReporteFormacionDto {
  if (fila.fechaLimite && fila.creadoEn && fila.fechaLimite < fila.creadoEn) {
    fila = { ...fila, fechaLimite: null };
  }
  const estadoBase = estadoDe(fila.tieneAvance ? fila : null, fila.notaMinima, fila.intentos);
  const desaprobada =
    estadoBase === 'SIN_INTENTOS' &&
    fila.mejorNota !== null &&
    fila.mejorNota < fila.notaMinima &&
    fila.totalCapsulas > 0 &&
    fila.capsulasCompletadas >= fila.totalCapsulas;
  const estado = desaprobada ? 'DESAPROBADA' : estadoBase;
  const aprobada = estado === 'APROBADA';
  const diasRestantes = fila.fechaLimite ? diasEntre(hoy, fila.fechaLimite) : null;
  return {
    id: fila.id,
    trabajador: fila.trabajador,
    sede: fila.sede,
    area: fila.area,
    capacitacion: fila.capacitacion,
    nota: fila.mejorNota,
    aprobada,
    estado,
    avance: aprobada ? 100 : porcentaje(fila.capsulasCompletadas, fila.totalCapsulas),
    fechaLimite: fila.fechaLimite,
    diasRestantes,
    urgencia: urgenciaDe(estadoBase, diasRestantes),
  };
}
