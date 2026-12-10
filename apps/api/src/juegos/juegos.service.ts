import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  evaluateGame,
  gameContractSchema,
  normalizeEvaluationContent,
  publicEvaluationContent,
  z,
} from '@apollo/schemas';
import { randomUUID } from 'node:crypto';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  filtroCapacitacion,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const intentoSchema = z
  .object({
    clave: z.string().uuid(),
    revisionId: z.string().uuid(),
    answer: z.unknown(),
  })
  .strict();

function entrada<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    const issue = error.issues[0];
    throw new BadRequestException(
      [issue.path.join('.'), issue.message].filter(Boolean).join(' · '),
    );
  }
}

@Injectable()
export class JuegosService {
  constructor(private readonly prisma: PrismaService) {}

  private async capsulaAutor(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const capsula = await this.prisma.capsula.findFirst({
      where: { id: capsulaId, tipo: 'JUEGO', capacitacion: filtroCapacitacion(s, cursoId) },
      select: { id: true, empresaId: true },
    });
    if (!capsula) throw new NotFoundException('No se encontró la cápsula de juego.');
    return capsula;
  }

  async revisionAutor(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const capsula = await this.capsulaAutor(s, cursoId, capsulaId);
    const where = { capsulaId, empresaId: capsula.empresaId };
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

  async guardar(s: UsuarioSesion, cursoId: string, capsulaId: string, input: unknown) {
    const capsula = await this.capsulaAutor(s, cursoId, capsulaId);
    const contenido = entrada(() => normalizeEvaluationContent(input));
    if (contenido.templateId === 'drag_drop_blocks') {
      contenido.data.steps = contenido.data.steps.map((step) => ({ ...step, id: randomUUID() }));
    }
    const where = { capsulaId, empresaId: capsula.empresaId };
    const activa = await this.prisma.juegoRevision.findFirst({
      where: { ...where, estado: { in: ['DRAFT', 'IN_REVIEW'] } },
    });
    if (activa) {
      const [actualizada] = await this.prisma.juegoRevision.updateManyAndReturn({
        where: { ...where, id: activa.id, estado: 'DRAFT' },
        data: { contenido },
      });
      if (!actualizada)
        throw new ConflictException('La revisión ya está en revisión o fue publicada.');
      return actualizada;
    }
    try {
      return await this.prisma.juegoRevision.create({ data: { ...where, contenido } });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
        throw error;
      throw new ConflictException('Ya hay un borrador para esta cápsula. Recarga el juego.');
    }
  }

  async cambiarEstado(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    revisionId: string,
    accion: 'enviar' | 'publicar',
  ) {
    const publicar = accion === 'publicar';
    if (publicar && s.rol !== 'ADMINISTRADOR_EMPRESA') throw new ForbiddenException();
    const capsula = await this.capsulaAutor(s, cursoId, capsulaId);
    const [revision] = await this.prisma.juegoRevision.updateManyAndReturn({
      where: {
        id: revisionId,
        capsulaId,
        empresaId: capsula.empresaId,
        estado: publicar ? 'IN_REVIEW' : 'DRAFT',
      },
      data: publicar
        ? { estado: 'PUBLISHED', publicadoEn: new Date(), publicadoPorId: s.id }
        : { estado: 'IN_REVIEW' },
    });
    if (!revision) throw new ConflictException('La revisión ya cambió de estado.');
    return revision;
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
      select: { empresaId: true, titulo: true },
    });
    if (!capsula) throw new NotFoundException('Juego no disponible.');
    return capsula;
  }

  async jugar(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const capsula = await this.capsulaTrabajador(s, cursoId, capsulaId);
    const revision = await this.prisma.juegoRevision.findFirst({
      where: { capsulaId, empresaId: capsula.empresaId, estado: 'PUBLISHED' },
      orderBy: [{ publicadoEn: 'desc' }, { id: 'desc' }],
    });
    if (!revision) throw new NotFoundException('La cápsula aún no tiene un juego publicado.');
    return {
      titulo: capsula.titulo,
      revisionId: revision.id,
      payload: publicEvaluationContent(gameContractSchema.parse(revision.contenido)),
    };
  }

  async terminar(s: UsuarioSesion, cursoId: string, capsulaId: string, input: unknown) {
    const { clave, revisionId, answer } = entrada(() => intentoSchema.parse(input));
    const capsula = await this.capsulaTrabajador(s, cursoId, capsulaId);
    const revision = await this.prisma.juegoRevision.findFirst({
      where: { id: revisionId, capsulaId, empresaId: capsula.empresaId, estado: 'PUBLISHED' },
    });
    if (!revision) throw new NotFoundException('No se encontró la revisión publicada.');
    const resultado = entrada(() =>
      evaluateGame(gameContractSchema.parse(revision.contenido), answer),
    );
    const identidad = { usuarioId: s.id, revisionId, clave };
    return this.prisma.$transaction(async (tx) => {
      await tx.intentoJuego.createMany({
        data: {
          ...identidad,
          empresaId: capsula.empresaId,
          resultado: { ...resultado, review: resultado.review.map((item) => ({ ...item })) },
        },
        skipDuplicates: true,
      });
      const intento = await tx.intentoJuego.findUniqueOrThrow({
        where: { usuarioId_revisionId_clave: identidad },
      });
      return { intentoId: intento.id, revisionId, resultado: intento.resultado };
    });
  }
}
