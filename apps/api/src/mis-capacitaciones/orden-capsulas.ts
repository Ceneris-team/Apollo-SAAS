import { ConflictException, NotFoundException } from '@nestjs/common';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';
import { puntoVigente } from './punto-guardado';
import { videosConPreguntasPendientes } from './preguntas-video';

export const MSJ_CAPSULA_BLOQUEADA =
  'Completa las cápsulas anteriores antes de continuar con esta actividad.';

type CapsulaOrden = { id: string; tipo: string };
type AvanceOrden =
  | { reiniciadoEn?: Date | null; completadoEn?: Date | null; puntoGuardado?: unknown }
  | null
  | undefined;
type DbOrden = Pick<
  Prisma.TransactionClient,
  'capacitacion' | 'intentoJuego' | 'avanceCapsula' | 'pregunta' | 'eventoAprendizaje'
>;

/** Juegos y videos requieren pruebas del servidor, no el listado enviado por el cliente. */
export async function completadasVerificadas(
  db: DbOrden,
  s: UsuarioSesion,
  cursoId: string,
  capsulas: readonly CapsulaOrden[],
  desde: Date | null | undefined,
) {
  const juegos = capsulas.filter((c) => c.tipo === 'JUEGO').map((c) => c.id);
  const videos = capsulas.filter((c) => c.tipo === 'VIDEO').map((c) => c.id);
  const [intentos, vistos, pendientes] = await Promise.all([
    juegos.length
      ? db.intentoJuego.findMany({
          where: {
            usuarioId: s.id,
            empresaId: s.empresaId!,
            ...(desde ? { completadoEn: { gte: desde } } : {}),
            revision: { capsulaId: { in: juegos }, estado: 'PUBLISHED' },
          },
          select: { revision: { select: { capsulaId: true } } },
        })
      : [],
    videos.length
      ? db.avanceCapsula.findMany({
          where: {
            usuarioId: s.id,
            capacitacionId: cursoId,
            capsulaId: { in: videos },
            completadaEn: desde ? { gte: desde } : { not: null },
          },
          select: { capsulaId: true },
        })
      : [],
    videos.length ? videosConPreguntasPendientes(db, s.id, cursoId, desde) : new Set<string>(),
  ]);
  return new Set([
    ...intentos.map(({ revision }) => revision.capsulaId),
    ...vistos
      .filter(({ capsulaId }) => !pendientes.has(capsulaId))
      .map(({ capsulaId }) => capsulaId),
  ]);
}

export function prefijoCompletado(
  capsulas: readonly CapsulaOrden[],
  completadas: ReadonlySet<string>,
) {
  const pendiente = capsulas.findIndex(({ id }) => !completadas.has(id));
  return pendiente === -1 ? capsulas.length : pendiente;
}

export async function exigirCapsulaDesbloqueada(
  db: DbOrden,
  s: UsuarioSesion,
  cursoId: string,
  capsulaId: string,
) {
  if (s.rol !== 'TRABAJADOR') return;
  const curso = await db.capacitacion.findFirst({
    where: { id: cursoId, empresaId: s.empresaId!, estado: 'PUBLISHED' },
    select: {
      versionCapsulas: true,
      versionPreguntas: true,
      capsulas: { orderBy: [{ orden: 'asc' }, { id: 'asc' }], select: { id: true, tipo: true } },
      avances: {
        where: { usuarioId: s.id },
        select: { reiniciadoEn: true, completadoEn: true, puntoGuardado: true },
        take: 1,
      },
    },
  });
  if (!curso) throw new NotFoundException('La capacitación no está disponible.');
  const indice = curso.capsulas.findIndex(({ id }) => id === capsulaId);
  if (indice < 0) throw new NotFoundException('Cápsula no encontrada.');
  if (indice === 0) return;
  const avance = curso.avances[0] as AvanceOrden;
  if (avance?.completadoEn) return; // El curso finalizado sigue disponible para consulta.
  const anteriores = curso.capsulas.slice(0, indice);
  const punto = puntoVigente(
    avance?.puntoGuardado,
    `${curso.versionCapsulas}:${curso.versionPreguntas}`,
    avance?.reiniciadoEn?.toISOString(),
  );
  const verificadas = await completadasVerificadas(
    db,
    s,
    cursoId,
    anteriores,
    avance?.reiniciadoEn,
  );
  const guardadas = new Set(punto?.completadas ?? []);
  if (
    anteriores.some(
      (c) => !(c.tipo === 'DIAPOSITIVAS' ? guardadas.has(c.id) : verificadas.has(c.id)),
    )
  )
    throw new ConflictException(MSJ_CAPSULA_BLOQUEADA);
}
