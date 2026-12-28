import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  ESTADOS_EDITABLES,
  esEditable,
  exigirEditable,
  filtroCapacitacion,
} from '../capacitaciones/acceso';
import type { Prisma } from '../generated/prisma/client';
import { ActualizarCapsulaDto, CrearCapsulaDto, ReordenarCapsulasDto } from './capsulas.dto';
import {
  contenidoCapsula,
  esPantalla,
  MAX_CAPSULAS,
  validarOrden,
  type RangoEntrada,
} from './politica';
import { dentroDelFragmento, type Fragmento } from '../preguntas/politica';
import { duracionCapsulaIaValida } from './capsulas-ia.politica';

const NO_EDITABLE =
  'Solo puedes modificar las cápsulas de un borrador o una capacitación observada.';
const CAMBIO_CONCURRENTE =
  'El recorrido cambió en otra pestaña o la capacitación ya no es editable. Recarga para ver la última versión.';
const TOLERANCIA_CORTE_SEG = 0.001;

function redondear(segundos: number) {
  return Math.round(segundos * 1000) / 1000;
}

function corteValido(corte: number, limites: number[]) {
  return limites.some(
    (limite) => Math.abs(redondear(limite) - redondear(corte)) <= TOLERANCIA_CORTE_SEG,
  );
}

function corteCambio(anterior: number | undefined, nuevo: number) {
  return (
    anterior === undefined ||
    !Number.isFinite(anterior) ||
    Math.abs(redondear(anterior) - redondear(nuevo)) > TOLERANCIA_CORTE_SEG
  );
}

const conMaterial = { material: { select: { id: true, nombre: true, extension: true } } } as const;
type CapsulaConMaterial = Prisma.CapsulaGetPayload<{ include: typeof conMaterial }>;
type Tx = Prisma.TransactionClient;

function publica(c: CapsulaConMaterial) {
  return {
    id: c.id,
    tipo: c.tipo,
    generadaPorIa: c.generadaPorIa,
    titulo: c.titulo,
    descripcion: c.descripcion,
    orden: c.orden,
    contenido: c.contenido,
    material: c.material,
    actualizadoEn: c.actualizadoEn,
  };
}
function rango(dto: RangoEntrada): RangoEntrada {
  const { inicioSeg, finSeg, desde, hasta, pantalla } = dto;
  return Object.fromEntries(
    Object.entries({ inicioSeg, finSeg, desde, hasta, pantalla }).filter(
      ([, v]) => v !== undefined,
    ),
  );
}

/**
 * HU-26: antes de recortar, cambiar de material o borrar una cápsula de video,
 * revisa las preguntas ancladas que quedarían fuera. Sin permiso explícito
 * responde 409 con la lista; con `desanclar` las deja sueltas en el banco.
 */
async function resguardarPreguntas(
  tx: Tx,
  capsulaId: string,
  cursoId: string,
  fueraDe: (segundo: number | null) => boolean,
  desanclar = false,
  capsulaTitulo?: string,
) {
  const ancladas = await tx.pregunta.findMany({
    where: { capsulaId },
    orderBy: { segundo: 'asc' },
    select: { id: true, enunciado: true, segundo: true },
  });
  const afectadas = ancladas.filter((p) => fueraDe(p.segundo));
  if (!afectadas.length) return;
  if (!desanclar) {
    const nombreCapsula = capsulaTitulo ? ` de la cápsula «${capsulaTitulo}»` : '';
    throw new ConflictException({
      statusCode: 409,
      codigo: 'PREGUNTAS_ANCLADAS',
      message:
        afectadas.length === 1
          ? `Una pregunta quedaría fuera${nombreCapsula}.`
          : `${afectadas.length} preguntas quedarían fuera${nombreCapsula}.`,
      capsulaId,
      ...(capsulaTitulo ? { capsulaTitulo } : {}),
      preguntas: afectadas,
    });
  }
  await tx.pregunta.updateMany({
    where: { id: { in: afectadas.map((p) => p.id) } },
    data: { capsulaId: null, segundo: null },
  });
  await tx.capacitacion.update({
    where: { id: cursoId },
    data: { versionPreguntas: { increment: 1 } },
  });
}

