import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ErrorGeneracionInvalida,
  evaluateGame,
  formatearErrorZod,
  gameContractSchema,
  normalizeEvaluationContent,
  normalizePlayableEvaluationContent,
  validarPuntajeJuego,
  validarJuegoAutor,
  orderGame,
  publicEvaluationContent,
  generarValidado,
  escenarioIaSchema,
  seleccionPublicaSchema,
  z,
} from '@apollo/schemas';
import { randomUUID } from 'node:crypto';
import type {
  ImagenBancoDto,
  ImagenesJuegosDto,
  RespuestaSoloTextoImagenJuegoDto,
  RespuestaSubidaImagenJuegoDto,
} from '@apollo/shared/src/dtos/capacitacion.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  bloquearCursoPublicado,
  filtroCapacitacion,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { bloquearIntentoCurso } from '../mis-capacitaciones/cierre-curso.service';
import { AiGatewayService } from '../ai-gateway/ai-gateway.service';
import { INSTRUCCION_ESPACIOS_IMAGEN } from '../ai-gateway/espacios-imagen';
import { avanzarTemporizador, type RespuestaTemporizada } from './temporizador-juego';
import { exigirCapsulaDesbloqueada } from '../mis-capacitaciones/orden-capsulas';
import { parsearRecorteOpcional, procesarImagenJuego } from './imagenes-banco';
import {
  extraerEtiquetasImagen,
  LIMITE_SUGERENCIAS_BANCO,
  sugerirImagenesConCoincidencia,
} from './etiquetas-banco';

const ESPACIO_IMAGEN_ID_REGEX = /^foto-[a-z0-9-]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function aImagenBancoDto(registro: {
  id: string;
  nombreOriginal: string;
  descripcion: string | null;
  etiquetas?: string[];
  ancho: number;
  alto: number;
  bytes: number;
  bytesMovil?: number | null;
  anchoMovil?: number | null;
  altoMovil?: number | null;
  creadoEn: Date;
}): ImagenBancoDto {
  const etiquetas =
    registro.etiquetas && registro.etiquetas.length > 0
      ? registro.etiquetas
      : extraerEtiquetasImagen({
          descripcion: registro.descripcion,
          nombreOriginal: registro.nombreOriginal,
        });
  return {
    id: registro.id,
    url: `/api/imagenes-banco/${registro.id}`,
    ...(registro.bytesMovil != null
      ? {
          urlMovil: `/api/imagenes-banco/${registro.id}?tamano=movil`,
          anchoMovil: registro.anchoMovil ?? 480,
          altoMovil: registro.altoMovil ?? 360,
          bytesMovil: registro.bytesMovil,
        }
      : {}),
    nombreOriginal: registro.nombreOriginal,
    descripcion: registro.descripcion,
    etiquetas,
    formato: 'webp',
    ancho: registro.ancho,
    alto: registro.alto,
    bytes: registro.bytes,
    creadoEn: registro.creadoEn.toISOString(),
  };
}

/**
 * DEF-205: si el editor se abrió antes de subir una foto (o marcar solo texto) en otra pestaña,
 * al guardar el borrador conservamos los espacios vigentes y sus fotos/estados ya asignados.
 */
function conservarEspaciosYAssets<
  T extends {
    espaciosImagen?: { id: string; descripcion: string; soloTexto?: boolean }[];
    assets?: Record<string, string>;
  },
>(anteriorRaw: unknown, entrante: T): T {
  const anterior = gameContractSchema.safeParse(anteriorRaw);
  if (!anterior.success) return entrante;

  const espaciosAnteriores = anterior.data.espaciosImagen ?? [];
  const assetsAnteriores = anterior.data.assets ?? {};
  if (espaciosAnteriores.length === 0 && Object.keys(assetsAnteriores).length === 0) {
    return entrante;
  }

  const espaciosBase =
    entrante.espaciosImagen && entrante.espaciosImagen.length > 0
      ? entrante.espaciosImagen
      : espaciosAnteriores;

  const mapaAnteriores = new Map(espaciosAnteriores.map((e) => [e.id, e]));
  const assetsFinales: Record<string, string> = { ...(entrante.assets ?? {}) };

  // DEF-205 y DEF-217: el editor de juegos no modifica las fotos ni el estado "solo texto"
  // de los espacios de imagen; siempre prevalece la última foto o estado guardado en el borrador.
  const espaciosFinales = espaciosBase.map((espacio) => {
    const previo = mapaAnteriores.get(espacio.id);
    if (!previo) return espacio;
    // DEF-233: un escenario regenerado puede reutilizar el ID para pedir otra foto.
    if (previo.descripcion !== espacio.descripcion) {
      delete assetsFinales[espacio.id];
      return { id: espacio.id, descripcion: espacio.descripcion };
    }
    if (Object.hasOwn(assetsAnteriores, espacio.id)) {
      assetsFinales[espacio.id] = assetsAnteriores[espacio.id];
      return { id: espacio.id, descripcion: espacio.descripcion };
    }
    if (previo.soloTexto === true) {
      delete assetsFinales[espacio.id];
      return { id: espacio.id, descripcion: espacio.descripcion, soloTexto: true };
    }
    return espacio;
  });

  const { assets: _assetsEntrantes, ...restoEntrante } = entrante;
  void _assetsEntrantes;
  return {
    ...restoEntrante,
    ...(espaciosFinales.length > 0 ? { espaciosImagen: espaciosFinales } : {}),
    ...(Object.keys(assetsFinales).length > 0 ? { assets: assetsFinales } : {}),
  } as T;
}

const intentoSchema = z
  .object({
    clave: z.string().uuid(),
    revisionId: z.string().uuid(),
    intento: z.string().datetime().optional(),
    answer: z.unknown(),
  })
  .strict();

function entrada<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    throw new BadRequestException(formatearErrorZod(error));
  }
}

