import { notaSobreVeinte } from '../capacitaciones/pesos-nota';
import { leerCalificacion, notaDelIntento } from './detalle-nota';

/** Mejor nota tras el intento registrado en un evento CURSO_CALIFICADO. */
export function recalcularNotaDesdeEvento(datos: unknown) {
  const calificacion = leerCalificacion(datos);
  if (!calificacion) throw new Error('El evento de calificación no tiene un formato conocido.');
  return Math.max(notaDelIntento(calificacion), calificacion.mejorNotaAnterior);
}

export { notaSobreVeinte };
