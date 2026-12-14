import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  catalogoEliminado,
  MSJ_AREA_NO_EXISTE,
  MSJ_NO_A_SI_MISMO,
  MSJ_PUESTO_NO_EXISTE,
  MSJ_SEDE_NO_EXISTE,
  UsuariosService,
} from '../usuarios.service';
import type { CambiarPuestoDto } from './cambio-puesto.dto';
import {
  calcularImpacto,
  IMPACTO_VACIO,
  type Impacto,
  sumarImpactos,
  textoAvisoCambio,
} from './impacto';

export const MSJ_USUARIO_INEXISTENTE = 'El usuario no existe en tu empresa';
export const MSJ_USUARIOS_INEXISTENTES =
  'Uno o más usuarios seleccionados no existen en tu empresa';
export const MSJ_SIN_CAMBIOS = 'El usuario ya está en esa sede, área y puesto';
export const MSJ_SIN_CAMBIOS_VARIOS =
  'Los usuarios seleccionados ya están en esa sede, área y puesto';

type Db = Prisma.TransactionClient | PrismaService;

interface UsuarioActual {
  id: string;
  activo: boolean;
  sedeId: string | null;
  areaId: string | null;
  puestoId: string | null;
}

/**
 * HU-16: cambio de sede, área y puesto (individual o masivo). Las capacitaciones
 * se asignan al puesto (HU-44): al cambiar `puestoId` el usuario recibe las del
 * nuevo puesto (CA1) y su avance, notas y aprobadas se conservan (CA2).
 */
