import {
  ErrorGeneracionInvalida,
  PaqueteCapacitacionIaSchema,
  z,
  type PaqueteCapacitacionIa,
} from '@apollo/schemas';
import type { AiGatewayRequest } from './ai-gateway.types';
import { generarPaquete } from './generacion';

const PDF = {
  materialId: 'f960ace8-2c60-43ea-b779-a6ef09f110da',
  extension: 'pdf',
  texto: 'Diapositiva 1: Bloquea la bomba.\nDiapositiva 2: Coloca el candado.',
  metadatos: { paginas: 2 },
};
const VIDEO = {
  materialId: 'c4bd0085-d10b-4021-9ced-790db9150c86',
  extension: 'mp4',
  texto: '[0-240s] Revisa el área antes de iniciar.',
  metadatos: { duracionSegundos: 240 },
};
const CURSOS = [
  ['PDF', [PDF]],
  ['video', [VIDEO]],
  ['PDF y video', [PDF, VIDEO]],
] as const;

type Solicitud = Omit<AiGatewayRequest, 'empresaId'>;
const instrucciones = (solicitud?: Solicitud) => solicitud?.messages[0]?.content ?? '';

/** Lee el ejemplo de las instrucciones, como lo hace la IA, y le pone los materiales del curso. */
function respuestaSegunEjemplo(solicitud: Solicitud, fuentes: readonly (typeof PDF)[]) {
  const texto = instrucciones(solicitud);
  const inicio = texto.indexOf('{"resumen"');
  let fin = texto.lastIndexOf('}');
  for (; fin > inicio; fin = texto.lastIndexOf('}', fin - 1)) {
    try {
      const paquete = JSON.parse(texto.slice(inicio, fin + 1)) as PaqueteCapacitacionIa;
      for (const capsula of paquete.capsulas) {
        const fuente = fuentes.find((f) => (f.extension === 'mp4') === !!capsula.video);
        if (fuente) capsula.materialId = fuente.materialId;
      }
      return paquete;
    } catch {
      // Sigue hasta encontrar el cierre del ejemplo.
    }
  }
  throw new Error('Las instrucciones no incluyen un ejemplo en JSON.');
}

function clavesDe(esquema: z.ZodTypeAny): string[] {
  if (esquema instanceof z.ZodObject)
    return Object.entries(esquema.shape as z.ZodRawShape).flatMap(([clave, valor]) => [
      clave,
      ...clavesDe(valor),
    ]);
  if (esquema instanceof z.ZodArray) return clavesDe(esquema.element as z.ZodTypeAny);
  if (esquema instanceof z.ZodOptional) return clavesDe(esquema.unwrap() as z.ZodTypeAny);
  if (esquema instanceof z.ZodEffects) return clavesDe(esquema.innerType() as z.ZodTypeAny);
  if (esquema instanceof z.ZodIntersection)
    return [
      ...clavesDe(esquema._def.left as z.ZodTypeAny),
      ...clavesDe(esquema._def.right as z.ZodTypeAny),
    ];
  return [];
}

describe('DEF-5028: formato del paquete de capacitación con IA', () => {
  it.each(CURSOS)(
    'el ejemplo de las instrucciones cumple la validación completa con %s',
    async (_, fuentes) => {
      const completar = jest.fn((solicitud: Solicitud) =>
        Promise.resolve(JSON.stringify(respuestaSegunEjemplo(solicitud, fuentes))),
      );

      const paquete = await generarPaquete(completar, [...fuentes]);

      expect(completar).toHaveBeenCalledTimes(1);
      expect(paquete.capsulas.map((capsula) => capsula.materialId)).toEqual(
        fuentes.map((fuente) => fuente.materialId),
      );
    },
  );

  it.each(['COMPLETO', 'PREGUNTAS', 'CAPSULAS'] as const)(
    'las instrucciones nombran todas las claves del esquema en modo %s',
    async (modo) => {
      const completar = jest
        .fn<Promise<string>, [Solicitud]>()
        .mockRejectedValue(new Error('sin red'));
      await expect(
        generarPaquete(completar, [PDF, VIDEO], modo, { capsulas: [], preguntas: [] }),
      ).rejects.toThrow('sin red');

      const texto = instrucciones(completar.mock.calls[0]?.[0]);
      // soloTexto lo decide el editor después de generar; la IA no debe enviarlo.
      const claves = clavesDe(PaqueteCapacitacionIaSchema).filter((clave) => clave !== 'soloTexto');
      expect(claves).toEqual(expect.arrayContaining(['questionText', 'correctOptionIds']));
      expect(claves.filter((clave) => !new RegExp(`\\b${clave}\\b`).test(texto))).toEqual([]);
      expect(texto).toContain('OPCION_UNICA');
      expect(texto).toContain('entre 180 y 300 segundos');
    },
  );

  it('el ejemplo solo muestra el tipo de cápsula que corresponde al material', async () => {
    const completar = jest
      .fn<Promise<string>, [Solicitud]>()
      .mockRejectedValue(new Error('sin red'));
    await expect(generarPaquete(completar, [PDF])).rejects.toThrow('sin red');

    const ejemplo = respuestaSegunEjemplo(completar.mock.calls[0]![0], [PDF]);
    expect(ejemplo.capsulas).toHaveLength(1);
    expect(ejemplo.capsulas[0]).toHaveProperty('diapositivas');
    expect(ejemplo.capsulas[0]).not.toHaveProperty('video');
  });

  it('el reintento envía la respuesta anterior con sus errores y acepta la corrección', async () => {
    let conOtrosNombres = '';
    const completar = jest.fn((solicitud: Solicitud) => {
      const paquete = respuestaSegunEjemplo(solicitud, [PDF]);
      if (completar.mock.calls.length > 1) return Promise.resolve(JSON.stringify(paquete));
      conOtrosNombres = JSON.stringify({
        ...paquete,
        capsulas: paquete.capsulas.map((capsula) => ({
          ...capsula,
          preguntas: [{ pregunta: '¿Qué se bloquea?', opciones: ['La bomba', 'La puerta'] }],
        })),
      });
      return Promise.resolve(conOtrosNombres);
    });
    const observarFallo = jest.fn();

    await generarPaquete(completar, [PDF], 'COMPLETO', undefined, observarFallo);

    expect(completar).toHaveBeenCalledTimes(2);
    const [anterior, correccion] = completar.mock.calls[1]![0].messages.slice(-2);
    expect(anterior).toEqual({ role: 'assistant', content: conOtrosNombres });
    expect(correccion?.role).toBe('user');
    expect(correccion?.content).toContain('capsulas.0.preguntas.0.questionText');
    expect(observarFallo).toHaveBeenCalledTimes(1);
    expect(observarFallo).toHaveBeenCalledWith(1, expect.any(Array));
  });

  it('una respuesta vacía no se reenvía y dos fallos terminan en error de formato', async () => {
    const completar = jest.fn<Promise<string>, [Solicitud]>().mockResolvedValue('  ');

    await expect(generarPaquete(completar, [PDF])).rejects.toBeInstanceOf(ErrorGeneracionInvalida);

    expect(completar).toHaveBeenCalledTimes(2);
    expect(completar.mock.calls[1]![0].messages.map(({ role }) => role)).toEqual([
      'system',
      'user',
      'user',
    ]);
  });
});