@Injectable()
export class CapsulasService {
  constructor(private readonly db: PrismaService) {}

  private async curso(s: UsuarioSesion, id: string, editar = false) {
    const curso = await this.db.capacitacion.findFirst({ where: filtroCapacitacion(s, id) });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    if (editar) exigirEditable(curso.estado, NO_EDITABLE);
    return curso;
  }

  private async material(cursoId: string, materialId: string | null | undefined) {
    if (!materialId) return null;
    const m = await this.db.materialCapacitacion.findFirst({
      where: { id: materialId, capacitacionId: cursoId },
    });
    if (!m) throw new NotFoundException('El material no pertenece a esta capacitación.');
    return m;
  }

  /**
   * Toda modificación sube la versión de la capacitación con una condición
   * sobre estado (y versión, si el cliente la envía). Ese UPDATE bloquea la fila
   * y serializa los cambios concurrentes del mismo recorrido.
   */
  private async mutar(
    s: UsuarioSesion,
    cursoId: string,
    version: number | null | undefined,
    cambio: (tx: Tx) => Promise<void>,
  ) {
    await this.db.$transaction(async (tx) => {
      const r = await tx.capacitacion.updateMany({
        where: {
          id: cursoId,
          estado: { in: [...ESTADOS_EDITABLES] },
          // DEF-98: sin versión no se comprueba la concurrencia; un `null` nunca
          // debe llegar a Prisma (lo rechaza el DTO), pero aquí tampoco pasa.
          ...(version == null ? {} : { versionCapsulas: version }),
        },
        data: { versionCapsulas: { increment: 1 } },
      });
      if (!r.count) throw new ConflictException(CAMBIO_CONCURRENTE);
      await cambio(tx);
    });
    return this.listar(s, cursoId);
  }

  async listar(s: UsuarioSesion, cursoId: string) {
    const curso = await this.curso(s, cursoId);
    const [capsulas, materiales] = await Promise.all([
      this.db.capsula.findMany({
        where: { capacitacionId: cursoId },
        orderBy: { orden: 'asc' },
        include: conMaterial,
      }),
      this.db.materialCapacitacion.findMany({
        where: { capacitacionId: cursoId, estado: 'LISTO' },
        orderBy: { creadoEn: 'desc' },
        select: {
          id: true,
          nombre: true,
          extension: true,
          metadatos: true,
          transcripcionDisponible: true,
          transcripcionEstado: true,
          transcripcionMotivo: true,
        },
      }),
    ]);
    return {
      capacitacion: {
        id: curso.id,
        titulo: curso.titulo,
        estado: curso.estado,
        editable: esEditable(curso.estado),
      },
      version: curso.versionCapsulas,
      maxCapsulas: MAX_CAPSULAS,
      capsulas: capsulas.map(publica),
      materiales: materiales.map((m) => ({
        id: m.id,
        nombre: m.nombre,
        extension: m.extension,
        metadatos: m.metadatos,
        transcripcionDisponible: m.transcripcionDisponible,
        transcripcionEstado: m.transcripcionEstado,
        transcripcionMotivo: m.transcripcionMotivo,
      })),
    };
  }

