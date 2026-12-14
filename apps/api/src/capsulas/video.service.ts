import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioSesion } from '../auth/decoradores';
import { filtroCapacitacion } from '../capacitaciones/acceso';
import { AlmacenMaterial } from '../materiales/almacen';
import { ventanaFirma } from '../materiales/render';

/**
 * HU-26: URL firmada del video de una cápsula, para elegir el momento de una
 * pregunta y para la vista previa con pausas. Se firma el archivo completo y el
 * reproductor se limita al fragmento [inicioSeg, finSeg].
 */
/**
 * URL firmada y fragmento de una cápsula de video ya validada (tipo VIDEO y
 * material LISTO). La usan la vista previa (HU-26) y el reproductor del trabajador (HU-45).
 */
export async function firmarVideoCapsula(
  almacen: AlmacenMaterial,
  capsula: { id: string; titulo: string; contenido: unknown },
  material: { claveS3: string; extension: string },
) {
  const { inicioSeg, finSeg } = capsula.contenido as { inicioSeg: number; finSeg: number };
  const { firmadoEn, segundos, expiraEn } = ventanaFirma();
  return {
    capsula: { id: capsula.id, titulo: capsula.titulo },
    url: await almacen.firmarLectura(material.claveS3, firmadoEn, segundos),
    tipo: material.extension === 'mov' ? ('video/quicktime' as const) : ('video/mp4' as const),
    inicioSeg,
    finSeg,
    expiraEn: expiraEn.toISOString(),
  };
}

@Injectable()
export class VideoCapsulaService {
  constructor(
    private readonly db: PrismaService,
    private readonly almacen: AlmacenMaterial,
  ) {}

  async obtener(s: UsuarioSesion, cursoId: string, capsulaId: string) {
    const curso = await this.db.capacitacion.findFirst({
      where: filtroCapacitacion(s, cursoId),
      select: { id: true },
    });
    if (!curso) throw new NotFoundException('La capacitación no existe o no tienes acceso.');
    const capsula = await this.db.capsula.findFirst({
      where: { id: capsulaId, capacitacionId: cursoId },
      include: {
        material: { select: { claveS3: true, estado: true, extension: true } },
      },
    });
    if (!capsula) throw new NotFoundException('Cápsula no encontrada.');
    if (capsula.tipo !== 'VIDEO' || !capsula.material)
      throw new BadRequestException('Esta cápsula no es de video.');
    if (capsula.material.estado !== 'LISTO')
      throw new BadRequestException('El video todavía no está listo.');
    return firmarVideoCapsula(this.almacen, capsula, capsula.material);
  }
}
