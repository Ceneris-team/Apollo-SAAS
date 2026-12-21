import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generarValidado, PreguntaSchema } from '@apollo/schemas';
import type {
  FuentePreguntaDetalleDto,
  FuentePreguntaResumenDto,
} from '@apollo/shared/src/dtos/pregunta.dto';
import { AiGatewayConfigService } from '../ai-gateway/ai-gateway.config';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { AiMessage } from '../ai-gateway/ai-gateway.types';
import { CreditosIaService } from '../limites/creditos-ia.service';
import { AlmacenMaterial } from '../materiales/almacen';
import { claveImagen, ventanaFirma, type ManifiestoRender } from '../materiales/render';
import { anchosDelRender, paginasCapsula } from '../capsulas/diapositivas.service';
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
import type { GuardarPreguntaDto, RegenerarPreguntaDto } from './preguntas.dto';
import {
  MAX_OPCIONES,
  MAX_POR_CAPSULA,
  MAX_PREGUNTAS,
  MIN_OPCIONES,
  SEPARACION_MIN_SEG,
  formatoTiempo,
  opcionesPregunta,
  segundoPregunta,
  type Fragmento,
} from './politica';

const NO_EDITABLE =
  'Solo puedes modificar las preguntas de un borrador o una capacitación observada.';
const CAMBIO_CONCURRENTE =
  'El banco de preguntas cambió en otra pestaña o la capacitación ya no es editable. Recarga para ver la última versión.';
const IA_NO_DISPONIBLE =
  'La regeneración con IA no está disponible en este momento. Puedes editar la pregunta manualmente o avisar al administrador de la plataforma.';

type Tx = Prisma.TransactionClient;

interface FuenteGuardadaVideo {
  tipo: 'VIDEO';
  inicioSeg: number;
  finSeg: number;
  texto?: string;
  materialId?: string;
  capsulaId?: string;
}

interface FuenteGuardadaDiapositiva {
  tipo: 'DIAPOSITIVA';
  materialId: string;
  capsulaId?: string;
  numero?: number;
  desde?: number;
  hasta?: number | null;
}

type FuenteGuardada = FuenteGuardadaVideo | FuenteGuardadaDiapositiva;

interface CapsulaResumen {
  id: string;
  tipo: string;
  titulo: string;
  orden: number;
  materialId: string | null;
  contenido: Prisma.JsonValue;
}

interface SegmentoTranscripcion {
  inicioSeg: number;
  finSeg: number;
  texto: string;
}

function leerFuenteGuardada(raw: Prisma.JsonValue | null | undefined): FuenteGuardada | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.tipo === 'VIDEO' && typeof obj.inicioSeg === 'number' && typeof obj.finSeg === 'number') {
    return {
      tipo: 'VIDEO',
      inicioSeg: obj.inicioSeg,
      finSeg: obj.finSeg,
      ...(typeof obj.texto === 'string' ? { texto: obj.texto } : {}),
      ...(typeof obj.materialId === 'string' ? { materialId: obj.materialId } : {}),
      ...(typeof obj.capsulaId === 'string' ? { capsulaId: obj.capsulaId } : {}),
    };
  }
  if (obj.tipo === 'DIAPOSITIVA' && typeof obj.materialId === 'string') {
    return {
      tipo: 'DIAPOSITIVA',
      materialId: obj.materialId,
      ...(typeof obj.capsulaId === 'string' ? { capsulaId: obj.capsulaId } : {}),
      ...(typeof obj.numero === 'number' ? { numero: obj.numero } : {}),
      ...(typeof obj.desde === 'number' ? { desde: obj.desde } : {}),
      ...(typeof obj.hasta === 'number' || obj.hasta === null
        ? { hasta: obj.hasta as number | null }
        : {}),
    };
  }
  return null;
}

