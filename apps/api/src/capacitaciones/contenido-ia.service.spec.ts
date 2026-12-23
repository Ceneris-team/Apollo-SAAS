import { ContenidoIaService } from './contenido-ia.service';
import type { CreditosIaService } from '../limites/creditos-ia.service';
import type { AiGatewayService } from '../ai-gateway/ai-gateway.service';

describe('Generación de fichas y créditos de IA', () => {
  const creditos = {
    consumir: jest.fn().mockResolvedValue({ id: 'consumo' }),
    devolver: jest.fn().mockResolvedValue(null),
  };
  const ai = { completar: jest.fn() };
  const servicio = new ContenidoIaService(
    creditos as unknown as CreditosIaService,
    ai as unknown as AiGatewayService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    ai.completar.mockReset();
    jest.replaceProperty(process, 'env', {
      ...process.env,
      CAPACITACION_IA_URL: undefined,
      CAPACITACION_IA_MODELO: undefined,
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it('valida la ficha y descuenta créditos de la empresa de la sesión', async () => {
    const ficha = {
      titulo: ' Inducción ',
      descripcion: 'Uso de EPP',
      categoria: 'SST',
      duracionMinutos: 30,
    };
    ai.completar.mockResolvedValue(JSON.stringify(ficha));
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).resolves.toMatchObject({
      ...ficha,
      titulo: 'Inducción',
      notaMinima: 11,
      intentos: 1,
    });
    expect(creditos.consumir).toHaveBeenCalledWith('empresa', 'GENERAR_CAPACITACION', {
      usuarioId: 'administrador',
    });
    expect(ai.completar).toHaveBeenCalledWith(
      expect.objectContaining({
        empresaId: 'empresa',
        usuarioId: 'administrador',
        operacion: 'GENERAR_CAPACITACION',
        maxTokens: 800,
      }),
    );
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('devuelve el consumo si la propuesta no pasa la validación tras reintentar', async () => {
    ai.completar.mockResolvedValue('{}');
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).rejects.toMatchObject({
      status: 502,
    });
    expect(ai.completar).toHaveBeenCalledTimes(2);
    expect(creditos.devolver).toHaveBeenCalledWith('consumo');
  });

  it('reintenta una vez con los errores de Zod cuando la primera respuesta es inválida y logra recuperarse', async () => {
    const fichaValida = {
      titulo: 'Seguridad eléctrica',
      descripcion: 'Prevención de riesgos eléctricos',
      categoria: 'SST',
      duracionMinutos: 45,
    };
    ai.completar
      .mockResolvedValueOnce(JSON.stringify({ ...fichaValida, duracionMinutos: 0 }))
      .mockResolvedValueOnce(JSON.stringify(fichaValida));

    await expect(
      servicio.sugerir('empresa', 'administrador', 'Seguridad eléctrica'),
    ).resolves.toMatchObject({
      ...fichaValida,
      notaMinima: 11,
      intentos: 1,
    });
    expect(ai.completar).toHaveBeenCalledTimes(2);
    expect(ai.completar.mock.calls[1][0].messages.at(-1)?.content).toContain('duracionMinutos:');
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('no reintenta si el proveedor falla y devuelve el consumo', async () => {
    ai.completar.mockRejectedValue(new Error('provider failure'));
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).rejects.toMatchObject({
      status: 502,
    });
    expect(ai.completar).toHaveBeenCalledTimes(1);
    expect(creditos.devolver).toHaveBeenCalledWith('consumo');
  });

  it('guarda y devuelve la salida original de la IA para que el worker la valide después', async () => {
    const crudo = '{ "ficha": {}, salida incompleta';
    ai.completar.mockResolvedValue(crudo);
    const guardar = jest.fn(async (json: string) => ({ id: 'previa', json }));
    await expect(
      servicio.previsualizarPropuesta('empresa', 'administrador', 'Trabajo en altura', guardar),
    ).resolves.toEqual({ id: 'previa', json: crudo });
    expect(ai.completar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith(crudo);
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('DEF-120: ignores legacy direct-provider variables and uses AiGateway', async () => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      CAPACITACION_IA_URL: 'https://direct.example',
      CAPACITACION_IA_MODELO: 'otro-modelo',
      AI_GATEWAY_MODEL_ID: 'gateway-model',
    });
    ai.completar.mockResolvedValue('{ "ficha": {} }');
    const propuestaId = 'c56e98ad-a2ce-4aed-bdd3-8ac7dab00003';

    await servicio.previsualizarPropuesta(
      'empresa',
      'administrador',
      'Trabajo seguro',
      async (json) => json,
      propuestaId,
    );

    expect(ai.completar).toHaveBeenCalledWith(
      expect.objectContaining({
        empresaId: 'empresa',
        usuarioId: 'administrador',
        propuestaId,
        operacion: 'GENERAR_CAPACITACION',
      }),
    );
  });

  it('envía al proveedor el JSON original y los errores de Zod cuando el worker pide la corrección', async () => {
    ai.completar.mockResolvedValue('{"corregido":true}');
    await expect(
      servicio.corregirPropuesta('empresa', 'administrador', 'Altura', '{}', 'ficha: obligatoria'),
    ).resolves.toBe('{"corregido":true}');
    const { messages } = ai.completar.mock.calls[0][0];
    expect(messages).toContainEqual({ role: 'assistant', content: '{}' });
    expect(messages.at(-1)?.content).toContain('ficha: obligatoria');
    expect(creditos.consumir).not.toHaveBeenCalled();
  });
});
