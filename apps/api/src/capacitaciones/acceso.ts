import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';
import type { EstadoCapacitacion } from '../generated/prisma/enums';
import type { PrismaService } from '../prisma/prisma.service';

/** Estados en los que el creador puede modificar material y recorrido. */
export const ESTADOS_EDITABLES = ['DRAFT', 'OBSERVED'] as const;

/**
 * HU-12 (CA2) / DEF-197: lo que solo el administrador de empresa puede configurar
 * (evaluación final y pesos de la nota) también se toca mientras el curso está en
 * su revisión; si no, el que le envía el supervisor nunca se podría publicar.
 */
export const ESTADOS_CONFIGURABLES_ADMIN = [...ESTADOS_EDITABLES, 'IN_REVIEW'] as const;

export function estadosConfigurables(rol: string): readonly EstadoCapacitacion[] {
  return rol === 'ADMINISTRADOR_EMPRESA' ? ESTADOS_CONFIGURABLES_ADMIN : ESTADOS_EDITABLES;
}

export function esConfigurable(estado: string, rol: string) {
  return (estadosConfigurables(rol) as readonly string[]).includes(estado);
}

export async function bloquearCursoPublicado(
  tx: Prisma.TransactionClient,
  cursoId: string,
  empresaId: string,
) {
  const publicado = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM capacitaciones
    WHERE id = ${cursoId}::uuid AND empresa_id = ${empresaId}::uuid AND estado = 'PUBLISHED'
    FOR SHARE
  `;
  if (!publicado.length) throw new NotFoundException('La capacitación ya no está publicada.');
}

/** Administrador: capacitaciones de su empresa. Supervisor: solo las que creó. */
export function filtroCapacitacion(s: UsuarioSesion, id: string) {
  if (!s.empresaId || !['SUPERVISOR', 'ADMINISTRADOR_EMPRESA'].includes(s.rol))
    throw new ForbiddenException();
  return { id, empresaId: s.empresaId, ...(s.rol === 'SUPERVISOR' ? { creadoPorId: s.id } : {}) };
}

/** Puesto actual del trabajador y los que tuvo antes según su historial (HU-16). */
export interface PuestosTrabajador {
  actual: string | null;
  anteriores: string[];
}

type DbPuestos = Pick<PrismaService, 'usuario' | 'historialPuesto'>;

/** null si el usuario no existe, está inactivo o no es de la empresa de la sesión. */
export async function puestosDelTrabajador(
  db: DbPuestos,
  s: UsuarioSesion,
): Promise<PuestosTrabajador | null> {
  if (!s.empresaId) return null;
  const [usuario, historial] = await Promise.all([
    db.usuario.findFirst({
      where: { id: s.id, empresaId: s.empresaId, activo: true },
      select: { puestoId: true },
    }),
    db.historialPuesto.findMany({
      where: { usuarioId: s.id, empresaId: s.empresaId, puestoAnteriorId: { not: null } },
      select: { puestoAnteriorId: true },
    }),
  ]);
  if (!usuario) return null;
  const anteriores = [...new Set(historial.map((h) => h.puestoAnteriorId!))].filter(
    (p) => p !== usuario.puestoId,
  );
  return { actual: usuario.puestoId, anteriores };
}

/**
 * DEF-16 (HU-20) y DEF-22 (HU-44): capacitaciones que el trabajador puede
 * consultar. Solo publicadas de su empresa y asignadas a su puesto actual, o a
 * un puesto que tuvo antes si ya tiene avance en ellas (historial de HU-16).
 * Lo que ya aprobó siempre queda para consulta (DEF-67, HU-16 CA2).
 * Nunca borradores, capacitaciones de otra empresa ni de puestos que no tuvo.
 */
export function filtroCapacitacionTrabajador(
  s: UsuarioSesion,
  id: string,
  puestos: PuestosTrabajador,
): Prisma.CapacitacionWhereInput {
  if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
  return {
    id,
    empresaId: s.empresaId,
    estado: 'PUBLISHED',
    OR: [
      ...asignacionesVigentes(s.empresaId, s.id, puestos.actual),
      // DEF-67 (HU-16 CA2): la que aprobó sigue abierta para consulta aunque se
      // haya quitado de los puestos que tuvo.
      { avances: { some: { usuarioId: s.id, aprobadoEn: { not: null } } } },
      // HU-77: lo que aprobó y venció se conserva para consulta, como cualquier aprobada.
      { recertificaciones: { some: { usuarioId: s.id } } },
      ...(puestos.anteriores.length
        ? [
            {
              asignaciones: { some: { puestoId: { in: puestos.anteriores } } },
              avances: { some: { usuarioId: s.id } },
            },
          ]
        : []),
    ],
  };
}

export function asignacionesVigentes(
  empresaId: string,
  usuarioId: string,
  puestoId: string | null,
): Prisma.CapacitacionWhereInput[] {
  return [
    { asignacionesDirectas: { some: { empresaId, usuarioId } } },
    ...(puestoId ? [{ asignaciones: { some: { puestoId } } }] : []),
  ];
}

export function esEditable(estado: string) {
  return (ESTADOS_EDITABLES as readonly string[]).includes(estado);
}

export function exigirEditable(estado: string, mensaje: string) {
  if (!esEditable(estado)) throw new ConflictException(mensaje);
}
