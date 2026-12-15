import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PreguntaSchema } from '@apollo/schemas';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { esPantalla } from '../capsulas/politica';
import {
  ESTADOS_EDITABLES,
  esEditable,
  exigirEditable,
  filtroCapacitacion,
} from '../capacitaciones/acceso';
import type { Pregunta, Prisma } from '../generated/prisma/client';
import type { GuardarPreguntaDto } from './preguntas.dto';
import {
  MAX_OPCIONES,
  MAX_POR_CAPSULA,
  MAX_PREGUNTAS,
  MIN_OPCIONES,
  SEPARACION_MIN_SEG,
  opcionesPregunta,
  segundoPregunta,
  type Fragmento,
} from './politica';

const NO_EDITABLE =
  'Solo puedes modificar las preguntas de un borrador o una capacitación observada.';
const CAMBIO_CONCURRENTE =
  'El banco de preguntas cambió en otra pestaña o la capacitación ya no es editable. Recarga para ver la última versión.';

type Tx = Prisma.TransactionClient;

function opcionesValidadas(dto: GuardarPreguntaDto) {
  const opciones = opcionesPregunta(dto);
  const validada = PreguntaSchema.safeParse({
    id: 'pregunta',
    type: dto.tipo,
    questionText: dto.enunciado,
    options: opciones.map(({ id, texto }) => ({ id, text: texto })),
    correctOptionIds: opciones.filter(({ correcta }) => correcta).map(({ id }) => id),
    explanation: dto.explicacion,
    ...(dto.segundo != null && { videoSecond: dto.segundo }),
  });
  if (!validada.success)
    throw new BadRequestException('Revisa el enunciado y las opciones de la pregunta.');
  return opciones;
}

function publica(p: Pregunta) {
  return {
    id: p.id,
    tipo: p.tipo,
    origen: p.origen,
    enunciado: p.enunciado,
    opciones: p.opciones,
    explicacion: p.explicacion,
    capsulaId: p.capsulaId,
    segundo: p.segundo,
    orden: p.orden,
    actualizadoEn: p.actualizadoEn,
  };
}

@Injectable()
export class PreguntasService {
  constructor(private readonly db: PrismaService) {}

  private async curso(s: UsuarioSesion, id: string, editar = false) {
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacion(s, id),
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    if (editar) exigirEditable(curso.estado, NO_EDITABLE);
    return curso;
  }

  /**
   * Igual que en cápsulas: el UPDATE condicionado de la capacitación bloquea su
   * fila. Como cápsulas y preguntas bloquean la misma fila, un recorte de cápsula
   * y un anclaje simultáneo no pueden cruzarse.
   */
  private async mutar(
    s: UsuarioSesion,
    cursoId: string,
    version: number,
    cambio: (tx: Tx) => Promise<void>,
    permitirPublicado = false,
  ) {
    await this.db.$transaction(async (tx) => {
      const r = await tx.capacitacion.updateMany({
        where: {
          id: cursoId,
          estado: {
            in: permitirPublicado ? [...ESTADOS_EDITABLES, 'PUBLISHED'] : [...ESTADOS_EDITABLES],
          },
          // DEF-20: siempre condicionado a la versión que vio el cliente.
          versionPreguntas: version,
        },
        data: { versionPreguntas: { increment: 1 } },
      });
      if (!r.count) throw new ConflictException(CAMBIO_CONCURRENTE);
      await cambio(tx);
    });
    return this.listar(s, cursoId);
  }

