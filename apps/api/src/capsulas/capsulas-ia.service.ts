import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CapsulaTeoriaSchema, generarValidado, z, type CapsulaTeoria } from '@apollo/schemas';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { AiMessage } from '../ai-gateway/ai-gateway.types';
import { CreditosIaService } from '../limites/creditos-ia.service';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import type { UsuarioSesion } from '../auth/decoradores';
import { ESTADOS_EDITABLES, filtroCapacitacion } from '../capacitaciones/acceso';
import { MAX_CAPSULAS } from './politica';
import { cantidadesCapsulasPosibles, duracionCapsulaIaValida } from './capsulas-ia.politica';
import type { GenerarCapsulasIaDto } from './capsulas-ia.dto';
import { MAX_CARACTERES_TRANSCRIPCION } from '../materiales/transcripcion.dto';
import { MAX_PREGUNTAS, opcionesPregunta } from '../preguntas/politica';
import { CapsulasService } from './capsulas.service';

const TOLERANCIA_CORTE_SEG = 0.001;
const LONGITUD_MAX_TITULO = 120;
const LONGITUD_MAX_RESUMEN = 1000;

export function corteTranscripcionValido(
  corte: number,
  segmentos: Array<{ inicioSeg: number; finSeg: number }>,
  duracionVideo?: number,
) {
  const coincidente = segmentos.some(
    (segmento) =>
      Math.abs(corte - segmento.inicioSeg) <= TOLERANCIA_CORTE_SEG ||
      Math.abs(corte - segmento.finSeg) <= TOLERANCIA_CORTE_SEG,
  );
  return (
    coincidente ||
    Math.abs(corte) <= TOLERANCIA_CORTE_SEG ||
    (duracionVideo !== undefined && Math.abs(corte - duracionVideo) <= TOLERANCIA_CORTE_SEG)
  );
}

function salidaCapsulasSchema(
  duracionVideo: number,
  minimo: number,
  maximo: number,
  segmentos: Array<{ inicioSeg: number; finSeg: number }>,
) {
  return z
    .object({ capsulas: z.array(CapsulaTeoriaSchema).min(minimo).max(maximo) })
    .strict()
    .superRefine(({ capsulas }, ctx) => {
      let anterior = 0;
      for (const [indice, capsula] of capsulas.entries()) {
        const inicio = capsula.sourceReference.videoTimestampStart;
        const fin = capsula.sourceReference.videoTimestampEnd;
        if (inicio === undefined || fin === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference'],
            message: 'Cada cápsula requiere inicio y fin del video.',
          });
          continue;
        }
        if (capsula.title.length > LONGITUD_MAX_TITULO)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'title'],
            message: `El título admite hasta ${LONGITUD_MAX_TITULO} caracteres.`,
          });
        if (capsula.summaryText.length > LONGITUD_MAX_RESUMEN)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'summaryText'],
            message: `El resumen admite hasta ${LONGITUD_MAX_RESUMEN} caracteres.`,
          });
        if (capsula.questions.length !== 1)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions'],
            message: 'Cada cápsula requiere exactamente una pregunta de control.',
          });
        if (capsula.questions[0]?.type !== 'OPCION_UNICA')
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions', 0, 'type'],
            message: 'La pregunta de control debe ser de opción única.',
          });
        if (capsula.scenarios.length)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'scenarios'],
            message: 'La propuesta de HU-24 no genera escenarios.',
          });
        if (!duracionCapsulaIaValida(inicio, fin))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference'],
            message: 'Cada cápsula debe durar entre 180 y 300 segundos.',
          });
        if (fin > duracionVideo)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampEnd'],
            message: 'El corte no puede superar la duración del video.',
          });
        if (Math.abs(inicio - anterior) > TOLERANCIA_CORTE_SEG)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampStart'],
            message: 'Las cápsulas deben cubrir el video en orden y sin huecos.',
          });
        if (!corteTranscripcionValido(inicio, segmentos, duracionVideo))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampStart'],
            message:
              'El inicio de la cápsula debe coincidir con el inicio o fin de una frase de la transcripción.',
          });
        if (!corteTranscripcionValido(fin, segmentos, duracionVideo))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'sourceReference', 'videoTimestampEnd'],
            message:
              'El fin de la cápsula debe coincidir con el inicio o fin de una frase de la transcripción.',
          });
        const pregunta = capsula.questions[0];
        if (
          pregunta?.videoSecond !== undefined &&
          (pregunta.videoSecond < inicio || pregunta.videoSecond > fin - 1)
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions', 0, 'videoSecond'],
            message: 'La pregunta debe aparecer dentro de su fragmento.',
          });
        const sr = pregunta?.sourceReference;
        if (
          sr?.videoTimestampStart === undefined ||
          sr?.videoTimestampEnd === undefined ||
          sr.videoTimestampStart < inicio ||
          sr.videoTimestampEnd > fin ||
          sr.videoTimestampEnd <= sr.videoTimestampStart
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['capsulas', indice, 'questions', 0, 'sourceReference'],
            message:
              'Cada pregunta requiere sourceReference con videoTimestampStart y videoTimestampEnd dentro de su fragmento.',
          });
        anterior = fin;
      }
      if (
        capsulas.length &&
        Math.abs(capsulas[capsulas.length - 1].sourceReference.videoTimestampEnd! - duracionVideo) >
          TOLERANCIA_CORTE_SEG
      )
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['capsulas'],
          message: 'Las cápsulas deben cubrir hasta el final del video.',
        });
    });
}

