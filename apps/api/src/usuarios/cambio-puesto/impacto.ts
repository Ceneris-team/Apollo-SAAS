import { estadoDe, type AvanceEntrada } from '../../mis-capacitaciones/politica';

/** HU-16: reglas puras del efecto de un cambio de puesto en las capacitaciones. */

export interface AvanceImpacto extends AvanceEntrada {
  capacitacionId: string;
  notaMinima: number;
  intentos: number;
}

export interface Impacto {
  /** Del puesto nuevo y no estaban en el anterior (sin aprobar): quedan por completar. */
  nuevas: number;
  /** Están en ambos puestos: el avance sigue donde iba. */
  continuan: number;
  /** En curso del puesto anterior que el nuevo no tiene: quedan solo para consulta. */
  soloConsulta: number;
  /** Aprobadas en cualquier momento: se conservan en el historial (CA2). */
  aprobadas: number;
}

export const IMPACTO_VACIO: Impacto = { nuevas: 0, continuan: 0, soloConsulta: 0, aprobadas: 0 };

export function calcularImpacto(
  antes: ReadonlySet<string>,
  despues: ReadonlySet<string>,
  avances: AvanceImpacto[],
): Impacto {
  const estado = new Map(
    avances.map((a) => [a.capacitacionId, estadoDe(a, a.notaMinima, a.intentos)]),
  );
  const aprobada = (id: string) => estado.get(id) === 'APROBADA';
  const impacto = { ...IMPACTO_VACIO };
  impacto.aprobadas = [...estado.values()].filter((e) => e === 'APROBADA').length;
  for (const id of despues) {
    if (aprobada(id)) continue;
    if (antes.has(id)) impacto.continuan++;
    else impacto.nuevas++;
  }
  for (const id of antes) {
    if (despues.has(id)) continue;
    const e = estado.get(id);
    // Las pendientes (nunca empezadas) del puesto anterior simplemente desaparecen.
    if (e === 'EN_CURSO' || e === 'SIN_INTENTOS') impacto.soloConsulta++;
  }
  return impacto;
}

export function sumarImpactos(impactos: Impacto[]): Impacto {
  return impactos.reduce(
    (t, i) => ({
      nuevas: t.nuevas + i.nuevas,
      continuan: t.continuan + i.continuan,
      soloConsulta: t.soloConsulta + i.soloConsulta,
      aprobadas: t.aprobadas + i.aprobadas,
    }),
    { ...IMPACTO_VACIO },
  );
}

const plural = (n: number, uno: string, varios: string) =>
  `${n.toLocaleString('es-PE')} ${n === 1 ? uno : varios}`;

/**
 * Aviso dentro del sistema para el usuario movido. Si el puesto no cambió (solo
 * la sede o el área), sus capacitaciones tampoco: no se habla de un nuevo puesto.
 */
export function textoAvisoCambio(
  destino: { sede: string; area: string; puesto: string },
  impacto: Impacto,
  cambioPuesto = true,
) {
  if (!cambioPuesto)
    return {
      titulo: 'Tu ubicación cambió',
      mensaje: `Ahora estás en ${destino.area} · ${destino.sede}, como ${destino.puesto}. Tus capacitaciones no cambian.`,
    };
  const partes = [
    `Ahora estás en ${destino.area} · ${destino.sede}.`,
    impacto.nuevas > 0
      ? `Tienes ${plural(impacto.nuevas, 'capacitación nueva', 'capacitaciones nuevas')} por completar.`
      : 'No tienes capacitaciones nuevas por completar.',
  ];
  if (impacto.soloConsulta > 0)
    partes.push(
      `${plural(impacto.soloConsulta, 'capacitación', 'capacitaciones')} en curso de tu puesto anterior ${impacto.soloConsulta === 1 ? 'queda' : 'quedan'} solo para consulta.`,
    );
  return { titulo: `Tu puesto cambió a ${destino.puesto}`, mensaje: partes.join(' ') };
}