  /** Lee la cápsula dentro de la transacción para validar el anclaje contra su fragmento vigente. */
  private async anclaje(tx: Tx, cursoId: string, dto: GuardarPreguntaDto, excluir?: string) {
    const conCapsula = dto.capsulaId !== undefined && dto.capsulaId !== null;
    const conSegundo = dto.segundo !== undefined && dto.segundo !== null;
    if (!conCapsula && conSegundo)
      throw new BadRequestException(
        'Para que la pregunta aparezca en el video elige la cápsula y el momento.',
      );
    if (!conCapsula) return { capsulaId: null, segundo: null };
    const capsula = await tx.capsula.findFirst({
      where: { id: dto.capsulaId!, capacitacionId: cursoId },
    });
    if (!capsula) throw new NotFoundException('La cápsula no pertenece a esta capacitación.');
    if (capsula.tipo === 'DIAPOSITIVAS' && !capsula.materialId && esPantalla(capsula.contenido)) {
      if (conSegundo)
        throw new BadRequestException('Una pantalla propia no usa un momento de video.');
      const cantidad = await tx.pregunta.count({
        where: { capsulaId: capsula.id, ...(excluir ? { id: { not: excluir } } : {}) },
      });
      if (cantidad >= MAX_POR_CAPSULA)
        throw new BadRequestException(`Esta pantalla admite hasta ${MAX_POR_CAPSULA} preguntas.`);
      return { capsulaId: capsula.id, segundo: null };
    }
    if (capsula.tipo !== 'VIDEO')
      throw new BadRequestException('Selecciona una cápsula de video o una pantalla propia.');
    if (!conSegundo)
      throw new BadRequestException(
        'Para que la pregunta aparezca en el video elige la cápsula y el momento.',
      );
    const otras = await tx.pregunta.findMany({
      where: {
        capsulaId: capsula.id,
        ...(excluir ? { id: { not: excluir } } : {}),
      },
      select: { segundo: true },
    });
    const segundo = segundoPregunta(
      dto.segundo!,
      capsula.contenido as unknown as Fragmento,
      otras.map((o) => o.segundo!),
    );
    return { capsulaId: capsula.id, segundo };
  }

  async listar(s: UsuarioSesion, cursoId: string) {
    const curso = await this.curso(s, cursoId);
    const [preguntas, capsulas] = await Promise.all([
      this.db.pregunta.findMany({
        where: { capacitacionId: cursoId },
        orderBy: { orden: 'asc' },
      }),
      this.db.capsula.findMany({
        where: {
          capacitacionId: cursoId,
          OR: [{ tipo: 'VIDEO' }, { tipo: 'DIAPOSITIVAS', materialId: null }],
        },
        orderBy: { orden: 'asc' },
        include: { material: { select: { id: true, nombre: true } } },
      }),
    ]);
    return {
      capacitacion: {
        id: curso.id,
        titulo: curso.titulo,
        estado: curso.estado,
        editable: esEditable(curso.estado),
      },
      version: curso.versionPreguntas,
      limites: {
        maxPreguntas: MAX_PREGUNTAS,
        maxPorCapsula: MAX_POR_CAPSULA,
        separacionMinSeg: SEPARACION_MIN_SEG,
        minOpciones: MIN_OPCIONES,
        maxOpciones: MAX_OPCIONES,
      },
      preguntas: preguntas.map(publica),
      capsulasPantalla: capsulas
        .filter((c) => c.tipo === 'DIAPOSITIVAS' && esPantalla(c.contenido))
        .map(({ id, titulo, orden }) => ({ id, titulo, orden })),
      capsulasVideo: capsulas
        .filter((c) => c.tipo === 'VIDEO')
        .map((c) => {
          const f = c.contenido as unknown as Fragmento;
          return {
            id: c.id,
            titulo: c.titulo,
            orden: c.orden,
            inicioSeg: f.inicioSeg,
            finSeg: f.finSeg,
            material: c.material!,
          };
        }),
    };
  }

  /** CA1: la pregunta se guarda al final del banco. CA2: si trae cápsula y segundo, queda anclada al video. */
  async crear(s: UsuarioSesion, cursoId: string, dto: GuardarPreguntaDto) {
    await this.curso(s, cursoId, true);
    const opciones = opcionesValidadas(dto);
    return this.mutar(s, cursoId, dto.version, async (tx) => {
      const total = await tx.pregunta.count({
        where: { capacitacionId: cursoId },
      });
      if (total >= MAX_PREGUNTAS)
        throw new BadRequestException(`Una capacitación admite hasta ${MAX_PREGUNTAS} preguntas.`);
      const ancla = await this.anclaje(tx, cursoId, dto);
      await tx.pregunta.create({
        data: {
          empresaId: s.empresaId!,
          capacitacionId: cursoId,
          creadoPorId: s.id,
          tipo: dto.tipo,
          enunciado: dto.enunciado,
          opciones: opciones as unknown as Prisma.InputJsonValue,
          explicacion: dto.explicacion,
          orden: total + 1,
          ...ancla,
        },
      });
    });
  }

