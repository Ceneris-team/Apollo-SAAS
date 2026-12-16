/** HU-44: reglas puras para la lista «Mis capacitaciones». */

export type Estado = 'PENDIENTE' | 'EN_CURSO' | 'SIN_INTENTOS' | 'APROBADA';
export type Urgencia = 'VENCIDA' | 'HOY' | 'PRONTO';

/** Una fecha límite a 7 días o menos se destaca como próxima (CA2). */
export const DIAS_PRONTO = 7;

export const ORDEN_ESTADO: Record<Estado, number> = {
  PENDIENTE: 0,
  EN_CURSO: 1,
  SIN_INTENTOS: 2,
  APROBADA: 3,
};

export interface AvanceEntrada {
  capsulasCompletadas: number;
  mejorNota: number | null;
  intentosUsados: number;
  iniciadoEn: Date | null;
}

export function estadoDe(
  avance: AvanceEntrada | null,
  notaMinima: number,
  intentosMaximos: number,
): Estado {
  if (!avance) return 'PENDIENTE';
  if (avance.mejorNota !== null && avance.mejorNota >= notaMinima) return 'APROBADA';
  if (avance.intentosUsados >= intentosMaximos) return 'SIN_INTENTOS';
  const empezo =
    avance.iniciadoEn !== null || avance.capsulasCompletadas > 0 || avance.intentosUsados > 0;
  return empezo ? 'EN_CURSO' : 'PENDIENTE';
}

/**
 * HU-16: solo se avanza en capacitaciones del puesto actual que aún no se
 * aprobaron y tienen intentos. Las de un puesto anterior quedan solo para consulta.
 */
export function puedeContinuar(delPuestoActual: boolean, estado: Estado) {
  return delPuestoActual && (estado === 'PENDIENTE' || estado === 'EN_CURSO');
}

export function porcentaje(completadas: number, total: number) {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((completadas / total) * 100));
}

/** Días entre dos fechas AAAA-MM-DD (negativo si `hasta` ya pasó). */
export function diasEntre(desde: string, hasta: string) {
  const ms = Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** CA2: urgencia de una capacitación no aprobada según su fecha límite. */
export function urgenciaDe(estado: Estado, diasRestantes: number | null): Urgencia | null {
  if (estado === 'APROBADA' || diasRestantes === null) return null;
  if (diasRestantes < 0) return 'VENCIDA';
  if (diasRestantes === 0) return 'HOY';
  return diasRestantes <= DIAS_PRONTO ? 'PRONTO' : null;
}

interface Ordenable {
  estado: Estado;
  diasRestantes: number | null;
  aprobadoEn: string | null;
  titulo: string;
}

/**
 * CA1: primero las pendientes, luego en curso, sin intentos y aprobadas.
 * Dentro de cada grupo, la que vence antes va primero (sin fecha al final);
 * las aprobadas, de la más reciente a la más antigua.
 */
export function comparar(a: Ordenable, b: Ordenable) {
  const grupo = ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado];
  if (grupo) return grupo;
  if (a.estado === 'APROBADA') {
    const fecha = (b.aprobadoEn ?? '').localeCompare(a.aprobadoEn ?? '');
    if (fecha) return fecha;
  } else {
    const da = a.diasRestantes ?? Number.POSITIVE_INFINITY;
    const db = b.diasRestantes ?? Number.POSITIVE_INFINITY;
    if (da !== db) return da - db;
  }
  return a.titulo.localeCompare(b.titulo, 'es');
}

/**
 * HU-54: momento desde el que el trabajador puede empezar otro intento tras uno
 * desaprobado. null: ya puede (sin espera configurada o ya pasó).
 */
export function reintentoDisponibleDesde(
  completadoEn: Date | null | undefined,
  esperaHoras: number,
  ahora = new Date(),
) {
  if (!completadoEn || esperaHoras <= 0) return null;
  const desde = new Date(completadoEn.getTime() + esperaHoras * 3_600_000);
  return desde > ahora ? desde : null;
}

/** HU-54: fecha y hora de Perú para los mensajes de espera. */
export function fechaHoraPeru(fecha: Date) {
  return fecha.toLocaleString('es-PE', {
    timeZone: 'America/Lima',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