  async crear(s: UsuarioSesion, cursoId: string, dto: CrearCapsulaDto) {
    await this.curso(s, cursoId, true);
    const contenido = contenidoCapsula(
      dto.tipo,
      await this.material(cursoId, dto.materialId),
      rango(dto),
    );
    return this.mutar(s, cursoId, dto.version, async (tx) => {
      const total = await tx.capsula.count({ where: { capacitacionId: cursoId } });
      if (total >= MAX_CAPSULAS)
        throw new BadRequestException(`Una capacitación admite hasta ${MAX_CAPSULAS} cápsulas.`);
      await tx.capsula.create({
        data: {
          empresaId: s.empresaId!,
          capacitacionId: cursoId,
          creadoPorId: s.id,
          tipo: dto.tipo,
          titulo: dto.titulo,
          descripcion: dto.descripcion ?? null,
          materialId: dto.materialId ?? null,
          orden: total + 1,
          contenido,
        },
      });
    });
  }

  async actualizar(s: UsuarioSesion, cursoId: string, id: string, dto: ActualizarCapsulaDto) {
    await this.curso(s, cursoId, true);
    const actual = await this.db.capsula.findFirst({ where: { id, capacitacionId: cursoId } });
    if (!actual) throw new NotFoundException('Cápsula no encontrada.');
    if (
      actual.generadaPorIa &&
      (dto.descripcion !== undefined
        ? !dto.descripcion?.trim()
        : actual.descripcion !== undefined && !actual.descripcion?.trim())
    )
      throw new BadRequestException('Una cápsula generada debe tener resumen.');
    if (actual.generadaPorIa && dto.titulo !== undefined && !dto.titulo.trim())
      throw new BadRequestException('Una cápsula generada debe tener título.');
    if (actual.generadaPorIa && dto.desanclarPreguntas)
      throw new BadRequestException(
        'Una cápsula generada debe conservar su pregunta de control. Crea otra pregunta o conserva la actual.',
      );
    const materialId = dto.materialId ?? actual.materialId;
    if (actual.generadaPorIa && materialId !== actual.materialId)
      throw new BadRequestException('Una cápsula generada debe conservar su video de origen.');
    // Al cambiar de material el rango anterior deja de tener sentido: se parte del archivo completo.
    const base = esPantalla(actual.contenido)
      ? { pantalla: actual.contenido }
      : materialId === actual.materialId
        ? (actual.contenido as RangoEntrada)
        : {};
    const contenido = contenidoCapsula(actual.tipo, await this.material(cursoId, materialId), {
      ...base,
      ...rango(dto),
    });
    const previo = actual.contenido as Partial<Fragmento>;
    const nuevo = contenido as Fragmento;
    const cambioInicio =
      dto.inicioSeg !== undefined && corteCambio(previo.inicioSeg, nuevo.inicioSeg);
    const cambioFin = dto.finSeg !== undefined && corteCambio(previo.finSeg, nuevo.finSeg);
    const rangoModificado = cambioInicio || cambioFin;
    if (
      actual.generadaPorIa &&
      actual.tipo === 'VIDEO' &&
      rangoModificado &&
      !duracionCapsulaIaValida(nuevo.inicioSeg, nuevo.finSeg)
    ) {
      throw new BadRequestException('Una cápsula generada debe durar entre 3:00 y 5:00 minutos.');
    }
    let limitesTranscripcion: number[] | null = null;
    if (actual.generadaPorIa && actual.tipo === 'VIDEO' && rangoModificado) {
      if (!materialId) throw new BadRequestException('Selecciona el video de origen.');
      const materialVideo = await this.db.materialCapacitacion.findFirst({
        where: { id: materialId, capacitacionId: cursoId },
        select: { transcripcion: true, metadatos: true },
      });
      if (materialVideo?.transcripcion && Array.isArray(materialVideo.transcripcion)) {
        const segmentos = materialVideo.transcripcion as Array<{
          inicioSeg?: unknown;
          finSeg?: unknown;
        }>;
        const duracion = Number(
          (materialVideo.metadatos as { duracionSegundos?: unknown } | null)?.duracionSegundos,
        );
        limitesTranscripcion = [
          0,
          ...segmentos.flatMap((segmento) => [Number(segmento.inicioSeg), Number(segmento.finSeg)]),
          ...(Number.isFinite(duracion) ? [duracion] : []),
        ].filter(Number.isFinite);
      }
      const cortesModificados = [
        ...(cambioInicio ? [nuevo.inicioSeg] : []),
        ...(cambioFin ? [nuevo.finSeg] : []),
      ];
      if (
        limitesTranscripcion &&
        cortesModificados.some((corte) => !corteValido(corte, limitesTranscripcion!))
      )
        throw new BadRequestException(
          'Los cortes deben coincidir con el inicio o fin de una frase de la transcripción.',
        );
    }
    return this.mutar(s, cursoId, dto.version, async (tx) => {
      if (actual.generadaPorIa && actual.tipo === 'VIDEO' && rangoModificado) {
        const vecinas = await tx.capsula.findMany({
          where: {
            capacitacionId: cursoId,
            tipo: 'VIDEO',
            materialId: actual.materialId,
            generadaPorIa: true,
          },
          orderBy: { orden: 'asc' },
          select: { id: true, titulo: true, contenido: true },
        });
        const indice = vecinas.findIndex((capsula) => capsula.id === id);
        if (cambioInicio && indice > 0) {
          const anterior = vecinas[indice - 1].contenido as Partial<Fragmento>;
          const finAnterior = redondear(nuevo.inicioSeg);
          const inicioAnterior = redondear(Number(anterior.inicioSeg));
          if (!duracionCapsulaIaValida(inicioAnterior, finAnterior))
            throw new ConflictException(
              'El ajuste dejaría a la cápsula anterior fuera del límite de 3 a 5 minutos.',
            );
          await resguardarPreguntas(
            tx,
            vecinas[indice - 1].id,
            cursoId,
            (seg) =>
              seg !== null &&
              !dentroDelFragmento(seg, { inicioSeg: inicioAnterior, finSeg: finAnterior }),
            false,
            vecinas[indice - 1].titulo,
          );
          await tx.capsula.update({
            where: { id: vecinas[indice - 1].id },
            data: { contenido: { inicioSeg: inicioAnterior, finSeg: finAnterior } },
          });
        }
        if (cambioFin && indice >= 0 && indice < vecinas.length - 1) {
          const vecinaSiguiente = vecinas[indice + 1];
          if (vecinaSiguiente?.contenido) {
            const siguiente = vecinaSiguiente.contenido as Partial<Fragmento>;
            if (siguiente?.finSeg !== undefined) {
              const inicioSiguiente = redondear(nuevo.finSeg);
              const finSiguiente = redondear(Number(siguiente.finSeg));
              if (!duracionCapsulaIaValida(inicioSiguiente, finSiguiente))
                throw new ConflictException(
                  'El ajuste dejaría a la cápsula siguiente fuera del límite de 3 a 5 minutos.',
                );
              await resguardarPreguntas(
                tx,
                vecinaSiguiente.id,
                cursoId,
                (seg) =>
                  seg !== null &&
                  !dentroDelFragmento(seg, {
                    inicioSeg: inicioSiguiente,
                    finSeg: finSiguiente,
                  }),
                false,
                vecinaSiguiente.titulo,
              );
              await tx.capsula.update({
                where: { id: vecinaSiguiente.id },
                data: { contenido: { inicioSeg: inicioSiguiente, finSeg: finSiguiente } },
              });
            }
          }
        }
      }
      const r = await tx.capsula.updateMany({
        where: { id, capacitacionId: cursoId },
        data: {
          // DEF-98: `titulo` no admite nulo en la base; el DTO ya rechaza el null.
          ...(dto.titulo == null ? {} : { titulo: dto.titulo }),
          ...(dto.descripcion === undefined ? {} : { descripcion: dto.descripcion }),
          materialId,
          contenido,
        },
      });
      if (!r.count) throw new NotFoundException('Cápsula no encontrada.');
      if (actual.tipo === 'VIDEO') {
        const mismoMaterial = materialId === actual.materialId;
        const nuevo = contenido as Fragmento;
        await resguardarPreguntas(
          tx,
          id,
          cursoId,
          (seg) => seg !== null && (!mismoMaterial || !dentroDelFragmento(seg, nuevo)),
          dto.desanclarPreguntas,
          actual.titulo,
        );
        // HU-45: lo visto era de otro archivo u otro tramo; el avance validado ya no
        // corresponde al video nuevo y hay que volver a verlo.
        const previo = actual.contenido as Partial<Fragmento>;
        if (
          !mismoMaterial ||
          previo.inicioSeg !== nuevo.inicioSeg ||
          previo.finSeg !== nuevo.finSeg
        )
          await tx.avanceCapsula.deleteMany({ where: { capsulaId: id } });
      }
    });
  }

