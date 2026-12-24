import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import {
  filtroCapacitacion,
  filtroCapacitacionTrabajador,
  puestosDelTrabajador,
} from '../capacitaciones/acceso';
import { exigirCapsulaDesbloqueada } from '../mis-capacitaciones/orden-capsulas';
import { AlmacenMaterial } from '../materiales/almacen';
import {
  ANCHO_DENSO,
  ANCHOS_RENDER,
  ANCHOS_RENDER_ANTERIOR,
  claveImagen,
  densaEnHoja,
  ventanaFirma,
  type AnchoRender,
  type ManifiestoRender,
} from '../materiales/render';

/**
 * DEF-42: anchos que generó un render. Los manifiestos anteriores a la versión
 * de 5120 px traen [480, 1280, 2560]; se firman solo esos para no dar URLs rotas.
 */
export function anchosDelRender(render: Pick<ManifiestoRender, 'anchos'> | null): AnchoRender[] {
  const validos = (render?.anchos ?? []).filter((a): a is AnchoRender =>
    (ANCHOS_RENDER as readonly number[]).includes(a),
  );
  if (validos.length) return validos;
  return render ? [...ANCHOS_RENDER_ANTERIOR] : [...ANCHOS_RENDER];
}

/**
 * DEF-42: anchos de una página concreta. El manifiesto trae la unión; las páginas
 * sin la versión de 5120 px (presupuesto agotado en documentos muy largos) se
 * firman sin ella, para no dar URLs rotas.
 */
export function anchosDeLaPagina(
  render: Pick<ManifiestoRender, 'anchos' | 'hojas'>,
  anchos: AnchoRender[],
  pagina: number,
): AnchoRender[] {
  if (densaEnHoja(render, render.hojas[pagina - 1])) return anchos;
  return anchos.filter((a) => a !== ANCHO_DENSO);
}

/** Diapositivas con URL firmada por petición: las primeras se piden de inmediato y el resto al avanzar. */
export const CANTIDAD_POR_DEFECTO = 6;
export const MAX_CANTIDAD = 40;

export interface DiapositivaListada {
  numero: number;
  pagina: number;
  ancho: number;
  alto: number;
  /** DEF-183: solo en el tramo pedido, para no mandar 100 vistas previas en cada carga. */
  lqip?: string;
  urls?: Partial<Record<AnchoRender, string>>;
}

/** Páginas del archivo que muestra la cápsula, acotadas al render real. */
export function paginasCapsula(contenido: unknown, paginas: number) {
  const c = contenido as { desde?: number; hasta?: number | null };
  const desde = Math.max(1, Math.min(c.desde ?? 1, paginas));
  const hasta = Math.max(desde, Math.min(c.hasta ?? paginas, paginas));
  return { desde, hasta };
}

@Injectable()
export class DiapositivasService {
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  /** Creador o administrador según HU-17; trabajador solo lo publicado que le corresponde. */
  private async filtro(s: UsuarioSesion, cursoId: string) {
    if (s.rol !== 'TRABAJADOR') return filtroCapacitacion(s, cursoId);
    const puestos = await puestosDelTrabajador(this.db, s);
    if (!puestos) throw new ForbiddenException();
    return filtroCapacitacionTrabajador(s, cursoId, puestos);
  }

  /**
   * HU-20: diapositivas de una cápsula. Todas llevan dimensiones y vista previa
   * (para reservar el espacio y mostrar algo al instante); solo el tramo pedido
   * lleva URLs, así la primera respuesta es pequeña también en 4G.
   */
  async listar(
    s: UsuarioSesion,
    cursoId: string,
    capsulaId: string,
    desde = 1,
    cantidad = CANTIDAD_POR_DEFECTO,
  ) {
    const curso = await this.db.capacitacion.findFirst({
      where: await this.filtro(s, cursoId),
      select: { id: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const capsula = await this.db.capsula.findFirst({
      where: { id: capsulaId, capacitacionId: cursoId },
      include: {
        material: {
          select: { renderEstado: true, renderMotivo: true, render: true },
        },
      },
    });
    if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
    await exigirCapsulaDesbloqueada(this.db, s, cursoId, capsulaId);
    if (capsula.tipo !== 'DIAPOSITIVAS' || !capsula.material)
      throw new BadRequestException('Esta cápsula no es de diapositivas.');

    const { renderEstado, renderMotivo } = capsula.material;
    const render = capsula.material.render as ManifiestoRender | null;
    // DEF-42: solo se firman los anchos que el render generó (los anteriores no tienen 5120).
    const anchos = anchosDelRender(render);
    const base = {
      capsula: { id: capsula.id, titulo: capsula.titulo },
      anchos: [...anchos],
    };
    /*
     * DEF-184: al volver a generar un render antiguo (para poder ampliarlo con
     * nitidez) el worker escribe en una carpeta nueva y solo reemplaza el
     * manifiesto al terminar, así que las imágenes anteriores siguen sirviendo.
     * Mientras dura el reproceso —y si llegara a fallar— el trabajador sigue
     * viendo las diapositivas que ya tenía en vez de una pantalla de espera.
     */
    if (renderEstado === 'ERROR' && !render)
      return {
        ...base,
        estado: 'ERROR' as const,
        motivo: renderMotivo,
        total: 0,
        expiraEn: null,
        diapositivas: [] as DiapositivaListada[],
      };
    if (!render)
      return {
        ...base,
        estado: 'PROCESANDO' as const,
        motivo: null,
        total: 0,
        expiraEn: null,
        diapositivas: [] as DiapositivaListada[],
      };

    const rango = paginasCapsula(capsula.contenido, render.paginas);
    const total = rango.hasta - rango.desde + 1;
    const inicio = Math.max(1, Math.min(desde, total));
    const fin = Math.min(total, inicio + Math.max(1, Math.min(cantidad, MAX_CANTIDAD)) - 1);
    const { firmadoEn, segundos, expiraEn } = ventanaFirma();

    const diapositivas: DiapositivaListada[] = await Promise.all(
      Array.from({ length: total }, async (_, i) => {
        const numero = i + 1;
        const pagina = rango.desde + i;
        const hoja = render.hojas[pagina - 1];
        const conUrl = numero >= inicio && numero <= fin;
        const urls = conUrl
          ? (Object.fromEntries(
              await Promise.all(
                anchosDeLaPagina(render, anchos, pagina).map(
                  async (a) =>
                    [
                      a,
                      await this.almacen.firmarLectura(
                        claveImagen(render.prefijo, pagina, a),
                        firmadoEn,
                        segundos,
                      ),
                    ] as const,
                ),
              ),
            ) as Partial<Record<AnchoRender, string>>)
          : undefined;
        return {
          numero,
          pagina,
          ancho: hoja.ancho,
          alto: hoja.alto,
          ...(conUrl ? { lqip: hoja.lqip } : {}),
          ...(urls ? { urls } : {}),
        };
      }),
    );
    return {
      ...base,
      estado: 'LISTO' as const,
      motivo: null,
      total,
      expiraEn: expiraEn.toISOString(),
      diapositivas,
    };
  }
}
