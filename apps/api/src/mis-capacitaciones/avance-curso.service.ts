import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asignacionesVigentes, puestosDelTrabajador } from '../capacitaciones/acceso';
import type { UsuarioSesion } from '../auth/decoradores';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MSJ_SOLO_CONSULTA } from './mis-capacitaciones.service';
import { MAX_BYTES_PUNTO, puntoSchema } from './punto-guardado';

@Injectable()
export class AvanceCursoService {
  constructor(private readonly db: PrismaService) {}

  /**
   * HU-47 CA1: guarda dónde quedó el trabajador (cada 10 s y al salir). Solo en
   * cursos que todavía puede avanzar (HU-16) y en el intento en curso.
   */
  async guardar(s: UsuarioSesion, cursoId: string, cuerpo: unknown, ahora = new Date()) {
    if (s.rol !== 'TRABAJADOR' || !s.empresaId) throw new ForbiddenException();
    if (JSON.stringify(cuerpo ?? null).length > MAX_BYTES_PUNTO)
      throw new BadRequestException('El avance enviado es demasiado grande.');
    const entrada = puntoSchema.safeParse(cuerpo);
    if (!entrada.success) throw new BadRequestException('El avance enviado no es válido.');
    const punto = entrada.data;
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    const empresaId = s.empresaId;

    const curso = await this.db.capacitacion.findFirst({
      where: {
        id: cursoId,
        empresaId,
        estado: 'PUBLISHED',
        OR: asignacionesVigentes(empresaId, s.id, puestos.actual),
      },
      select: {
        versionCapsulas: true,
        versionPreguntas: true,
        notaMinima: true,
        intentos: true,
        capsulas: { select: { id: true } },
      },
    });
    if (!curso) {
      // De un puesto anterior: visible, pero ya no se puede avanzar (HU-16).
      const deAntes = await this.db.avanceCapacitacion.findFirst({
        where: { usuarioId: s.id, capacitacionId: cursoId, capacitacion: { empresaId } },
        select: { id: true },
      });
      if (deAntes) throw new ForbiddenException(MSJ_SOLO_CONSULTA);
      throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    }
    if (`${curso.versionCapsulas}:${curso.versionPreguntas}` !== punto.version)
      throw new ConflictException('El recorrido cambió. Abre nuevamente la capacitación.');

    const identidad = { usuarioId: s.id, capacitacionId: cursoId };
    const anterior = await this.db.avanceCapacitacion.findUnique({
      where: { usuarioId_capacitacionId: identidad },
      select: {
        reiniciadoEn: true,
        completadoEn: true,
        mejorNota: true,
        intentosUsados: true,
        iniciadoEn: true,
      },
    });
    if (anterior?.reiniciadoEn?.toISOString() !== punto.intento)
      throw new ConflictException('El intento cambió. Abre nuevamente la capacitación.');
    // Ya terminó este intento (o aprobó / agotó intentos): no hay nada que retomar.
    if (
      anterior?.completadoEn ||
      (anterior?.mejorNota ?? -1) >= curso.notaMinima ||
      (anterior?.intentosUsados ?? 0) >= curso.intentos
    )
      return { guardado: false };

    const capsulas = new Set(curso.capsulas.map(({ id }) => id));
    const completadas = new Set(punto.completadas.filter((id) => capsulas.has(id)));
    const cambios = {
      puntoGuardado: punto as Prisma.InputJsonValue,
      puntoGuardadoEn: ahora,
      // «Mis capacitaciones» muestra el porcentaje con este contador (HU-44).
      capsulasCompletadas: completadas.size,
      iniciadoEn: anterior?.iniciadoEn ?? ahora,
    };
    // Condición en el update: si otro dispositivo finalizó o reinició entre la
    // lectura y la escritura, no se pisa el cierre con un punto viejo.
    const { count } = await this.db.avanceCapacitacion.updateMany({
      where: {
        ...identidad,
        completadoEn: null,
        reiniciadoEn: anterior?.reiniciadoEn ?? null,
      },
      data: cambios,
    });
    if (!count) {
      if (anterior) return { guardado: false };
      const creado = await this.db.avanceCapacitacion
        .create({ data: { ...identidad, ...cambios } })
        .then(() => true)
        // Otro dispositivo lo creó a la vez: el próximo guardado entra.
        .catch(() => false);
      if (!creado) return { guardado: false };
    }
    return { guardado: true, guardadoEn: ahora.toISOString() };
  }
}
