import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizeEvaluationContent,
  normalizePlayableEvaluationContent,
  validarPuntajeJuego,
  z,
} from '@apollo/schemas';
import type { PendienteRevisionDto } from '@apollo/shared/src/dtos/revision-curso.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { palabrasNombre } from '../usuarios/dto/buscar-usuarios.dto';
import { ESTADOS_EDITABLES, filtroCapacitacion } from './acceso';
import { actividadesCalificables, errorPesos, leerPesos } from './pesos-nota';
import { dentroDelFragmento } from '../preguntas/politica';

const persona = { id: true, nombres: true, apellidos: true, usuario: true } as const;

/** Faltante que solo resuelve el administrador (las asignaciones son suyas, APO-43). */
export const FALTA_DESTINATARIOS =
  'Selecciona al menos un puesto o trabajador para la capacitación.';

/** HU-12 (CA2): el supervisor no publica; su intento se convierte en un envío a revisión. */
export const MSJ_SOLO_ADMIN_PUBLICA =
  'Solo el administrador de la empresa puede aprobar y publicar. Envía la capacitación a revisión.';
const opcionesReproductor = { permitirRetroceder: true, permitirRepetirJuegos: true } as const;
const datosRevision = {
  ...opcionesReproductor,
  id: true,
  titulo: true,
  descripcion: true,
  intentos: true,
  preguntasEvaluacion: true,
  estado: true,
  creadoPorId: true,
  observacionesRevision: true,
  enviadaRevisionEn: true,
  publicadaEn: true,
  publicadaPor: { select: persona },
  creadoPor: { select: { ...persona, rol: true } },
  _count: { select: { asignaciones: true, asignacionesDirectas: true } },
  pesosNota: true,
  preguntas: { select: { capsulaId: true, segundo: true } },
  capsulas: {
    orderBy: { orden: 'asc' },
    select: {
      id: true,
      titulo: true,
      descripcion: true,
      tipo: true,
      generadaPorIa: true,
      contenido: true,
      _count: { select: { preguntas: true } },
      material: { select: { estado: true, renderEstado: true, videoEstado: true } },
      revisionesJuego: {
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        take: 1,
        select: { id: true, estado: true, contenido: true },
      },
    },
  },
} satisfies Prisma.CapacitacionSelect;
type CursoRevision = Prisma.CapacitacionGetPayload<{ select: typeof datosRevision }>;

function pendientesEvaluacion({
  preguntasEvaluacion,
  preguntas,
}: CursoRevision): PendienteRevisionDto[] {
  const banco = preguntas.filter(({ capsulaId }) => capsulaId === null).length;
  if (!preguntasEvaluacion) {
    if (!banco) return [];
    return [
      {
        mensaje: 'Configura la cantidad de preguntas por intento en Evaluación.',
        destino: 'evaluacion',
      },
      ...(banco === 1
        ? [
            {
              mensaje: 'Falta 1 pregunta en el banco para poder sortear una distinta.',
              destino: 'banco' as const,
            },
          ]
        : []),
    ];
  }
  const faltan = preguntasEvaluacion * 2 - banco;
  return faltan > 0
    ? [
        {
          mensaje: `Para sortear ${preguntasEvaluacion} por intento, ${faltan === 1 ? 'falta 1 pregunta' : `faltan ${faltan} preguntas`} en el banco de evaluación final.`,
          destino: 'banco',
        },
      ]
    : [];
}

/** HU-12 / DEF-186: pendientes que solo el administrador de empresa puede resolver. */
const PENDIENTES_DEL_ADMINISTRADOR: PendienteRevisionDto['destino'][] = [
  'asignaciones',
  'evaluacion',
];

export function pendientesCurso(curso: CursoRevision): string[] {
  return detallesPendientesCurso(curso).map(({ mensaje }) => mensaje);
}

