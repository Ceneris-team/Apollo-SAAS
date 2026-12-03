import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';

/** Estados en los que el creador puede modificar material y recorrido. */
export const ESTADOS_EDITABLES = ['DRAFT', 'OBSERVED'] as const;

/** Administrador: capacitaciones de su empresa. Supervisor: solo las que creó. */
export function filtroCapacitacion(s: UsuarioSesion, id: string) {
  if (!s.empresaId || !['SUPERVISOR', 'ADMINISTRADOR_EMPRESA'].includes(s.rol))
    throw new ForbiddenException();
  return { id, empresaId: s.empresaId, ...(s.rol === 'SUPERVISOR' ? { creadoPorId: s.id } : {}) };
}

/**
 * DEF-16 (HU-20): capacitaciones que el trabajador puede consultar. Solo publicadas
 * de su empresa y asignadas a su puesto actual, o en las que ya tiene avance
 * (historial de HU-16). Nunca borradores ni capacitaciones de otra empresa.
 */
export function filtroCapacitacionTrabajador(
  s: UsuarioSesion,
  id: string,
  puestoId: string | null,
): Prisma.CapacitacionWhereInput {
  if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
  return {
    id,
    empresaId: s.empresaId,
    estado: 'PUBLISHED',
    OR: [
      ...(puestoId ? [{ asignaciones: { some: { puestoId } } }] : []),
      { avances: { some: { usuarioId: s.id } } },
    ],
  };
}

export function esEditable(estado: string) {
  return (ESTADOS_EDITABLES as readonly string[]).includes(estado);
}

export function exigirEditable(estado: string, mensaje: string) {
  if (!esEditable(estado)) throw new ConflictException(mensaje);
}