function contenidoTrabajador<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    throw new BadRequestException(
      'Este juego no está disponible porque su contenido necesita una corrección. Informa a tu administrador o supervisor. Tu progreso anterior se conserva.',
    );
  }
}

function conPasosDeRevision<T>(resultado: T, contenido: unknown) {
  const orden = orderGame.schema.safeParse(contenido);
  if (
    !orden.success ||
    typeof resultado !== 'object' ||
    resultado === null ||
    Array.isArray(resultado)
  )
    return resultado;
  const pasos = orden.data.data.steps.map(({ id, texto }) => ({ id, texto }));
  return { ...resultado, pasos };
}

@Injectable()
export class JuegosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai?: AiGatewayService,
  ) {}

  async imagenesDelCurso(s: UsuarioSesion, cursoId: string): Promise<ImagenesJuegosDto> {
    const curso = await this.prisma.capacitacion.findFirst({
      where: s.rol === 'SUPERADMIN' ? { id: cursoId } : filtroCapacitacion(s, cursoId),
      select: {
        titulo: true,
        estado: true,
        capsulas: {
          where: { tipo: 'JUEGO' },
          orderBy: [{ orden: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            titulo: true,
            revisionesJuego: {
              // El enum ordena DRAFT e IN_REVIEW antes de PUBLISHED.
              orderBy: [{ estado: 'asc' }, { publicadoEn: 'desc' }, { id: 'desc' }],
              take: 1,
              select: { contenido: true, estado: true },
            },
          },
        },
      },
    });
    if (!curso) throw new NotFoundException('No se encontró la capacitación.');

    // OBS-151: informar motivo de solo lectura cuando el curso no admite cambios.
    const motivoCurso =
      curso.estado === 'IN_REVIEW'
        ? 'Devuelve la capacitación a borrador para modificar las imágenes de los juegos.'
        : s.rol === 'SUPERVISOR' && curso.estado === 'PUBLISHED'
          ? 'No puedes modificar las imágenes de una capacitación publicada. Pide al administrador que la devuelva a revisión.'
          : undefined;

    const imagenes = curso.capsulas.flatMap(
      ({ id: juegoId, titulo: juegoTitulo, revisionesJuego }) => {
        const revision = revisionesJuego[0];
        const resultado = gameContractSchema.safeParse(revision?.contenido);
        if (!resultado.success) return [];
        const motivoJuego =
          !motivoCurso && revision?.estado === 'IN_REVIEW'
            ? 'La revisión del juego está en revisión. Devuélvela a borrador para modificar sus imágenes.'
            : undefined;
        const { espaciosImagen = [], assets } = resultado.data;
        return espaciosImagen.map(({ id, descripcion, soloTexto }) => {
          const tieneImagen = !!assets && Object.hasOwn(assets, id);
          const esSoloTexto = !tieneImagen && soloTexto === true;
          const completada = tieneImagen || esSoloTexto;
          return {
            id,
            descripcion,
            juegoId,
            juegoTitulo,
            completada,
            ...(tieneImagen && assets ? { imagenUrl: assets[id] } : {}),
            ...(esSoloTexto ? { soloTexto: true } : {}),
            ...(motivoJuego ? { motivoSoloLectura: motivoJuego } : {}),
          };
        });
      },
    );
    return {
      titulo: curso.titulo,
      ...(motivoCurso ? { motivoSoloLectura: motivoCurso } : {}),
      imagenes,
    };
  }

  /**
   * HU-31: sube una imagen (JPG/PNG/WebP <= 10 MB), la recorta (automático o manual),
   * la optimiza a WebP, la guarda en el banco de la empresa y la asigna al espacio del juego.
   */
  async subirImagenEspacio(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    espacioId: string,
    archivo?: Express.Multer.File,
    cuerpo?: unknown,
  ): Promise<RespuestaSubidaImagenJuegoDto> {
    if (!ESPACIO_IMAGEN_ID_REGEX.test(espacioId)) {
      throw new BadRequestException('Identificador de espacio de imagen inválido.');
    }
    if (!archivo) {
      throw new BadRequestException('Adjunta una imagen JPG, PNG o WebP.');
    }
    const recorte = parsearRecorteOpcional(cuerpo);
    const procesada = await procesarImagenJuego(archivo, recorte);

    return this.editarJuego(s, cursoId, capsulaId, async (tx, empresaId) => {
      const where = { capsulaId, empresaId };
      const activa = await tx.juegoRevision.findFirst({
        where: { ...where, estado: { in: ['DRAFT', 'IN_REVIEW'] } },
      });
      if (activa?.estado === 'IN_REVIEW') {
        throw new ConflictException(
          'La revisión del juego está en revisión. Devuélvela a borrador para asignar imágenes.',
        );
      }
      const base =
        activa ??
        (await tx.juegoRevision.findFirst({
          where: { ...where, estado: 'PUBLISHED' },
          orderBy: [{ publicadoEn: 'desc' }, { id: 'desc' }],
        }));
      if (!base) {
        throw new NotFoundException('La cápsula aún no tiene un juego configurado.');
      }
      const validado = gameContractSchema.safeParse(base.contenido);
      if (!validado.success) {
        throw new ConflictException('El contenido del juego no es válido.');
      }
      const espacio = (validado.data.espaciosImagen ?? []).find(({ id }) => id === espacioId);
      if (!espacio) {
        throw new NotFoundException(
          'No se encontró el espacio de imagen solicitado en este juego.',
        );
      }

      // DEF-207 y DEF-218: inserción idempotente con índice único (empresa_id, sha256)
      // para evitar duplicados incluso ante subidas simultáneas en dos cursos.
      const seleccionBanco = {
        id: true,
        nombreOriginal: true,
        descripcion: true,
        etiquetas: true,
        ancho: true,
        alto: true,
        bytes: true,
        bytesMovil: true,
        anchoMovil: true,
        altoMovil: true,
        creadoEn: true,
      } as const;
      const etiquetasIniciales = extraerEtiquetasImagen({
        descripcion: espacio.descripcion,
        nombreOriginal: procesada.nombreOriginal,
      });
      const huellasBusqueda = Array.from(
        new Set([procesada.sha256, ...procesada.sha256Anteriores]),
      );

      // DEF-243: reconocer también fotos guardadas con la huella previa a HT-21 antes de insertar.
      const existente = await tx.imagenBanco.findFirst({
        where: { empresaId, sha256: { in: huellasBusqueda } },
        orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
        select: seleccionBanco,
      });

      let guardada: NonNullable<typeof existente>;
      let yaExistia = Boolean(existente);
      if (existente) {
        guardada = existente;
      } else {
        const insercion = await tx.imagenBanco.createMany({
          data: [
            {
              empresaId,
              subidoPorId: s.id,
              nombreOriginal: procesada.nombreOriginal,
              descripcion: espacio.descripcion,
              etiquetas: etiquetasIniciales,
              formato: procesada.formato,
              ancho: procesada.ancho,
              alto: procesada.alto,
              bytes: procesada.bytes,
              anchoMovil: procesada.anchoMovil,
              altoMovil: procesada.altoMovil,
              bytesMovil: procesada.bytesMovil,
              sha256: procesada.sha256,
              contenido: procesada.contenido,
              contenidoMovil: procesada.contenidoMovil,
            },
          ],
          skipDuplicates: true,
        });
        guardada = await tx.imagenBanco.findFirstOrThrow({
          where: { empresaId, sha256: { in: huellasBusqueda } },
          orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }],
          select: seleccionBanco,
        });
        yaExistia = insercion.count === 0;
      }

      if (yaExistia) {
        const etiquetasPrevias = guardada.etiquetas;
        const etiquetasEnriquecidas = extraerEtiquetasImagen({
          descripcion: espacio.descripcion,
          nombreOriginal: procesada.nombreOriginal,
          etiquetasPrevias,
        });
        const actualizarEtiquetas =
          etiquetasEnriquecidas.length !== etiquetasPrevias.length ||
          etiquetasEnriquecidas.some((etiqueta, i) => etiqueta !== etiquetasPrevias[i]);
        const completarMovil = guardada.bytesMovil === null;
        if (actualizarEtiquetas || completarMovil) {
          guardada = await tx.imagenBanco.update({
            where: { id: guardada.id },
            data: {
              ...(actualizarEtiquetas ? { etiquetas: etiquetasEnriquecidas } : {}),
              ...(completarMovil
                ? {
                    anchoMovil: procesada.anchoMovil,
                    altoMovil: procesada.altoMovil,
                    bytesMovil: procesada.bytesMovil,
                    contenidoMovil: procesada.contenidoMovil,
                  }
                : {}),
            },
            select: seleccionBanco,
          });
        }
      }

      const imagenDto = aImagenBancoDto(guardada);
      // HU-34: subir una imagen revierte el estado "solo texto" si el espacio lo tenía.
      const espaciosActualizados = (validado.data.espaciosImagen ?? []).map((item) =>
        item.id === espacioId ? { id: item.id, descripcion: item.descripcion } : item,
      );
      const nuevoContenido = {
        ...validado.data,
        espaciosImagen: espaciosActualizados,
        assets: {
          ...(validado.data.assets ?? {}),
          [espacioId]: imagenDto.url,
        },
      };

      if (activa) {
        await tx.juegoRevision.update({
          where: { id: activa.id },
          data: { contenido: nuevoContenido as Prisma.InputJsonValue },
        });
      } else {
        await tx.juegoRevision.create({
          data: {
            ...where,
            estado: 'DRAFT',
            contenido: nuevoContenido as Prisma.InputJsonValue,
          },
        });
      }

      return {
        espacioId,
        juegoId: capsulaId,
        imagen: imagenDto,
        completada: true as const,
      };
    });
  }

  /**
   * HU-34: marca un espacio de imagen como "solo texto" para dejarlo resuelto sin foto.
   * Si el espacio tenía una imagen asignada previamente, se desvincula; puede revertirse
   * subiendo una imagen después.
   */
  async marcarEspacioSoloTexto(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    espacioId: string,
  ): Promise<RespuestaSoloTextoImagenJuegoDto> {
    if (!ESPACIO_IMAGEN_ID_REGEX.test(espacioId)) {
      throw new BadRequestException('Identificador de espacio de imagen inválido.');
    }

    return this.editarJuego(s, cursoId, capsulaId, async (tx, empresaId) => {
      const where = { capsulaId, empresaId };
      const activa = await tx.juegoRevision.findFirst({
        where: { ...where, estado: { in: ['DRAFT', 'IN_REVIEW'] } },
      });
      if (activa?.estado === 'IN_REVIEW') {
        throw new ConflictException(
          'La revisión del juego está en revisión. Devuélvela a borrador para modificar sus espacios de imagen.',
        );
      }
      const base =
        activa ??
        (await tx.juegoRevision.findFirst({
          where: { ...where, estado: 'PUBLISHED' },
          orderBy: [{ publicadoEn: 'desc' }, { id: 'desc' }],
        }));
      if (!base) {
        throw new NotFoundException('La cápsula aún no tiene un juego configurado.');
      }
      const validado = gameContractSchema.safeParse(base.contenido);
      if (!validado.success) {
        throw new ConflictException('El contenido del juego no es válido.');
      }
      const espacios = validado.data.espaciosImagen ?? [];
      if (!espacios.some(({ id }) => id === espacioId)) {
        throw new NotFoundException(
          'No se encontró el espacio de imagen solicitado en este juego.',
        );
      }

      const espaciosActualizados = espacios.map((item) =>
        item.id === espacioId ? { ...item, soloTexto: true } : item,
      );
      const assetsRestantes = { ...(validado.data.assets ?? {}) };
      delete assetsRestantes[espacioId];
      const { assets: _assetsPrevios, ...resto } = validado.data;
      void _assetsPrevios;
      const nuevoContenido = {
        ...resto,
        espaciosImagen: espaciosActualizados,
        ...(Object.keys(assetsRestantes).length > 0 ? { assets: assetsRestantes } : {}),
      };

      if (activa) {
        await tx.juegoRevision.update({
          where: { id: activa.id },
          data: { contenido: nuevoContenido as Prisma.InputJsonValue },
        });
      } else {
        await tx.juegoRevision.create({
          data: {
            ...where,
            estado: 'DRAFT',
            contenido: nuevoContenido as Prisma.InputJsonValue,
          },
        });
      }

      return {
        espacioId,
        juegoId: capsulaId,
        completada: true as const,
        soloTexto: true as const,
      };
    });
  }

  /**
   * HU-32: asigna una imagen ya existente del banco de la empresa a un espacio de imagen
   * sin volver a subir ni duplicar el archivo.
   */
  async asignarImagenBancoEspacio(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    espacioId: string,
    imagenIdEntrada: unknown,
  ): Promise<RespuestaSubidaImagenJuegoDto> {
    if (!ESPACIO_IMAGEN_ID_REGEX.test(espacioId)) {
      throw new BadRequestException('Identificador de espacio de imagen inválido.');
    }
    if (typeof imagenIdEntrada !== 'string' || !UUID_REGEX.test(imagenIdEntrada)) {
      throw new BadRequestException('Selecciona una imagen válida del banco.');
    }
    const imagenId = imagenIdEntrada;

    return this.editarJuego(s, cursoId, capsulaId, async (tx, empresaId) => {
      const where = { capsulaId, empresaId };
      const activa = await tx.juegoRevision.findFirst({
        where: { ...where, estado: { in: ['DRAFT', 'IN_REVIEW'] } },
      });
      if (activa?.estado === 'IN_REVIEW') {
        throw new ConflictException(
          'La revisión del juego está en revisión. Devuélvela a borrador para asignar imágenes.',
        );
      }
      const base =
        activa ??
        (await tx.juegoRevision.findFirst({
          where: { ...where, estado: 'PUBLISHED' },
          orderBy: [{ publicadoEn: 'desc' }, { id: 'desc' }],
        }));
      if (!base) {
        throw new NotFoundException('La cápsula aún no tiene un juego configurado.');
      }
      const validado = gameContractSchema.safeParse(base.contenido);
      if (!validado.success) {
        throw new ConflictException('El contenido del juego no es válido.');
      }
      const espacio = (validado.data.espaciosImagen ?? []).find(({ id }) => id === espacioId);
      if (!espacio) {
        throw new NotFoundException(
          'No se encontró el espacio de imagen solicitado en este juego.',
        );
      }

      const imagen = await tx.imagenBanco.findFirst({
        where: { id: imagenId, empresaId },
        select: {
          id: true,
          nombreOriginal: true,
          descripcion: true,
          etiquetas: true,
          ancho: true,
          alto: true,
          bytes: true,
          bytesMovil: true,
          anchoMovil: true,
          altoMovil: true,
          creadoEn: true,
        },
      });
      if (!imagen) {
        throw new NotFoundException('No se encontró la imagen en el banco de tu empresa.');
      }

      const imagenDto = aImagenBancoDto(imagen);
      const espaciosActualizados = (validado.data.espaciosImagen ?? []).map((item) =>
        item.id === espacioId ? { id: item.id, descripcion: item.descripcion } : item,
      );
      const nuevoContenido = {
        ...validado.data,
        espaciosImagen: espaciosActualizados,
        assets: {
          ...(validado.data.assets ?? {}),
          [espacioId]: imagenDto.url,
        },
      };

      if (activa) {
        await tx.juegoRevision.update({
          where: { id: activa.id },
          data: { contenido: nuevoContenido as Prisma.InputJsonValue },
        });
      } else {
        await tx.juegoRevision.create({
          data: {
            ...where,
            estado: 'DRAFT',
            contenido: nuevoContenido as Prisma.InputJsonValue,
          },
        });
      }

      return {
        espacioId,
        juegoId: capsulaId,
        imagen: imagenDto,
        completada: true as const,
      };
    });
  }

  async listarBancoImagenes(
    s: UsuarioSesion,
    consulta?: string,
    limite?: number,
  ): Promise<ImagenBancoDto[]> {
    if (!s.empresaId) throw new ForbiddenException();
    const registros = await this.prisma.imagenBanco.findMany({
      where: { empresaId: s.empresaId },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        nombreOriginal: true,
        descripcion: true,
        etiquetas: true,
        ancho: true,
        alto: true,
        bytes: true,
        bytesMovil: true,
        anchoMovil: true,
        altoMovil: true,
        creadoEn: true,
      },
    });
    const textoConsulta = typeof consulta === 'string' ? consulta.trim() : '';
    const topeValido =
      typeof limite === 'number' && Number.isInteger(limite) && limite > 0
        ? Math.min(limite, 50)
        : undefined;

    if (textoConsulta) {
      return sugerirImagenesConCoincidencia(
        registros,
        textoConsulta,
        topeValido ?? LIMITE_SUGERENCIAS_BANCO,
      ).map(({ imagen, coincidencia }) => ({
        ...aImagenBancoDto(imagen),
        coincidencia,
      }));
    }

    const seleccion = topeValido ? registros.slice(0, topeValido) : registros;
    return seleccion.map(aImagenBancoDto);
  }

  async obtenerImagenBanco(
    s: UsuarioSesion,
    imagenId: string,
    tamano: 'movil' | 'pc' = 'pc',
  ): Promise<Buffer> {
    if (!s.empresaId) throw new ForbiddenException();
    const registro = await this.prisma.imagenBanco.findFirst({
      where: { id: imagenId, empresaId: s.empresaId },
      select: { contenido: true, contenidoMovil: true },
    });
    if (!registro) throw new NotFoundException('No se encontró la imagen solicitada.');
    const contenido =
      tamano === 'movil' ? (registro.contenidoMovil ?? registro.contenido) : registro.contenido;
    return Buffer.from(contenido);
  }

  private async capsulaAutor(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const capsula = await this.prisma.capsula.findFirst({
      where: {
        id: capsulaId,
        tipo: 'JUEGO',
        capacitacion: s.rol === 'SUPERADMIN' ? { id: cursoId } : filtroCapacitacion(s, cursoId),
      },
      select: { id: true, empresaId: true, capacitacion: { select: { estado: true } } },
    });
    if (!capsula) throw new NotFoundException('No se encontró la cápsula de juego.');
    return capsula;
  }

  async revisionAutor(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const capsula = await this.capsulaAutor(s, cursoId, capsulaId);
    return this.revisionDeCapsula(capsulaId, capsula.empresaId);
  }

  async contextoAutor(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const capsula = await this.capsulaAutor(s, cursoId, capsulaId);
    const estadoCurso = capsula.capacitacion.estado;
    const revision = await this.revisionDeCapsula(capsulaId, capsula.empresaId);
    return { revision, estadoCurso };
  }

  private async revisionDeCapsula(capsulaId: string, empresaId: string) {
    const where = { capsulaId, empresaId };
    const activa = await this.prisma.juegoRevision.findFirst({
      where: { ...where, estado: { in: ['DRAFT', 'IN_REVIEW'] } },
    });
    return (
      activa ??
      this.prisma.juegoRevision.findFirst({
        where: { ...where, estado: 'PUBLISHED' },
        orderBy: [{ publicadoEn: 'desc' }, { id: 'desc' }],
      })
    );
  }

  async vistaPreviaActual(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const revision = await this.revisionAutor(s, cursoId, capsulaId);
    if (!revision) throw new NotFoundException('La cápsula aún no tiene un juego para probar.');
    return {
      revisionId: revision.id,
      payload: entrada(() => publicEvaluationContent(gameContractSchema.parse(revision.contenido))),
    };
  }

  async vistaPrevia(s: UsuarioSesion, cursoId: string, capsulaId: string, revisionId: string) {
    const contenido = await this.contenidoParaVistaPrevia(s, cursoId, capsulaId, revisionId);
    return { payload: entrada(() => publicEvaluationContent(contenido)) };
  }

  async corregirVistaPrevia(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    revisionId: string,
    answer: unknown,
  ) {
    const contenido = await this.contenidoParaVistaPrevia(s, cursoId, capsulaId, revisionId);
    return {
      resultado: conPasosDeRevision(
        entrada(() => evaluateGame(contenido, answer)),
        contenido,
      ),
    };
  }

  private async contenidoParaVistaPrevia(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    revisionId: string,
  ) {
    const { empresaId } = await this.capsulaAutor(s, cursoId, capsulaId);
    const revision = await this.prisma.juegoRevision.findFirst({
      where: {
        id: revisionId,
        capsulaId,
        empresaId,
        estado: { in: ['DRAFT', 'IN_REVIEW', 'PUBLISHED'] },
      },
      select: { contenido: true },
    });
    if (!revision)
      throw new NotFoundException(
        'La revisión de este juego ya no está disponible para vista previa.',
      );
    return entrada(() => gameContractSchema.parse(revision.contenido));
  }

  private editarJuego<T>(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    action: (tx: Prisma.TransactionClient, empresaId: string) => Promise<T>,
  ) {
    const empresaId = s.rol === 'SUPERADMIN' ? null : filtroCapacitacion(s, cursoId).empresaId;
    return this.prisma.$transaction(async (tx) => {
      const [curso] = await tx.$queryRaw<{ estado: string }[]>`
        SELECT estado::text AS estado FROM capacitaciones WHERE id = ${cursoId}::uuid
        AND (${empresaId}::uuid IS NULL OR empresa_id = ${empresaId}::uuid)
        AND (${s.rol}::text <> 'SUPERVISOR' OR creado_por_id = ${s.id}::uuid) FOR UPDATE
      `;
      if (!curso) throw new NotFoundException('No se encontró la capacitación.');
      if (curso.estado === 'IN_REVIEW')
        throw new ConflictException('Devuelve la capacitación a borrador para modificar el juego.');
      if (s.rol === 'SUPERVISOR' && curso.estado === 'PUBLISHED')
        throw new ConflictException(
          'No puedes modificar el juego de una capacitación publicada. Pide al administrador que la devuelva a revisión.',
        );
      const capsula = await tx.capsula.findFirst({
        where: { id: capsulaId, capacitacionId: cursoId, tipo: 'JUEGO' },
        select: { id: true, empresaId: true },
      });
      if (!capsula) throw new NotFoundException('No se encontró la cápsula de juego.');
      return action(tx, empresaId ?? capsula.empresaId);
    });
  }

  async guardar(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    input: unknown,
    opciones: { reiniciarEspaciosImagen?: boolean } = {},
  ) {
    if (s.rol === 'SUPERADMIN')
      throw new ForbiddenException(
        'La edición de juegos está disponible para administradores de empresa y supervisores.',
      );
    const contenido = entrada(() => validarJuegoAutor(input));
    if (contenido.templateId === 'drag_drop_blocks') {
      contenido.data.steps = contenido.data.steps.map((step) => ({ ...step, id: randomUUID() }));
    } else if (contenido.templateId !== 'document_viewer') {
      const ids = new Map(contenido.data.opciones.map(({ id }) => [id, randomUUID()]));
      contenido.data.opciones = contenido.data.opciones.map((opcion) => ({
        ...opcion,
        id: ids.get(opcion.id)!,
      }));
      contenido.data.items = contenido.data.items.map((item) => ({
        ...item,
        id: randomUUID(),
        correctaId: ids.get(item.correctaId)!,
        opcionesIds: item.opcionesIds.map((id) => ids.get(id)!),
      }));
    }
    return this.editarJuego(s, cursoId, capsulaId, async (tx, empresaId) => {
      const where = { capsulaId, empresaId };
      const activa = await tx.juegoRevision.findFirst({
        where: { ...where, estado: { in: ['DRAFT', 'IN_REVIEW'] } },
      });
      if (activa) {
        let contenidoFinal = contenido;
        if (opciones.reiniciarEspaciosImagen) {
          contenidoFinal = {
            ...contenido,
            assets: {},
            ...(contenido.espaciosImagen
              ? {
                  espaciosImagen: contenido.espaciosImagen.map(({ id, descripcion }) => ({
                    id,
                    descripcion,
                  })),
                }
              : {}),
          };
        } else {
          contenidoFinal = conservarEspaciosYAssets(activa.contenido, contenido);
        }
        const [actualizada] = await tx.juegoRevision.updateManyAndReturn({
          where: { ...where, id: activa.id, estado: 'DRAFT' },
          data: { contenido: contenidoFinal as Prisma.InputJsonValue },
        });
        if (!actualizada)
          throw new ConflictException('La revisión ya está en revisión o fue publicada.');
        return actualizada;
      }
      try {
        return await tx.juegoRevision.create({ data: { ...where, contenido } });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
          throw error;
        throw new ConflictException('Ya hay un borrador para esta cápsula. Recarga el juego.');
      }
    });
  }

  async generarEscenario(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    temaEntrada: unknown,
  ) {
    if (s.rol === 'SUPERADMIN')
      throw new ForbiddenException(
        'La generación de escenarios está disponible para administradores de empresa y supervisores.',
      );
    if (!this.ai) throw new BadGatewayException('La generación de escenarios no está disponible.');
    const tema = typeof temaEntrada === 'string' ? temaEntrada.trim().replace(/\s+/g, ' ') : '';
    if (!tema || tema.length > 1000)
      throw new BadRequestException('Describe el escenario con entre 1 y 1000 caracteres.');

    await this.capsulaAutor(s, cursoId, capsulaId);
    const curso = await this.prisma.capacitacion.findFirst({
      where: filtroCapacitacion(s, cursoId),
      select: { id: true, empresaId: true, titulo: true, descripcion: true, categoria: true },
    });
    if (!curso) throw new NotFoundException('No se encontró la capacitación.');

    let contenido;
    try {
      contenido = await generarValidado(escenarioIaSchema, async (correcciones) => {
        const messages = [
          {
            role: 'system' as const,
            content: [
              'Eres un diseñador de capacitaciones laborales en español. Crea un juego de decisión para un trabajador. Devuelve únicamente JSON válido con templateId decision_scenario, version 1.1, config y data. data.opciones debe tener entre 2 y 4 opciones globales, cada opción con id, texto y consecuencia. data.items debe tener situaciones con id, texto, opcionesIds y correctaId, y cada situación puede usar entre 2 y 4 opciones; cada item debe incluir explanation. Toda consecuencia debe explicar qué ocurre al elegir esa opción. No inventes datos fuera del tema ni declares una única opción correcta si el material no la determina.',
              'En config incluye pointsPerHit (puntos por acierto), passingScore (puntaje mínimo) y requireCompletion (booleano). Usa 1 punto por acierto y un mínimo entre 1 y el número de situaciones. Para una situación usa {"pointsPerHit":1,"passingScore":1,"requireCompletion":true}.',
              `Agrega espaciosImagen al mismo nivel que data. ${INSTRUCCION_ESPACIOS_IMAGEN}`,
            ].join(' '),
          },
          {
            role: 'user' as const,
            content: JSON.stringify({
              tema,
              curso: {
                titulo: curso.titulo,
                descripcion: curso.descripcion,
                categoria: curso.categoria,
              },
              formato:
                'decision_scenario con 2-4 opciones globales y al menos una situación editable.',
            }),
          },
          ...(correcciones
            ? [
                {
                  role: 'user' as const,
                  content: `Corrige la salida anterior:\n${correcciones}\nDevuelve únicamente el JSON válido de decision_scenario.`,
                },
              ]
            : []),
        ];
        return this.ai!.completar({
          empresaId: curso.empresaId,
          capacitacionId: cursoId,
          usuarioId: s.id,
          operacion: 'GENERAR_ESCENARIO',
          messages,
          maxTokens: 6000,
          timeoutMs: 60000,
          cacheAfterMessageIndex: 0,
        });
      });
    } catch (error) {
      if (error instanceof ErrorGeneracionInvalida)
        throw new BadGatewayException(
          'La IA no generó un escenario válido después de dos intentos. Revisa el tema y vuelve a intentarlo.',
        );
      if (error instanceof ServiceUnavailableException)
        throw new BadGatewayException(
          'La IA no está disponible en este momento. Vuelve a intentarlo más tarde.',
        );
      throw new BadGatewayException(
        'No se pudo generar el escenario con la IA. Vuelve a intentarlo.',
        { cause: error instanceof Error ? error : undefined },
      );
    }
    return this.guardar(s, cursoId, capsulaId, contenido, { reiniciarEspaciosImagen: true });
  }

  async cambiarEstado(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    revisionId: string,
    accion: 'enviar' | 'publicar',
  ) {
    const publicar = accion === 'publicar';
    if (publicar && s.rol !== 'ADMINISTRADOR_EMPRESA' && s.rol !== 'SUPERADMIN')
      throw new ForbiddenException();
    return this.editarJuego(s, cursoId, capsulaId, async (tx, empresaId) => {
      const where = {
        id: revisionId,
        capsulaId,
        empresaId,
        estado: publicar ? ('IN_REVIEW' as const) : ('DRAFT' as const),
      };
      const actual = await tx.juegoRevision.findFirst({ where, select: { contenido: true } });
      if (!actual) throw new ConflictException('La revisión ya cambió de estado.');
      entrada(() => validarPuntajeJuego(normalizeEvaluationContent(actual.contenido)));
      const [revision] = await tx.juegoRevision.updateManyAndReturn({
        where,
        data: publicar
          ? { estado: 'PUBLISHED', publicadoEn: new Date(), publicadoPorId: s.id }
          : { estado: 'IN_REVIEW' },
      });
      if (!revision) throw new ConflictException('La revisión ya cambió de estado.');
      return revision;
    });
  }

  private async capsulaTrabajador(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const puestos = await puestosDelTrabajador(this.prisma, s);
    if (!puestos) throw new NotFoundException('Juego no disponible.');
    const capsula = await this.prisma.capsula.findFirst({
      where: {
        id: capsulaId,
        tipo: 'JUEGO',
        capacitacion: filtroCapacitacionTrabajador(s, cursoId, puestos),
      },
      select: {
        empresaId: true,
        titulo: true,
        capacitacion: {
          select: {
            permitirRepetirJuegos: true,
            avances: {
              where: { usuarioId: s.id },
              select: { reiniciadoEn: true, completadoEn: true },
              take: 1,
            },
          },
        },
      },
    });
    if (!capsula) throw new NotFoundException('Juego no disponible.');
    await exigirCapsulaDesbloqueada(this.prisma, s, cursoId, capsulaId);
    return capsula;
  }

  async jugar(s: UsuarioSesion, cursoId: string, capsulaId: string, repetir = false) {
    const capsula = await this.capsulaTrabajador(s, cursoId, capsulaId);
    const revision = await this.prisma.juegoRevision.findFirst({
      where: { capsulaId, empresaId: capsula.empresaId, estado: 'PUBLISHED' },
      orderBy: [{ publicadoEn: 'desc' }, { id: 'desc' }],
    });
    if (!revision) throw new NotFoundException('La cápsula aún no tiene un juego publicado.');
    const desde = capsula.capacitacion.avances?.[0]?.reiniciadoEn;
    const anterior = await this.ultimoIntento(
      this.prisma,
      s.id,
      capsula.empresaId,
      capsulaId,
      desde,
    );
    const payload = contenidoTrabajador(() =>
      publicEvaluationContent(gameContractSchema.parse(revision.contenido)),
    );
    if (payload.templateId === 'true_false') {
      if (capsula.capacitacion.avances?.[0]?.completadoEn && anterior)
        return {
          titulo: capsula.titulo,
          revisionId: revision.id,
          payload,
          ...(desde ? { intento: desde.toISOString() } : {}),
          resultadoAnterior: anterior.resultado,
        };
      return this.prisma.$transaction(async (tx) => {
        await bloquearIntentoCurso(tx, s.id, cursoId);
        await bloquearCursoPublicado(tx, cursoId, capsula.empresaId);
        await exigirCapsulaDesbloqueada(tx, s, cursoId, capsulaId);
        const ciclo = await this.cicloTemporizado(tx, s.id, cursoId);
        const ultima = await tx.sesionJuegoTemporizado.findFirst({
          where: { usuarioId: s.id, empresaId: capsula.empresaId, revisionId: revision.id, ciclo },
          orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        });
        const calificada = ultima
          ? await tx.intentoJuego.findUnique({
              where: {
                usuarioId_revisionId_clave: {
                  usuarioId: s.id,
                  revisionId: revision.id,
                  clave: ultima.id,
                },
              },
            })
          : null;
        if (ultima && !calificada) return this.respuestaSesion(tx, ultima, capsula.titulo, ciclo);
        if ((anterior || calificada) && (!repetir || !capsula.capacitacion.permitirRepetirJuegos))
          return {
            titulo: capsula.titulo,
            revisionId: revision.id,
            payload,
            ...(ciclo ? { intento: ciclo } : {}),
            resultadoAnterior: calificada?.resultado ?? anterior?.resultado,
          };
        const publico = seleccionPublicaSchema.parse(payload);
        publico.data.segundos ??= 20;
        const sesion = await tx.sesionJuegoTemporizado.create({
          data: {
            empresaId: capsula.empresaId,
            usuarioId: s.id,
            revisionId: revision.id,
            ciclo,
            payload: publico as Prisma.InputJsonValue,
            respuestas: [],
            venceEn: new Date(Date.now() + publico.data.segundos * 1000),
          },
        });
        return this.respuestaSesion(tx, sesion, capsula.titulo, ciclo);
      });
    }
    return {
      titulo: capsula.titulo,
      revisionId: revision.id,
      payload,
      ...(desde ? { intento: desde.toISOString() } : {}),
      ...(anterior
        ? { resultadoAnterior: conPasosDeRevision(anterior.resultado, anterior.revision.contenido) }
        : {}),
    };
  }

  private async cicloTemporizado(tx: Prisma.TransactionClient, usuarioId: string, cursoId: string) {
    const avance = await tx.avanceCapacitacion.findUnique({
      where: { usuarioId_capacitacionId: { usuarioId, capacitacionId: cursoId } },
      select: { reiniciadoEn: true, completadoEn: true },
    });
    if (avance?.completadoEn) throw new ConflictException('Este intento de curso ya se cerró.');
    return avance?.reiniciadoEn?.toISOString() ?? '';
  }

  private async respuestaSesion(
    tx: Prisma.TransactionClient,
    sesion: {
      id: string;
      revisionId: string;
      payload: Prisma.JsonValue;
      respuestas: Prisma.JsonValue;
      venceEn: Date | null;
    },
    titulo: string,
    ciclo: string,
    envio?: RespuestaTemporizada,
  ) {
    const ahora = new Date();
    const estado = avanzarTemporizador(
      sesion.payload,
      sesion.respuestas,
      sesion.venceEn,
      ahora,
      envio,
    );
    if (estado.cambio)
      await tx.sesionJuegoTemporizado.update({
        where: { id: sesion.id },
        data: { respuestas: estado.respuestas as Prisma.InputJsonValue, venceEn: estado.venceEn },
      });
    return {
      titulo,
      revisionId: sesion.revisionId,
      payload: sesion.payload,
      ...(ciclo ? { intento: ciclo } : {}),
      temporizador: {
        id: sesion.id,
        respuestas: estado.respuestas,
        venceEn: estado.venceEn?.toISOString() ?? null,
        serverNow: ahora.toISOString(),
      },
    };
  }

  async responderTemporizado(s: UsuarioSesion, cursoId: string, capsulaId: string, input: unknown) {
    const { sesionId, itemId, opcionId } = entrada(() =>
      z
        .object({
          sesionId: z.string().uuid(),
          itemId: z.string(),
          opcionId: z.string().nullable(),
        })
        .strict()
        .parse(input),
    );
    const capsula = await this.capsulaTrabajador(s, cursoId, capsulaId);
    return this.prisma.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, cursoId);
      await bloquearCursoPublicado(tx, cursoId, capsula.empresaId);
      await exigirCapsulaDesbloqueada(tx, s, cursoId, capsulaId);
      const ciclo = await this.cicloTemporizado(tx, s.id, cursoId);
      const sesion = await tx.sesionJuegoTemporizado.findFirst({
        where: {
          id: sesionId,
          usuarioId: s.id,
          empresaId: capsula.empresaId,
          ciclo,
          revision: { capsulaId, estado: 'PUBLISHED' },
        },
      });
      if (!sesion) throw new NotFoundException('El intento temporizado no está disponible.');
      return this.respuestaSesion(tx, sesion, capsula.titulo, ciclo, { itemId, opcionId });
    });
  }

  private ultimoIntento(
    tx: Prisma.TransactionClient,
    usuarioId: string,
    empresaId: string,
    capsulaId: string,
    desde?: Date | null,
  ) {
    return tx.intentoJuego.findFirst({
      where: {
        usuarioId,
        empresaId,
        revision: { capsulaId, estado: 'PUBLISHED' },
        ...(desde ? { completadoEn: { gte: desde } } : {}),
      },
      orderBy: [{ completadoEn: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        revisionId: true,
        resultado: true,
        revision: { select: { contenido: true } },
      },
    });
  }

  async terminar(s: UsuarioSesion, cursoId: string, capsulaId: string, input: unknown) {
    const {
      clave,
      revisionId,
      answer,
      intento: intentoCurso,
    } = entrada(() => intentoSchema.parse(input));
    const capsula = await this.capsulaTrabajador(s, cursoId, capsulaId);
    const revision = await this.prisma.juegoRevision.findFirst({
      where: { id: revisionId, capsulaId, empresaId: capsula.empresaId, estado: 'PUBLISHED' },
    });
    if (!revision) throw new NotFoundException('No se encontró la revisión publicada.');
    const contenido = contenidoTrabajador(() =>
      normalizePlayableEvaluationContent(revision.contenido),
    );
    const resultadoNormal =
      contenido.templateId === 'true_false' ? null : entrada(() => evaluateGame(contenido, answer));
    const identidad = { usuarioId: s.id, revisionId, clave };
    return this.prisma.$transaction(async (tx) => {
      await bloquearIntentoCurso(tx, s.id, cursoId);
      await bloquearCursoPublicado(tx, cursoId, capsula.empresaId);
      await exigirCapsulaDesbloqueada(tx, s, cursoId, capsulaId);
      const avance = await tx.avanceCapacitacion.findUnique({
        where: { usuarioId_capacitacionId: { usuarioId: s.id, capacitacionId: cursoId } },
        select: { reiniciadoEn: true, completadoEn: true },
      });
      if (avance?.reiniciadoEn?.toISOString() !== intentoCurso || avance?.completadoEn)
        throw new ConflictException('Este intento ya se cerró o cambió. Vuelve a abrir el curso.');
      let respuesta = answer;
      if (contenido.templateId === 'true_false') {
        const sesion = await tx.sesionJuegoTemporizado.findFirst({
          where: {
            id: clave,
            revisionId,
            usuarioId: s.id,
            empresaId: capsula.empresaId,
            ciclo: intentoCurso ?? '',
          },
        });
        if (!sesion || sesion.venceEn !== null)
          throw new ConflictException(
            'Completa todas las afirmaciones del intento temporizado antes de calificar.',
          );
        respuesta = sesion.respuestas;
      }
      const resultado = resultadoNormal ?? entrada(() => evaluateGame(contenido, respuesta));
      if (!capsula.capacitacion.permitirRepetirJuegos) {
        const anterior = await this.ultimoIntento(
          tx,
          s.id,
          capsula.empresaId,
          capsulaId,
          avance?.reiniciadoEn,
        );
        if (anterior)
          return {
            intentoId: anterior.id,
            revisionId: anterior.revisionId,
            resultado: conPasosDeRevision(anterior.resultado, anterior.revision.contenido),
          };
      }
      const datosResultado = {
        ...resultado,
        review: resultado.review.map((item) => ({ ...item })),
      };
      const insercion = await tx.intentoJuego.createMany({
        data: {
          ...identidad,
          empresaId: capsula.empresaId,
          resultado: datosResultado,
        },
        skipDuplicates: true,
      });
      const intento = await tx.intentoJuego.findUniqueOrThrow({
        where: { usuarioId_revisionId_clave: identidad },
      });
      if (insercion.count) {
        await tx.eventoAprendizaje.create({
          data: {
            empresaId: capsula.empresaId,
            usuarioId: s.id,
            capacitacionId: cursoId,
            capsulaId,
            tipo: 'JUEGO_TERMINADO',
            ocurridoEn: intento.completadoEn,
            datos: {
              intentoJuegoId: intento.id,
              revisionId,
              intento: intentoCurso ?? null,
              resultado: datosResultado,
            },
          },
        });
      }
      return {
        intentoId: intento.id,
        revisionId,
        resultado: conPasosDeRevision(intento.resultado, revision.contenido),
      };
    });
  }
}