export function detallesPendientesCurso(curso: CursoRevision): PendienteRevisionDto[] {
  const faltantes: PendienteRevisionDto[] = [];
  if (!curso.capsulas.length)
    faltantes.push({ mensaje: 'Agrega al menos una cápsula al recorrido.', destino: 'capsulas' });
  if (curso._count.asignaciones + curso._count.asignacionesDirectas === 0) {
    faltantes.push({ mensaje: FALTA_DESTINATARIOS, destino: 'asignaciones' });
  }
  for (const capsula of curso.capsulas) {
    const nombre = `«${capsula.titulo}»`;
    const agregar = (mensaje: string, destino: PendienteRevisionDto['destino'] = 'capsula') =>
      faltantes.push({ mensaje: `${nombre}: ${mensaje}`, destino, capsulaId: capsula.id });
    if (capsula.generadaPorIa && !capsula.descripcion?.trim())
      agregar('agrega un resumen obligatorio.');
    if (capsula.generadaPorIa && capsula.tipo === 'VIDEO' && capsula._count.preguntas < 1)
      agregar('agrega una pregunta de control.', 'pregunta-control');
    if (capsula.tipo === 'VIDEO') {
      const fragmento = capsula.contenido as { inicioSeg?: number; finSeg?: number } | null;
      const preguntasFuera = curso.preguntas.some(
        (pregunta) =>
          pregunta.capsulaId === capsula.id &&
          pregunta.segundo !== null &&
          (fragmento?.inicioSeg === undefined ||
            fragmento.finSeg === undefined ||
            !dentroDelFragmento(pregunta.segundo, {
              inicioSeg: fragmento.inicioSeg,
              finSeg: fragmento.finSeg,
            })),
      );
      if (preguntasFuera)
        agregar('tiene una pregunta anclada fuera del fragmento del video.', 'pregunta-control');
    }
    if (capsula.tipo === 'JUEGO') {
      const revision = capsula.revisionesJuego[0];
      if (!revision) {
        agregar('configura el juego.', 'juego');
      } else {
        try {
          const contenido =
            revision.estado === 'PUBLISHED'
              ? normalizePlayableEvaluationContent(revision.contenido)
              : normalizeEvaluationContent(revision.contenido);
          validarPuntajeJuego(contenido);
        } catch (error) {
          if (!(error instanceof z.ZodError)) throw error;
          const errorPuntaje = error.issues.find(
            (issue) =>
              issue.path[0] === 'config' &&
              issue.path[1] === 'passingScore' &&
              issue.code === 'custom',
          );
          agregar(
            errorPuntaje?.message ?? 'completa el contenido del juego y sus explicaciones.',
            'juego',
          );
        }
      }
      continue;
    }
    if (capsula.tipo === 'DIAPOSITIVAS' && !capsula.material) {
      const pantalla = capsula.contenido as {
        texto?: string;
        imagenRequerida?: boolean;
        imagenUrl?: string;
      } | null;
      if (!pantalla?.texto?.trim() && !pantalla?.imagenUrl)
        agregar('agrega texto o una imagen.', 'pantalla');
      if (pantalla?.imagenRequerida && !pantalla.imagenUrl)
        agregar('falta la imagen requerida.', 'pantalla');
      continue;
    }
    if (capsula.material?.estado !== 'LISTO') {
      agregar('el material aún no está listo.');
    } else if (capsula.tipo === 'DIAPOSITIVAS' && capsula.material.renderEstado !== 'LISTO') {
      agregar('las diapositivas aún no están listas.');
    } else if (
      capsula.tipo === 'VIDEO' &&
      capsula.material.videoEstado !== 'NO_APLICA' &&
      capsula.material.videoEstado !== 'LISTO'
    ) {
      agregar('el video aún no está listo.');
    }
  }
  // HU-52: pesos que dejaron de cuadrar tras cambiar cápsulas, juegos o preguntas.
  const pesos = leerPesos(curso.pesosNota);
  const errorNota =
    pesos && errorPesos(actividadesCalificables(curso.capsulas, curso.preguntas), pesos);
  if (errorNota) faltantes.push({ mensaje: `Pesos de la nota: ${errorNota}`, destino: 'nota' });
  return [...faltantes, ...pendientesEvaluacion(curso)];
}

