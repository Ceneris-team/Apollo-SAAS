import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ErrorGeneracionInvalida,
  PaqueteCapacitacionIaSchema,
  generarValidado,
  z,
  type PaqueteCapacitacionIa,
} from '@apollo/schemas';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import type { AiMessage } from '../ai-gateway/ai-gateway.types';
import { INSTRUCCION_ESPACIOS_IMAGEN } from '../ai-gateway/espacios-imagen';
import { ESTADOS_EDITABLES, filtroCapacitacion } from './acceso';
import { JobsService } from '../jobs/jobs.service';
import { JobProcessorRegistry } from '../jobs/job-processor.registry';
import { AlmacenMaterial } from '../materiales/almacen';
import { CreditosIaService } from '../limites/creditos-ia.service';
import { opcionesPregunta, MAX_PREGUNTAS } from '../preguntas/politica';
import { duracionCapsulaIaValida } from '../capsulas/capsulas-ia.politica';

const TIPO_TRABAJO = 'GENERAR_PAQUETE_CAPACITACION';
const MAX_TEXTO_FUENTE = 150_000;
const MAX_BYTES_TEXTO_DIAPOSITIVAS = 4_000_000;
const MAX_CAPSULAS = 50;
export type ModoPaqueteIa = 'COMPLETO' | 'PREGUNTAS' | 'CAPSULAS';
const claveContenido = (texto: string) =>
  texto
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const payloadTrabajoSchema = z
  .object({
    generacionId: z.string().uuid(),
    empresaId: z.string().uuid(),
    capacitacionId: z.string().uuid(),
    usuarioId: z.string().uuid(),
    modo: z.enum(['COMPLETO', 'PREGUNTAS', 'CAPSULAS']).optional(),
  })
  .strict();

type MaterialFuente = {
  id: string;
  extension: string;
  nombre: string;
  estado: string;
  renderEstado: string;
  render: Prisma.JsonValue | null;
  transcripcionEstado: string;
  transcripcion: Prisma.JsonValue | null;
  metadatos: Prisma.JsonValue | null;
};

function jsonObjeto(valor: Prisma.JsonValue | null): Record<string, unknown> | null {
  return valor && typeof valor === 'object' && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}

