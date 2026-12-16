import { comprobarEnlaceFoto, firmarFoto } from './enlace-foto';

describe('Enlaces temporales de fotos de identidad', () => {
  afterEach(() => jest.restoreAllMocks());

  it('solo es válido para su referencia original y vence a los 60 segundos', () => {
    const reloj = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const referencia = ['empresa', 'actor', 'trabajador', 'version', 'envio', 'selfie'];
    const token = firmarFoto(referencia);
    expect(() => comprobarEnlaceFoto(referencia, token)).not.toThrow();
    for (const [indice] of referencia.entries()) {
      const distinta = referencia.map((valor, i) => (i === indice ? 'distinto' : valor));
      expect(() => comprobarEnlaceFoto(distinta, token)).toThrow('venció o no es válido');
    }
    reloj.mockReturnValue(1_800_000_059_000);
    expect(() => comprobarEnlaceFoto(referencia, token)).not.toThrow();
    reloj.mockReturnValue(1_800_000_060_000);
    expect(() => comprobarEnlaceFoto(referencia, token)).toThrow('venció o no es válido');
  });
});
