import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ErrorGeneracionInvalida,
  generarValidado,
  propuestaCursoIaSchema,
  z,
  type PropuestaCursoIa,
} from '@apollo/schemas';
import type {
  InformePropuestaIa,
  TrabajoPropuestaIaDto,
} from '@apollo/shared/src/dtos/propuesta-ia.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import { Prisma } from '../generated/prisma/client';
import { JobProcessorRegistry } from '../jobs/job-processor.registry';
import { MAX_JOB_ATTEMPTS } from '../jobs/jobs.constants';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { ContenidoIaService } from './contenido-ia.service';
import { salidaEjemplo } from './propuesta-ia.ejemplos';
import { randomUUID } from 'node:crypto';

export const GENERAR_EXAMEN = 'GENERAR_EXAMEN';
const PREVIA_IA = 'PREVIA_PROPUESTA_IA';
const payloadSchema = z.object({
  tema: z.string().min(1).max(1000),
  json: z.string().min(1).max(100_000),
  propuestaId: z.string().uuid().optional(),
  origen: z.enum(['IA', 'EJEMPLO']).default('IA'),
  usuarioId: z.string().uuid(),
  empresaId: z.string().uuid(),
  transporte: z.enum(['local', 'sqs']),
});
type Resultado = Omit<TrabajoPropuestaIaDto, 'id'>;
class ErrorCorreccionIa extends Error {}

function errorDeMigracion(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2022') {
    throw new ServiceUnavailableException(
      'La validación de propuestas todavía requiere una actualización de la base de datos. Avisa a soporte.',
    );
  }
  throw error;
}