  async eliminar(
    s: UsuarioSesion,
    cursoId: string,
    id: string,
    version?: number,
    desanclarPreguntas?: boolean,
  ) {
    await this.curso(s, cursoId, true);
    return this.mutar(s, cursoId, version, async (tx) => {
      const capsula = await tx.capsula.findFirst({ where: { id, capacitacionId: cursoId } });
      if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
      if (capsula.generadaPorIa)
        throw new ConflictException(
          'Una cápsula generada conserva su pregunta de control y no puede eliminarse desde este editor.',
        );
      await resguardarPreguntas(tx, id, cursoId, () => true, desanclarPreguntas, capsula.titulo);
      await tx.capsula.delete({ where: { id } });
      // Compacta el recorrido para que el orden siga siendo 1..n.
      await tx.capsula.updateMany({
        where: { capacitacionId: cursoId, orden: { gt: capsula.orden } },
        data: { orden: { decrement: 1 } },
      });
    });
  }

  async reordenar(s: UsuarioSesion, cursoId: string, dto: ReordenarCapsulasDto) {
    await this.curso(s, cursoId, true);
    return this.mutar(s, cursoId, dto.version, async (tx) => {
      const actuales = await tx.capsula.findMany({
        where: { capacitacionId: cursoId },
        select: { id: true, orden: true },
      });
      validarOrden(
        actuales.map((c) => c.id),
        dto.ids,
      );
      const ordenActual = new Map(actuales.map((c) => [c.id, c.orden]));
      for (const [i, id] of dto.ids.entries()) {
        if (ordenActual.get(id) !== i + 1)
          await tx.capsula.update({ where: { id }, data: { orden: i + 1 } });
      }
    });
  }

