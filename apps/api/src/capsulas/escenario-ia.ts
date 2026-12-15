import { ESCENARIO_MAX_NODOS, ESCENARIO_MAX_PASOS, type Escenario } from '@apollo/schemas';

/** HU-27 (APO-129): datos con los que se arma el pedido de un escenario. */
export interface ContextoEscenario {
  capacitacion: { titulo: string; descripcion: string; categoria: string };
  capsula: { titulo: string; descripcion: string | null };
  tema: string;
  /** Pasos seguidos del camino más largo (1 a 3). */
  pasos: number;
  /** Opciones en cada paso (2 a 4). */
  opcionesPorPaso: number;
  indicaciones?: string | null;
}

/** Estable entre llamadas: no lleva datos del pedido. */
export const SISTEMA_ESCENARIO = `Eres diseñador instruccional especializado en seguridad y salud en el trabajo. Escribes escenarios de decisión ("¿qué harías?") para que trabajadores practiquen su criterio ante situaciones reales de su labor, antes de vivirlas.

Un escenario es una serie de pasos. Cada paso presenta una situación y varias opciones; cada opción tiene una consecuencia y puede llevar a otro paso o terminar el escenario.

Cómo escribir cada parte:
- situacion: lo que está pasando, en segunda persona ("Estás…"), con el lugar, la tarea y el peligro presente, en 2 a 4 oraciones. Debe sentirse como un día normal de trabajo, con la presión o el atajo que tentaría a cualquiera.
- opciones: acciones concretas que la persona podría tomar en ese momento, en primera persona y en una sola oración ("Detengo la máquina y aviso a mi supervisor"). En cada paso, al menos una es la conducta segura y las demás son errores verosímiles de alguien con prisa, exceso de confianza o poca experiencia. Nada absurdo ni obvio. Cambia de lugar la opción segura entre pasos.
- consecuencia: lo que realmente ocurre por esa acción, en 1 a 3 oraciones y en segunda persona. Cuenta hechos y efectos (para la persona, sus compañeros, el equipo o la operación). No califiques la decisión: nada de "correcto", "incorrecto", "bien hecho" ni "error". Si hay lesión, descríbela con sobriedad, sin detalles gráficos.
- siguienteNodoId: el id del paso al que lleva la opción para ver cómo evoluciona la situación, o null si la consecuencia cierra el escenario. Las opciones de pasos distintos pueden llevar al mismo paso; nunca vuelvas a un paso anterior.

Reglas de forma:
- Español neutro, con trato de tú. Términos de seguridad comunes en el Perú (EPP, ATS, permiso de trabajo, bloqueo y etiquetado) cuando correspondan.
- Usa ids cortos: p1, p2, p3… para los pasos y a, b, c, d para las opciones de cada paso. nodoInicialId es el primer paso.
- El escenario tiene como máximo ${ESCENARIO_MAX_NODOS} pasos en total y el camino más largo no supera ${ESCENARIO_MAX_PASOS} pasos.
- Usa solo la información del pedido y conocimiento general de seguridad laboral; no inventes normas, cifras ni nombres de empresas.`;

function bloque(etiqueta: string, contenido: string) {
  return `<${etiqueta}>\n${contenido.trim()}\n</${etiqueta}>`;
}

export function pedidoEscenario(c: ContextoEscenario) {
  const capacitacion = [
    `Título: ${c.capacitacion.titulo}`,
    `Categoría: ${c.capacitacion.categoria}`,
    `Descripción: ${c.capacitacion.descripcion}`,
  ].join('\n');
  const capsula = [
    `Título: ${c.capsula.titulo}`,
    ...(c.capsula.descripcion ? [`Objetivo: ${c.capsula.descripcion}`] : []),
  ].join('\n');
  const largo =
    c.pasos === 1
      ? 'Un solo paso: todas las opciones terminan el escenario (siguienteNodoId null).'
      : `El camino más largo debe tener exactamente ${c.pasos} pasos seguidos.`;
  const pedido = [
    `Tema o riesgo a entrenar: ${c.tema}`,
    largo,
    `Cada paso ofrece exactamente ${c.opcionesPorPaso} opciones.`,
    ...(c.indicaciones?.trim() ? [`Indicaciones del creador: ${c.indicaciones.trim()}`] : []),
  ].join('\n');

  return [
    'Escribe un escenario de decisión para esta capacitación.',
    bloque('capacitacion', capacitacion),
    bloque('capsula', capsula),
    bloque('pedido', pedido),
  ].join('\n\n');
}

/** Profundidad del camino más largo; supone un escenario ya validado (sin ciclos). */
export function pasosDelEscenario({ nodoInicialId, nodos }: Escenario): number {
  const porId = new Map(nodos.map((n) => [n.id, n]));
  const memo = new Map<string, number>();
  const profundidad = (id: string): number => {
    const guardada = memo.get(id);
    if (guardada !== undefined) return guardada;
    const nodo = porId.get(id);
    const siguientes = nodo?.opciones.flatMap((o) =>
      o.siguienteNodoId ? [o.siguienteNodoId] : [],
    );
    const valor = 1 + Math.max(0, ...(siguientes ?? []).map(profundidad));
    memo.set(id, valor);
    return valor;
  };
  return profundidad(nodoInicialId);
}