@Injectable()
export class PropuestaIaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PropuestaIaService.name);
  private readonly usaSqs = Boolean(process.env.SQS_QUEUE_URL?.trim());
  private temporizador?: NodeJS.Timeout;
  private ocupado = false;

  constructor(
    private readonly db: PrismaService,
    private readonly jobs: JobsService,
    private readonly registry: JobProcessorRegistry,
    private readonly ia: ContenidoIaService,
  ) {}

  onModuleInit() {
    this.registry.register(GENERAR_EXAMEN, (_payload, { jobId, attempt }) =>
      this.procesar(jobId, attempt),
    );
    if (!this.usaSqs) {
      this.temporizador = setInterval(() => {
        void this.tomarTrabajoLocal().catch((error: unknown) => this.logger.error(error));
      }, 1000);
      this.temporizador.unref();
    }
  }

  onModuleDestroy() {
    clearInterval(this.temporizador);
  }

  async vistaPrevia(sesion: UsuarioSesion, tema: string) {
    const empresaId = sesion.empresaId;
    if (!empresaId) throw new NotFoundException('No se encontró la empresa.');
    const propuestaId = randomUUID();
    return this.ia.previsualizarPropuesta(
      empresaId,
      sesion.id,
      tema,
      (json) => this.registrarPrevia(empresaId, sesion.id, tema, json, 'IA', propuestaId),
      propuestaId,
    );
  }

  vistaPreviaEjemplo(sesion: UsuarioSesion) {
    const empresaId = sesion.empresaId;
    if (!empresaId) throw new NotFoundException('No se encontró la empresa.');
    const tema = 'Examen de prueba: controles antes de iniciar una tarea';
    const json = salidaEjemplo(
      {
        titulo: tema,
        descripcion: 'Identifica riesgos y confirma los controles antes de empezar.',
        categoria: 'Seguridad y salud en el trabajo',
        duracionMinutos: 15,
        notaMinima: 11,
        intentos: 1,
      },
      'valido',
      false,
      { todosLosMinijuegos: true },
    );
    return this.registrarPrevia(empresaId, sesion.id, tema, json, 'EJEMPLO');
  }

  private async registrarPrevia(
    empresaId: string,
    usuarioId: string,
    tema: string,
    json: string,
    origen: 'IA' | 'EJEMPLO',
    propuestaId?: string,
  ) {
    const { id } = await this.db.trabajoAsync.create({
      data: {
        tipo: PREVIA_IA,
        estado: 'COMPLETADO',
        payload: {
          tema,
          json,
          origen,
          empresaId,
          usuarioId,
          propuestaId,
          transporte: this.usaSqs ? 'sqs' : 'local',
        },
      },
      select: { id: true },
    });
    return { id, json };
  }

  private alcancePrevia(sesion: UsuarioSesion, id: string) {
    if (!sesion.empresaId) throw new NotFoundException('No se encontró la propuesta.');
    return {
      id,
      AND: [
        { payload: { path: ['empresaId'], equals: sesion.empresaId } },
        { payload: { path: ['usuarioId'], equals: sesion.id } },
      ],
    };
  }

  async iniciar(sesion: UsuarioSesion, id: string) {
    const alcance = this.alcancePrevia(sesion, id);
    const previa = await this.db.trabajoAsync
      .findFirst({
        where: { ...alcance, tipo: { in: [PREVIA_IA, GENERAR_EXAMEN] } },
        select: {
          tipo: true,
          estado: true,
          payload: true,
          creadoEn: true,
          sqsMessageId: true,
          resultado: true,
        },
      })
      .catch(errorDeMigracion);
    const entrada = payloadSchema.safeParse(previa?.payload);
    if (!previa || !entrada.success)
      throw new NotFoundException('Genera y revisa una nueva propuesta antes de validarla.');

    const activable = previa.tipo === PREVIA_IA || previa.estado === 'ERROR_ENVIO';
    if (activable) {
      const cambio = await this.db.trabajoAsync.updateMany({
        where: { ...alcance, tipo: previa.tipo, estado: previa.estado },
        data: { tipo: GENERAR_EXAMEN, estado: 'PENDIENTE', finalizadoEn: null, ultimoError: null },
      });
      if (!cambio.count) return { id };
    }
    if (
      entrada.data.transporte === 'sqs' &&
      (activable || (previa.estado === 'PENDIENTE' && !previa.sqsMessageId))
    ) {
      try {
        await this.jobs.publicarRegistrado({
          schemaVersion: 1,
          jobId: id,
          type: GENERAR_EXAMEN,
          payload: {},
          createdAt: previa.creadoEn.toISOString(),
        });
      } catch (error) {
        if (!(error instanceof ServiceUnavailableException)) throw error;
        throw new ServiceUnavailableException(
          'No se pudo enviar la propuesta a validación. Inténtalo de nuevo.',
        );
      }
    }
    return { id };
  }

  async estado(sesion: UsuarioSesion, id: string): Promise<TrabajoPropuestaIaDto> {
    if (!sesion.empresaId) throw new NotFoundException('No se encontró la propuesta.');
    const trabajo = await this.db.trabajoAsync
      .findFirst({
        where: {
          ...this.alcancePrevia(sesion, id),
          tipo: GENERAR_EXAMEN,
        },
        select: { estado: true, resultado: true, payload: true },
      })
      .catch(errorDeMigracion);
    if (!trabajo) throw new NotFoundException('No se encontró la propuesta.');
    const resultado = trabajo.resultado as Resultado | null;
    const entrada = payloadSchema.safeParse(trabajo.payload);
    const recuperacion = entrada.success
      ? {
          json: resultado?.json ?? entrada.data.json,
          origen: entrada.data.origen,
          tema: entrada.data.tema,
        }
      : {};
    if (resultado?.paso === 'COMPLETO') return { id, ...resultado };
    if (resultado?.paso === 'FALLIDO') return { id, ...resultado, ...recuperacion };
    if (trabajo.estado === 'COLA_ERRORES' || trabajo.estado === 'ERROR_ENVIO')
      return {
        id,
        paso: 'FALLIDO',
        informe: resultado?.informe ?? [],
        mensaje: 'El servicio no pudo procesar la propuesta. Puedes volver a intentarlo.',
        ...recuperacion,
      };
    if (trabajo.estado === 'REINTENTANDO')
      return {
        id,
        paso: 'REINTENTANDO',
        informe: resultado?.informe ?? [],
        mensaje: 'El worker volverá a procesar la propuesta.',
      };
    return { id, ...(resultado ?? { paso: 'EN_COLA', informe: [] }) };
  }

  async corregir(sesion: UsuarioSesion, id: string, instrucciones: string) {
    const trabajo = await this.estado(sesion, id);
    if (trabajo.paso !== 'FALLIDO' || trabajo.origen !== 'IA' || !trabajo.json || !trabajo.tema)
      throw new BadRequestException(
        'Solo puedes corregir una propuesta de IA cuya validación haya fallado.',
      );
    const errores = trabajo.informe
      .at(-1)
      ?.errores.map(({ ruta, mensaje }) => `${ruta}: ${mensaje}`)
      .join('\n');
    const correcciones = [errores ?? trabajo.mensaje, instrucciones].filter(Boolean).join('\n');
    const registro = await this.db.trabajoAsync.findFirst({
      where: { ...this.alcancePrevia(sesion, id), tipo: GENERAR_EXAMEN },
      select: { payload: true },
    });
    const propuestaId = payloadSchema.safeParse(registro?.payload).data?.propuestaId;
    const json = await this.ia.corregirPropuesta(
      sesion.empresaId!,
      sesion.id,
      trabajo.tema,
      trabajo.json,
      correcciones,
      propuestaId,
    );
    if (!json.trim() || json.length > 100_000)
      throw new BadRequestException('La IA no devolvió una propuesta utilizable.');
    return this.registrarPrevia(
      sesion.empresaId!,
      sesion.id,
      trabajo.tema,
      json,
      'IA',
      propuestaId,
    );
  }

  async tomarTrabajoLocal() {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      const pendiente = await this.db.trabajoAsync.findFirst({
        where: {
          tipo: GENERAR_EXAMEN,
          payload: { path: ['transporte'], equals: 'local' },
          OR: [
            { estado: 'PENDIENTE' },
            { estado: 'REINTENTANDO' },
            { estado: 'PROCESANDO', actualizadoEn: { lt: new Date(Date.now() - 120_000) } },
          ],
        },
        orderBy: { actualizadoEn: 'asc' },
        select: { id: true, estado: true, intentos: true, actualizadoEn: true },
      });
      if (!pendiente) return;
      const { id } = pendiente;
      const intentos = pendiente.intentos + 1;
      const agotado = intentos > MAX_JOB_ATTEMPTS;
      const reclamo = await this.db.trabajoAsync.updateMany({
        where: pendiente,
        data: agotado
          ? { estado: 'COLA_ERRORES', finalizadoEn: new Date() }
          : { estado: 'PROCESANDO', iniciadoEn: new Date(), intentos },
      });
      if (!reclamo.count || agotado) return;
      try {
        await this.procesar(id, intentos);
      } catch (error) {
        this.logger.error(error);
        const terminal = intentos >= MAX_JOB_ATTEMPTS;
        await this.db.trabajoAsync.updateMany({
          where: { id, intentos, estado: 'PROCESANDO' },
          data: {
            estado: terminal ? 'COLA_ERRORES' : 'REINTENTANDO',
            finalizadoEn: terminal ? new Date() : null,
          },
        });
      }
    } finally {
      this.ocupado = false;
    }
  }

  async procesar(id: string, intentoWorker: number) {
    const reclamo = {
      id,
      tipo: GENERAR_EXAMEN,
      intentos: intentoWorker,
      estado: 'PROCESANDO',
    } as const;
    const trabajo = await this.db.trabajoAsync.findFirst({
      where: reclamo,
      select: { payload: true },
    });
    if (!trabajo) return;
    const entrada = payloadSchema.safeParse(trabajo.payload);
    const informe: InformePropuestaIa[] = [];
    const paso = async (resultado: Resultado, terminado = false) =>
      this.db.trabajoAsync.updateMany({
        where: reclamo,
        data: {
          resultado,
          ...(terminado && { estado: 'COMPLETADO', finalizadoEn: new Date() }),
        },
      });
    if (!entrada.success) {
      await paso(
        {
          paso: 'FALLIDO',
          informe,
          mensaje: 'Esta propuesta no contiene una vista previa de IA. Genera una nueva.',
        },
        true,
      );
      return;
    }
    const { empresaId, usuarioId, tema, json, origen, propuestaId } = entrada.data;
    let ultimaSalida = json;
    if (!(await paso({ paso: 'VALIDANDO', informe })).count) return;
    let propuesta: PropuestaCursoIa;
    try {
      propuesta = await generarValidado(
        propuestaCursoIaSchema,
        async (correcciones) => {
          if (!correcciones || origen === 'EJEMPLO') return json;
          if (!(await paso({ paso: 'REINTENTANDO', informe })).count)
            throw new Error('Otro intento tomó el trabajo de validación.');
          try {
            ultimaSalida = await this.ia.corregirPropuesta(
              empresaId,
              usuarioId,
              tema,
              json,
              correcciones,
              propuestaId,
            );
            return ultimaSalida;
          } catch {
            throw new ErrorCorreccionIa();
          }
        },
        (intento, errores) => {
          informe.push({ intento, errores });
        },
      );
    } catch (error) {
      if (error instanceof ErrorCorreccionIa) {
        await paso(
          {
            paso: 'FALLIDO',
            informe,
            json: ultimaSalida,
            mensaje:
              'El proveedor de IA no respondió al intento de corrección. Genera una nueva propuesta.',
          },
          true,
        );
        return;
      }
      if (!(error instanceof ErrorGeneracionInvalida)) throw error;
      await paso(
        {
          paso: 'FALLIDO',
          informe,
          json: ultimaSalida,
          mensaje: 'La propuesta sigue siendo inválida después del reintento.',
        },
        true,
      );
      return;
    }
    if (!(await paso({ paso: 'GUARDANDO', informe })).count) return;
    await this.db.withTenantContext(empresaId, false, () =>
      this.db.$transaction(async (tx) => {
        // Este reclamo conserva el bloqueo hasta que el curso y el resultado se guardan juntos.
        const vigente = await tx.trabajoAsync.updateMany({
          where: reclamo,
          data: { actualizadoEn: new Date() },
        });
        if (!vigente.count) return;
        const autor = await tx.usuario.findFirst({
          where: {
            id: usuarioId,
            empresaId,
            activo: true,
            rol: 'ADMINISTRADOR_EMPRESA',
            empresa: { estado: 'ACTIVA' },
          },
          select: { id: true },
        });
        const cursoId = autor
          ? await this.guardarBorrador(tx, empresaId, usuarioId, propuesta)
          : undefined;
        if (cursoId && propuestaId) {
          await tx.usoIaModelo.updateMany({
            where: { empresaId, propuestaId, usuarioId },
            data: { capacitacionId: cursoId },
          });
        }
        const resultado: Resultado = cursoId
          ? { paso: 'COMPLETO', cursoId, informe }
          : {
              paso: 'FALLIDO',
              informe,
              mensaje: 'Tu cuenta ya no tiene permiso para crear esta capacitación.',
            };
        await tx.trabajoAsync.update({
          where: { id },
          data: { resultado, estado: 'COMPLETADO', finalizadoEn: new Date() },
        });
      }),
    );
  }

  private async guardarBorrador(
    tx: Prisma.TransactionClient,
    empresaId: string,
    creadoPorId: string,
    propuesta: PropuestaCursoIa,
  ) {
    const alcance = { empresaId, creadoPorId };
    const curso = await tx.capacitacion.create({
      data: { ...propuesta.ficha, ...alcance },
      select: { id: true },
    });
    const destino = { ...alcance, capacitacionId: curso.id };
    const preguntas = propuesta.capsulas.flatMap(({ questions }) => questions);
    await tx.capsula.createMany({
      data: propuesta.capsulas.map(({ title, summaryText, sourceReference, scenarios }, i) => ({
        ...destino,
        orden: i + 1,
        tipo: 'DIAPOSITIVAS',
        titulo: title,
        contenido: { texto: summaryText, referencia: sourceReference, escenarios: scenarios },
      })),
    });
    if (preguntas.length) {
      await tx.pregunta.createMany({
        data: preguntas.map((p, i) => ({
          ...destino,
          orden: i + 1,
          tipo: p.type,
          origen: 'IA',
          enunciado: p.questionText,
          explicacion: p.explanation,
          opciones: p.options.map(({ id, text }) => ({
            id: p.type === 'VERDADERO_FALSO' ? text.toLowerCase().charAt(0) : id,
            texto: text,
            correcta: p.correctOptionIds.includes(id),
          })),
        })),
      });
    }
    for (const [i, juego] of propuesta.juegos.entries()) {
      await tx.capsula.create({
        data: {
          ...destino,
          orden: propuesta.capsulas.length + i + 1,
          tipo: 'JUEGO',
          titulo: juego.titulo,
          contenido: {},
          revisionesJuego: {
            create: { empresaId, contenido: juego.contenido as Prisma.InputJsonValue },
          },
        },
      });
    }
    return curso.id;
  }
}