function leerSegmentos(raw: Prisma.JsonValue | null | undefined): SegmentoTranscripcion[] {
  if (!Array.isArray(raw)) return [];
  const out: SegmentoTranscripcion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (
      typeof o.inicioSeg === 'number' &&
      typeof o.finSeg === 'number' &&
      typeof o.texto === 'string'
    ) {
      out.push({ inicioSeg: o.inicioSeg, finSeg: o.finSeg, texto: o.texto });
    }
  }
  return out;
}

function resolverFuenteResumen(
  p: Pregunta,
  capsula?: CapsulaResumen | null,
): FuentePreguntaResumenDto {
  if (p.origen !== 'IA') {
    return {
      tipo: 'MANUAL',
      etiqueta: 'Escrita a mano',
      capsulaId: p.capsulaId,
    };
  }
  const guardada = leerFuenteGuardada(p.fuente);
  if (guardada?.tipo === 'VIDEO') {
    const momento = guardada.inicioSeg;
    return {
      tipo: 'VIDEO',
      etiqueta: `Minuto ${formatoTiempo(momento)}`,
      capsulaId: guardada.capsulaId ?? p.capsulaId,
      ...(guardada.materialId ? { materialId: guardada.materialId } : {}),
      segundo: p.segundo,
      inicioSeg: guardada.inicioSeg,
      finSeg: guardada.finSeg,
      texto: guardada.texto ?? null,
      aproximada: false,
    };
  }
  if (guardada?.tipo === 'DIAPOSITIVA') {
    if (guardada.numero !== undefined) {
      return {
        tipo: 'DIAPOSITIVA',
        etiqueta: `Diapositiva ${guardada.numero}`,
        capsulaId: guardada.capsulaId ?? p.capsulaId,
        materialId: guardada.materialId,
        numero: guardada.numero,
        aproximada: false,
      };
    }
    const desde = guardada.desde ?? 1;
    const hasta = guardada.hasta ?? null;
    return {
      tipo: 'DIAPOSITIVA',
      etiqueta: hasta ? `Diapositivas ${desde}–${hasta}` : `Desde diapositiva ${desde}`,
      capsulaId: guardada.capsulaId ?? p.capsulaId,
      materialId: guardada.materialId,
      desde,
      hasta,
      aproximada: true,
    };
  }
  if (capsula?.tipo === 'VIDEO') {
    const f = capsula.contenido as unknown as Fragmento;
    const momento = p.segundo ?? f?.inicioSeg ?? 0;
    return {
      tipo: 'VIDEO',
      etiqueta: `Minuto ${formatoTiempo(momento)}`,
      capsulaId: p.capsulaId,
      segundo: p.segundo,
      inicioSeg: f?.inicioSeg ?? null,
      finSeg: f?.finSeg ?? null,
      aproximada: true,
    };
  }
  if (capsula?.tipo === 'DIAPOSITIVAS' && capsula.materialId) {
    const c = (capsula.contenido ?? {}) as { desde?: number; hasta?: number | null };
    const desde = c.desde ?? 1;
    const hasta = c.hasta ?? null;
    return {
      tipo: 'DIAPOSITIVA',
      etiqueta: hasta ? `Diapositivas ${desde}–${hasta}` : `Desde diapositiva ${desde}`,
      capsulaId: p.capsulaId,
      materialId: capsula.materialId,
      desde,
      hasta,
      aproximada: true,
    };
  }
  return {
    tipo: 'IA_SIN_FUENTE',
    etiqueta: 'Sin fuente registrada',
    capsulaId: p.capsulaId,
    aproximada: true,
  };
}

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

function publica(p: Pregunta, capsula?: CapsulaResumen | null) {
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
    fuente: resolverFuenteResumen(p, capsula),
    regeneraciones: p.regeneraciones ?? 0,
    editadaPorHumano: p.editadaPorHumano ?? false,
    revisada: p.revisada ?? false,
  };
}

