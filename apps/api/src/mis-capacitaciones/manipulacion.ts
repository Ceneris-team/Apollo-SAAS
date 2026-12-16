/** APO-411 (DEF-156): auditoría de intentos de manipulación del avance. */
import { Logger } from '@nestjs/common';
import type { TipoManipulacion } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export interface IntentoManipulacionDatos {
  empresaId: string;
  usuarioId: string;
  capacitacionId: string;
  capsulaId: string;
  preguntaId?: string;
  tipo: TipoManipulacion;
  valorEnviado: number;
  avanceValidado: number;
  ocurridoEn: Date;
}

const log = new Logger('IntentoManipulacion');

/**
 * Guarda el intento en la tabla de solo inserción. Se llama fuera de la
 * transacción del reporte: el rechazo no puede deshacer la evidencia. Si falla
 * la escritura, el rechazo se responde igual y queda el aviso en el registro.
 */
export async function registrarManipulacion(db: PrismaService, datos: IntentoManipulacionDatos) {
  log.warn(
    `Intento de manipulación ${datos.tipo}: usuario=${datos.usuarioId} capsula=${datos.capsulaId}` +
      `${datos.preguntaId ? ` pregunta=${datos.preguntaId}` : ''} ` +
      `enviado=${datos.valorEnviado} validado=${datos.avanceValidado}`,
  );
  try {
    await db.intentoManipulacion.create({ data: datos });
  } catch (e) {
    log.error(`No se pudo auditar el intento de manipulación: ${String(e)}`);
  }
}