const segmentosTranscripcionSchema = z
  .array(
    z
      .object({
        inicioSeg: z.number().finite().nonnegative(),
        finSeg: z.number().finite().positive(),
        texto: z.string().trim().min(1).max(2000),
      })
      .strict()
      .refine((segmento) => segmento.inicioSeg < segmento.finSeg),
  )
  .min(1)
  .max(10_000);

@Injectable()
export class CapsulasIaService {
  constructor(
    private readonly db: PrismaService,
    private readonly creditos: CreditosIaService,
    private readonly capsulas: CapsulasService,
    private readonly ai: AiGatewayService,
  ) {}

  async generar(s: UsuarioSesion, cursoId: string, dto: GenerarCapsulasIaDto) {
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacion(s, cursoId),
      select: {
        id: true,
        empresaId: true,
        estado: true,
        versionCapsulas: true,
      },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    if (!(ESTADOS_EDITABLES as readonly string[]).includes(curso.estado))
      throw new ConflictException(
        'Solo puedes generar cápsulas en un borrador o una capacitación observada.',
      );
    if (curso.versionCapsulas !== dto.version)
      throw new ConflictException('El recorrido cambió. Recárgalo antes de generar cápsulas.');

    const material = await this.db.materialCapacitacion.findFirst({
      where: { id: dto.materialId, capacitacionId: cursoId, empresaId: curso.empresaId },
      select: {
        id: true,
        extension: true,
        estado: true,
        metadatos: true,
        transcripcion: true,
      },
    });
    if (!material) throw new NotFoundException('El video no pertenece a esta capacitación.');
    if (!['mp4', 'mov'].includes(material.extension) || material.estado !== 'LISTO')
      throw new ConflictException('Selecciona un video listo.');
    const duracionVideo = Number(
      (material.metadatos as Record<string, unknown> | null)?.duracionSegundos,
    );
    if (!Number.isFinite(duracionVideo) || duracionVideo <= 0)
      throw new ConflictException('No se conoce la duración del video.');
    if (!material.transcripcion)
      throw new ConflictException('Este video todavía no tiene una transcripción disponible.');

    const transcripcion = segmentosTranscripcionSchema.safeParse(material.transcripcion);
    if (!transcripcion.success)
      throw new ConflictException('La transcripción guardada no tiene un formato válido.');
    const caracteres = transcripcion.data.reduce(
      (total, segmento) => total + segmento.texto.length,
      0,
    );
    if (caracteres > MAX_CARACTERES_TRANSCRIPCION)
      throw new ConflictException('La transcripción supera el tamaño máximo permitido.');
    if (
      transcripcion.data.some(
        (segmento) => segmento.finSeg > duracionVideo || segmento.inicioSeg >= segmento.finSeg,
      )
    )
      throw new ConflictException(
        'La transcripción contiene tiempos fuera de la duración del video.',
      );

    const [capsulasActuales, preguntasActuales, capsulasPreviasDelMaterial] = await Promise.all([
      this.db.capsula.count({ where: { capacitacionId: cursoId } }),
      this.db.pregunta.count({ where: { capacitacionId: cursoId } }),
      this.db.capsula.count({
        where: { capacitacionId: cursoId, materialId: material.id, generadaPorIa: true },
      }),
    ]);
    if (capsulasPreviasDelMaterial)
      throw new ConflictException(
        'Ya existen cápsulas generadas para este video. Elimínalas antes de generar otra propuesta.',
      );
    const rangos = cantidadesCapsulasPosibles(duracionVideo, MAX_CAPSULAS - capsulasActuales);
    if (!rangos)
      throw new BadRequestException(
        'La duración del video no permite dividirlo completamente en cápsulas de 3 a 5 minutos o no quedan suficientes espacios en el recorrido.',
      );
    const espaciosPreguntas = MAX_PREGUNTAS - preguntasActuales;
    const maximo = Math.min(rangos.maximo, espaciosPreguntas);
    if (rangos.minimo > maximo)
      throw new BadRequestException(
        'No quedan suficientes espacios en el banco de preguntas para generar las cápsulas.',
      );

    const consumo = await this.creditos.consumir(curso.empresaId, 'GENERAR_CAPACITACION', {
      usuarioId: s.id,
      referencia: material.id,
    });
    let propuesta: { capsulas: CapsulaTeoria[] };
    try {
      propuesta = await generarValidado(
        salidaCapsulasSchema(duracionVideo, rangos.minimo, maximo, transcripcion.data),
        async (correcciones) => {
          const messages: AiMessage[] = [
            {
              role: 'system',
              content: [
                'Eres un editor pedagógico de videos de capacitación laboral en español.',
                'Divide el video completo en cápsulas consecutivas de 3 a 5 minutos, sin solapamientos ni huecos.',
                'Coloca los cortes en pausas o cambios de tema observables en los segmentos temporizados.',
                'Devuelve JSON con { "capsulas": [...] }. Cada cápsula debe incluir title, sourceReference.videoTimestampStart, sourceReference.videoTimestampEnd, summaryText, exactamente una pregunta en questions y scenarios: [].',
                'La pregunta debe ser OPCION_UNICA, con una respuesta correcta, distractores plausibles y explicación basada solo en la transcripción. Incluye videoSecond dentro del fragmento.',
                'En cada pregunta incluye sourceReference con videoTimestampStart y videoTimestampEnd indicando el tramo exacto de la transcripción dentro del fragmento que la origina.',
                'No inventes información que no aparezca en la transcripción. No agregues texto fuera del JSON.',
              ].join(' '),
            },
            {
              role: 'user',
              content: JSON.stringify({
                duracionVideoSeg: duracionVideo,
                cantidadMinima: rangos.minimo,
                cantidadMaxima: maximo,
                segmentos: transcripcion.data,
              }),
            },
            ...(correcciones
              ? [
                  {
                    role: 'user' as const,
                    content: `La propuesta anterior no cumplió estos requisitos:\n${correcciones}\nCorrige la respuesta y devuelve únicamente el JSON requerido.`,
                  },
                ]
              : []),
          ];

          return this.ai.completar({
            empresaId: curso.empresaId,
            capacitacionId: cursoId,
            usuarioId: s.id,
            operacion: 'GENERAR_CAPSULAS',
            messages,
            maxTokens: 24_000,
            timeoutMs: 90_000,
            cacheAfterMessageIndex: 0,
          });
        },
      );
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      if (error instanceof ServiceUnavailableException) throw error;
      if (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))
        throw new BadGatewayException('La generación de cápsulas excedió el tiempo de espera.');
      throw new BadGatewayException('La IA no devolvió cápsulas utilizables. Vuelve a intentarlo.');
    }

