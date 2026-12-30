import { z } from '@apollo/schemas';
import type { ProgramacionResumenSemanalDto } from '@apollo/shared/src/dtos/resumen-semanal.dto';
import { hoyEnPeru } from '../fecha-peru';

export const ZONA_HORARIA_RESUMEN = 'America/Lima' as const;
export const MAX_INTENTOS_RESUMEN_SEMANAL = 3;
export const NOTA_ACEPTACION_PROVEEDOR =
  '«Aceptado por el proveedor» indica que Amazon SES aceptó la solicitud de envío; no confirma la entrega al buzón del destinatario.';

const NOMBRES_DIA = [
  '',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;

const esquemaCorreo = z.string().trim().email();

export interface ConfiguracionHorarioResumen {
  /** 1 = lunes ... 7 = domingo en America/Lima. */
  diaSemana: number;
  /** 0..23 en America/Lima. */
  hora: number;
}

export interface PeriodoSemanalPeru {
  /** Clave ISO de la semana en Perú, p. ej. "2026-W53". */
  periodo: string;
  /** Lunes de la semana (AAAA-MM-DD). */
  inicio: string;
  /** Domingo de la semana (AAAA-MM-DD). */
  fin: string;
  /** Etiqueta legible para asunto, cuerpo y pantalla. */
  etiqueta: string;
  /** Fecha de hoy en Perú (AAAA-MM-DD). */
  hoy: string;
  /** 1 = lunes ... 7 = domingo. */
  diaSemanaActual: number;
  /** Hora actual (0..23) en America/Lima. */
  horaActual: number;
}

export function configuracionHorarioResumen(): ConfiguracionHorarioResumen {
  const diaEnv = Number.parseInt(process.env.RESUMEN_SEMANAL_DIA_SEMANA ?? '1', 10);
  const horaEnv = Number.parseInt(process.env.RESUMEN_SEMANAL_HORA ?? '8', 10);
  return {
    diaSemana: Number.isInteger(diaEnv) && diaEnv >= 1 && diaEnv <= 7 ? diaEnv : 1,
    hora: Number.isInteger(horaEnv) && horaEnv >= 0 && horaEnv <= 23 ? horaEnv : 8,
  };
}

export function esCorreoValido(correo: string | null | undefined): correo is string {
  return typeof correo === 'string' && esquemaCorreo.safeParse(correo).success;
}

function formatearFechaCorta(isoFecha: string): string {
  const [anio, mes, dia] = isoFecha.split('-');
  return `${dia}/${mes}/${anio}`;
}

function fechaUtcDesdeIso(isoFecha: string): Date {
  const [anio, mes, dia] = isoFecha.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia));
}

function isoDesdeUtc(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/**
 * Calcula la semana ISO-8601 (lunes a domingo) correspondiente a la fecha y hora
 * actual en Perú (`America/Lima`, UTC-05:00).
 */
export function periodoSemanalPeru(ahora = new Date()): PeriodoSemanalPeru {
  const hoy = hoyEnPeru(ahora);
  const horaTexto = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA_HORARIA_RESUMEN,
    hour: '2-digit',
    hour12: false,
  }).format(ahora);
  const horaActual = Number.parseInt(horaTexto, 10) % 24;

  const base = fechaUtcDesdeIso(hoy);
  // getUTCDay(): 0 = domingo, 1 = lunes ... 6 = sábado -> convertimos a 1..7 (ISO).
  const diaSemanaActual = base.getUTCDay() === 0 ? 7 : base.getUTCDay();

  const lunes = new Date(base);
  lunes.setUTCDate(base.getUTCDate() - (diaSemanaActual - 1));
  const domingo = new Date(lunes);
  domingo.setUTCDate(lunes.getUTCDate() + 6);

  // Jueves de la semana determina el año ISO (estándar ISO-8601).
  const jueves = new Date(lunes);
  jueves.setUTCDate(lunes.getUTCDate() + 3);
  const anioIso = jueves.getUTCFullYear();
  const primerEnero = new Date(Date.UTC(anioIso, 0, 1));
  const diasDesdeInicio = Math.floor((jueves.getTime() - primerEnero.getTime()) / 86_400_000);
  const semanaIso = Math.floor(diasDesdeInicio / 7) + 1;

  const periodo = `${anioIso}-W${String(semanaIso).padStart(2, '0')}`;
  const inicio = isoDesdeUtc(lunes);
  const fin = isoDesdeUtc(domingo);
  const etiqueta = `Semana ${periodo} · ${formatearFechaCorta(inicio)} al ${formatearFechaCorta(fin)}`;

  return {
    periodo,
    inicio,
    fin,
    etiqueta,
    hoy,
    diaSemanaActual,
    horaActual,
  };
}

export function etiquetaPeriodoDesdeFechas(periodo: string, inicio: Date, fin: Date): string {
  return `Semana ${periodo} · ${formatearFechaCorta(isoDesdeUtc(inicio))} al ${formatearFechaCorta(isoDesdeUtc(fin))}`;
}

/**
 * Devuelve `true` desde el día y hora programados (por defecto lunes 08:00 en Perú)
 * en adelante durante la semana ISO en curso, permitiendo recuperación tras reinicios
 * sin duplicar envíos (la unicidad en BD controla que cada supervisor reciba uno por semana).
 */
export function correspondeEnviarEnVentana(
  ahora = new Date(),
  config = configuracionHorarioResumen(),
): boolean {
  const actual = periodoSemanalPeru(ahora);
  if (actual.diaSemanaActual > config.diaSemana) return true;
  if (actual.diaSemanaActual < config.diaSemana) return false;
  return actual.horaActual >= config.hora;
}

export function dtoProgramacionResumen(
  ahora = new Date(),
  config = configuracionHorarioResumen(),
): ProgramacionResumenSemanalDto {
  const actual = periodoSemanalPeru(ahora);
  return {
    diaSemana: NOMBRES_DIA[config.diaSemana] ?? 'Lunes',
    hora: `${String(config.hora).padStart(2, '0')}:00`,
    zonaHoraria: ZONA_HORARIA_RESUMEN,
    periodoActual: actual.periodo,
    periodoEtiqueta: actual.etiqueta,
    maxIntentos: MAX_INTENTOS_RESUMEN_SEMANAL,
  };
}