@Injectable()
export class CambioPuestoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usuarios: UsuariosService,
  ) {}

  /** Efecto en las capacitaciones de cada usuario si pasa a `puestoNuevoId`. */
  async impactos(
    db: Db,
    empresaId: string,
    usuarios: Pick<UsuarioActual, 'id' | 'puestoId'>[],
    puestoNuevoId: string,
  ): Promise<Map<string, Impacto>> {
    if (!usuarios.length) return new Map();
    const puestos = [
      ...new Set([puestoNuevoId, ...usuarios.map((u) => u.puestoId).filter((p) => p !== null)]),
    ];
    const [asignaciones, avances] = await Promise.all([
      db.asignacionCapacitacion.findMany({
        where: {
          puestoId: { in: puestos },
          capacitacion: { empresaId, estado: 'PUBLISHED' },
        },
        select: { puestoId: true, capacitacionId: true },
      }),
      db.avanceCapacitacion.findMany({
        where: { usuarioId: { in: usuarios.map((u) => u.id) }, capacitacion: { empresaId } },
        select: {
          usuarioId: true,
          capacitacionId: true,
          capsulasCompletadas: true,
          mejorNota: true,
          intentosUsados: true,
          iniciadoEn: true,
          capacitacion: { select: { notaMinima: true, intentos: true } },
        },
      }),
    ]);
    const porPuesto = new Map<string, Set<string>>();
    for (const a of asignaciones) {
      if (!porPuesto.has(a.puestoId)) porPuesto.set(a.puestoId, new Set());
      porPuesto.get(a.puestoId)!.add(a.capacitacionId);
    }
    const vacio = new Set<string>();
    return new Map(
      usuarios.map((u) => [
        u.id,
        calcularImpacto(
          (u.puestoId && porPuesto.get(u.puestoId)) || vacio,
          porPuesto.get(puestoNuevoId) ?? vacio,
          avances
            .filter((a) => a.usuarioId === u.id)
            .map(({ capacitacion, ...a }) => ({ ...a, ...capacitacion })),
        ),
      ]),
    );
  }

  /** Vista previa antes de guardar: totales de todos los usuarios seleccionados. */
  async vistaPrevia(empresaId: string, usuarioIds: string[], puestoId: string) {
    const puesto = await this.prisma.puesto.findFirst({
      where: { id: puestoId, empresaId },
      select: { id: true },
    });
    if (!puesto) throw new BadRequestException('El puesto seleccionado no existe en tu empresa');
    const usuarios = await this.cargarUsuarios(this.prisma, empresaId, usuarioIds);
    const moverse = usuarios.filter((u) => u.puestoId !== puestoId);
    const impactos = await this.impactos(this.prisma, empresaId, moverse, puestoId);
    return {
      usuarios: usuarios.length,
      // Quienes ya están en ese puesto no cambian de capacitaciones (quizá sí de sede).
      mismoPuesto: usuarios.length - moverse.length,
      ...sumarImpactos([...impactos.values()]),
    };
  }

  cambiar(empresaId: string, actorId: string, usuarioId: string, dto: CambiarPuestoDto) {
    return this.aplicar(empresaId, actorId, [usuarioId], dto, false);
  }

  cambiarVarios(empresaId: string, actorId: string, usuarioIds: string[], dto: CambiarPuestoDto) {
    return this.aplicar(empresaId, actorId, usuarioIds, dto, true);
  }

  /**
   * Todo o nada: si un usuario no existe o es el propio administrador, no se
   * cambia ninguno. Los que ya están en esa ubicación se omiten.
   */
  private async aplicar(
    empresaId: string,
    actorId: string,
    usuarioIds: string[],
    dto: CambiarPuestoDto,
    masivo: boolean,
  ) {
    const ids = [...new Set(usuarioIds)];
    if (ids.includes(actorId)) throw new BadRequestException(MSJ_NO_A_SI_MISMO);
    // Mismas reglas que al crear: sede vigente (HU-14), área y puesto activos y relacionados (HU-15).
    await this.usuarios.validarCatalogos(empresaId, dto);
    const loteId = masivo ? randomUUID() : null;

    // DEF-31: la sede, el área o el puesto destino puede eliminarse en cualquier
    // momento entre la validación y el guardado. Todo el tramo queda dentro del
    // catch para responder siempre 400 con el motivo y nunca 500.
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Los nombres se leen dentro de la transacción: si el destino ya no existe, 400.
          const destino = await this.nombresDestino(tx, empresaId, dto);
          // Bloquea las filas: otro cambio simultáneo no puede dejar un historial con datos viejos.
          await tx.$queryRaw`SELECT id FROM usuarios WHERE id = ANY(${ids}::uuid[]) FOR UPDATE`;
          const usuarios = await this.cargarUsuarios(tx, empresaId, ids);
          const aCambiar = usuarios.filter(
            (u) =>
              u.sedeId !== dto.sedeId || u.areaId !== dto.areaId || u.puestoId !== dto.puestoId,
          );
          if (!aCambiar.length)
            throw new ConflictException(masivo ? MSJ_SIN_CAMBIOS_VARIOS : MSJ_SIN_CAMBIOS);

          const impactos = await this.impactos(tx, empresaId, aCambiar, dto.puestoId);
          const cambiados = aCambiar.map((u) => u.id);
          await tx.usuario.updateMany({
            where: { id: { in: cambiados }, empresaId },
            data: { sedeId: dto.sedeId, areaId: dto.areaId, puestoId: dto.puestoId },
          });
          await tx.historialPuesto.createMany({
            data: aCambiar.map((u) => ({
              empresaId,
              usuarioId: u.id,
              sedeAnteriorId: u.sedeId,
              areaAnteriorId: u.areaId,
              puestoAnteriorId: u.puestoId,
              sedeNuevaId: dto.sedeId,
              areaNuevaId: dto.areaId,
              puestoNuevoId: dto.puestoId,
              loteId,
              realizadoPorId: actorId,
            })),
          });
          // Aviso dentro del sistema a cada usuario activo movido.
          await tx.notificacion.createMany({
            data: aCambiar
              .filter((u) => u.activo)
              .map((u) => ({
                empresaId,
                usuarioId: u.id,
                tipo: 'CAMBIO_PUESTO' as const,
                ...textoAvisoCambio(
                  destino,
                  impactos.get(u.id) ?? IMPACTO_VACIO,
                  u.puestoId !== dto.puestoId,
                ),
              })),
          });
          return {
            cambiados: cambiados.length,
            sinCambios: usuarios.length - cambiados.length,
            destino,
            ...sumarImpactos([...impactos.values()]),
          };
        },
        { timeout: 30_000 },
      );
    } catch (error) {
      throw catalogoEliminado(error) ?? error;
    }
  }

  /** HU-16: cambios de sede, área y puesto del usuario, del más reciente al más antiguo. */
  async historial(empresaId: string, usuarioId: string) {
    const usuario = await this.prisma.usuario.findFirst({
      where: { id: usuarioId, empresaId },
      select: { id: true },
    });
    if (!usuario) throw new NotFoundException(MSJ_USUARIO_INEXISTENTE);
    const nombre = { select: { nombre: true } };
    const filas = await this.prisma.historialPuesto.findMany({
      where: { usuarioId, empresaId },
      orderBy: { realizadoEn: 'desc' },
      take: 50,
      select: {
        id: true,
        realizadoEn: true,
        loteId: true,
        sedeAnterior: nombre,
        areaAnterior: nombre,
        puestoAnterior: nombre,
        sedeNueva: nombre,
        areaNueva: nombre,
        puestoNuevo: nombre,
        realizadoPor: { select: { nombres: true, apellidos: true } },
      },
    });
    return filas.map((h) => ({
      id: h.id,
      realizadoEn: h.realizadoEn,
      masivo: h.loteId !== null,
      anterior: {
        sede: h.sedeAnterior?.nombre ?? null,
        area: h.areaAnterior?.nombre ?? null,
        puesto: h.puestoAnterior?.nombre ?? null,
      },
      nuevo: { sede: h.sedeNueva.nombre, area: h.areaNueva.nombre, puesto: h.puestoNuevo.nombre },
      realizadoPor: `${h.realizadoPor.nombres} ${h.realizadoPor.apellidos}`.trim(),
    }));
  }

  private async cargarUsuarios(db: Db, empresaId: string, ids: string[]): Promise<UsuarioActual[]> {
    const usuarios = await db.usuario.findMany({
      where: { id: { in: ids }, empresaId },
      select: { id: true, activo: true, sedeId: true, areaId: true, puestoId: true },
    });
    // 404 también para usuarios de otra empresa: no se revela que existen.
    if (usuarios.length !== ids.length)
      throw new NotFoundException(
        ids.length === 1 ? MSJ_USUARIO_INEXISTENTE : MSJ_USUARIOS_INEXISTENTES,
      );
    return usuarios;
  }

  /** DEF-31: sin findFirstOrThrow (P2025 → 500); un destino eliminado es un 400 con su motivo. */
  private async nombresDestino(db: Db, empresaId: string, dto: CambiarPuestoDto) {
    const [sede, area, puesto] = await Promise.all([
      db.sede.findFirst({ where: { id: dto.sedeId, empresaId }, select: { nombre: true } }),
      db.area.findFirst({ where: { id: dto.areaId, empresaId }, select: { nombre: true } }),
      db.puesto.findFirst({ where: { id: dto.puestoId, empresaId }, select: { nombre: true } }),
    ]);
    if (!sede) throw new BadRequestException(MSJ_SEDE_NO_EXISTE);
    if (!area) throw new BadRequestException(MSJ_AREA_NO_EXISTE);
    if (!puesto) throw new BadRequestException(MSJ_PUESTO_NO_EXISTE);
    return { sede: sede.nombre, area: area.nombre, puesto: puesto.nombre };
  }
}
