import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import sharp from 'sharp';
import { MAX_FIRMAS_CERTIFICADO } from '@apollo/schemas';
import type { ConfiguracionCertificadoCursoDto } from '@apollo/shared/src/dtos/firmas.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import { comprobarFirmasConfigurables } from '../certificados/firmantes';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hoyEnPeru } from '../sedes/sedes.service';
import {
  fechaValida,
  MSJ_FECHA_INVALIDA,
  MSJ_FECHA_PASADA,
} from './asignaciones/asignaciones.service';

const datosFirma = { id: true, nombre: true, cargo: true } as const;
const seleccionFirma = {
  ...datosFirma,
  _count: { select: { cursos: true, predeterminadas: true } },
} as const;
type DatosFirma = Pick<Prisma.FirmaCertificadoCreateInput, 'nombre' | 'cargo'>;
export const FIRMA_CATALOGO_MAX_BYTES = 2 * 1024 * 1024;

function esErrorDeReferencia(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}

function validarTextoFirma({ nombre, cargo }: Partial<DatosFirma>) {
  if (nombre && /\p{Cc}/u.test(nombre))
    throw new BadRequestException('El nombre del firmante contiene caracteres de control.');
  if (cargo && /\p{Cc}/u.test(cargo))
    throw new BadRequestException('El cargo del firmante contiene caracteres de control.');
}

async function normalizarImagen(archivo: Express.Multer.File) {
  if (archivo.buffer.length > FIRMA_CATALOGO_MAX_BYTES)
    throw new BadRequestException('La imagen de la firma no puede superar los 2 MB.');
  let png: Buffer | undefined;
  let tieneTrazo = false;
  try {
    const imagen = sharp(archivo.buffer, { limitInputPixels: 8_000_000, failOn: 'warning' });
    const { format } = await imagen.metadata();
    if (format === 'png' || format === 'jpeg') {
      png = await imagen
        .rotate()
        .resize(480, 180, { fit: 'inside', withoutEnlargement: true })
        .png()
        .toBuffer();
      // Evalúa la firma normalizada sobre el fondo blanco del PDF.
      const visible = await sharp(png).flatten({ background: 'white' }).toBuffer();
      const { channels } = await sharp(visible).stats();
      tieneTrazo = channels.some(({ min, max }) => max - min >= 16);
    }
  } catch {
    throw new BadRequestException('La imagen de la firma es inválida o demasiado grande.');
  }
  if (!png) throw new BadRequestException('Selecciona una imagen PNG o JPG.');
  if (!tieneTrazo) throw new BadRequestException('La imagen debe tener un trazo de firma visible.');
  return Uint8Array.from(png);
}

@Injectable()
export class CertificadosConfiguracionService {
  constructor(private readonly db: PrismaService) {}

  private empresa(sesion: UsuarioSesion, solicitada?: string) {
    if (sesion.rol === 'SUPERADMIN' && solicitada) return solicitada;
    if (sesion.rol === 'ADMINISTRADOR_EMPRESA' && sesion.empresaId) {
      if (!solicitada || solicitada === sesion.empresaId) return sesion.empresaId;
    }
    throw new ForbiddenException('Selecciona una empresa a la que tengas acceso.');
  }

  async listar(sesion: UsuarioSesion, empresa?: string) {
    const empresaId = this.empresa(sesion, empresa);
    const firmas = await this.db.firmaCertificado.findMany({
      where: { empresaId },
      select: seleccionFirma,
      orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
    });
    const sinImagen = await this.db.firmaCertificado.findMany({
      where: { empresaId, imagen: null },
      select: { id: true },
    });
    const idsSinImagen = new Set(sinImagen.map(({ id }) => id));
    return firmas.map(({ _count, ...firma }) => ({
      ...firma,
      cursos: _count.cursos,
      ...(idsSinImagen.has(firma.id) ? { sinImagen: true } : {}),
      ...(_count.predeterminadas ? { predeterminada: true } : {}),
    }));
  }

  async guardarFirma(
    sesion: UsuarioSesion,
    empresa: string | undefined,
    datos: DatosFirma,
    archivo?: Express.Multer.File,
  ) {
    const empresaId = this.empresa(sesion, empresa);
    validarTextoFirma(datos);
    if (!datos.cargo.trim()) throw new BadRequestException('Ingresa el cargo del firmante.');
    if (!archivo) throw new BadRequestException('Adjunta la imagen de la firma.');
    if (!(await this.db.empresa.findUnique({ where: { id: empresaId }, select: { id: true } })))
      throw new NotFoundException('No se encontró la empresa.');
    const imagen = await normalizarImagen(archivo);
    return this.db.firmaCertificado.create({
      data: { ...datos, empresaId, imagen },
      select: { id: true },
    });
  }

