import { contenidoCapsula, MSJ_INICIO_FIN, MSJ_PPT_SIN_TOTAL, validarOrden } from './politica';

const video = {
  extension: 'mp4',
  estado: 'LISTO',
  metadatos: { formato: 'MP4', duracionSegundos: 120.5 },
};
const pdf = { extension: 'pdf', estado: 'LISTO', metadatos: { formato: 'PDF', paginas: 12 } };
const ppt = {
  extension: 'ppt',
  estado: 'LISTO',
  metadatos: { formato: 'PPT', estructuraValidada: true },
};

describe('HU19: contenido de la cápsula', () => {
  it('sin rango toma el video completo', () => {
    expect(contenidoCapsula('VIDEO', video, {})).toEqual({ inicioSeg: 0, finSeg: 120.5 });
  });
  it('acepta un fragmento válido de video', () => {
    expect(contenidoCapsula('VIDEO', video, { inicioSeg: 10, finSeg: 40 })).toEqual({
      inicioSeg: 10,
      finSeg: 40,
    });
  });
  it.each([
    [{ inicioSeg: 0, finSeg: 121 }],
    [{ inicioSeg: 50, finSeg: 40 }],
    [{ inicioSeg: 10, finSeg: 12 }],
    [{ desde: 1 }],
  ])('rechaza el rango de video %j', (r) => {
    expect(() => contenidoCapsula('VIDEO', video, r)).toThrow();
  });
  it('un video más corto que el mínimo se usa completo', () => {
    expect(contenidoCapsula('VIDEO', { ...video, metadatos: { duracionSegundos: 3 } }, {})).toEqual(
      { inicioSeg: 0, finSeg: 3 },
    );
  });
  it('sin rango toma todas las páginas del PDF', () => {
    expect(contenidoCapsula('DIAPOSITIVAS', pdf, {})).toEqual({ desde: 1, hasta: 12 });
  });
  it.each([[{ desde: 5, hasta: 13 }], [{ desde: 6, hasta: 5 }], [{ inicioSeg: 1 }]])(
    'rechaza el rango de diapositivas %j',
    (r) => {
      expect(() => contenidoCapsula('DIAPOSITIVAS', pdf, r)).toThrow();
    },
  );
  it('OBS-27: en PPT sin conteo solo se admite la presentación completa', () => {
    expect(contenidoCapsula('DIAPOSITIVAS', ppt, {})).toEqual({ desde: 1, hasta: null });
    expect(contenidoCapsula('DIAPOSITIVAS', ppt, { desde: 1 })).toEqual({ desde: 1, hasta: null });
    for (const r of [{ desde: 999 }, { desde: 3 }, { desde: 3, hasta: 8 }, { desde: 1, hasta: 4 }])
      expect(() => contenidoCapsula('DIAPOSITIVAS', ppt, r)).toThrow(MSJ_PPT_SIN_TOTAL);
  });
  it('OBS-27: con el PPT ya contado se valida contra su total', () => {
    const contado = { ...ppt, metadatos: { ...ppt.metadatos, diapositivas: 10 } };
    expect(contenidoCapsula('DIAPOSITIVAS', contado, { desde: 3, hasta: 8 })).toEqual({
      desde: 3,
      hasta: 8,
    });
    expect(() => contenidoCapsula('DIAPOSITIVAS', contado, { desde: 999 })).toThrow(
      'solo tiene 10 diapositivas',
    );
  });
  it('OBS-26: inicio mayor que el fin se informa como orden invertido', () => {
    expect(() => contenidoCapsula('VIDEO', video, { inicioSeg: 70, finSeg: 10 })).toThrow(
      MSJ_INICIO_FIN,
    );
    expect(() => contenidoCapsula('VIDEO', video, { inicioSeg: 10, finSeg: 10 })).toThrow(
      MSJ_INICIO_FIN,
    );
    expect(() => contenidoCapsula('VIDEO', video, { inicioSeg: 10, finSeg: 12 })).toThrow(
      'al menos 5 segundos',
    );
  });
  it('exige material listo y del formato del tipo', () => {
    expect(() => contenidoCapsula('VIDEO', { ...video, estado: 'PROCESANDO' }, {})).toThrow(
      'no está listo',
    );
    expect(() => contenidoCapsula('VIDEO', pdf, {})).toThrow('MP4 o MOV');
    expect(() => contenidoCapsula('DIAPOSITIVAS', video, {})).toThrow('PDF, PPT o PPTX');
    expect(() => contenidoCapsula('VIDEO', null, {})).toThrow('Selecciona el material');
  });
  it('el juego no usa material ni rango', () => {
    expect(contenidoCapsula('JUEGO', null, {})).toEqual({});
    expect(() => contenidoCapsula('JUEGO', video, {})).toThrow();
    expect(() => contenidoCapsula('JUEGO', null, { desde: 1 })).toThrow();
  });
});

describe('HU19: validación del nuevo orden', () => {
  it('acepta una permutación exacta', () => {
    expect(() => validarOrden(['a', 'b', 'c'], ['c', 'a', 'b'])).not.toThrow();
  });
  it.each([[['a', 'b']], [['a', 'b', 'b']], [['a', 'b', 'x']], [['a', 'b', 'c', 'd']]])(
    'rechaza %j',
    (ids) => {
      expect(() => validarOrden(['a', 'b', 'c'], ids)).toThrow();
    },
  );
});