function recortar(texto: string, max: number) {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

@Injectable()
export class RevisionCursoService {
  constructor(private readonly db: PrismaService) {}

  private async curso(tx: Prisma.TransactionClient, s: UsuarioSesion, id: string) {
    const curso = await tx.capacitacion.findFirst({
      where: filtroCapacitacion(s, id),
      select: datosRevision,
    });
    if (!curso) throw new NotFoundException('No se encontró la capacitación.');
    return curso;
  }

  async consultar(s: UsuarioSesion, id: string) {
    const curso = await this.curso(this.db, s, id);
    const { publicadaPor, creadoPor } = curso;
    const pendientes = curso.estado === 'PUBLISHED' ? [] : detallesPendientesCurso(curso);
    // HU-12: el supervisor no asigna puestos ni trabajadores; ese pendiente es del administrador.
    // DEF-186: tampoco configura la evaluación, así que ese pendiente no le bloquea el envío.
    const supervisor = s.rol === 'SUPERVISOR';
    const visibles = supervisor
      ? pendientes.filter((p) => !PENDIENTES_DEL_ADMINISTRADOR.includes(p.destino))
      : pendientes;
    return {
      curso: {
        id: curso.id,
        titulo: curso.titulo,
        estado: curso.estado,
        creadoPorId: curso.creadoPorId,
      },
      creadoPor: {
        nombre: `${creadoPor.nombres} ${creadoPor.apellidos}`,
        rol: creadoPor.rol,
      },
      notificaCreadorAlDevolver: !supervisor && curso.creadoPorId !== s.id,
      observaciones: curso.observacionesRevision,
      enviadaRevisionEn: curso.enviadaRevisionEn,
      publicadaEn: curso.publicadaEn,
      publicadaPor: publicadaPor ? `${publicadaPor.nombres} ${publicadaPor.apellidos}` : null,
      faltantes: visibles.map(({ mensaje }) => mensaje),
      pendientes: visibles,
      destinatariosPendientes: pendientes.some(({ destino }) => destino === 'asignaciones'),
      puestosAsignados: curso._count.asignaciones,
      trabajadoresAsignados: curso._count.asignacionesDirectas,
      intentos: curso.intentos,
      opcionesReproductor: {
        permitirRetroceder: curso.permitirRetroceder,
        permitirRepetirJuegos: curso.permitirRepetirJuegos,
      },
    };
  }

  async configurarReproductor(
    s: UsuarioSesion,
    id: string,
    data: { permitirRetroceder: boolean; permitirRepetirJuegos: boolean },
  ) {
    if (s.rol !== 'ADMINISTRADOR_EMPRESA') throw new ForbiddenException();
    const [opciones] = await this.db.capacitacion.updateManyAndReturn({
      where: filtroCapacitacion(s, id),
      data,
      select: opcionesReproductor,
    });
    if (!opciones) throw new NotFoundException('No se encontró la capacitación.');
    return opciones;
  }

  async transicion(
    s: UsuarioSesion,
    id: string,
    accion: 'enviar' | 'devolver' | 'publicar' | 'demo' | 'revisarPublicada',
    observaciones?: string,
  ) {
    if (accion === 'publicar' && s.rol === 'SUPERVISOR') {
      // HU-12 (CA2): no se publica; si aún se puede editar, queda enviada a revisión.
      const { curso } = await this.consultar(s, id);
      if (curso.estado === 'IN_REVIEW')
        throw new ConflictException('La capacitación ya está en revisión del administrador.');
      if (curso.estado === 'PUBLISHED') throw new ForbiddenException(MSJ_SOLO_ADMIN_PUBLICA);
      return this.transicion(s, id, 'enviar');
    }
    if (accion !== 'enviar' && s.rol !== 'ADMINISTRADOR_EMPRESA')
      throw new ForbiddenException(MSJ_SOLO_ADMIN_PUBLICA);
    if (accion === 'devolver' && !observaciones?.trim()) {
      throw new BadRequestException('Escribe las observaciones para devolver la capacitación.');
    }
    const filtro = filtroCapacitacion(s, id);
    await this.db.$transaction(async (tx) => {
      const filas = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM capacitaciones WHERE id = ${id}::uuid AND empresa_id = ${filtro.empresaId}::uuid FOR UPDATE`;
      if (!filas.length) throw new NotFoundException('No se encontró la capacitación.');
      const curso = await this.curso(tx, s, id);
      const desde =
        accion === 'enviar'
          ? [...ESTADOS_EDITABLES]
          : accion === 'demo' || accion === 'revisarPublicada'
            ? ['PUBLISHED']
            : ['IN_REVIEW'];
      if (!desde.includes(curso.estado))
        throw new ConflictException('La capacitación ya cambió de estado.');
      if (accion === 'publicar') {
        const faltantes = pendientesCurso(curso);
        if (faltantes.length) throw new BadRequestException(faltantes);
        const fecha = new Date();
        const revisiones = curso.capsulas
          .flatMap(({ revisionesJuego }) => revisionesJuego)
          .filter((revision) => revision.estado !== 'PUBLISHED')
          .map(({ id }) => id);
        if (revisiones.length) {
          await tx.juegoRevision.updateMany({
            where: { empresaId: filtro.empresaId, id: { in: revisiones } },
            data: { estado: 'PUBLISHED', publicadoEn: fecha, publicadoPorId: s.id },
          });
        }
        await tx.capacitacion.update({
          where: { id },
          data: {
            estado: 'PUBLISHED',
            publicadaEn: fecha,
            publicadaPorId: s.id,
            observacionesRevision: null,
            enviadaRevisionEn: null,
          },
        });
        await this.avisarAlCreador(tx, s, curso, 'CAPACITACION_PUBLICADA');
      } else if (accion === 'devolver' || accion === 'demo') {
        await tx.juegoRevision.updateMany({
          where: {
            empresaId: filtro.empresaId,
            estado: 'IN_REVIEW',
            capsula: { capacitacionId: id },
          },
          data: { estado: 'DRAFT' },
        });
        // HU-12: la devuelta queda «Observada» (sigue editable) y el modo demo, en borrador.
        await tx.capacitacion.update({
          where: { id },
          data: {
            estado: accion === 'devolver' ? 'OBSERVED' : 'DRAFT',
            observacionesRevision: observaciones?.trim() ?? null,
            enviadaRevisionEn: null,
          },
        });
        if (accion === 'devolver')
          await this.avisarAlCreador(tx, s, curso, 'CAPACITACION_OBSERVADA', observaciones);
      } else {
        if (accion === 'enviar') {
          // DEF-186: al supervisor no se le exige lo que solo el administrador puede resolver.
          const faltantes = detallesPendientesCurso(curso)
            .filter(
              ({ destino }) =>
                s.rol !== 'SUPERVISOR' || !PENDIENTES_DEL_ADMINISTRADOR.includes(destino),
            )
            .map(({ mensaje }) => mensaje)
            .filter((f) => f !== FALTA_DESTINATARIOS);
          if (faltantes.length) throw new BadRequestException(faltantes);
        }
        await tx.capacitacion.update({
          where: { id },
          data: { estado: 'IN_REVIEW', observacionesRevision: null, enviadaRevisionEn: new Date() },
        });
        if (s.rol === 'SUPERVISOR') await this.avisarAdministradores(tx, s, curso);
      }
    });
    return this.consultar(s, id);
  }

  /** HU-12: aviso dentro del sistema a los administradores activos de la empresa. */
  private async avisarAdministradores(
    tx: Prisma.TransactionClient,
    s: UsuarioSesion,
    curso: CursoRevision,
  ) {
    const empresaId = s.empresaId!;
    const admins = await tx.usuario.findMany({
      where: { empresaId, rol: 'ADMINISTRADOR_EMPRESA', activo: true },
      select: { id: true },
    });
    if (!admins.length) return;
    const autor = `${curso.creadoPor.nombres} ${curso.creadoPor.apellidos}`;
    await tx.notificacion.createMany({
      data: admins.map(({ id }) => ({
        empresaId,
        usuarioId: id,
        capacitacionId: curso.id,
        tipo: 'CAPACITACION_EN_REVISION' as const,
        titulo: recortar(`Capacitación para revisar: ${curso.titulo}`, 200),
        mensaje: `${autor} la envió a revisión. Revísala para publicarla o devolverla con observaciones.`,
      })),
    });
  }

  /** Avisa al creador al devolver y al supervisor creador al publicar. */
  private async avisarAlCreador(
    tx: Prisma.TransactionClient,
    s: UsuarioSesion,
    curso: CursoRevision,
    tipo: 'CAPACITACION_PUBLICADA' | 'CAPACITACION_OBSERVADA',
    observaciones?: string,
  ) {
    const publicada = tipo === 'CAPACITACION_PUBLICADA';
    if (curso.creadoPorId === s.id || (publicada && curso.creadoPor.rol !== 'SUPERVISOR')) return;
    await tx.notificacion.create({
      data: {
        empresaId: s.empresaId!,
        usuarioId: curso.creadoPorId,
        capacitacionId: curso.id,
        tipo,
        titulo: recortar(
          `${publicada ? 'Capacitación publicada' : 'Capacitación observada'}: ${curso.titulo}`,
          200,
        ),
        mensaje: publicada
          ? 'El administrador la aprobó y ya está disponible para los trabajadores asignados.'
          : recortar(
              `Corrige y vuelve a enviarla. Observaciones: ${observaciones?.trim() ?? ''}`,
              500,
            ),
      },
    });
  }

  async trabajadores(s: UsuarioSesion, id: string, texto = '') {
    if (s.rol !== 'ADMINISTRADOR_EMPRESA' || !s.empresaId) throw new ForbiddenException();
    await this.curso(this.db, s, id);
    const q = texto.trim().slice(0, 100);
    const palabras = palabrasNombre(q);
    const [asignados, coincidencias] = await Promise.all([
      this.db.asignacionTrabajador.findMany({
        where: { empresaId: s.empresaId, capacitacionId: id },
        orderBy: { usuario: { apellidos: 'asc' } },
        select: { usuario: { select: persona } },
      }),
      q
        ? this.db.usuario.findMany({
            where: {
              empresaId: s.empresaId,
              activo: true,
              rol: 'TRABAJADOR',
              OR: [
                ...(palabras.length
                  ? [{ AND: palabras.map((palabra) => ({ busqueda: { contains: palabra } })) }]
                  : []),
                { numeroDocumento: { startsWith: q } },
              ],
            },
            orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
            take: 30,
            select: persona,
          })
        : [],
    ]);
    return { asignados: asignados.map(({ usuario }) => usuario), coincidencias };
  }

  async asignar(s: UsuarioSesion, id: string, usuarioId: string, agregar: boolean) {
    if (s.rol !== 'ADMINISTRADOR_EMPRESA' || !s.empresaId) throw new ForbiddenException();
    const empresaId = s.empresaId;
    await this.db.$transaction(async (tx) => {
      const filas = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM capacitaciones WHERE id = ${id}::uuid AND empresa_id = ${empresaId}::uuid FOR UPDATE`;
      if (!filas.length) throw new NotFoundException('No se encontró la capacitación.');
      const asignacion = { empresaId, capacitacionId: id, usuarioId };
      if (!agregar) {
        await tx.asignacionTrabajador.deleteMany({ where: asignacion });
        return;
      }
      const usuario = await tx.usuario.findFirst({
        where: { id: usuarioId, empresaId, activo: true, rol: 'TRABAJADOR' },
        select: { id: true },
      });
      if (!usuario)
        throw new NotFoundException('El trabajador activo no pertenece a esta empresa.');
      await tx.asignacionTrabajador.createMany({ data: asignacion, skipDuplicates: true });
    });
    return this.trabajadores(s, id);
  }
}