  async editarFirma(
    sesion: UsuarioSesion,
    id: string,
    empresa: string | undefined,
    datos: Partial<DatosFirma>,
    archivo?: Express.Multer.File,
  ) {
    const empresaId = this.empresa(sesion, empresa);
    validarTextoFirma(datos);
    if (datos.nombre === undefined && datos.cargo === undefined && !archivo) {
      throw new BadRequestException('Ingresa un cambio para guardar la firma.');
    }
    const anterior = await this.db.firmaCertificado.findFirst({
      where: { id, empresaId },
      select: { cargo: true, imagen: true },
    });
    if (!anterior) throw new NotFoundException('No se encontró la firma.');
    if (!(datos.cargo ?? anterior.cargo).trim())
      throw new BadRequestException('Ingresa el cargo del firmante.');
    if (!archivo && !anterior.imagen?.length)
      throw new BadRequestException('Adjunta la imagen de la firma.');
    const imagen = archivo ? await normalizarImagen(archivo) : undefined;
    const resultado = await this.db.firmaCertificado.updateMany({
      where: { id, empresaId },
      data: { ...datos, ...(imagen ? { imagen } : {}) },
    });
    if (!resultado.count) throw new NotFoundException('No se encontró la firma.');
    return { id };
  }

  async imagen(sesion: UsuarioSesion, id: string, empresa?: string) {
    const firma = await this.db.firmaCertificado.findFirst({
      where: { id, empresaId: this.empresa(sesion, empresa) },
      select: { imagen: true },
    });
    if (!firma?.imagen) throw new NotFoundException('No se encontró la imagen de la firma.');
    return firma.imagen;
  }

  async eliminar(sesion: UsuarioSesion, id: string, empresa?: string) {
    const empresaId = this.empresa(sesion, empresa);
    try {
      const resultado = await this.db.firmaCertificado.deleteMany({ where: { id, empresaId } });
      if (!resultado.count) throw new NotFoundException('No se encontró la firma.');
    } catch (error) {
      if (esErrorDeReferencia(error))
        throw new ConflictException(
          'Quita la firma de los cursos o de las firmas predeterminadas antes de eliminarla.',
        );
      throw error;
    }
  }

  async configuracion(sesion: UsuarioSesion, id: string, empresa?: string) {
    const curso = await this.db.capacitacion.findFirst({
      where: { id, empresaId: this.empresa(sesion, empresa) },
      select: {
        fechaLimite: true,
        firmasCertificado: { orderBy: { orden: 'asc' }, select: { firmaId: true } },
      },
    });
    if (!curso) throw new NotFoundException('No se encontró el curso.');
    return {
      fechaLimite: curso.fechaLimite?.toISOString().slice(0, 10) ?? null,
      firmaIds: curso.firmasCertificado.map(({ firmaId }) => firmaId),
    };
  }

  async guardarConfiguracion(
    sesion: UsuarioSesion,
    id: string,
    empresa: string | undefined,
    datos: ConfiguracionCertificadoCursoDto,
  ) {
    const empresaId = this.empresa(sesion, empresa);
    const { fechaLimite } = datos;
    const firmaIds = datos.firmaIds.map((firma) => firma.toLowerCase());
    if (firmaIds.length > MAX_FIRMAS_CERTIFICADO)
      throw new BadRequestException(`Puedes asignar hasta ${MAX_FIRMAS_CERTIFICADO} firmas.`);
    if (new Set(firmaIds).size !== firmaIds.length)
      throw new BadRequestException('Selecciona firmas distintas.');
    if (fechaLimite && !fechaValida(fechaLimite)) throw new BadRequestException(MSJ_FECHA_INVALIDA);
    try {
      return await this.db.$transaction(async (tx) => {
        const [curso] = await tx.$queryRaw<{ fechaLimite: string | null }[]>`
          SELECT to_char(fecha_limite, 'YYYY-MM-DD') AS "fechaLimite"
          FROM capacitaciones
          WHERE id = ${id}::uuid AND empresa_id = ${empresaId}::uuid
          FOR UPDATE
        `;
        if (!curso) throw new NotFoundException('No se encontró el curso.');
        if (fechaLimite && fechaLimite !== curso.fechaLimite && fechaLimite < hoyEnPeru(new Date()))
          throw new BadRequestException(MSJ_FECHA_PASADA);
        await comprobarFirmasConfigurables(tx, empresaId, firmaIds);
        await tx.capacitacion.update({
          where: { id },
          data: { fechaLimite: fechaLimite ? new Date(`${fechaLimite}T00:00:00Z`) : null },
        });
        await tx.firmaCapacitacion.deleteMany({ where: { capacitacionId: id, empresaId } });
        if (firmaIds.length) {
          await tx.firmaCapacitacion.createMany({
            data: firmaIds.map((firmaId, i) => ({
              empresaId,
              capacitacionId: id,
              firmaId,
              orden: i + 1,
            })),
          });
        }
        return { fechaLimite, firmaIds };
      });
    } catch (error) {
      if (esErrorDeReferencia(error))
        throw new ConflictException('Una firma ya no está disponible. Actualiza la configuración.');
      throw error;
    }
  }
}
