import { ContenidoIaService } from './contenido-ia.service';
import type { CreditosIaService } from '../limites/creditos-ia.service';

describe('Generación de fichas y créditos de IA', () => {
  const creditos = {
    consumir: jest.fn().mockResolvedValue({ id: 'consumo' }),
    devolver: jest.fn().mockResolvedValue(null),
  };
  const servicio = new ContenidoIaService(creditos as unknown as CreditosIaService);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.replaceProperty(process, 'env', {
      ...process.env,
      CAPACITACION_IA_URL: 'https://ia.example/v1/chat/completions',
      CAPACITACION_IA_MODELO: 'modelo',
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
    const respuesta = Response.json({ choices: [{ message: { content: JSON.stringify(ficha) } }] });
    jest.spyOn(global, 'fetch').mockResolvedValue(respuesta);
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).resolves.toEqual({
      ...ficha,
      titulo: 'Inducción',
      notaMinima: 11,
      intentos: 1,
    });
    expect(creditos.consumir).toHaveBeenCalledWith('empresa', 'GENERAR_CAPACITACION', {
      usuarioId: 'administrador',
    });
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('devuelve el consumo si la propuesta no pasa la validación tras reintentar', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => Response.json({ choices: [{ message: { content: '{}' } }] }));
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).rejects.toMatchObject({
      status: 502,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(creditos.devolver).toHaveBeenCalledWith('consumo');
  });

  it('reintenta una vez con los errores de Zod cuando la primera respuesta es inválida y logra recuperarse', async () => {
    const fichaValida = {
      titulo: 'Seguridad eléctrica',
      descripcion: 'Prevención de riesgos eléctricos',
      categoria: 'SST',
      duracionMinutos: 45,
    };
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({ ...fichaValida, duracionMinutos: 0 }),
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          choices: [{ message: { content: JSON.stringify(fichaValida) } }],
        }),
      );

    await expect(
      servicio.sugerir('empresa', 'administrador', 'Seguridad eléctrica'),
    ).resolves.toEqual({
      ...fichaValida,
      notaMinima: 11,
      intentos: 1,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const segundoCuerpo = JSON.parse((fetchSpy.mock.calls[1][1] as RequestInit).body as string) as {
      messages: { role: string; content: string }[];
    };
    expect(segundoCuerpo.messages.at(-1)?.content).toContain('duracionMinutos:');
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('no reintenta si el proveedor falla y devuelve el consumo', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(null, { status: 503 }));
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).rejects.toMatchObject({
      status: 502,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(creditos.devolver).toHaveBeenCalledWith('consumo');
  });

  it('guarda y devuelve la salida original de la IA para que el worker la valide después', async () => {
    const crudo = '{ "ficha": {}, salida incompleta';
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(Response.json({ choices: [{ message: { content: crudo } }] }));
    const guardar = jest.fn(async (json: string) => ({ id: 'previa', json }));
    await expect(
      servicio.previsualizarPropuesta('empresa', 'administrador', 'Trabajo en altura', guardar),
    ).resolves.toEqual({ id: 'previa', json: crudo });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith(crudo);
    expect(creditos.devolver).not.toHaveBeenCalled();
  });

  it('envía al proveedor el JSON original y los errores de Zod cuando el worker pide la corrección', async () => {
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(
        Response.json({ choices: [{ message: { content: '{"corregido":true}' } }] }),
      );
    await expect(servicio.corregirPropuesta('Altura', '{}', 'ficha: obligatoria')).resolves.toBe(
      '{"corregido":true}',
    );
    const { messages } = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string) as {
      messages: { role: string; content: string }[];
    };
    expect(messages).toContainEqual({ role: 'assistant', content: '{}' });
    expect(messages.at(-1)?.content).toContain('ficha: obligatoria');
    expect(creditos.consumir).not.toHaveBeenCalled();
  });
});
