import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { TipoAccionBitacora } from '@apollo/shared/src/dtos/bitacora.dto';
import type { UsuarioSesion } from '../auth/decoradores';
import { MSJ_SIN_PERMISO } from '../auth/mensajes';
import {
  CATALOGO_ACCIONES_BITACORA,
  esTipoAccionBitacora,
  normalizarBusquedaBitacora,
} from './bitacora.catalogo';

const PARAMETROS_PERMITIDOS = new Set([
  'desde',
  'hasta',
  'actor',
  'accion',
  'empresaId',
  'pagina',
  'tamano',
]);

const FECHA_ISO_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface FiltrosBitacoraValidados {
  desde?: Date;
  hasta?: Date;
  palabrasActor: string[];
  accion?: TipoAccionBitacora;
  empresaId?: string;
  pagina: number;
  tamano: number;
}

function textoPlano(valor: unknown, nombreCampo: string): string | undefined {
  if (valor === undefined || valor === null) return undefined;
  if (typeof valor !== 'string') {
    throw new BadRequestException(`El filtro «${nombreCampo}» no tiene un formato válido.`);
  }
  if (/\p{Cc}/u.test(valor)) {
    throw new BadRequestException(`El filtro «${nombreCampo}» contiene caracteres no válidos.`);
  }
  const recortado = valor.trim();
  return recortado === '' ? undefined : recortado;
}

/**
 * Convierte AAAA-MM-DD al inicio o fin del día en hora de Perú (America/Lima, UTC-05:00)
 * verificando que la fecha exista realmente en el calendario.
 */
export function parsearFechaPeru(valor: string, finDelDia: boolean, etiqueta: string): Date {
  const coincidencia = FECHA_ISO_REGEX.exec(valor);
  if (!coincidencia) {
    throw new BadRequestException(`La ${etiqueta} debe tener el formato AAAA-MM-DD válido.`);
  }
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const comprobacionUtc = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    anio < 2000 ||
    anio > 2100 ||
    comprobacionUtc.getUTCFullYear() !== anio ||
    comprobacionUtc.getUTCMonth() !== mes - 1 ||
    comprobacionUtc.getUTCDate() !== dia
  ) {
    throw new BadRequestException(`La ${etiqueta} no corresponde a una fecha válida.`);
  }
  const hora = finDelDia ? '23:59:59.999' : '00:00:00.000';
  return new Date(`${valor}T${hora}-05:00`);
}

function parsearEnteroRango(
  valor: unknown,
  porDefecto: number,
  minimo: number,
  maximo: number,
  mensajeError: string,
): number {
  if (valor === undefined || valor === null || valor === '') return porDefecto;
  if (typeof valor !== 'string' && typeof valor !== 'number') {
    throw new BadRequestException(mensajeError);
  }
  const texto = String(valor).trim();
  if (!/^\d+$/.test(texto)) {
    throw new BadRequestException(mensajeError);
  }
  const numero = Number(texto);
  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) {
    throw new BadRequestException(mensajeError);
  }
  return numero;
}

export function validarFiltrosBitacora(
  query: Record<string, unknown>,
  sesion: Pick<UsuarioSesion, 'rol' | 'empresaId'>,
): FiltrosBitacoraValidados {
  if (sesion.rol !== 'SUPERADMIN' && sesion.rol !== 'ADMINISTRADOR_EMPRESA') {
    throw new ForbiddenException(MSJ_SIN_PERMISO);
  }
  if (sesion.rol === 'ADMINISTRADOR_EMPRESA' && !sesion.empresaId) {
    throw new ForbiddenException(MSJ_SIN_PERMISO);
  }

  for (const clave of Object.keys(query)) {
    if (!PARAMETROS_PERMITIDOS.has(clave)) {
      throw new BadRequestException(`Parámetro de consulta no permitido: ${clave}.`);
    }
  }

  const desdeTexto = textoPlano(query.desde, 'desde');
  const hastaTexto = textoPlano(query.hasta, 'hasta');
  const desde = desdeTexto ? parsearFechaPeru(desdeTexto, false, 'fecha inicial') : undefined;
  const hasta = hastaTexto ? parsearFechaPeru(hastaTexto, true, 'fecha final') : undefined;

  if (desde && hasta && desde.getTime() > hasta.getTime()) {
    throw new BadRequestException('La fecha inicial no puede ser posterior a la fecha final.');
  }

  const actorCrudo = query.actor;
  let palabrasActor: string[] = [];
  if (actorCrudo !== undefined && actorCrudo !== null) {
    if (typeof actorCrudo !== 'string' || /\p{Cc}/u.test(actorCrudo)) {
      throw new BadRequestException('El filtro de actor contiene caracteres no válidos.');
    }
    const recortado = actorCrudo.trim();
    if (recortado.length > 120) {
      throw new BadRequestException('El filtro de actor no puede superar los 120 caracteres.');
    }
    if (recortado.length > 0) {
      const normalizado = normalizarBusquedaBitacora(recortado);
      if (!normalizado) {
        throw new BadRequestException('Escribe un nombre o usuario válido para filtrar por actor.');
      }
      palabrasActor = normalizado.split(' ').filter(Boolean);
    }
  }

  const accionTexto = textoPlano(query.accion, 'accion');
  let accion: TipoAccionBitacora | undefined;
  if (accionTexto) {
    if (!esTipoAccionBitacora(accionTexto)) {
      throw new BadRequestException('Selecciona un tipo de acción válido.');
    }
    const definicion = CATALOGO_ACCIONES_BITACORA[accionTexto];
    if (sesion.rol === 'SUPERADMIN' && !definicion.visibleParaSuperadmin) {
      throw new ForbiddenException(MSJ_SIN_PERMISO);
    }
    if (sesion.rol === 'ADMINISTRADOR_EMPRESA' && !definicion.visibleParaAdminEmpresa) {
      throw new ForbiddenException(MSJ_SIN_PERMISO);
    }
    accion = accionTexto;
  }

  const empresaTexto = textoPlano(query.empresaId, 'empresaId');
  let empresaId: string | undefined;
  if (empresaTexto) {
    if (!UUID_V4_REGEX.test(empresaTexto)) {
      throw new BadRequestException('Selecciona una empresa válida.');
    }
    if (sesion.rol === 'ADMINISTRADOR_EMPRESA' && empresaTexto !== sesion.empresaId) {
      throw new ForbiddenException(MSJ_SIN_PERMISO);
    }
    empresaId = empresaTexto;
  } else if (sesion.rol === 'ADMINISTRADOR_EMPRESA') {
    empresaId = sesion.empresaId ?? undefined;
  }

  const pagina = parsearEnteroRango(
    query.pagina,
    1,
    1,
    10_000,
    'La página debe ser un número entero mayor o igual a 1.',
  );
  const tamano = parsearEnteroRango(
    query.tamano,
    20,
    1,
    100,
    'El tamaño de página debe estar entre 1 y 100.',
  );

  return {
    desde,
    hasta,
    palabrasActor,
    accion,
    empresaId,
    pagina,
    tamano,
  };
}