    try {
      await this.db.$transaction(async (tx) => {
        const actualizado = await tx.capacitacion.updateMany({
          where: {
            id: cursoId,
            estado: { in: [...ESTADOS_EDITABLES] },
            versionCapsulas: dto.version,
          },
          data: {
            versionCapsulas: { increment: 1 },
            versionPreguntas: { increment: 1 },
          },
        });
        if (!actualizado.count)
          throw new ConflictException(
            'El recorrido cambió mientras se generaban las cápsulas. Recarga e inténtalo de nuevo.',
          );
        const [totalCapsulas, totalPreguntas] = await Promise.all([
          tx.capsula.count({ where: { capacitacionId: cursoId } }),
          tx.pregunta.count({ where: { capacitacionId: cursoId } }),
        ]);
        if (
          totalCapsulas + propuesta.capsulas.length > MAX_CAPSULAS ||
          totalPreguntas + propuesta.capsulas.length > MAX_PREGUNTAS
        )
          throw new ConflictException(
            'El recorrido o el banco de preguntas cambió. Recarga antes de generar cápsulas.',
          );

        for (const [indice, capsula] of propuesta.capsulas.entries()) {
          const inicioSeg = capsula.sourceReference.videoTimestampStart!;
          const finSeg = capsula.sourceReference.videoTimestampEnd!;
          const creada = await tx.capsula.create({
            data: {
              empresaId: curso.empresaId,
              capacitacionId: cursoId,
              materialId: material.id,
              creadoPorId: s.id,
              generadaPorIa: true,
              tipo: 'VIDEO',
              titulo: capsula.title,
              descripcion: capsula.summaryText,
              orden: totalCapsulas + indice + 1,
              contenido: { inicioSeg, finSeg },
            },
            select: { id: true },
          });
          const pregunta = capsula.questions[0];
          const segundo = pregunta.videoSecond ?? inicioSeg + (finSeg - inicioSeg) * 0.8;
          const srcInicio = pregunta.sourceReference?.videoTimestampStart ?? inicioSeg;
          const srcFin = pregunta.sourceReference?.videoTimestampEnd ?? finSeg;
          const textoFuente = transcripcion.data
            .filter((seg) => seg.finSeg > srcInicio && seg.inicioSeg < srcFin)
            .map((seg) => seg.texto)
            .join(' ')
            .trim()
            .slice(0, 1500);
          const opciones = opcionesPregunta({
            tipo: 'OPCION_UNICA',
            opciones: pregunta.options.map((opcion) => ({
              texto: opcion.text,
              correcta: pregunta.correctOptionIds.includes(opcion.id),
            })),
          });
          await tx.pregunta.create({
            data: {
              empresaId: curso.empresaId,
              capacitacionId: cursoId,
              capsulaId: creada.id,
              creadoPorId: s.id,
              tipo: pregunta.type,
              origen: 'IA',
              enunciado: pregunta.questionText,
              opciones: opciones as unknown as Prisma.InputJsonValue,
              explicacion: pregunta.explanation,
              segundo,
              orden: totalPreguntas + indice + 1,
              fuente: {
                tipo: 'VIDEO',
                materialId: material.id,
                inicioSeg: srcInicio,
                finSeg: srcFin,
                ...(textoFuente ? { texto: textoFuente } : {}),
              } as Prisma.InputJsonValue,
            },
          });
        }
      });
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      throw error;
    }

    return this.capsulas.listar(s, cursoId);
  }
}