  /** Reemplaza la pregunta completa; conserva su origen y su posición. */
  async ordenar(s: UsuarioSesion, cursoId: string, dto: { version: number; ids: string[] }) {
    const curso = await this.curso(s, cursoId);
    const permitirPublicado = s.rol === 'ADMINISTRADOR_EMPRESA' && curso.estado === 'PUBLISHED';
    if (!permitirPublicado) exigirEditable(curso.estado, NO_EDITABLE);
    return this.mutar(
      s,
      cursoId,
      dto.version,
      async (tx) => {
        const preguntas = await tx.pregunta.findMany({
          where: { capacitacionId: cursoId },
          select: { id: true, orden: true },
        });
        const posiciones = new Map(preguntas.map(({ id, orden }) => [id, orden]));
        if (
          new Set(dto.ids).size !== preguntas.length ||
          dto.ids.length !== preguntas.length ||
          dto.ids.some((id) => !posiciones.has(id))
        )
          throw new ConflictException(
            'El orden debe incluir cada pregunta del curso una sola vez.',
          );
        for (const [i, id] of dto.ids.entries()) {
          if (posiciones.get(id) !== i + 1)
            await tx.pregunta.update({ where: { id }, data: { orden: i + 1 } });
        }
      },
      permitirPublicado,
    );
  }

  async actualizar(s: UsuarioSesion, cursoId: string, id: string, dto: GuardarPreguntaDto) {
    await this.curso(s, cursoId, true);
    const opciones = opcionesValidadas(dto);
    return this.mutar(s, cursoId, dto.version, async (tx) => {
      const ancla = await this.anclaje(tx, cursoId, dto, id);
      const r = await tx.pregunta.updateMany({
        where: { id, capacitacionId: cursoId },
        data: {
          tipo: dto.tipo,
          enunciado: dto.enunciado,
          opciones: opciones as unknown as Prisma.InputJsonValue,
          explicacion: dto.explicacion,
          ...ancla,
        },
      });
      if (!r.count) throw new NotFoundException('Pregunta no encontrada.');
    });
  }

  async eliminar(s: UsuarioSesion, cursoId: string, id: string, version: number) {
    await this.curso(s, cursoId, true);
    return this.mutar(s, cursoId, version, async (tx) => {
      const p = await tx.pregunta.findFirst({
        where: { id, capacitacionId: cursoId },
      });
      if (!p) throw new NotFoundException('Pregunta no encontrada.');
      await tx.pregunta.delete({ where: { id } });
      await tx.pregunta.updateMany({
        where: { capacitacionId: cursoId, orden: { gt: p.orden } },
        data: { orden: { decrement: 1 } },
      });
    });
  }

  /** Copia al final del banco. La copia queda suelta: anclada chocaría con la original en el mismo segundo. */
  async duplicar(s: UsuarioSesion, cursoId: string, id: string, version: number) {
    await this.curso(s, cursoId, true);
    return this.mutar(s, cursoId, version, async (tx) => {
      const p = await tx.pregunta.findFirst({
        where: { id, capacitacionId: cursoId },
      });
      if (!p) throw new NotFoundException('Pregunta no encontrada.');
      const total = await tx.pregunta.count({
        where: { capacitacionId: cursoId },
      });
      if (total >= MAX_PREGUNTAS)
        throw new BadRequestException(`Una capacitación admite hasta ${MAX_PREGUNTAS} preguntas.`);
      await tx.pregunta.create({
        data: {
          empresaId: s.empresaId!,
          capacitacionId: cursoId,
          creadoPorId: s.id,
          tipo: p.tipo,
          origen: 'MANUAL',
          enunciado: p.enunciado,
          opciones: p.opciones as Prisma.InputJsonValue,
          explicacion: p.explicacion,
          capsulaId: null,
          segundo: null,
          orden: total + 1,
        },
      });
    });
  }
}