@Injectable()
export class PreguntasService {
  constructor(
    private readonly db: PrismaService,
    @Optional() private readonly ai?: AiGatewayService,
    @Optional() private readonly aiConfig?: AiGatewayConfigService,
    @Optional() private readonly creditos?: CreditosIaService,
    @Optional() private readonly almacen?: AlmacenMaterial,
  ) {}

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
    // HU-25: una pregunta puede quedar anclada a una pantalla propia o a una
    // cápsula de diapositivas del material (donde la generó la IA). Ninguna de
    // las dos usa un momento de video.
    if (capsula.tipo === 'DIAPOSITIVAS') {
      const propia = !capsula.materialId && esPantalla(capsula.contenido);
      if (conSegundo)
        throw new BadRequestException(
          propia
            ? 'Una pantalla propia no usa un momento de video.'
            : 'Una cápsula de diapositivas no usa un momento de video.',
        );
      const cantidad = await tx.pregunta.count({
        where: { capsulaId: capsula.id, ...(excluir ? { id: { not: excluir } } : {}) },
      });
      if (cantidad >= MAX_POR_CAPSULA)
        throw new BadRequestException(
          propia
            ? `Esta pantalla admite hasta ${MAX_POR_CAPSULA} preguntas.`
            : `Esta cápsula admite hasta ${MAX_POR_CAPSULA} preguntas.`,
        );
      return { capsulaId: capsula.id, segundo: null };
    }
    if (capsula.tipo !== 'VIDEO')
      throw new BadRequestException(
        'Selecciona una cápsula de video, una de diapositivas o una pantalla propia.',
      );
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

