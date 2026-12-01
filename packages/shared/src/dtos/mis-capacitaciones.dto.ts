/** HU-44: «Mis capacitaciones» del trabajador. */

/**
 * PENDIENTE: aún no la empieza · EN_CURSO: la empezó o desaprobó con intentos disponibles ·
 * SIN_INTENTOS: desaprobó y agotó los intentos · APROBADA: nota ≥ nota mínima.
 */
export type EstadoMiCapacitacion = 'PENDIENTE' | 'EN_CURSO' | 'SIN_INTENTOS' | 'APROBADA';

/** VENCIDA: pasó la fecha límite · HOY: vence hoy · PRONTO: vence en 7 días o menos. */
export type UrgenciaMiCapacitacion = 'VENCIDA' | 'HOY' | 'PRONTO';

export interface MiCapacitacionDto {
  id: string;
  titulo: string;
  descripcion: string;
  categoria: string;
  duracionMinutos: number;
  estado: EstadoMiCapacitacion;
  avance: { porcentaje: number; completadas: number; total: number };
  nota: {
    /** Mejor nota sobre 20; null si aún no rinde la evaluación. */
    mejor: number | null;
    minima: number;
    intentosUsados: number;
    intentosMaximos: number;
    intentosRestantes: number;
  };
  /** Día límite AAAA-MM-DD (calendario de Perú); null si no tiene. */
  fechaLimite: string | null;
  /** Días que faltan (negativo si ya venció); null sin fecha límite. */
  diasRestantes: number | null;
  /** Solo para capacitaciones no aprobadas. */
  urgencia: UrgenciaMiCapacitacion | null;
  aprobadoEn: string | null;
  /** Aprobada en un puesto anterior: se conserva como historial. */
  historial: boolean;
}

export interface MisCapacitacionesDto {
  trabajador: { nombres: string; puesto: string | null };
  /** Fecha de hoy en Perú (AAAA-MM-DD) con la que se calcularon los vencimientos. */
  hoy: string;
  /** El trabajador no tiene puesto: no puede tener capacitaciones asignadas. */
  sinPuesto: boolean;
  resumen: {
    total: number;
    pendientes: number;
    enCurso: number;
    sinIntentos: number;
    aprobadas: number;
    proximoVencimiento: { id: string; titulo: string; diasRestantes: number } | null;
  };
  /** Capacitación en curso tocada más recientemente («Continúa donde lo dejaste»). */
  continuarId: string | null;
  /** Ordenadas: pendientes, en curso, sin intentos y aprobadas; dentro de cada grupo, por fecha límite. */
  capacitaciones: MiCapacitacionDto[];
}
