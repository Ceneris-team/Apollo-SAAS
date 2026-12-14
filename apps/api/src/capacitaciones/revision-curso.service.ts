import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { normalizeEvaluationContent, z } from '@apollo/schemas';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { palabrasNombre } from '../usuarios/dto/buscar-usuarios.dto';
import { ESTADOS_EDITABLES, filtroCapacitacion } from './acceso';

const persona = { id: true, nombres: true, apellidos: true, usuario: true } as const;
const opcionesReproductor = { permitirRetroceder: true, permitirRepetirJuegos: true } as const;
const datosRevision = {
  ...opcionesReproductor,
  id: true,
  titulo: true,
  intentos: true,
  estado: true,
  creadoPorId: true,
  observacionesRevision: true,
  publicadaEn: true,
  publicadaPor: { select: persona },
  _count: { select: { asignaciones: true, asignacionesDirectas: true } },
  capsulas: {
    orderBy: { orden: 'asc' },
    select: {
      id: true,
      titulo: true,
      tipo: true,
      contenido: true,
      material: { select: { estado: true, renderEstado: true } },
      revisionesJuego: {
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        take: 1,
        select: { id: true, estado: true, contenido: true },
      },
    },
  },
} satisfies Prisma.CapacitacionSelect;
type CursoRevision = Prisma.CapacitacionGetPayload<{ select: typeof datosRevision }>;

export function pendientesCurso(curso: CursoRevision): string[] {
  const faltantes: string[] = [];
  if (!curso.capsulas.length) faltantes.push('Agrega al menos una cápsula al recorrido.');
  if (curso._count.asignaciones + curso._count.asignacionesDirectas === 0) {
    faltantes.push('Selecciona al menos un puesto o trabajador para la capacitación.');
  }
  for (const capsula of curso.capsulas) {
    const nombre = `«${capsula.titulo}»`;
    if (capsula.tipo === 'JUEGO') {
      const revision = capsula.revisionesJuego[0];
      if (!revision) {
        faltantes.push(`${nombre}: configura el juego.`);
      } else {
        try {
          normalizeEvaluationContent(revision.contenido);
        } catch (error) {
          if (!(error instanceof z.ZodError)) throw error;
          faltantes.push(`${nombre}: completa el contenido del juego y sus explicaciones.`);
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
        faltantes.push(`${nombre}: agrega texto o una imagen.`);
      if (pantalla?.imagenRequerida && !pantalla.imagenUrl)
        faltantes.push(`${nombre}: falta la imagen requerida.`);
      continue;
    }
    if (capsula.material?.estado !== 'LISTO') {
      faltantes.push(`${nombre}: el material aún no está listo.`);
    } else if (capsula.tipo === 'DIAPOSITIVAS' && capsula.material.renderEstado !== 'LISTO') {
      faltantes.push(`${nombre}: las diapositivas aún no están listas.`);
    }
  }
  return faltantes;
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
    const { publicadaPor } = curso;
    return {
      curso: {
        id: curso.id,
        titulo: curso.titulo,
        estado: curso.estado,
        creadoPorId: curso.creadoPorId,
      },
      observaciones: curso.observacionesRevision,
      publicadaEn: curso.publicadaEn,
      publicadaPor: publicadaPor ? `${publicadaPor.nombres} ${publicadaPor.apellidos}` : null,
      faltantes: curso.estado === 'PUBLISHED' ? [] : pendientesCurso(curso),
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
    if (accion !== 'enviar' && s.rol !== 'ADMINISTRADOR_EMPRESA') throw new ForbiddenException();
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
          : accion === 'demo'
            ? ['PUBLISHED', 'IN_REVIEW']
            : accion === 'revisarPublicada'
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
          },
        });
      } else if (accion === 'devolver' || accion === 'demo') {
        await tx.juegoRevision.updateMany({
          where: {
            empresaId: filtro.empresaId,
            estado: 'IN_REVIEW',
            capsula: { capacitacionId: id },
          },
          data: { estado: 'DRAFT' },
        });
        await tx.capacitacion.update({
          where: { id },
          data: { estado: 'DRAFT', observacionesRevision: observaciones?.trim() ?? null },
        });
      } else {
        await tx.capacitacion.update({
          where: { id },
          data: { estado: 'IN_REVIEW', observacionesRevision: null },
        });
      }
    });
    return this.consultar(s, id);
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