@Injectable()
export class PaqueteIaService implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly jobs: JobsService,
    private readonly processors: JobProcessorRegistry,
    private readonly ai: AiGatewayService,
    private readonly creditos: CreditosIaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  onModuleInit() {
    this.processors.register(TIPO_TRABAJO, (payload) => this.procesar(payload));
  }

  async iniciar(sesion: UsuarioSesion, capacitacionId: string, modo: ModoPaqueteIa = 'COMPLETO') {
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacion(sesion, capacitacionId),
      select: { id: true, empresaId: true, estado: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    if (!(ESTADOS_EDITABLES as readonly string[]).includes(curso.estado))
      throw new ConflictException('Solo puedes generar contenido en un borrador.');

    await this.validarMaterialesListos(curso.id, curso.empresaId);

    let generacion: { id: string };
    try {
      generacion = await this.db.$transaction(async (tx) => {
        const [actual] = await tx.$queryRaw<{ estado: string }[]>`
          SELECT estado::text AS estado FROM capacitaciones
          WHERE id = ${curso.id}::uuid AND empresa_id = ${curso.empresaId}::uuid
          AND (${sesion.rol}::text <> 'SUPERVISOR' OR creado_por_id = ${sesion.id}::uuid)
          FOR UPDATE`;
        if (!actual) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
        if (!(ESTADOS_EDITABLES as readonly string[]).includes(actual.estado))
          throw new ConflictException('Solo puedes generar contenido en un borrador.');

        const previa = await tx.generacionPaqueteIa.findFirst({
          where: {
            empresaId: curso.empresaId,
            capacitacionId: curso.id,
            estado: {
              in:
                modo === 'COMPLETO'
                  ? ['PENDIENTE', 'PROCESANDO', 'COMPLETADO']
                  : ['PENDIENTE', 'PROCESANDO'],
            },
          },
          orderBy: { actualizadoEn: 'desc' },
          select: { estado: true },
        });
        if (previa)
          throw new ConflictException(
            previa.estado === 'COMPLETADO'
              ? 'Esta capacitación ya tiene un paquete generado. Puedes editar el contenido del borrador.'
              : 'Ya hay una generación en curso.',
          );

        return tx.generacionPaqueteIa.create({
          data: {
            empresaId: curso.empresaId,
            capacitacionId: curso.id,
            usuarioId: sesion.id,
            ...(modo !== 'COMPLETO' ? { resultado: { modo } } : {}),
          },
          select: { id: true },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('Ya hay una generación en curso.');
      throw error;
    }

    try {
      const trabajo = await this.jobs.encolar(TIPO_TRABAJO, {
        generacionId: generacion.id,
        empresaId: curso.empresaId,
        capacitacionId: curso.id,
        usuarioId: sesion.id,
        ...(modo !== 'COMPLETO' ? { modo } : {}),
      });
      await this.db.generacionPaqueteIa.update({
        where: { id: generacion.id },
        data: { trabajoId: trabajo.id },
      });
      return { id: generacion.id, estado: 'PENDIENTE' as const };
    } catch (error) {
      await this.db.generacionPaqueteIa.update({
        where: { id: generacion.id },
        data: {
          estado: 'ERROR',
          motivo: 'No se pudo encolar la generación. Reintenta más tarde.',
        },
      });
      throw error;
    }
  }

  async estado(sesion: UsuarioSesion, capacitacionId: string) {
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacion(sesion, capacitacionId),
      select: { id: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const generacion = await this.db.generacionPaqueteIa.findFirst({
      where: { capacitacionId: curso.id },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
    });
    if (!generacion) return { estado: 'NO_INICIADA' as const };
    const modo = jsonObjeto(generacion.resultado)?.modo;
    return {
      id: generacion.id,
      estado: generacion.estado,
      motivo: generacion.motivo,
      creadoEn: generacion.creadoEn.toISOString(),
      actualizadoEn: generacion.actualizadoEn.toISOString(),
      ...(modo === 'PREGUNTAS' || modo === 'CAPSULAS' ? { modo } : {}),
      ...(generacion.estado === 'COMPLETADO' && generacion.resultado
        ? { resultado: generacion.resultado }
        : {}),
    };
  }

  private async validarMaterialesListos(capacitacionId: string, empresaId: string) {
    const materiales = await this.db.materialCapacitacion.findMany({
      where: { capacitacionId, empresaId },
      select: {
        extension: true,
        estado: true,
        renderEstado: true,
        transcripcionEstado: true,
      },
    });
    if (!materiales.length)
      throw new ConflictException('Sube y procesa al menos un material antes de generar.');
    const listos = materiales.every((material) => {
      if (material.estado !== 'LISTO') return false;
      if (['pdf', 'ppt', 'pptx'].includes(material.extension))
        return material.renderEstado === 'LISTO';
      return material.transcripcionEstado === 'LISTO';
    });
    if (!listos)
      throw new ConflictException(
        'Espera a que todos los materiales terminen de procesarse y tengan texto disponible.',
      );
  }

  private async procesar(payload: Record<string, unknown>) {
    const entrada = payloadTrabajoSchema.parse(payload);
    const { generacionId, empresaId, capacitacionId, usuarioId } = entrada;
    await this.db.withTenantContext(empresaId, false, async () => {
      const claim = await this.db.generacionPaqueteIa.updateMany({
        where: {
          id: generacionId,
          empresaId,
          capacitacionId,
          estado: { in: ['PENDIENTE', 'PROCESANDO'] },
        },
        data: { estado: 'PROCESANDO', motivo: null },
      });
      if (!claim.count) return;

      let consumo: { id: string } | null = null;
      try {
        const [curso, materiales] = await Promise.all([
          this.db.capacitacion.findFirst({
            where: { id: capacitacionId, empresaId, estado: { in: [...ESTADOS_EDITABLES] } },
            select: { id: true, empresaId: true },
          }),
          this.db.materialCapacitacion.findMany({
            where: { capacitacionId, empresaId },
            select: {
              id: true,
              extension: true,
              nombre: true,
              estado: true,
              renderEstado: true,
              render: true,
              transcripcionEstado: true,
              transcripcion: true,
              metadatos: true,
            },
            orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
          }),
        ]);
        if (!curso) throw new Error('La capacitación dejó de estar editable.');
        const fuentes = await this.cargarFuentes(materiales);
        consumo = await this.creditos.consumir(empresaId, 'GENERAR_CAPACITACION', {
          usuarioId,
          referencia: generacionId,
        });
        const ampliacion = entrada.modo === 'PREGUNTAS' || entrada.modo === 'CAPSULAS';
        const existentes = ampliacion
          ? await Promise.all([
              this.db.capsula.findMany({
                where: { capacitacionId, empresaId },
                select: { titulo: true },
              }),
              this.db.pregunta.findMany({
                where: { capacitacionId, empresaId },
                select: { enunciado: true },
              }),
            ])
          : undefined;
        const paquete = await this.generar(
          curso.id,
          empresaId,
          usuarioId,
          generacionId,
          fuentes,
          entrada.modo,
          existentes && {
            capsulas: existentes[0].map((c) => c.titulo),
            preguntas: existentes[1].map((p) => p.enunciado),
          },
        );
        await this.guardarPaquete(entrada, paquete, materiales);
      } catch (error) {
        if (consumo) await this.creditos.devolver(consumo.id);
        if (error instanceof ErrorGeneracionInvalida) {
          await this.db.generacionPaqueteIa.update({
            where: { id: generacionId },
            data: {
              estado: 'REVISION_MANUAL',
              motivo: 'La respuesta de IA no cumplió el formato requerido después de un reintento.',
            },
          });
          return;
        }
        await this.db.generacionPaqueteIa.update({
          where: { id: generacionId },
          data: {
            estado: 'ERROR',
            motivo:
              error instanceof ConflictException || error instanceof ServiceUnavailableException
                ? error.message
                : 'No se pudo completar la generación. Revisa el material y vuelve a intentarlo.',
          },
        });
      }
    });
  }

  private async cargarFuentes(materiales: MaterialFuente[]) {
    const fuentes: { materialId: string; extension: string; texto: string; metadatos: unknown }[] =
      [];
    for (const material of materiales) {
      if (material.estado !== 'LISTO') throw new ConflictException('Hay un material sin procesar.');
      let texto: string;
      if (['mp4', 'mov'].includes(material.extension)) {
        if (material.transcripcionEstado !== 'LISTO' || !Array.isArray(material.transcripcion))
          throw new ConflictException(`El video "${material.nombre}" aún no tiene transcripción.`);
        texto = material.transcripcion
          .flatMap((segmento) => {
            const dato = jsonObjeto(segmento as Prisma.JsonValue);
            if (
              !dato ||
              typeof dato.texto !== 'string' ||
              typeof dato.inicioSeg !== 'number' ||
              typeof dato.finSeg !== 'number' ||
              dato.inicioSeg < 0 ||
              dato.finSeg <= dato.inicioSeg
            )
              throw new ConflictException(
                `La transcripción del video "${material.nombre}" tiene frases sin marcas de tiempo válidas.`,
              );
            const frase = dato.texto.trim();
            return frase ? [`[${dato.inicioSeg}-${dato.finSeg}s] ${frase}`] : [];
          })
          .join('\n');
      } else {
        if (material.renderEstado !== 'LISTO')
          throw new ConflictException(`El documento "${material.nombre}" aún no está procesado.`);
        texto = await this.textoDiapositivas(material.render);
      }
      if (!texto.trim())
        throw new ConflictException(`No se pudo extraer texto del material "${material.nombre}".`);
      if (texto.length > MAX_TEXTO_FUENTE)
        throw new ConflictException(
          `El material "${material.nombre}" supera el límite de ${MAX_TEXTO_FUENTE.toLocaleString('es-PE')} caracteres.`,
        );
      fuentes.push({
        materialId: material.id,
        extension: material.extension,
        texto,
        metadatos: material.metadatos,
      });
    }
    const total = fuentes.reduce((suma, fuente) => suma + fuente.texto.length, 0);
    if (total > MAX_TEXTO_FUENTE)
      throw new ConflictException(
        `Los materiales superan el límite de ${MAX_TEXTO_FUENTE.toLocaleString('es-PE')} caracteres. Divide el contenido y vuelve a intentarlo.`,
      );
    return fuentes;
  }

  private async textoDiapositivas(render: Prisma.JsonValue | null) {
    const prefijo = jsonObjeto(render)?.prefijo;
    if (typeof prefijo !== 'string' || !prefijo.endsWith('/'))
      throw new ConflictException('No se encontró el texto procesado del documento.');
    const key = `${prefijo}texto.json`;
    const bytes = await this.almacen.existe(key);
    if (!bytes || bytes > MAX_BYTES_TEXTO_DIAPOSITIVAS)
      throw new ConflictException(
        'El texto extraído del documento no está disponible o es muy grande.',
      );
    const carpeta = await mkdtemp(join(tmpdir(), 'apollo-paquete-ia-'));
    const ruta = join(carpeta, 'texto.json');
    try {
      await this.almacen.descargar(key, ruta, bytes);
      const dato: unknown = JSON.parse(await readFile(ruta, 'utf8'));
      if (!dato || typeof dato !== 'object' || !('paginas' in dato) || !Array.isArray(dato.paginas))
        throw new ConflictException('El texto extraído del documento tiene un formato inválido.');
      const texto = dato.paginas
        .map((pagina, indice) => {
          const contenido = typeof pagina === 'string' ? pagina.trim() : '';
          return contenido ? `Diapositiva ${indice + 1}: ${contenido}` : '';
        })
        .filter(Boolean)
        .join('\n');
      if (!texto.trim())
        throw new ConflictException(
          'El PDF no contiene texto extraíble. Convierte las páginas a texto o sube una versión con contenido legible.',
        );
      return texto;
    } finally {
      await rm(carpeta, { recursive: true, force: true });
    }
  }

  private generar(
    capacitacionId: string,
    empresaId: string,
    usuarioId: string,
    generacionId: string,
    fuentes: { materialId: string; extension: string; texto: string; metadatos: unknown }[],
    modo: ModoPaqueteIa = 'COMPLETO',
    existentes?: { capsulas: string[]; preguntas: string[] },
  ): Promise<PaqueteCapacitacionIa> {
    const esquema = PaqueteCapacitacionIaSchema.superRefine((paquete, contexto) =>
      this.validarReferencias(paquete, fuentes, contexto),
    );
    return generarValidado(esquema, async (correcciones) => {
      const messages: AiMessage[] = [
        {
          role: 'system',
          content: [
            'Eres un diseñador pedagógico de capacitaciones laborales en español.',
            'Usa exclusivamente el texto incluido en los materiales fuente; no uses conocimiento externo ni inventes datos.',
            'Devuelve JSON con resumen, cápsulas, escenarios y juegos.',
            'Cada cápsula debe referir a un materialId de entrada, tener título, resumen y preguntas de opción única con una sola respuesta correcta.',
            'En videos conserva las marcas de tiempo de las frases fuente. Incluye video.inicioSeg y video.finSeg dentro de la duración indicada y apóyate en esos timecodes; cada pregunta debe quedar dentro de su fragmento.',
            'Para PDF/PPT/PPTX incluye diapositivas.desde y diapositivas.hasta dentro del total de páginas.',
            'Cada pregunta debe incluir sourceReference: si la cápsula es de video, { videoTimestampStart, videoTimestampEnd } dentro del fragmento de la cápsula; si la cápsula es de diapositivas, { slideNumber } dentro de [desde, hasta].',
            'Los escenarios contienen una situación y opciones con consecuencias, sin afirmar una opción correcta si el material no lo indica.',
            'Los juegos sugeridos deben ser actividades de ordenar de 3 a 10 pasos, y solo pueden ordenar acciones que el material describa explícitamente.',
            `Agrega espaciosImagen dentro de cada objeto de juegos. ${INSTRUCCION_ESPACIOS_IMAGEN}`,
            'No agregues texto fuera del JSON.',
          ].join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify(
            fuentes.map((fuente) => ({
              materialId: fuente.materialId,
              formato: fuente.extension,
              duracionSegundos:
                Number(jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.duracionSegundos) ||
                undefined,
              totalDiapositivas:
                Number(
                  jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.paginas ??
                    jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.diapositivas,
                ) || undefined,
              texto: fuente.texto,
            })),
          ),
        },
        ...(existentes
          ? [
              {
                role: 'user' as const,
                content: `Amplía el contenido existente sin repetirlo. Modo: ${modo}. Propón preguntas nuevas basadas en las fuentes y, si se solicitan cápsulas, temas o enfoques nuevos. Conserva el contrato JSON completo. Contenido que no debes repetir: ${JSON.stringify(existentes)}`,
              },
            ]
          : []),
        ...(correcciones
          ? [
              {
                role: 'user' as const,
                content: `La salida anterior no cumplió estos requisitos:\n${correcciones}\nCorrige y devuelve únicamente JSON válido.`,
              },
            ]
          : []),
      ];
      return this.ai.completar({
        empresaId,
        capacitacionId,
        generacionId,
        usuarioId,
        operacion: 'GENERAR_PAQUETE_CAPACITACION',
        messages,
        maxTokens: 24_000,
        timeoutMs: 90_000,
        cacheAfterMessageIndex: 0,
      });
    });
  }

  private validarReferencias(
    paquete: PaqueteCapacitacionIa,
    fuentes: { materialId: string; extension: string; metadatos: unknown }[],
    contexto: z.RefinementCtx,
  ) {
    const porMaterial = new Map(fuentes.map((fuente) => [fuente.materialId, fuente]));
    for (const [indiceCapsula, capsula] of paquete.capsulas.entries()) {
      const fuente = porMaterial.get(capsula.materialId);
      if (!fuente) {
        contexto.addIssue({
          code: 'custom',
          path: ['capsulas', indiceCapsula, 'materialId'],
          message: 'La cápsula citó un material que no fue enviado.',
        });
        continue;
      }
      if (capsula.video) {
        const duracion = Number(
          jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.duracionSegundos,
        );
        if (
          !['mp4', 'mov'].includes(fuente.extension) ||
          !Number.isFinite(duracion) ||
          capsula.video.finSeg > duracion
        ) {
          contexto.addIssue({
            code: 'custom',
            path: ['capsulas', indiceCapsula, 'video'],
            message: 'El fragmento propuesto no corresponde a la duración del video fuente.',
          });
        }
        if (
          Number.isFinite(duracion) &&
          !duracionCapsulaIaValida(capsula.video.inicioSeg, capsula.video.finSeg)
        ) {
          contexto.addIssue({
            code: 'custom',
            path: ['capsulas', indiceCapsula, 'video'],
            message: 'Una cápsula generada debe durar entre 3 y 5 minutos.',
          });
        }
      }
      if (capsula.diapositivas) {
        const total = Number(
          jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.paginas ??
            jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.diapositivas,
        );
        if (
          !['pdf', 'ppt', 'pptx'].includes(fuente.extension) ||
          !Number.isInteger(total) ||
          capsula.diapositivas.hasta > total
        ) {
          contexto.addIssue({
            code: 'custom',
            path: ['capsulas', indiceCapsula, 'diapositivas'],
            message: 'Las diapositivas propuestas no existen en el material fuente.',
          });
        }
      }
      for (const [indicePregunta, pregunta] of capsula.preguntas.entries()) {
        if (
          capsula.video &&
          pregunta.videoSecond !== undefined &&
          (pregunta.videoSecond < capsula.video.inicioSeg ||
            pregunta.videoSecond >= capsula.video.finSeg)
        ) {
          contexto.addIssue({
            code: 'custom',
            path: ['capsulas', indiceCapsula, 'preguntas', indicePregunta, 'videoSecond'],
            message: 'La pregunta quedó fuera de su fragmento de video.',
          });
        }
        const sr = pregunta.sourceReference;
        if (capsula.video) {
          if (
            sr?.videoTimestampStart === undefined ||
            sr?.videoTimestampEnd === undefined ||
            sr.videoTimestampStart < capsula.video.inicioSeg ||
            sr.videoTimestampEnd > capsula.video.finSeg ||
            sr.videoTimestampEnd <= sr.videoTimestampStart
          ) {
            contexto.addIssue({
              code: 'custom',
              path: ['capsulas', indiceCapsula, 'preguntas', indicePregunta, 'sourceReference'],
              message:
                'Cada pregunta de video requiere sourceReference con videoTimestampStart y videoTimestampEnd dentro del fragmento.',
            });
          }
        } else if (capsula.diapositivas) {
          if (
            sr?.slideNumber === undefined ||
            sr.slideNumber < capsula.diapositivas.desde ||
            sr.slideNumber > capsula.diapositivas.hasta
          ) {
            contexto.addIssue({
              code: 'custom',
              path: ['capsulas', indiceCapsula, 'preguntas', indicePregunta, 'sourceReference'],
              message:
                'Cada pregunta de diapositivas requiere sourceReference.slideNumber dentro del rango de la cápsula.',
            });
          }
        }
      }
    }
  }

  private async guardarPaquete(
    entrada: z.infer<typeof payloadTrabajoSchema>,
    paquete: PaqueteCapacitacionIa,
    materiales: MaterialFuente[] = [],
  ) {
    const transcripciones = new Map<string, Prisma.JsonValue | null>(
      materiales.map((m) => [m.id, m.transcripcion]),
    );
    await this.db.$transaction(async (tx) => {
      const curso = await tx.capacitacion.findFirst({
        where: {
          id: entrada.capacitacionId,
          empresaId: entrada.empresaId,
          estado: { in: [...ESTADOS_EDITABLES] },
        },
        select: {
          id: true,
          versionCapsulas: true,
          versionPreguntas: true,
        },
      });
      if (!curso) throw new ConflictException('La capacitación dejó de estar editable.');
      const soloPreguntas = entrada.modo === 'PREGUNTAS';
      const ampliacion = soloPreguntas || entrada.modo === 'CAPSULAS';
      if (ampliacion) {
        const [capsulas, preguntas] = await Promise.all([
          tx.capsula.findMany({ where: { capacitacionId: curso.id }, select: { titulo: true } }),
          tx.pregunta.findMany({
            where: { capacitacionId: curso.id },
            select: { enunciado: true },
          }),
        ]);
        const titulos = new Set(capsulas.map((c) => claveContenido(c.titulo)));
        const enunciados = new Set(preguntas.map((p) => claveContenido(p.enunciado)));
        const nuevo = (vistos: Set<string>, texto: string) => {
          const clave = claveContenido(texto);
          if (vistos.has(clave)) return false;
          vistos.add(clave);
          return true;
        };
        paquete = {
          ...paquete,
          capsulas: paquete.capsulas
            .filter((c) => soloPreguntas || nuevo(titulos, c.titulo))
            .map((c) => ({
              ...c,
              preguntas: c.preguntas.filter((p) => nuevo(enunciados, p.questionText)),
            })),
          escenarios: soloPreguntas ? [] : paquete.escenarios,
          juegos: soloPreguntas ? [] : paquete.juegos.filter((j) => nuevo(titulos, j.titulo)),
        };
        if (
          soloPreguntas
            ? !paquete.capsulas.some((c) => c.preguntas.length)
            : !paquete.capsulas.length && !paquete.escenarios.length && !paquete.juegos.length
        )
          throw new ConflictException(
            'La IA no propuso contenido nuevo. Intenta con otro material fuente.',
          );
      }
      const [capsulasActuales, preguntasActuales] = await Promise.all([
        tx.capsula.count({ where: { capacitacionId: curso.id } }),
        tx.pregunta.count({ where: { capacitacionId: curso.id } }),
      ]);
      const nuevasPreguntas = paquete.capsulas.reduce(
        (total, capsula) => total + capsula.preguntas.length,
        0,
      );
      if (
        capsulasActuales +
          (soloPreguntas
            ? 0
            : paquete.capsulas.length + paquete.escenarios.length + paquete.juegos.length) >
          MAX_CAPSULAS ||
        preguntasActuales + nuevasPreguntas > MAX_PREGUNTAS
      )
        throw new ConflictException('No hay espacio suficiente para guardar el paquete generado.');
      const actualizacionCurso = await tx.capacitacion.updateMany({
        where: {
          id: curso.id,
          estado: { in: [...ESTADOS_EDITABLES] },
          versionCapsulas: curso.versionCapsulas,
          versionPreguntas: curso.versionPreguntas,
        },
        data: {
          ...(entrada.modo === undefined || entrada.modo === 'COMPLETO'
            ? { descripcion: paquete.resumen.trim() }
            : {}),
          ...(!soloPreguntas ? { versionCapsulas: { increment: 1 } } : {}),
          ...(nuevasPreguntas ? { versionPreguntas: { increment: 1 } } : {}),
        },
      });
      if (!actualizacionCurso.count)
        throw new ConflictException(
          'La capacitación cambió durante la generación. Recarga e inténtalo nuevamente.',
        );

      let ordenCapsula = capsulasActuales;
      let ordenPregunta = preguntasActuales;
      for (const propuesta of paquete.capsulas) {
        const fuente = await tx.materialCapacitacion.findFirst({
          where: { id: propuesta.materialId, capacitacionId: curso.id },
          select: { extension: true, metadatos: true },
        });
        if (!fuente) throw new ConflictException('Un material fuente dejó de pertenecer al curso.');
        const esVideo = !!propuesta.video;
        const diapositivas =
          jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.paginas ??
          jsonObjeto(fuente.metadatos as Prisma.JsonValue | null)?.diapositivas;
        const creada = soloPreguntas
          ? null
          : await tx.capsula.create({
              data: {
                empresaId: entrada.empresaId,
                capacitacionId: curso.id,
                materialId: propuesta.materialId,
                creadoPorId: entrada.usuarioId,
                generadaPorIa: esVideo,
                tipo: esVideo ? 'VIDEO' : 'DIAPOSITIVAS',
                titulo: propuesta.titulo,
                descripcion: propuesta.resumen,
                orden: ++ordenCapsula,
                contenido: (propuesta.video ??
                  (propuesta.diapositivas && {
                    desde: propuesta.diapositivas.desde,
                    hasta:
                      propuesta.diapositivas.hasta >= Number(diapositivas)
                        ? null
                        : propuesta.diapositivas.hasta,
                  })) as Prisma.InputJsonValue,
              },
              select: { id: true },
            });
        for (const pregunta of propuesta.preguntas) {
          const segundo =
            propuesta.video && pregunta.videoSecond !== undefined ? pregunta.videoSecond : null;
          let fuentePregunta: Prisma.InputJsonValue | undefined;
          if (propuesta.video) {
            const srcInicio =
              pregunta.sourceReference?.videoTimestampStart ?? propuesta.video.inicioSeg;
            const srcFin = pregunta.sourceReference?.videoTimestampEnd ?? propuesta.video.finSeg;
            const segs = transcripciones.get(propuesta.materialId);
            const textoFuente = Array.isArray(segs)
              ? segs
                  .map((s) => jsonObjeto(s as Prisma.JsonValue))
                  .filter(
                    (d): d is Record<string, unknown> =>
                      !!d &&
                      typeof d.texto === 'string' &&
                      typeof d.inicioSeg === 'number' &&
                      typeof d.finSeg === 'number' &&
                      d.finSeg > srcInicio &&
                      d.inicioSeg < srcFin,
                  )
                  .map((d) => String(d.texto))
                  .join(' ')
                  .trim()
                  .slice(0, 1500)
              : '';
            fuentePregunta = {
              tipo: 'VIDEO',
              materialId: propuesta.materialId,
              inicioSeg: srcInicio,
              finSeg: srcFin,
              ...(textoFuente ? { texto: textoFuente } : {}),
            } as Prisma.InputJsonValue;
          } else if (propuesta.diapositivas && pregunta.sourceReference?.slideNumber) {
            fuentePregunta = {
              tipo: 'DIAPOSITIVA',
              materialId: propuesta.materialId,
              numero: pregunta.sourceReference.slideNumber,
            } as Prisma.InputJsonValue;
          }
          const opciones = opcionesPregunta({
            tipo: 'OPCION_UNICA',
            opciones: pregunta.options.map((opcion) => ({
              texto: opcion.text,
              correcta: pregunta.correctOptionIds.includes(opcion.id),
            })),
          });
          await tx.pregunta.create({
            data: {
              empresaId: entrada.empresaId,
              capacitacionId: curso.id,
              capsulaId: creada?.id ?? null,
              creadoPorId: entrada.usuarioId,
              tipo: 'OPCION_UNICA',
              origen: 'IA',
              enunciado: pregunta.questionText,
              opciones: opciones as unknown as Prisma.InputJsonValue,
              explicacion: pregunta.explanation,
              segundo: soloPreguntas ? null : segundo,
              orden: ++ordenPregunta,
              ...(fuentePregunta ? { fuente: fuentePregunta } : {}),
            },
          });
        }
      }

      for (const [indice, escenario] of paquete.escenarios.entries()) {
        const opciones = escenario.opciones
          .map(
            (opcion, opcionIndice) =>
              `${opcionIndice + 1}. ${opcion.eleccion}\nConsecuencia: ${opcion.consecuencia}`,
          )
          .join('\n\n');
        await tx.capsula.create({
          data: {
            empresaId: entrada.empresaId,
            capacitacionId: curso.id,
            creadoPorId: entrada.usuarioId,
            generadaPorIa: true,
            tipo: 'DIAPOSITIVAS',
            titulo: `Escenario ${indice + 1}`,
            descripcion: 'Situación y consecuencias sugeridas por IA.',
            orden: ++ordenCapsula,
            contenido: {
              texto: `${escenario.situacion}\n\nOpciones:\n${opciones}`,
              imagenRequerida: false,
            },
          },
        });
      }

      for (const juego of paquete.juegos) {
        const creada = await tx.capsula.create({
          data: {
            empresaId: entrada.empresaId,
            capacitacionId: curso.id,
            creadoPorId: entrada.usuarioId,
            generadaPorIa: true,
            tipo: 'JUEGO',
            titulo: juego.titulo,
            descripcion: juego.descripcion,
            orden: ++ordenCapsula,
            contenido: {},
          },
          select: { id: true },
        });
        await tx.juegoRevision.create({
          data: {
            empresaId: entrada.empresaId,
            capsulaId: creada.id,
            estado: 'DRAFT',
            contenido: {
              templateId: 'drag_drop_blocks',
              version: '1.0',
              ...(juego.espaciosImagen?.length ? { espaciosImagen: juego.espaciosImagen } : {}),
              config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
              data: {
                steps: juego.pasos.map((paso) => ({
                  id: randomUUID(),
                  texto: paso.texto,
                  explanation: paso.explicacion,
                })),
              },
            },
          },
        });
      }

      await tx.generacionPaqueteIa.update({
        where: { id: entrada.generacionId },
        data: {
          estado: 'COMPLETADO',
          resultado: (ampliacion
            ? { ...paquete, modo: entrada.modo }
            : paquete) as unknown as Prisma.InputJsonValue,
          motivo: null,
        },
      });
    });
  }
}