  /** Recorrido en el orden guardado, como lo verá el trabajador. */
  async recorrido(s: UsuarioSesion, cursoId: string) {
    const curso = await this.curso(s, cursoId);
    const [capsulas, preguntasSueltas] = await Promise.all([
      this.db.capsula.findMany({
        where: { capacitacionId: cursoId },
        orderBy: { orden: 'asc' },
        include: conMaterial,
      }),
      this.db.pregunta.count({ where: { capacitacionId: cursoId, capsulaId: null } }),
    ]);
    const duracionVideoSeg = capsulas.reduce((total, c) => {
      const v = c.contenido as { inicioSeg?: number; finSeg?: number };
      return c.tipo === 'VIDEO' && v.finSeg !== undefined && v.inicioSeg !== undefined
        ? total + v.finSeg - v.inicioSeg
        : total;
    }, 0);
    return {
      capacitacion: { id: curso.id, titulo: curso.titulo },
      duracionVideoSeg: Math.round(duracionVideoSeg * 1000) / 1000,
      ...(preguntasSueltas ? { preguntasSueltas } : {}),
      opcionesReproductor: {
        permitirRetroceder: curso.permitirRetroceder,
        permitirRepetirJuegos: curso.permitirRepetirJuegos,
      },
      pasos: capsulas.map((c) => {
        const { actualizadoEn: _, ...paso } = publica(c);
        return paso;
      }),
    };
  }
}
