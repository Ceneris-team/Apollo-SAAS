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

  it('devuelve el consumo si la propuesta no pasa la validación', async () => {
    const respuesta = Response.json({ choices: [{ message: { content: '{}' } }] });
    jest.spyOn(global, 'fetch').mockResolvedValue(respuesta);
    await expect(servicio.sugerir('empresa', 'administrador', 'Inducción')).rejects.toMatchObject({
      status: 502,
    });
    expect(creditos.devolver).toHaveBeenCalledWith('consumo');
  });
});