  private estadoIa(): { iaDisponible: boolean; iaMotivo: string | null } {
    if (!this.ai || !this.creditos) {
      return { iaDisponible: false, iaMotivo: IA_NO_DISPONIBLE };
    }
    if (!this.aiConfig) {
      return { iaDisponible: true, iaMotivo: null };
    }
    try {
      this.aiConfig.read();
      return { iaDisponible: true, iaMotivo: null };
    } catch {
      return {
        iaDisponible: false,
        iaMotivo: IA_NO_DISPONIBLE,
      };
    }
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
          OR: [{ tipo: 'VIDEO' }, { tipo: 'DIAPOSITIVAS' }],
        },
        orderBy: { orden: 'asc' },
        include: { material: { select: { id: true, nombre: true } } },
      }),
    ]);
    const mapaCapsulas = new Map<string, CapsulaResumen>(capsulas.map((c) => [c.id, c]));
    const ia = this.estadoIa();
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
      preguntas: preguntas.map((p) =>
        publica(p, p.capsulaId ? mapaCapsulas.get(p.capsulaId) : null),
      ),
      capsulasPantalla: capsulas
        .filter((c) => c.tipo === 'DIAPOSITIVAS' && !c.materialId && esPantalla(c.contenido))
        .map(({ id, titulo, orden }) => ({ id, titulo, orden })),
      capsulasDiapositivas: capsulas
        .filter((c) => c.tipo === 'DIAPOSITIVAS' && !!c.materialId)
        .map((c) => {
          const cont = (c.contenido ?? {}) as { desde?: number; hasta?: number | null };
          return {
            id: c.id,
            titulo: c.titulo,
            orden: c.orden,
            materialId: c.materialId!,
            desde: cont.desde ?? 1,
            hasta: cont.hasta ?? null,
            material: c.material ?? null,
          };
        }),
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
      ...ia,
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
      const existente = await tx.pregunta.findFirst({
        where: { id, capacitacionId: cursoId },
        include: { capsula: true },
      });

      let fuenteActualizada: Prisma.InputJsonValue | undefined;
      if (
        existente &&
        existente.origen === 'IA' &&
        ancla.capsulaId !== existente.capsulaId &&
        existente.capsula
      ) {
        const guardada = leerFuenteGuardada(existente.fuente);
        if (guardada?.tipo === 'VIDEO') {
          fuenteActualizada = {
            ...guardada,
            ...(guardada.capsulaId ? {} : { capsulaId: existente.capsula.id }),
            ...(!guardada.materialId && existente.capsula.materialId
              ? { materialId: existente.capsula.materialId }
              : {}),
          } as unknown as Prisma.InputJsonValue;
        } else if (guardada?.tipo === 'DIAPOSITIVA') {
          fuenteActualizada = {
            ...guardada,
            ...(guardada.capsulaId ? {} : { capsulaId: existente.capsula.id }),
          } as unknown as Prisma.InputJsonValue;
        } else if (existente.capsula.tipo === 'VIDEO') {
          const frag = (existente.capsula.contenido ?? {}) as Partial<Fragmento>;
          const inicio = existente.segundo ?? frag.inicioSeg ?? 0;
          fuenteActualizada = {
            tipo: 'VIDEO',
            inicioSeg: inicio,
            finSeg: frag.finSeg ?? inicio,
            capsulaId: existente.capsula.id,
            ...(existente.capsula.materialId ? { materialId: existente.capsula.materialId } : {}),
          } as unknown as Prisma.InputJsonValue;
        } else if (existente.capsula.tipo === 'DIAPOSITIVAS' && existente.capsula.materialId) {
          const cont = (existente.capsula.contenido ?? {}) as {
            desde?: number;
            hasta?: number | null;
          };
          fuenteActualizada = {
            tipo: 'DIAPOSITIVA',
            materialId: existente.capsula.materialId,
            capsulaId: existente.capsula.id,
            desde: cont.desde ?? 1,
            hasta: cont.hasta ?? null,
          } as unknown as Prisma.InputJsonValue;
        }
      }

      const r = await tx.pregunta.updateMany({
        where: { id, capacitacionId: cursoId },
        data: {
          tipo: dto.tipo,
          enunciado: dto.enunciado,
          opciones: opciones as unknown as Prisma.InputJsonValue,
          explicacion: dto.explicacion,
          editadaPorHumano: true,
          revisada: false,
          ...(fuenteActualizada ? { fuente: fuenteActualizada } : {}),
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

  /** HU-25: contexto detallado de la fuente (tramo de transcripción o diapositiva firmada) bajo demanda. */
  async fuente(s: UsuarioSesion, cursoId: string, id: string): Promise<FuentePreguntaDetalleDto> {
    await this.curso(s, cursoId);
    const p = await this.db.pregunta.findFirst({
      where: { id, capacitacionId: cursoId },
      include: {
        capsula: {
          include: {
            material: {
              select: {
                id: true,
                renderEstado: true,
                render: true,
                transcripcion: true,
              },
            },
          },
        },
      },
    });
    if (!p) throw new NotFoundException('Pregunta no encontrada.');
    const guardada = leerFuenteGuardada(p.fuente);
    const resumen = resolverFuenteResumen(p, p.capsula);
    const capsulaInfo = p.capsula ? { id: p.capsula.id, titulo: p.capsula.titulo } : null;

    if (resumen.tipo === 'VIDEO') {
      const inicioSeg = resumen.inicioSeg ?? 0;
      const finSeg = resumen.finSeg ?? inicioSeg;
      const leerFrag = (c: { tipo?: string; contenido?: Prisma.JsonValue } | null | undefined) => {
        if (!c || (c.tipo && c.tipo !== 'VIDEO')) return null;
        const f = (c.contenido ?? null) as Partial<Fragmento> | null;
        return typeof f?.inicioSeg === 'number' && typeof f?.finSeg === 'number'
          ? { inicioSeg: f.inicioSeg, finSeg: f.finSeg }
          : null;
      };
      const fragActual = leerFrag(p.capsula);
      const coincideCapsulaActual =
        !!p.capsula &&
        (!p.capsula.tipo || p.capsula.tipo === 'VIDEO') &&
        (!guardada ||
          guardada.tipo !== 'VIDEO' ||
          !guardada.capsulaId ||
          p.capsula.id === guardada.capsulaId) &&
        (!guardada ||
          guardada.tipo !== 'VIDEO' ||
          !guardada.materialId ||
          p.capsula.materialId === guardada.materialId) &&
        (!fragActual || (finSeg > fragActual.inicioSeg && inicioSeg < fragActual.finSeg));

      let capsulaFuente = coincideCapsulaActual ? p.capsula : null;
      if (!capsulaFuente) {
        const selectMat = { id: true, renderEstado: true, render: true, transcripcion: true };
        const capsulasVideo = await this.db.capsula.findMany({
          where: { capacitacionId: cursoId, tipo: 'VIDEO' },
          include: { material: { select: selectMat } },
        });
        capsulaFuente =
          (guardada?.tipo === 'VIDEO' && guardada.capsulaId
            ? capsulasVideo.find((c) => c.id === guardada.capsulaId)
            : null) ??
          capsulasVideo.find((c) => {
            if (
              guardada?.tipo === 'VIDEO' &&
              guardada.materialId &&
              c.materialId !== guardada.materialId
            ) {
              return false;
            }
            const f = leerFrag(c);
            return !!f && finSeg > f.inicioSeg && inicioSeg < f.finSeg;
          }) ??
          (guardada?.tipo === 'VIDEO' && guardada.materialId
            ? capsulasVideo.find((c) => c.materialId === guardada.materialId)
            : null) ??
          p.capsula;
      }

      const frag = leerFrag(capsulaFuente);
      const capInicio = frag ? Math.min(frag.inicioSeg, inicioSeg) : inicioSeg;
      const capFin = frag ? Math.max(frag.finSeg, finSeg) : finSeg;
      const todos = leerSegmentos(capsulaFuente?.material?.transcripcion);
      const segmentos = todos
        .filter((seg) => seg.finSeg > capInicio && seg.inicioSeg < capFin)
        .map((seg) => ({
          inicioSeg: seg.inicioSeg,
          finSeg: seg.finSeg,
          texto: seg.texto,
          resaltado: seg.finSeg > inicioSeg && seg.inicioSeg < finSeg,
        }));
      return {
        tipo: 'VIDEO',
        etiqueta: resumen.etiqueta,
        aproximada: resumen.aproximada,
        capsula: capsulaFuente
          ? { id: capsulaFuente.id, titulo: capsulaFuente.titulo }
          : capsulaInfo,
        video: {
          materialId: capsulaFuente?.materialId ?? resumen.materialId ?? '',
          inicioSeg,
          finSeg,
          segundo: p.segundo,
          fraseOrigen: resumen.texto ?? null,
          segmentos,
        },
      };
    }

    if (resumen.tipo === 'DIAPOSITIVA') {
      const materialId = resumen.materialId ?? p.capsula?.materialId ?? '';
      const mismaCapsulaMaterial =
        !!p.capsula?.material &&
        p.capsula.materialId === materialId &&
        (!guardada ||
          guardada.tipo !== 'DIAPOSITIVA' ||
          !guardada.capsulaId ||
          p.capsula.id === guardada.capsulaId);
      const material = mismaCapsulaMaterial
        ? p.capsula!.material
        : materialId
          ? await this.db.materialCapacitacion.findFirst({
              where: { id: materialId, capacitacionId: cursoId },
              select: { id: true, renderEstado: true, render: true, transcripcion: true },
            })
          : null;
      let capsulaDiap = mismaCapsulaMaterial ? capsulaInfo : null;
      if (!mismaCapsulaMaterial && materialId) {
        const capsulasSlide = await this.db.capsula.findMany({
          where: { capacitacionId: cursoId, tipo: 'DIAPOSITIVAS', materialId },
          select: { id: true, titulo: true },
        });
        const encontrada =
          (guardada?.tipo === 'DIAPOSITIVA' && guardada.capsulaId
            ? capsulasSlide.find((c) => c.id === guardada.capsulaId)
            : null) ?? capsulasSlide[0];
        if (encontrada) capsulaDiap = { id: encontrada.id, titulo: encontrada.titulo };
      }
      const render =
        material?.renderEstado === 'LISTO' ? (material.render as ManifiestoRender | null) : null;
      const rango = render
        ? paginasCapsula(
            mismaCapsulaMaterial
              ? (p.capsula?.contenido ?? { desde: resumen.desde, hasta: resumen.hasta })
              : { desde: resumen.desde, hasta: resumen.hasta },
            render.paginas,
          )
        : { desde: resumen.desde ?? 1, hasta: resumen.hasta ?? null };
      const paginaObjetivo = resumen.numero
        ? Math.max(1, Math.min(resumen.numero, render?.paginas ?? resumen.numero))
        : rango.desde;
      const hoja = render?.hojas?.[paginaObjetivo - 1] ?? null;
      let url: string | null = null;
      if (render && hoja && this.almacen) {
        const anchos = anchosDelRender(render);
        const anchoPreferido = anchos.includes(1280) ? 1280 : anchos[anchos.length - 1];
        if (anchoPreferido) {
          const { firmadoEn, segundos } = ventanaFirma();
          url = await this.almacen.firmarLectura(
            claveImagen(render.prefijo, paginaObjetivo, anchoPreferido),
            firmadoEn,
            segundos,
          );
        }
      }
      return {
        tipo: 'DIAPOSITIVA',
        etiqueta: resumen.etiqueta,
        aproximada: resumen.aproximada,
        capsula: capsulaDiap,
        diapositiva: {
          materialId,
          numero: resumen.numero ?? null,
          desde: rango.desde,
          hasta: rango.hasta ?? null,
          totalPaginas: render?.paginas ?? null,
          lqip: hoja?.lqip ?? null,
          ancho: hoja?.ancho ?? null,
          alto: hoja?.alto ?? null,
          url,
          texto: null,
        },
      };
    }

    return {
      tipo: resumen.tipo === 'IA_SIN_FUENTE' ? 'IA_SIN_FUENTE' : 'MANUAL',
      etiqueta: resumen.etiqueta,
      capsula: capsulaInfo,
    };
  }

  private async textoDiapositivaFuente(
    render: ManifiestoRender | null,
    numero: number | null,
    desde: number,
    hasta: number | null,
  ): Promise<string> {
    if (!render?.prefijo || !this.almacen) return '';
    const key = `${render.prefijo}texto.json`;
    const bytes = await this.almacen.existe(key);
    if (!bytes || bytes > 5_000_000) return '';
    const carpeta = await mkdtemp(join(tmpdir(), 'apollo-pregunta-reg-'));
    const ruta = join(carpeta, 'texto.json');
    try {
      await this.almacen.descargar(key, ruta, bytes);
      const dato = JSON.parse(await readFile(ruta, 'utf8')) as { paginas?: unknown[] };
      if (!Array.isArray(dato.paginas)) return '';
      if (numero !== null && dato.paginas[numero - 1] !== undefined) {
        return `Diapositiva ${numero}: ${String(dato.paginas[numero - 1] ?? '')}`;
      }
      const fin = hasta ?? dato.paginas.length;
      return dato.paginas
        .slice(Math.max(0, desde - 1), fin)
        .map((txt, idx) => `Diapositiva ${desde + idx}: ${String(txt ?? '')}`)
        .join('\n')
        .slice(0, 6000);
    } catch {
      return '';
    } finally {
      await rm(carpeta, { recursive: true, force: true });
    }
  }

  /** HU-25: regenera en sitio una única pregunta generada por IA usando su fuente y una instrucción opcional. */
  async regenerar(s: UsuarioSesion, cursoId: string, id: string, dto: RegenerarPreguntaDto) {
    const curso = await this.curso(s, cursoId, true);
    if (!this.ai || !this.creditos) {
      throw new ServiceUnavailableException('El servicio de generación con IA no está disponible.');
    }
    if (curso.versionPreguntas !== dto.version) {
      throw new ConflictException(CAMBIO_CONCURRENTE);
    }

    const p = await this.db.pregunta.findFirst({
      where: { id, capacitacionId: cursoId },
      include: {
        capsula: {
          include: {
            material: {
              select: { id: true, renderEstado: true, render: true, transcripcion: true },
            },
          },
        },
      },
    });
    if (!p) throw new NotFoundException('Pregunta no encontrada.');
    if (p.origen !== 'IA') {
      throw new BadRequestException('Solo se pueden regenerar preguntas generadas por la IA.');
    }
    const resumen = resolverFuenteResumen(p, p.capsula);
    if (resumen.tipo === 'MANUAL' || resumen.tipo === 'IA_SIN_FUENTE') {
      throw new BadRequestException('Esta pregunta no tiene una fuente asociada para regenerar.');
    }

    let textoFuente = '';
    if (resumen.tipo === 'VIDEO') {
      const inicio = resumen.inicioSeg ?? 0;
      const fin = resumen.finSeg ?? inicio;
      const matVideo =
        resumen.materialId && p.capsula?.materialId !== resumen.materialId
          ? await this.db.materialCapacitacion.findFirst({
              where: { id: resumen.materialId, capacitacionId: cursoId },
              select: { transcripcion: true },
            })
          : p.capsula?.material;
      const segs = leerSegmentos(matVideo?.transcripcion).filter(
        (seg) => seg.finSeg > inicio && seg.inicioSeg < fin,
      );
      textoFuente =
        segs.map((seg) => `[${seg.inicioSeg}-${seg.finSeg}s] ${seg.texto}`).join('\n') ||
        resumen.texto ||
        p.capsula?.descripcion ||
        '';
    } else if (resumen.tipo === 'DIAPOSITIVA') {
      const materialId = resumen.materialId ?? p.capsula?.materialId ?? '';
      const matSlide =
        p.capsula?.material && p.capsula.materialId === materialId
          ? p.capsula.material
          : materialId
            ? await this.db.materialCapacitacion.findFirst({
                where: { id: materialId, capacitacionId: cursoId },
                select: { renderEstado: true, render: true },
              })
            : null;
      const render =
        matSlide?.renderEstado === 'LISTO' ? (matSlide.render as ManifiestoRender | null) : null;
      textoFuente =
        (await this.textoDiapositivaFuente(
          render,
          resumen.numero ?? null,
          resumen.desde ?? 1,
          resumen.hasta ?? null,
        )) ||
        p.capsula?.descripcion ||
        '';
    }
    if (!textoFuente.trim()) {
      throw new BadRequestException(
        'No hay contenido de fuente disponible para regenerar esta pregunta.',
      );
    }

    const hermanas = await this.db.pregunta.findMany({
      where: { capacitacionId: cursoId, id: { not: id } },
      select: { enunciado: true },
      orderBy: { orden: 'asc' },
    });

    const consumo = await this.creditos.consumir(curso.empresaId, 'GENERAR_PREGUNTAS', {
      usuarioId: s.id,
      referencia: id,
    });

    const tipoObjetivo = p.tipo ?? 'OPCION_UNICA';
    const esquema = PreguntaSchema.refine((preg) => preg.type === tipoObjetivo, {
      path: ['type'],
      message: `La pregunta regenerada debe ser de tipo ${tipoObjetivo}.`,
    });
    const formatoTipo =
      tipoObjetivo === 'VERDADERO_FALSO'
        ? 'Devuelve únicamente un objeto JSON válido con: id, type ("VERDADERO_FALSO"), questionText, options (exactamente 2 objetos: {id: "v", text: "Verdadero"} y {id: "f", text: "Falso"}), correctOptionIds (exactamente 1 id: ["v"] o ["f"]) y explanation.'
        : tipoObjetivo === 'OPCION_MULTIPLE'
          ? 'Devuelve únicamente un objeto JSON válido con: id, type ("OPCION_MULTIPLE"), questionText, options (3 a 6 objetos {id, text}), correctOptionIds (al menos 2 ids, dejando al menos 1 opción incorrecta) y explanation.'
          : 'Devuelve únicamente un objeto JSON válido con: id, type ("OPCION_UNICA"), questionText, options (2 a 6 objetos {id, text}), correctOptionIds (exactamente 1 id) y explanation.';

    let nueva;
    let opciones;
    try {
      nueva = await generarValidado(esquema, async (correcciones) => {
        const messages: AiMessage[] = [
          {
            role: 'system',
            content: [
              `Eres un evaluador pedagógico en español. Regenera una única pregunta de evaluación de tipo ${tipoObjetivo} basada exclusivamente en el fragmento fuente.`,
              'No repitas la pregunta anterior ni los enunciados de las preguntas hermanas.',
              formatoTipo,
              'No agregues texto fuera del JSON.',
            ].join(' '),
          },
          {
            role: 'user',
            content: JSON.stringify({
              fuente: textoFuente,
              preguntaAnterior: p.enunciado,
              preguntasHermanas: hermanas.map((h) => h.enunciado),
              ...(dto.instruccion ? { instruccionUsuario: dto.instruccion } : {}),
            }),
          },
          ...(correcciones
            ? [
                {
                  role: 'user' as const,
                  content: `La respuesta anterior no cumplió el formato:\n${correcciones}\nCorrige y devuelve únicamente el JSON requerido.`,
                },
              ]
            : []),
        ];
        return this.ai!.completar({
          empresaId: curso.empresaId,
          capacitacionId: cursoId,
          usuarioId: s.id,
          operacion: 'REGENERAR_PREGUNTA',
          messages,
          maxTokens: 2000,
          timeoutMs: 45_000,
        });
      });

      if (tipoObjetivo === 'VERDADERO_FALSO') {
        const correcta = nueva.options.find((o) => nueva.correctOptionIds.includes(o.id));
        const esVerdadera = correcta
          ? correcta.id.toLowerCase() === 'v' ||
            correcta.text.trim().toLowerCase().startsWith('verdadero')
          : true;
        opciones = opcionesPregunta({ tipo: 'VERDADERO_FALSO', esVerdadera });
      } else {
        opciones = opcionesPregunta({
          tipo: tipoObjetivo,
          opciones: nueva.options.map((o) => ({
            texto: o.text,
            correcta: nueva.correctOptionIds.includes(o.id),
          })),
        });
      }
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      if (error instanceof ServiceUnavailableException) {
        throw new ServiceUnavailableException(IA_NO_DISPONIBLE);
      }
      if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)) {
        throw new BadGatewayException('La regeneración excedió el tiempo de espera.');
      }
      throw new BadGatewayException(
        'La IA no devolvió una pregunta válida. Tus créditos fueron devueltos.',
      );
    }

    try {
      return await this.mutar(s, cursoId, dto.version, async (tx) => {
        const r = await tx.pregunta.updateMany({
          where: { id, capacitacionId: cursoId },
          data: {
            tipo: tipoObjetivo,
            enunciado: nueva.questionText,
            opciones: opciones as unknown as Prisma.InputJsonValue,
            explicacion: nueva.explanation,
            regeneraciones: { increment: 1 },
            revisada: false,
          },
        });
        if (!r.count) throw new NotFoundException('Pregunta no encontrada.');
      });
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      throw error;
    }
  }

  /** HU-25: marca o desmarca una pregunta como revisada por el creador. */
  async revisar(s: UsuarioSesion, cursoId: string, id: string, revisada: boolean) {
    await this.curso(s, cursoId, true);
    const r = await this.db.pregunta.updateMany({
      where: { id, capacitacionId: cursoId },
      data: { revisada },
    });
    if (!r.count) throw new NotFoundException('Pregunta no encontrada.');
    return { id, revisada };
  }
}
