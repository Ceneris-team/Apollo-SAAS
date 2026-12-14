import { ConflictException } from '@nestjs/common';
import type { PeriodoCreditosIa, RecursoLimite } from '../generated/prisma/client';
import { hoyEnPeru } from '../sedes/sedes.service';

/** HU-03: reglas puras de límites (sin base de datos), para poder probarlas aisladas. */

export const CODIGO_LIMITE_ALCANZADO = 'LIMITE_ALCANZADO';

export type Umbral = 80 | 100;
/**
 * DEF-24: una acción que no cabe en lo que queda se bloquea aunque el uso no
 * llegue al 100 %. Ese aviso es distinto de «alcanzó su límite» y se guarda con
 * umbral 0 para emitirse una vez por ciclo sin consumir el aviso del tope real.
 */
export const UMBRAL_BLOQUEO = 0;
export type TipoAviso = Umbral | typeof UMBRAL_BLOQUEO;

/** Umbral más alto alcanzado por el uso, o null si aún no llega al 80 %. */
export function umbralAlcanzado(uso: bigint, limite: bigint): Umbral | null {
  if (limite <= 0n) return 100;
  if (uso >= limite) return 100;
  if (uso * 100n >= limite * 80n) return 80;
  return null;
}

/** Periodo de la billetera en hora de Perú: "2026-12", "2026-W49" o "2026-12-02". */
export function periodoIa(periodo: PeriodoCreditosIa, ahora = new Date()): string {
  const hoy = hoyEnPeru(ahora);
  if (periodo === 'DIARIO') return hoy;
  if (periodo === 'MENSUAL') return hoy.slice(0, 7);
  // Semana ISO 8601: la semana pertenece al año de su jueves.
  const [a, m, d] = hoy.split('-').map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d));
  const dia = fecha.getUTCDay() || 7;
  fecha.setUTCDate(fecha.getUTCDate() + 4 - dia);
  const anio = fecha.getUTCFullYear();
  const semana = Math.ceil(((fecha.getTime() - Date.UTC(anio, 0, 1)) / 86_400_000 + 1) / 7);
  return `${anio}-W${String(semana).padStart(2, '0')}`;
}

/** Los créditos del plan son mensuales; si el periodo es menor, se prorratean (mes de 30 días). */
export function creditosDelPeriodo(mensuales: number, periodo: PeriodoCreditosIa): number {
  if (periodo === 'SEMANAL') return Math.floor((mensuales * 7) / 30);
  if (periodo === 'DIARIO') return Math.floor(mensuales / 30);
  return mensuales;
}

const numero = (n: bigint | number) => Number(n).toLocaleString('es-PE');

/** 1 GB = 1 000 000 000 bytes, igual que el límite por archivo. */
export function formatoBytes(bytes: bigint | number): string {
  const n = Number(bytes);
  const [valor, unidad] = n >= 1e9 ? [n / 1e9, 'GB'] : [n / 1e6, 'MB'];
  return `${valor.toLocaleString('es-PE', { maximumFractionDigits: 2 })} ${unidad}`;
}

export interface EstadoLimite {
  recurso: RecursoLimite;
  uso: bigint;
  limite: bigint;
  /** Lo que rearma los avisos: el límite efectivo, o el periodo para CREDITOS_IA. */
  ciclo: string;
  plan: string;
}

/** Lo que queda disponible (nunca negativo: el límite pudo bajar por debajo del uso). */
export const disponible = (e: Pick<EstadoLimite, 'uso' | 'limite'>) =>
  e.limite > e.uso ? e.limite - e.uso : 0n;

/** Mensaje para quien intenta la acción bloqueada. */
export function mensajeBloqueo(e: EstadoLimite, cantidad: bigint): string {
  const libre = disponible(e);
  switch (e.recurso) {
    case 'USUARIOS':
      return cantidad > 1n && libre > 0n
        ? `Esta carga crearía ${numero(cantidad)} usuarios, pero tu plan ${e.plan} solo admite ${numero(libre)} más (${numero(e.uso)} de ${numero(e.limite)} usuarios activos).`
        : `Tu empresa alcanzó el límite de ${numero(e.limite)} usuarios activos del plan ${e.plan}. Desactiva usuarios o solicita ampliar el plan.`;
    case 'ALMACENAMIENTO':
      return `El archivo no cabe en el almacenamiento de tu empresa: quedan ${formatoBytes(libre)} libres de ${formatoBytes(e.limite)} del plan ${e.plan}.`;
    case 'SEDES':
      return `Tu empresa alcanzó el límite de ${numero(e.limite)} sedes activas del plan ${e.plan}. Desactiva una sede o solicita ampliar el plan.`;
    case 'CREDITOS_IA':
      return `Tu empresa no tiene créditos de IA suficientes: quedan ${numero(libre)} de ${numero(e.limite)} en este periodo y la operación cuesta ${numero(cantidad)}.`;
  }
}

const NOMBRE_RECURSO: Record<RecursoLimite, string> = {
  USUARIOS: 'usuarios activos',
  ALMACENAMIENTO: 'almacenamiento',
  CREDITOS_IA: 'créditos de IA',
  SEDES: 'sedes activas',
};

/** Qué puede hacer la empresa cuando una acción no cabe (DEF-24). */
const SALIDA_BLOQUEO: Record<RecursoLimite, string> = {
  USUARIOS: 'Desactiva usuarios o solicita ampliar el plan.',
  ALMACENAMIENTO: 'Libera espacio o solicita ampliar el plan.',
  CREDITOS_IA: 'Espera el siguiente periodo o solicita ampliar el plan.',
  SEDES: 'Desactiva una sede o solicita ampliar el plan.',
};

const detalleUso = (e: EstadoLimite) =>
  e.recurso === 'ALMACENAMIENTO'
    ? `${formatoBytes(e.uso)} de ${formatoBytes(e.limite)}`
    : `${numero(e.uso)} de ${numero(e.limite)}`;

/** Título y mensaje de la notificación dentro del sistema. */
export function textoAviso(e: EstadoLimite, umbral: TipoAviso) {
  const recurso = NOMBRE_RECURSO[e.recurso];
  if (umbral === UMBRAL_BLOQUEO) {
    return {
      titulo: `Se bloqueó una acción por falta de ${recurso}`,
      mensaje: `Van ${detalleUso(e)} del plan ${e.plan}: la acción necesitaba más de lo que queda. ${SALIDA_BLOQUEO[e.recurso]}`,
    };
  }
  if (umbral === 80) {
    return {
      titulo: `Tu empresa usa el 80 % de su límite de ${recurso}`,
      mensaje: `Van ${detalleUso(e)} del plan ${e.plan}. Al llegar al 100 % se bloquearán nuevas acciones.`,
    };
  }
  return {
    titulo: `Tu empresa alcanzó su límite de ${recurso}`,
    mensaje: `Van ${detalleUso(e)} del plan ${e.plan}. Las nuevas acciones que lo superen se bloquean. ${SALIDA_BLOQUEO[e.recurso]}`,
  };
}

/** 409 con datos para que la pantalla muestre un mensaje específico (no un error genérico). */
export class LimiteAlcanzadoException extends ConflictException {
  constructor(
    readonly estado: EstadoLimite,
    readonly cantidad: bigint,
  ) {
    super({
      statusCode: 409,
      error: 'Conflict',
      codigo: CODIGO_LIMITE_ALCANZADO,
      message: mensajeBloqueo(estado, cantidad),
      recurso: estado.recurso,
      uso: Number(estado.uso),
      limite: Number(estado.limite),
    });
  }
}
