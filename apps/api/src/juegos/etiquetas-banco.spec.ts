import {
  extraerEtiquetasImagen,
  LIMITE_SUGERENCIAS_BANCO,
  normalizarTextoEtiquetas,
  sugerirImagenesConCoincidencia,
  sugerirImagenesPorEtiquetas,
  type CandidatoImagenBanco,
} from './etiquetas-banco';

describe('HU-32 · extracción y búsqueda de imágenes del banco por etiquetas', () => {
  it('DEF-5023: frases con determinantes y objetos mantienen todos los términos buscables', () => {
    expect(normalizarTextoEtiquetas('foto de la pantalla')).toEqual(['pantalla']);
    expect(normalizarTextoEtiquetas('Foto de un nivel')).toEqual(['nivel']);

    const banco: CandidatoImagenBanco[] = [
      {
        id: 'nivel',
        nombreOriginal: 'nivel-burbuja.webp',
        descripcion: 'Nivel láser sobre una mesa',
        etiquetas: ['nivel', 'láser', 'mesa'],
        creadoEn: new Date(0),
      },
      {
        id: 'pantalla',
        nombreOriginal: 'pantalla-control.webp',
        descripcion: 'Pantalla de control industrial',
        etiquetas: ['pantalla', 'control'],
        creadoEn: new Date(0),
      },
    ];
    expect(sugerirImagenesConCoincidencia(banco, 'Foto de la pantalla')[0]).toMatchObject({
      imagen: { id: 'pantalla' },
      coincidencia: true,
    });
    expect(sugerirImagenesConCoincidencia(banco, 'foto de un nivel')[0]).toMatchObject({
      imagen: { id: 'nivel' },
      coincidencia: true,
    });

    expect(normalizarTextoEtiquetas('nivel láser')).toEqual(['laser']);
    expect(normalizarTextoEtiquetas('la pantalla')).toEqual(['pantalla']);

    expect(sugerirImagenesConCoincidencia(banco, 'nivel láser')[0]).toMatchObject({
      imagen: { id: 'nivel' },
      coincidencia: true,
    });
    expect(sugerirImagenesConCoincidencia(banco, 'la pantalla')[0]).toMatchObject({
      imagen: { id: 'pantalla' },
      coincidencia: true,
    });
  });

  it.each(['nivel', 'pantalla', 'modulo', 'capsula', 'juego', 'puesto', 'paso'])(
    'DEF-251: una etiqueta antigua «%s» sigue siendo buscable',
    (etiqueta) => {
      const foto = {
        id: 'foto-antigua',
        nombreOriginal: 'IMG_123456.webp',
        descripcion: `Foto técnica para ${etiqueta}`,
        etiquetas: [etiqueta],
        creadoEn: new Date(0),
      };
      const sugerencias = sugerirImagenesConCoincidencia([foto], etiqueta);
      expect(sugerencias[0]).toEqual({ imagen: foto, coincidencia: true });
      expect(
        extraerEtiquetasImagen({ descripcion: foto.descripcion, etiquetasPrevias: foto.etiquetas }),
      ).toContain(etiqueta);
    },
  );

  it.each([
    ['nivel', 'Nivel de burbuja sobre una viga'],
    ['modulo', 'Módulo de control'],
    ['cápsula', 'Cápsula de protección'],
    ['pantalla', 'Pantalla de la máquina'],
  ])('DEF-251: encuentra %s en fotos antiguas entre seis sugerencias', (consulta, descripcion) => {
    const etiqueta = descripcion.split(' ')[0].toLowerCase();
    const historica = {
      id: 'historica',
      nombreOriginal: 'IMG_123456.webp',
      descripcion,
      etiquetas: ['seguridad'],
      creadoEn: new Date(0),
    };
    const banco = [
      historica,
      ...Array.from({ length: 7 }, (_, indice) => ({
        ...historica,
        id: `otra-${indice}`,
        descripcion: 'Casco de seguridad',
        creadoEn: new Date(indice + 1),
      })),
    ];
    const sugerencias = sugerirImagenesConCoincidencia(banco, consulta);
    expect(sugerencias).toHaveLength(6);
    expect(sugerencias[0]).toEqual({ imagen: historica, coincidencia: true });
    expect(extraerEtiquetasImagen({ descripcion })).toContain(etiqueta);
    expect(extraerEtiquetasImagen({ nombreOriginal: `${etiqueta}-industrial.webp` })).toContain(
      etiqueta,
    );
  });

  it('DEF-251: admite una palabra de relleno explícita y conserva el filtro en frases', () => {
    const foto = {
      id: 'paso',
      nombreOriginal: 'IMG_20261223.webp',
      descripcion: 'Paso de acceso',
      etiquetas: ['acceso'],
      creadoEn: new Date(0),
    };
    expect(sugerirImagenesConCoincidencia([foto], 'Paso')[0].coincidencia).toBe(true);
    for (const consulta of ['paso con foto', 'IMG_20261223', '20261223', 'volcán']) {
      expect(sugerirImagenesConCoincidencia([foto], consulta)[0].coincidencia).toBe(false);
    }
  });

  it.each([
    ['puesto de vigilancia', 'Puesto de control'],
    ['puestos', 'Puesto de control'],
    ['los puestos de vigilancia', 'Puesto de control'],
    ['pasos', 'Señal de paso'],
    ['el paso', 'Señal de paso'],
    ['el paso', 'Señales de pasos'],
    ['foto de un puesto', 'Puesto de control'],
    ['imagen de un paso', 'Señal de paso'],
    ['objeto', 'Caída de objetos'],
    ['objetos', 'Objeto en la ruta'],
    ['foto de un nivel', 'Nivel de burbuja'],
    ['foto de la cápsula', 'Cápsula de protección'],
    ['foto de una pantalla', 'Pantalla de la máquina'],
  ])('DEF-260: «%s» encuentra «%s» entre las seis sugerencias', (consulta, descripcion) => {
    const historica = {
      id: 'historica',
      nombreOriginal: 'IMG_123456.webp',
      descripcion,
      etiquetas: ['seguridad'],
      creadoEn: new Date(0),
    };
    const banco = [
      historica,
      ...Array.from({ length: 7 }, (_, indice) => ({
        ...historica,
        id: `otra-${indice}`,
        descripcion: 'Montacargas en almacén',
        creadoEn: new Date(indice + 1),
      })),
    ];
    const sugerencias = sugerirImagenesConCoincidencia(banco, consulta);
    expect(sugerencias).toHaveLength(6);
    expect(sugerencias[0]).toEqual({ imagen: historica, coincidencia: true });
    expect(sugerencias.slice(1).every(({ coincidencia }) => !coincidencia)).toBe(true);
  });

  it.each([
    ['Nivel de aceite', 'aceite'],
    ['Puesto de control', 'control'],
    ['Módulo de baterías', 'baterías'],
    ['Válvula de aceite', 'aceite'],
  ])('DEF-282: prioriza «%s» sobre siete imágenes más nuevas', (consulta, etiqueta) => {
    const original: CandidatoImagenBanco = {
      id: 'exacta',
      nombreOriginal: 'IMG_123456.webp',
      descripcion: consulta,
      etiquetas: [etiqueta],
      creadoEn: new Date(0),
    };
    const banco = [
      original,
      ...Array.from({ length: 7 }, (_, indice) => ({
        ...original,
        id: `otra-${indice}`,
        descripcion: indice === 0 ? `${consulta} en taller` : `Equipo industrial de ${etiqueta}`,
        creadoEn: new Date(indice + 1),
      })),
    ];
    const sugeridas = sugerirImagenesConCoincidencia(banco, consulta.toUpperCase());
    expect(sugeridas).toHaveLength(6);
    expect(sugeridas[0]).toEqual({ imagen: original, coincidencia: true });
    expect(sugeridas.every(({ coincidencia }) => coincidencia)).toBe(true);
  });

  it('DEF-282: las etiquetas de objeto distinguen la imagen aun cuando la consulta no es literal', () => {
    const imagenes = [
      { id: 'nivel', descripcion: 'Nivel del aceite hidráulico' },
      { id: 'bomba', descripcion: 'Bomba de aceite hidráulico' },
    ].map((imagen, indice) => ({
      ...imagen,
      nombreOriginal: 'IMG_123456.webp',
      etiquetas: ['aceite'],
      creadoEn: new Date(indice),
    }));
    expect(sugerirImagenesPorEtiquetas(imagenes, 'niveles de aceite')[0].id).toBe('nivel');
  });

  it('DEF-260 y DEF-222: conserva el ranking principal y excluye el relleno de la IA', () => {
    const imagenes = [
      'Puesto de control',
      'Señal de paso',
      'Extintor portátil',
      'Usa el equipo',
    ].map((descripcion, indice) => ({
      id: String(indice),
      nombreOriginal: 'IMG_123456.webp',
      descripcion,
      etiquetas: [],
      creadoEn: new Date(indice),
    }));

    const relevante = sugerirImagenesConCoincidencia(imagenes, 'Puesto de extintor');
    expect(
      relevante.filter(({ coincidencia }) => coincidencia).map(({ imagen }) => imagen.id),
    ).toEqual(['2']);

    for (const descripcion of [
      'Usa el extintor y registra el paso en el procedimiento de evacuación',
      'Usa el extintor y registra los pasos en el procedimiento de evacuación',
      'Usa la máscara y registra el paso en el procedimiento de evacuación',
    ]) {
      const resultado = sugerirImagenesConCoincidencia(imagenes, descripcion);
      const ids = resultado
        .filter(({ coincidencia }) => coincidencia)
        .map(({ imagen }) => imagen.id);
      expect(ids).toEqual(descripcion.includes('extintor') ? ['2'] : []);
    }
  });

  it('normaliza textos en español quitando tildes, stopwords, números y duplicados', () => {
    expect(
      normalizarTextoEtiquetas('Foto de señalización eléctrica para tablero 123 con candado rojo'),
    ).toEqual(['senalizacion', 'electrica', 'tablero', 'candado', 'rojo']);
  });

  it('DEF-226: extrae etiquetas legibles con tildes/ñ y descarta códigos de cámara del nombre de archivo', () => {
    expect(
      extraerEtiquetasImagen({
        descripcion: 'Guantes dieléctricos aislantes para protección contra riesgo químico',
        nombreOriginal: 'PXL_20261223_DSC0045_Screenshot_IMG20261223_guantes_aislantes.webp',
        etiquetasPrevias: ['epp', 'guantes', 'quimico', 'pxl', 'dsc'],
      }),
    ).toEqual(['epp', 'guantes', 'químico', 'dieléctricos', 'aislantes', 'protección', 'riesgo']);
  });

  it('sugiere exactamente las 6 imágenes más parecidas ordenadas por relevancia de etiquetas', () => {
    const base = new Date('2026-12-23T10:00:00Z').getTime();
    const banco: CandidatoImagenBanco[] = [
      {
        id: 'img-1',
        nombreOriginal: 'extintor.webp',
        descripcion: 'Extintor de CO2',
        etiquetas: ['extintor', 'incendio'],
        creadoEn: new Date(base + 1000),
      },
      {
        id: 'img-2',
        nombreOriginal: 'tablero-candado.webp',
        descripcion: 'Tablero eléctrico principal con candado',
        etiquetas: ['tablero', 'eléctrico', 'principal', 'candado'],
        creadoEn: new Date(base + 2000),
      },
      {
        id: 'img-3',
        nombreOriginal: 'casco.webp',
        descripcion: 'Casco dieléctrico',
        etiquetas: ['casco', 'dieléctrico'],
        creadoEn: new Date(base + 3000),
      },
      {
        id: 'img-4',
        nombreOriginal: 'tablero-simple.webp',
        descripcion: 'Tablero eléctrico abierto',
        etiquetas: ['tablero', 'eléctrico', 'abierto'],
        creadoEn: new Date(base + 4000),
      },
      {
        id: 'img-5',
        nombreOriginal: 'candado-rojo.webp',
        descripcion: 'Candado rojo de bloqueo',
        etiquetas: ['candado', 'rojo', 'bloqueo'],
        creadoEn: new Date(base + 5000),
      },
      {
        id: 'img-6',
        nombreOriginal: 'guantes.webp',
        descripcion: 'Guantes de seguridad',
        etiquetas: ['guantes', 'seguridad'],
        creadoEn: new Date(base + 6000),
      },
      {
        id: 'img-7',
        nombreOriginal: 'electrica.webp',
        descripcion: 'Señalización eléctrica',
        // Simula imagen histórica sin etiquetas guardadas (backfill desde descripción).
        etiquetas: [],
        creadoEn: new Date(base + 7000),
      },
      {
        id: 'img-8',
        nombreOriginal: 'botas.webp',
        descripcion: 'Botas punta de acero',
        etiquetas: ['botas', 'punta', 'acero'],
        creadoEn: new Date(base + 8000),
      },
      {
        id: 'img-9',
        nombreOriginal: 'arnes.webp',
        descripcion: 'Arnés de altura',
        etiquetas: ['arnés', 'altura'],
        creadoEn: new Date(base + 9000),
      },
    ];

    const sugeridas = sugerirImagenesPorEtiquetas(
      banco,
      'Foto de un tablero eléctrico con candado de bloqueo',
    );

    expect(sugeridas).toHaveLength(LIMITE_SUGERENCIAS_BANCO);
    expect(sugeridas[0].id).toBe('img-2');
    expect(new Set([sugeridas[1].id, sugeridas[2].id])).toEqual(new Set(['img-4', 'img-5']));
  });

  it('DEF-222: ignora palabras de relleno de descripciones IA y prioriza el objeto pedido frente a frases repetidas', () => {
    const base = new Date('2026-12-24T10:00:00Z').getTime();
    const banco: CandidatoImagenBanco[] = [
      {
        id: 'tablero-real',
        nombreOriginal: 'tablero.webp',
        descripcion: 'Tablero principal de la subestación',
        etiquetas: ['tablero', 'principal', 'subestación'],
        creadoEn: new Date(base + 1000),
      },
      ...['manguera', 'montacargas', 'lentes', 'botas', 'arnés', 'escalera'].map((objeto, i) => ({
        id: `relleno-${i}`,
        nombreOriginal: `${objeto}.webp`,
        descripcion: `${objeto} industrial; se usa en el paso de verificación`,
        etiquetas: [objeto, 'industrial', 'usa', 'paso', 'verificación'],
        creadoEn: new Date(base + 2000 + i * 1000),
      })),
    ];

    const sugeridas = sugerirImagenesPorEtiquetas(
      banco,
      'Foto del tablero con el candado puesto; se usa en el paso de verificación',
    );

    expect(sugeridas[0].id).toBe('tablero-real');
  });

  it('DEF-222 y OBS-162: con IDF la palabra específica (extintor) gana sobre una repetida (trabajador) aunque sea más antigua', () => {
    const base = new Date('2026-12-24T10:00:00Z').getTime();
    const banco: CandidatoImagenBanco[] = [
      {
        id: 'extintor-pqs',
        nombreOriginal: 'extintor.webp',
        descripcion: 'Extintor de polvo químico seco colgado en la pared',
        etiquetas: ['extintor', 'polvo', 'químico', 'seco', 'colgado', 'pared'],
        creadoEn: new Date(base + 1000),
      },
      ...[
        'amoladora',
        'respirador',
        'escalera',
        'taladro',
        'soldadora',
        'carretilla',
        'compresor',
      ].map((herramienta, i) => ({
        id: `trabajador-${i}`,
        nombreOriginal: `trabajador-${herramienta}.webp`,
        descripcion: `Trabajador usando ${herramienta} en taller`,
        etiquetas: ['trabajador', herramienta, 'taller'],
        creadoEn: new Date(base + 2000 + i * 1000),
      })),
    ];

    const sugeridas = sugerirImagenesPorEtiquetas(banco, 'Trabajador usando un extintor');

    expect(sugeridas[0].id).toBe('extintor-pqs');
  });

  it('OBS-162: relaciona plurales cortos de 3 letras (gas/gases, luz/luces)', () => {
    const base = new Date('2026-12-24T10:00:00Z').getTime();
    const banco: CandidatoImagenBanco[] = [
      {
        id: 'gases',
        nombreOriginal: 'detector.webp',
        descripcion: 'Detector de gases tóxicos',
        etiquetas: ['detector', 'gases', 'tóxicos'],
        creadoEn: new Date(base + 1000),
      },
      {
        id: 'luces',
        nombreOriginal: 'emergencia.webp',
        descripcion: 'Luces de emergencia en pasillo',
        etiquetas: ['luces', 'emergencia', 'pasillo'],
        creadoEn: new Date(base + 2000),
      },
      {
        id: 'otra',
        nombreOriginal: 'cono.webp',
        descripcion: 'Cono vial reflectivo',
        etiquetas: ['cono', 'vial', 'reflectivo'],
        creadoEn: new Date(base + 3000),
      },
    ];

    const paraGas = sugerirImagenesConCoincidencia(banco, 'Fuga de gas en tubería');
    expect(paraGas[0]).toMatchObject({ imagen: { id: 'gases' }, coincidencia: true });

    const paraLuz = sugerirImagenesConCoincidencia(banco, 'Verificar luz de salida');
    expect(paraLuz[0]).toMatchObject({ imagen: { id: 'luces' }, coincidencia: true });
  });

  it('DEF-223: marca coincidencia=false cuando ninguna imagen coincide con la búsqueda', () => {
    const base = new Date('2026-12-24T10:00:00Z').getTime();
    const banco: CandidatoImagenBanco[] = [
      {
        id: 'casco',
        nombreOriginal: 'casco.webp',
        descripcion: 'Casco dieléctrico amarillo',
        etiquetas: ['casco', 'dieléctrico', 'amarillo'],
        creadoEn: new Date(base + 1000),
      },
      {
        id: 'botas',
        nombreOriginal: 'botas.webp',
        descripcion: 'Botas con punta de acero',
        etiquetas: ['botas', 'punta', 'acero'],
        creadoEn: new Date(base + 2000),
      },
    ];

    const resultado = sugerirImagenesConCoincidencia(banco, 'volcán');
    expect(resultado).toHaveLength(2);
    expect(resultado.every((item) => item.coincidencia === false)).toBe(true);
  });

  it('DEF-224: procesa descripciones largas de hasta 300 caracteres sin cortar a 20 palabras y conserva etiquetas al reutilizar en 6 espacios', () => {
    const base = new Date('2026-12-24T10:00:00Z').getTime();
    const descripcionLarga =
      'Área industrial ventilada con señalización amarilla, barandas metálicas, piso antideslizante, pasillo libre, iluminación uniforme, cabina cerrada, puerta abierta, panel limpio, zona segura, almacén ordenado, ruta marcada, techo alto, estantería metálica, muro gris, control visual y extintor.';
    expect(descripcionLarga.length).toBeGreaterThanOrEqual(280);

    const tokens = normalizarTextoEtiquetas(descripcionLarga);
    expect(tokens.length).toBeGreaterThan(20);
    expect(tokens).toContain('extintor');

    const banco: CandidatoImagenBanco[] = [
      {
        id: 'extintor-final',
        nombreOriginal: 'extintor.webp',
        descripcion: 'Extintor rojo portátil',
        etiquetas: ['extintor', 'rojo', 'portátil'],
        creadoEn: new Date(base + 1000),
      },
      {
        id: 'otra-nueva',
        nombreOriginal: 'casco.webp',
        descripcion: 'Casco blanco de ingeniero',
        etiquetas: ['casco', 'blanco', 'ingeniero'],
        creadoEn: new Date(base + 2000),
      },
    ];

    const sugeridas = sugerirImagenesPorEtiquetas(banco, descripcionLarga);
    expect(sugeridas[0].id).toBe('extintor-final');

    // Reutilizar una misma imagen en 6 espacios con distintas etiquetas conserva las de todos.
    let acumuladas: string[] = [];
    const espacios = [
      'Andamio tubular metálico certificado exterior',
      'Baranda perimetral rodapié plataforma segura',
      'Línea vida retráctil anclaje estructural',
      'Arnés cuerpo completo mosquetón doble',
      'Inspección previa tarjeta verde vigente',
      'Rescate altura polea descensor térmico',
    ];
    for (const descripcion of espacios) {
      acumuladas = extraerEtiquetasImagen({
        descripcion,
        nombreOriginal: 'PXL_20261224_altura.webp',
        etiquetasPrevias: acumuladas,
      });
    }
    expect(acumuladas.length).toBeGreaterThan(25);
    expect(acumuladas).toContain('andamio');
    expect(acumuladas).toContain('rescate');
    expect(acumuladas).toContain('térmico');
    expect(acumuladas).not.toContain('pxl');
  });
});
