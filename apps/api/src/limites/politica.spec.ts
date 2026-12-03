import {
  CODIGO_LIMITE_ALCANZADO,
  creditosDelPeriodo,
  disponible,
  type EstadoLimite,
  formatoBytes,
  LimiteAlcanzadoException,
  mensajeBloqueo,
  periodoIa,
  textoAviso,
  umbralAlcanzado,
} from './politica';

const estado = (o: Partial<EstadoLimite> = {}): EstadoLimite => ({
  recurso: 'USUARIOS',
  uso: 250n,
  limite: 250n,
  ciclo: '250',
  plan: 'Estándar',
  ...o,
});

describe('HU-03 política de límites', () => {
  it('detecta el umbral más alto alcanzado (80 % y 100 %)', () => {
    expect(umbralAlcanzado(199n, 250n)).toBeNull();
    expect(umbralAlcanzado(200n, 250n)).toBe(80);
    expect(umbralAlcanzado(249n, 250n)).toBe(80);
    expect(umbralAlcanzado(250n, 250n)).toBe(100);
    // El límite pudo bajar por debajo del uso.
    expect(umbralAlcanzado(300n, 250n)).toBe(100);
  });

  it('calcula el periodo de la billetera en hora de Perú', () => {
    const ahora = new Date('2026-12-02T15:00:00Z');
    expect(periodoIa('MENSUAL', ahora)).toBe('2026-12');
    expect(periodoIa('DIARIO', ahora)).toBe('2026-12-02');
    expect(periodoIa('SEMANAL', ahora)).toBe('2026-W49');
    // 23:30 del 30 de noviembre en Lima todavía es noviembre.
    expect(periodoIa('MENSUAL', new Date('2026-12-01T04:30:00Z'))).toBe('2026-11');
    // El 1 de enero de 2027 (viernes) pertenece a la última semana ISO de 2026.
    expect(periodoIa('SEMANAL', new Date('2027-01-01T15:00:00Z'))).toBe('2026-W53');
  });

  it('prorratea los créditos mensuales del plan', () => {
    expect(creditosDelPeriodo(750, 'MENSUAL')).toBe(750);
    expect(creditosDelPeriodo(750, 'SEMANAL')).toBe(175);
    expect(creditosDelPeriodo(750, 'DIARIO')).toBe(25);
  });

  it('formatea bytes en MB o GB (1 GB = 1 000 000 000 bytes)', () => {
    expect(formatoBytes(50_000_000_000n)).toBe('50 GB');
    expect(formatoBytes(1_500_000_000)).toBe('1.5 GB');
    expect(formatoBytes(250_000_000)).toBe('250 MB');
  });

  it('nunca informa disponible negativo', () => {
    expect(disponible({ uso: 300n, limite: 250n })).toBe(0n);
    expect(disponible({ uso: 240n, limite: 250n })).toBe(10n);
  });

  it('explica el bloqueo según el recurso', () => {
    expect(mensajeBloqueo(estado(), 1n)).toBe(
      'Tu empresa alcanzó el límite de 250 usuarios activos del plan Estándar. Desactiva usuarios o solicita ampliar el plan.',
    );
    expect(mensajeBloqueo(estado({ uso: 240n }), 40n)).toBe(
      'Esta carga crearía 40 usuarios, pero tu plan Estándar solo admite 10 más (240 de 250 usuarios activos).',
    );
    expect(
      mensajeBloqueo(
        estado({ recurso: 'ALMACENAMIENTO', uso: 48_800_000_000n, limite: 50_000_000_000n }),
        2_000_000_000n,
      ),
    ).toBe(
      'El archivo no cabe en el almacenamiento de tu empresa: quedan 1.2 GB libres de 50 GB del plan Estándar.',
    );
    expect(mensajeBloqueo(estado({ recurso: 'CREDITOS_IA', uso: 3745n, limite: 3750n }), 10n)).toBe(
      'Tu empresa no tiene créditos de IA suficientes: quedan 5 de 3,750 en este periodo y la operación cuesta 10.',
    );
  });

  it('arma el texto del aviso del 80 % y del 100 %', () => {
    expect(textoAviso(estado({ uso: 200n }), 80)).toEqual({
      titulo: 'Tu empresa usa el 80 % de su límite de usuarios activos',
      mensaje:
        'Van 200 de 250 del plan Estándar. Al llegar al 100 % se bloquearán nuevas acciones.',
    });
    expect(textoAviso(estado(), 100).titulo).toBe(
      'Tu empresa alcanzó su límite de usuarios activos',
    );
  });

  it('responde 409 con código, recurso, uso y límite', () => {
    const e = new LimiteAlcanzadoException(
      estado({ recurso: 'ALMACENAMIENTO', uso: 10n, limite: 50_000_000_000n }),
      1n,
    );
    expect(e.getStatus()).toBe(409);
    expect(e.getResponse()).toMatchObject({
      codigo: CODIGO_LIMITE_ALCANZADO,
      recurso: 'ALMACENAMIENTO',
      uso: 10,
      limite: 50_000_000_000,
    });
    expect(e.message).toContain('almacenamiento');
  });
});
