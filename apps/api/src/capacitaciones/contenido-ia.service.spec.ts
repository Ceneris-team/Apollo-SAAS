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
  });

  it('valida la ficha y descuenta créditos de la empresa de la sesión', async () => {
    const ficha = {
      titulo: ' Inducción ',
      descripcion: 'Uso de EPP',
      categoria: 'SST',
      duracionMinutos: 30,
    };
    ai.completar.mockResolvedValue(JSON.stringify(ficha));
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).resolves.toEqual({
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
    ).resolves.toEqual({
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
});
