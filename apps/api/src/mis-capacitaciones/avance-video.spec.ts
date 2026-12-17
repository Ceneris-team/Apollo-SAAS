import {
  MARGEN_SEG,
  SALDO_MAXIMO_SEG,
  saldoTrasAvance,
  segundoPermitido,
  validarAvance,
  type EstadoAvance,
} from './avance-video';

describe('HU45: validación del avance del video en el servidor', () => {
  const fragmento = { inicioSeg: 10, finSeg: 610 };
  const t0 = new Date('2026-12-10T15:00:00Z');
  const mas = (seg: number) => new Date(t0.getTime() + seg * 1000);
  const estado = (extra: Partial<EstadoAvance> = {}): EstadoAvance => ({
    segundoMaximo: 100,
    ultimoReporteEn: t0,
    completadaEn: null,
    saldoSeg: MARGEN_SEG,
    ...extra,
  });

  it('acepta el avance normal a velocidad 1×', () => {
    expect(validarAvance(estado(), fragmento, 110, mas(10))).toEqual({
      tipo: 'aceptado',
      segundoMaximo: 110,
      completada: false,
      cambio: true,
      saldoSeg: 13,
    });
  });

  it('CA2: rechaza saltar más de lo que permite el tiempo real', () => {
    expect(validarAvance(estado(), fragmento, 200, mas(10))).toEqual({
      tipo: 'rechazado',
      segundoMaximo: 100,
      saldoSeg: 13,
    });
  });

  it('CA2: rechaza marcar el final de golpe, aunque sea el primer reporte', () => {
    const inicial = estado({ segundoMaximo: 10, ultimoReporteEn: null });
    expect(validarAvance(inicial, fragmento, 610, t0).tipo).toBe('rechazado');
  });

  it('una pausa larga no da permiso para saltar: el intervalo tiene tope', () => {
    expect(segundoPermitido(estado(), mas(600))).toBeCloseTo(100 + SALDO_MAXIMO_SEG);
    expect(SALDO_MAXIMO_SEG).toBeCloseTo(30 * 1.1 + 2);
    expect(validarAvance(estado(), fragmento, 300, mas(600)).tipo).toBe('rechazado');
  });

  it('retroceder no baja el máximo ni cuenta como cambio', () => {
    expect(validarAvance(estado(), fragmento, 40, mas(5))).toEqual(
      expect.objectContaining({ tipo: 'aceptado', segundoMaximo: 100, cambio: false }),
    );
  });

  it('marca completada al llegar al final del fragmento', () => {
    const r = validarAvance(estado({ segundoMaximo: 600 }), fragmento, 610, mas(10));
    expect(r).toEqual(
      expect.objectContaining({ tipo: 'aceptado', segundoMaximo: 610, completada: true }),
    );
  });

  it('una cápsula completada se repasa libremente', () => {
    const hecho = estado({ segundoMaximo: 610, completadaEn: t0 });
    expect(validarAvance(hecho, fragmento, 50, mas(1))).toEqual(
      expect.objectContaining({ segundoMaximo: 610, completada: true, cambio: false }),
    );
  });

  it('rechaza posiciones fuera del fragmento o no numéricas', () => {
    expect(validarAvance(estado(), fragmento, 2, mas(10)).tipo).toBe('fuera_de_rango');
    expect(validarAvance(estado(), fragmento, 700, mas(10)).tipo).toBe('fuera_de_rango');
    expect(validarAvance(estado(), fragmento, Number.NaN, mas(10)).tipo).toBe('fuera_de_rango');
  });

  describe('APO-409: el margen se mide sobre el tiempo acumulado', () => {
    const corto = { inicioSeg: 0, finSeg: 20 };

    it('DEF-85 (CP-787): el primer reporte no da por visto un video corto sin reproducirlo', () => {
      const nuevo = estado({ segundoMaximo: 0, ultimoReporteEn: null, saldoSeg: 0 });
      expect(validarAvance(nuevo, corto, 20, t0)).toEqual({
        tipo: 'rechazado',
        segundoMaximo: 0,
        saldoSeg: MARGEN_SEG,
      });
      // Solo la holgura de red.
      expect(validarAvance(nuevo, corto, MARGEN_SEG, t0).tipo).toBe('aceptado');
    });

    it('el reporte sin avance arranca el reloj y luego cuenta lo reproducido', () => {
      const nuevo = estado({ segundoMaximo: 0, ultimoReporteEn: null, saldoSeg: 0 });
      const arranque = validarAvance(nuevo, corto, 0, t0);
      expect(arranque).toEqual(expect.objectContaining({ cambio: false, saldoSeg: MARGEN_SEG }));
      const enMarcha = estado({ segundoMaximo: 0, ultimoReporteEn: t0, saldoSeg: MARGEN_SEG });
      expect(validarAvance(enMarcha, corto, 10, mas(10))).toEqual(
        expect.objectContaining({ tipo: 'aceptado', segundoMaximo: 10 }),
      );
    });

    it('DEF-84 (CP-788): 300 reportes en 11,5 s no completan un video de 10 min', () => {
      const largo = { inicioSeg: 0, finSeg: 600 };
      let e = estado({ segundoMaximo: 0, ultimoReporteEn: t0, saldoSeg: MARGEN_SEG });
      for (let i = 1; i <= 300; i++) {
        const ahora = mas((11.5 * i) / 300);
        const r = validarAvance(e, largo, i * 2, ahora);
        if (r.tipo === 'fuera_de_rango') throw new Error('fuera de rango');
        e =
          r.tipo === 'aceptado'
            ? {
                ...e,
                segundoMaximo: r.segundoMaximo,
                ultimoReporteEn: ahora,
                saldoSeg: saldoTrasAvance(r.saldoSeg, e.segundoMaximo, r.segundoMaximo),
              }
            : { ...e, ultimoReporteEn: ahora, saldoSeg: r.saldoSeg };
      }
      // Lo reconocido no pasa del tiempo real (con holgura) más el margen inicial.
      expect(e.segundoMaximo).toBeLessThanOrEqual(11.5 * 1.1 + MARGEN_SEG);
    });

    it('el saldo no utilizado se conserva, con tope', () => {
      const e = estado({ saldoSeg: 5 });
      expect(segundoPermitido(e, mas(10))).toBeCloseTo(100 + 5 + 11);
      expect(segundoPermitido(estado({ saldoSeg: 500 }), mas(0))).toBeCloseTo(
        100 + SALDO_MAXIMO_SEG,
      );
      expect(saldoTrasAvance(13, 100, 110)).toBeCloseTo(3);
      expect(saldoTrasAvance(13, 100, 90)).toBe(13);
    });
  });
});
