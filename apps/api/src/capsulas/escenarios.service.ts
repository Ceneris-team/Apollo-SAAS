import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  erroresEscenario,
  ESCENARIO_JSON_SCHEMA,
  EscenarioSchema,
  type Escenario,
} from '@apollo/schemas';
import type { UsuarioSesion } from '../auth/decoradores';
import { esEditable, exigirEditable, filtroCapacitacion } from '../capacitaciones/acceso';
import { ClaudeService, MODELO_POR_DEFECTO } from '../ia/claude.service';
import { CreditosIaService } from '../limites/creditos-ia.service';
import { PrismaService } from '../prisma/prisma.service';
import type { GenerarEscenarioDto, GuardarEscenarioDto } from './capsulas.dto';
import { pasosDelEscenario, pedidoEscenario, SISTEMA_ESCENARIO } from './escenario-ia';

const NO_EDITABLE =
  'Solo puedes modificar el escenario de un borrador o una capacitación observada.';
const CAMBIO_CONCURRENTE =
  'El escenario cambió en otra pestaña. Recarga para ver la última versión antes de guardar.';

/** El escenario guardado en la cápsula, o null si todavía no tiene uno válido. */
export function escenarioDe(contenido: unknown): Escenario | null {
  const r = EscenarioSchema.safeParse(contenido);
  return r.success ? r.data : null;
}

/** El escenario que pidió el creador: la cantidad de opciones y el largo solicitados. */
function esquemaDelPedido(dto: GenerarEscenarioDto) {
  return EscenarioSchema.superRefine((escenario, ctx) => {
    escenario.nodos.forEach((nodo, indice) => {
      if (nodo.opciones.length !== dto.opcionesPorPaso) {
        ctx.addIssue({
          code: 'custom',
          path: ['nodos', indice, 'opciones'],
          message: `Cada paso debe tener exactamente ${dto.opcionesPorPaso} opciones.`,
        });
      }
    });
    if (pasosDelEscenario(escenario) > dto.pasos) {
      ctx.addIssue({
        code: 'custom',
        path: ['nodos'],
        message: `El camino más largo no puede superar ${dto.pasos} pasos.`,
      });
    }
  });
}

/** HU-27: generar (con Claude) y editar el escenario de decisión de una cápsula de juego. */
@Injectable()
export class EscenariosService {
  constructor(
    private readonly db: PrismaService,
    private readonly claude: ClaudeService,
    private readonly creditos: CreditosIaService,
  ) {}

  private async cargar(s: UsuarioSesion, cursoId: string, id: string, editar = false) {
    const curso = await this.db.capacitacion.findFirst({ where: filtroCapacitacion(s, cursoId) });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    if (editar) exigirEditable(curso.estado, NO_EDITABLE);
    const capsula = await this.db.capsula.findFirst({ where: { id, capacitacionId: cursoId } });
    if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
    if (capsula.tipo !== 'JUEGO')
      throw new BadRequestException('Solo una cápsula de juego tiene escenario de decisión.');
    return { curso, capsula };
  }

  async obtener(s: UsuarioSesion, cursoId: string, id: string) {
    const { curso, capsula } = await this.cargar(s, cursoId, id);
    return {
      capacitacion: { id: curso.id, titulo: curso.titulo, editable: esEditable(curso.estado) },
      capsula: {
        id: capsula.id,
        titulo: capsula.titulo,
        descripcion: capsula.descripcion,
        actualizadoEn: capsula.actualizadoEn,
      },
      escenario: escenarioDe(capsula.contenido),
      iaDisponible: this.claude.configurado(),
    };
  }

  /**
   * Guarda solo si la cápsula sigue como la vio el cliente (`actualizadoEn`) y la
   * capacitación sigue editable; si no, 409.
   */
  private async escribir(
    cursoId: string,
    id: string,
    escenario: Escenario,
    actualizadoEn: string | undefined,
  ) {
    const r = await this.db.capsula.updateMany({
      where: {
        id,
        capacitacionId: cursoId,
        tipo: 'JUEGO',
        capacitacion: { estado: { in: ['DRAFT', 'OBSERVED'] } },
        ...(actualizadoEn ? { actualizadoEn: new Date(actualizadoEn) } : {}),
      },
      data: { contenido: escenario },
    });
    if (!r.count) throw new ConflictException(CAMBIO_CONCURRENTE);
  }

  async guardar(s: UsuarioSesion, cursoId: string, id: string, dto: GuardarEscenarioDto) {
    await this.cargar(s, cursoId, id, true);
    const errores = erroresEscenario(dto.escenario);
    if (errores) {
      throw new BadRequestException({
        statusCode: 400,
        codigo: 'ESCENARIO_INVALIDO',
        message: 'Revisa los campos marcados del escenario.',
        errores,
      });
    }
    await this.escribir(cursoId, id, EscenarioSchema.parse(dto.escenario), dto.actualizadoEn);
    return this.obtener(s, cursoId, id);
  }

  async generar(s: UsuarioSesion, cursoId: string, id: string, dto: GenerarEscenarioDto) {
    const { curso, capsula } = await this.cargar(s, cursoId, id, true);
    // Sin clave, 503 antes de tocar los créditos.
    this.claude.exigirConfiguracion();
    const consumo = await this.creditos.consumir(s.empresaId!, 'GENERAR_ESCENARIO', {
      usuarioId: s.id,
      referencia: capsula.id,
    });
    try {
      const escenario = await this.claude.generarJson({
        tarea: 'escenario',
        modelo: process.env.ESCENARIO_IA_MODELO || MODELO_POR_DEFECTO,
        sistema: SISTEMA_ESCENARIO,
        usuario: pedidoEscenario({
          capacitacion: curso,
          capsula,
          tema: dto.tema,
          pasos: dto.pasos,
          opcionesPorPaso: dto.opcionesPorPaso,
          indicaciones: dto.indicaciones,
        }),
        esquemaJson: ESCENARIO_JSON_SCHEMA,
        esquema: esquemaDelPedido(dto),
      });
      await this.escribir(cursoId, id, escenario, dto.actualizadoEn);
    } catch (error) {
      if (consumo) await this.creditos.devolver(consumo.id);
      throw error;
    }
    return this.obtener(s, cursoId, id);
  }
}
