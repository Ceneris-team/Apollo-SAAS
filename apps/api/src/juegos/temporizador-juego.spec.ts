import { avanzarTemporizador } from './temporizador-juego';

const payload = {
  templateId: 'true_false',
  version: '1.0',
  config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
  data: {
    segundos: 10,
    opciones: [
      { id: 'v', texto: 'Verdadero' },
      { id: 'f', texto: 'Falso' },
    ],
    items: ['a', 'b'].map((id) => ({ id, texto: id, opcionesIds: ['v', 'f'] })),
  },
};
const inicio = new Date('2026-12-17T15:00:00Z');
const vence = new Date(inicio.getTime() + 10_000);

describe('HU-39: reloj autoritativo', () => {
  it('reanuda sin extender el vencimiento', () => {
    expect(avanzarTemporizador(payload, [], vence, new Date(inicio.getTime() + 6_000))).toEqual({
      respuestas: [],
      venceEn: vence,
      cambio: false,
    });
  });
  it('vence sin respuesta y descarta una respuesta tardía', () => {
    const estado = avanzarTemporizador(payload, [], vence, vence, { itemId: 'a', opcionId: 'v' });
    expect(estado.respuestas).toEqual([{ itemId: 'a', opcionId: null }]);
    expect(estado.venceEn?.getTime()).toBe(vence.getTime() + 10_000);
  });
  it('no permite adelantar ni cambiar una respuesta confirmada', () => {
    const primero = avanzarTemporizador(payload, [], vence, inicio, { itemId: 'b', opcionId: 'v' });
    expect(primero.cambio).toBe(false);
    const respondido = avanzarTemporizador(payload, [], vence, inicio, {
      itemId: 'a',
      opcionId: 'v',
    });
    const repetir = avanzarTemporizador(
      payload,
      respondido.respuestas,
      respondido.venceEn,
      inicio,
      { itemId: 'a', opcionId: 'f' },
    );
    expect(repetir).toMatchObject({ cambio: false, respuestas: [{ itemId: 'a', opcionId: 'v' }] });
    const final = avanzarTemporizador(payload, repetir.respuestas, repetir.venceEn, inicio, {
      itemId: 'b',
      opcionId: 'f',
    });
    expect(final.venceEn).toBeNull();
    expect(final.respuestas).toHaveLength(2);
  });
});
