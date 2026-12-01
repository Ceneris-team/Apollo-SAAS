import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';

/** Estados en los que el creador puede modificar material y recorrido. */
export const ESTADOS_EDITABLES = ['DRAFT', 'OBSERVED'] as const;

/** Administrador: capacitaciones de su empresa. Supervisor: solo las que creó. */
export function filtroCapacitacion(s: UsuarioSesion, id: string) {
  if (!s.empresaId || !['SUPERVISOR', 'ADMINISTRADOR_EMPRESA'].includes(s.rol))
    throw new ForbiddenException();
  return { id, empresaId: s.empresaId, ...(s.rol === 'SUPERVISOR' ? { creadoPorId: s.id } : {}) };
}

export function esEditable(estado: string) {
  return (ESTADOS_EDITABLES as readonly string[]).includes(estado);
}

export function exigirEditable(estado: string, mensaje: string) {
  if (!esEditable(estado)) throw new ConflictException(mensaje);
}
