import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {
  IMAGEN_JUEGO_ALTO,
  IMAGEN_JUEGO_ANCHO,
  IMAGEN_JUEGO_ALTO_MOVIL,
  IMAGEN_JUEGO_ANCHO_MOVIL,
  MAX_IMAGEN_JUEGO_VARIANTE_BYTES,
  MAX_IMAGEN_JUEGO_BYTES,
  MSJ_IMAGEN_FORMATO,
  MSJ_IMAGEN_INVALIDA,
  MSJ_IMAGEN_MUY_GRANDE,
  MSJ_RECORTE_INVALIDO,
  parsearRecorteOpcional,
  procesarImagenJuego,
  sanitizarNombreArchivo,
} from './imagenes-banco';
import { ImagenJuegoSubidaFilter, traducirErrorSubidaImagen } from './imagen-juego-subida.filter';

async function crearImagen(
  formato: 'jpeg' | 'png' | 'webp' | 'gif',
  width: number,
  height: number,
  color = { r: 30, g: 120, b: 200 },
) {
  const base = sharp({
    create: { width, height, channels: 3, background: color },
  });
  if (formato === 'jpeg') return base.jpeg().toBuffer();
  if (formato === 'png') return base.png().toBuffer();
  if (formato === 'webp') return base.webp().toBuffer();
  return base.gif().toBuffer();
}

describe('HU-31 · procesamiento y validación de imágenes del banco', () => {
  it('DEF-5022: conserva una sombra suave sin crear bandas o anillos visibles', async () => {
    const ancho = 960;
    const alto = 720;
    const px = Buffer.alloc(ancho * alto * 4);
    const cx = 480;
    const cy = 360;
    for (let y = 0; y < alto; y += 1) {
      for (let x = 0; x < ancho; x += 1) {
        const i = (y * ancho + x) * 4;
        const distancia = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        const alpha = Math.max(0, Math.min(255, Math.round(235 - distancia * 0.42)));
        px[i] = 35;
        px[i + 1] = 35;
        px[i + 2] = 35;
        px[i + 3] = alpha;
      }
    }
    const entrada = await sharp(px, { raw: { width: ancho, height: alto, channels: 4 } })
      .png()
      .toBuffer();
    const resultado = await procesarImagenJuego({
      buffer: entrada,
      originalname: 'sombra-suave.png',
    });
    const canal = await sharp(Buffer.from(resultado.contenido))
      .ensureAlpha()
      .extractChannel('alpha')
      .raw()
      .toBuffer({ resolveWithObject: true });
    const valores = new Set(canal.data);
    expect(valores.size).toBeGreaterThan(120);
  });

  it('DEF-5022 y DEF-255: baja alphaQuality antes de aplicar fondo blanco', async () => {
    const ancho = 960;
    const alto = 720;
    const px = Buffer.alloc(ancho * alto * 4);
    for (let y = 0; y < alto; y += 1) {
      for (let x = 0; x < ancho; x += 1) {
        const i = (y * ancho + x) * 4;
        const humo = Math.sin(x / 19) * 24 + Math.cos(y / 13) * 22;
        px[i] = 170 + ((humo * 2) % 45);
        px[i + 1] = 170 + ((humo * 3) % 45);
        px[i + 2] = 170 + ((humo * 4) % 45);
        px[i + 3] = 35 + ((x * y) % 190);
      }
    }
    const entrada = await sharp(px, { raw: { width: ancho, height: alto, channels: 4 } })
      .png()
      .toBuffer();
    const resultado = await procesarImagenJuego({
      buffer: entrada,
      originalname: 'humo-malla.png',
    });
    expect(resultado.bytes).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
    expect(resultado.bytesMovil).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
    const meta = await sharp(Buffer.from(resultado.contenido)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.hasAlpha).toBe(true);
  });

  it('DEF-259: guarda una foto vertical de 108 MP sin recodificar el original completo', async () => {
    const buffer = await sharp({
      create: { width: 12000, height: 9000, channels: 3, background: '#425e71' },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const intermedio = jest.spyOn(fs, 'mkdtemp');
    try {
      // El formulario puede enviar las coordenadas iniciales aunque el usuario no las cambie.
      const imagen = await procesarImagenJuego(
        { buffer, originalname: 'foto-108mp.jpg' },
        { x: 0, y: 0.21875, ancho: 1, alto: 0.5625 },
      );
      expect(imagen).toMatchObject({
        formato: 'webp',
        ancho: 960,
        alto: 720,
        anchoMovil: 480,
        altoMovil: 360,
      });
      expect(intermedio).not.toHaveBeenCalled();
    } finally {
      intermedio.mockRestore();
    }
  }, 30_000);

  describe('DEF-259 y DEF-279: turnos y plazo de las fotos pesadas', () => {
    const recorte = { x: 0.1, y: 0.15, ancho: 0.6, alto: 0.6 };
    const foto = (width: number, height: number, formato: 'jpeg' | 'webp' = 'jpeg') =>
      sharp({ create: { width, height, channels: 3, background: '#425e71' } })
        .withMetadata({ orientation: 6 })
        .toFormat(formato)
        .toBuffer();

    /** Sube las fotos a la vez y registra cuántas recodificaciones completas coinciden. */
    async function subirJuntas(buffers: Buffer[]) {
      const original = fs.mkdtemp.bind(fs);
      const borrar = fs.rm.bind(fs);
      let activas = 0;
      let maximo = 0;
      const abre = jest.spyOn(fs, 'mkdtemp').mockImplementation(((...args: [string]) => {
        activas += 1;
        maximo = Math.max(maximo, activas);
        return original(...args);
      }) as never);
      const cierra = jest.spyOn(fs, 'rm').mockImplementation((async (
        ...args: Parameters<typeof borrar>
      ) => {
        await borrar(...args);
        activas -= 1;
      }) as never);
      try {
        const orden: number[] = [];
        const imagenes = await Promise.all(
          buffers.map(async (buffer, i) => {
            const imagen = await procesarImagenJuego({ buffer, originalname: `${i}.jpg` }, recorte);
            orden.push(i);
            return imagen;
          }),
        );
        return { imagenes, maximo, orden, recodificaciones: abre.mock.calls.length };
      } finally {
        abre.mockRestore();
        cierra.mockRestore();
      }
    }

    it.each([
      {
        nombre: 'dos de 24 MP',
        medidas: [
          [6000, 4000],
          [6000, 4000],
        ],
      },
      {
        nombre: 'dos de 47 MP',
        medidas: [
          [7900, 5950],
          [7900, 5950],
        ],
      },
      {
        nombre: 'tres de 33, 40 y 47 MP',
        medidas: [
          [6640, 4980],
          [7300, 5480],
          [7900, 5950],
        ],
      },
    ])(
      'recodifica de una en una $nombre subidas a la vez',
      async ({ medidas }) => {
        const buffers = await Promise.all(medidas.map(([w, h]) => foto(w, h)));
        const { imagenes, maximo, recodificaciones } = await subirJuntas(buffers);
        expect(imagenes.map(({ ancho, alto }) => [ancho, alto])).toEqual(
          medidas.map(() => [IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO]),
        );
        expect(recodificaciones).toBe(medidas.length);
        expect(maximo).toBe(1);
      },
      60_000,
    );

    it('una foto normal no espera a la segunda foto pesada de la cola', async () => {
      const pesada = await foto(7900, 5950);
      const { orden } = await subirJuntas([pesada, pesada, await foto(1200, 900)]);
      expect(orden.indexOf(2)).toBeLessThan(orden.indexOf(1));
    }, 60_000);

    it('reduce al abrir un WebP de 108 MP girado y respeta el recorte', async () => {
      // Guardada: mitad izquierda azul y derecha roja. Girada con EXIF 6: arriba azul y abajo roja.
      const roja = await sharp({
        create: { width: 6000, height: 9000, channels: 3, background: '#d01010' },
      })
        .png()
        .toBuffer();
      const buffer = await sharp({
        create: { width: 12000, height: 9000, channels: 3, background: '#1010d0' },
      })
        .composite([{ input: roja, left: 6000, top: 0 }])
        .withMetadata({ orientation: 6 })
        .webp({ effort: 0 })
        .toBuffer();
      const color = async (y: number) => {
        const { contenido, ancho, alto } = await procesarImagenJuego(
          { buffer, originalname: 'gigante.webp' },
          { x: 0.1, y, ancho: 0.6, alto: 0.3 },
        );
        expect([ancho, alto]).toEqual([IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO]);
        const { channels } = await sharp(Buffer.from(contenido)).stats();
        return channels[0].mean > channels[2].mean ? 'roja' : 'azul';
      };
      expect(await color(0.1)).toBe('azul');
      expect(await color(0.6)).toBe('roja');
    }, 60_000);

    it('si la huella histórica no termina a tiempo, guarda la foto igual y borra el temporal', async () => {
      // El ruido hace que recodificar 36 MP en WebP tarde mucho más que el plazo simulado.
      const ruido = await sharp({
        create: {
          width: 1732,
          height: 1300,
          channels: 3,
          background: '#777777',
          noise: { type: 'gaussian', mean: 128, sigma: 40 },
        },
      })
        .png()
        .toBuffer();
      const buffer = await sharp(ruido)
        .resize(6928, 5200, { kernel: 'nearest' })
        .webp({ quality: 40, effort: 0 })
        .toBuffer();
      expect(buffer.length).toBeLessThan(MAX_IMAGEN_JUEGO_BYTES);

      const plazo = jest
        .spyOn(sharp.prototype as sharp.Sharp, 'timeout')
        .mockImplementation(function (this: sharp.Sharp) {
          (this as unknown as { options: { timeoutSeconds: number } }).options.timeoutSeconds = 1;
          return this;
        });
      const abre = jest.spyOn(fs, 'mkdtemp');
      try {
        const imagen = await procesarImagenJuego({ buffer, originalname: 'grande.webp' }, recorte);
        expect(imagen).toMatchObject({ formato: 'webp', ancho: 960, alto: 720 });
        // Solo queda la huella que se calcula desde la imagen ya reducida.
        expect(imagen.sha256Anteriores.length).toBeLessThanOrEqual(1);
        expect(plazo).toHaveBeenCalledTimes(1);
        const carpeta = (await abre.mock.results[0].value) as string;
        await expect(fs.access(carpeta)).rejects.toThrow();
      } finally {
        plazo.mockRestore();
        abre.mockRestore();
      }
    }, 60_000);
  });

  it('DEF-255: aplana humo complejo sobre blanco y conserva transparencia simple', async () => {
    const ancho = 960;
    const alto = 720;
    const compleja = Buffer.alloc(ancho * alto * 4);
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const i = (y * ancho + x) * 4;
        const humo = Math.sin(x / 23) * 38 + Math.cos(y / 17) * 31;
        compleja[i] = 180 + ((humo * 2) % 45);
        compleja[i + 1] = 180 + ((humo * 3) % 45);
        compleja[i + 2] = 180 + ((humo * 4) % 45);
        compleja[i + 3] = 40 + ((x * y) % 180);
      }
    }
    const pngComplejo = await sharp(compleja, { raw: { width: ancho, height: alto, channels: 4 } })
      .png()
      .toBuffer();

    const inicio = performance.now();
    const complejaProcesada = await procesarImagenJuego({
      buffer: pngComplejo,
      originalname: 'humo.png',
    });
    expect(performance.now() - inicio).toBeLessThan(5_000);
    expect(complejaProcesada.bytes).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
    expect(complejaProcesada.bytesMovil).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);

    const simple = await sharp({
      create: {
        width: 960,
        height: 720,
        channels: 4,
        background: { r: 30, g: 120, b: 220, alpha: 0.25 },
      },
    })
      .png()
      .toBuffer();
    const simpleProcesada = await procesarImagenJuego({
      buffer: simple,
      originalname: 'transparente-simple.png',
    });
    const meta = await sharp(Buffer.from(simpleProcesada.contenido)).metadata();
    expect(meta.hasAlpha).toBe(true);
  });

  it.each(['jpeg', 'png', 'webp'] as const)(
    'optimiza imágenes %s a WebP uniforme 960×720',
    async (formato) => {
      const buffer = await crearImagen(formato, 1200, 900);
      const resultado = await procesarImagenJuego({
        buffer,
        originalname: `foto.${formato}`,
      });

      expect(resultado.formato).toBe('webp');
      expect(resultado.ancho).toBe(IMAGEN_JUEGO_ANCHO);
      expect(resultado.alto).toBe(IMAGEN_JUEGO_ALTO);
      expect(resultado.bytes).toBe(resultado.contenido.length);
      expect(resultado.bytes).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
      expect(resultado.anchoMovil).toBe(IMAGEN_JUEGO_ANCHO_MOVIL);
      expect(resultado.altoMovil).toBe(IMAGEN_JUEGO_ALTO_MOVIL);
      expect(resultado.bytesMovil).toBe(resultado.contenidoMovil.length);
      expect(resultado.bytesMovil).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
      expect(resultado.sha256).toMatch(/^[a-f0-9]{64}$/);

      const meta = await sharp(Buffer.from(resultado.contenido)).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(IMAGEN_JUEGO_ANCHO);
      expect(meta.height).toBe(IMAGEN_JUEGO_ALTO);
      const metaMovil = await sharp(Buffer.from(resultado.contenidoMovil)).metadata();
      expect(metaMovil.format).toBe('webp');
      expect(metaMovil.width).toBe(IMAGEN_JUEGO_ANCHO_MOVIL);
      expect(metaMovil.height).toBe(IMAGEN_JUEGO_ALTO_MOVIL);
    },
  );

  it('recorta automáticamente imágenes panorámicas y verticales a proporción 4:3 (960×720)', async () => {
    const panoramica = await crearImagen('png', 1600, 400);
    const vertical = await crearImagen('jpeg', 400, 1200);

    const r1 = await procesarImagenJuego({ buffer: panoramica, originalname: 'panoramica.png' });
    const r2 = await procesarImagenJuego({ buffer: vertical, originalname: 'vertical.jpg' });

    expect([r1.ancho, r1.alto]).toEqual([IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO]);
    expect([r2.ancho, r2.alto]).toEqual([IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO]);
  });

  it('aplica recorte manual cuando se envían coordenadas normalizadas válidas', async () => {
    // Imagen 200x100: mitad izquierda roja, mitad derecha azul.
    const roja = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 240, g: 10, b: 10 } },
    })
      .png()
      .toBuffer();
    const azul = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 10, g: 10, b: 240 } },
    })
      .png()
      .toBuffer();
    const combinada = await sharp({
      create: { width: 200, height: 100, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .composite([
        { input: roja, left: 0, top: 0 },
        { input: azul, left: 100, top: 0 },
      ])
      .png()
      .toBuffer();

    const recorte = parsearRecorteOpcional({ x: '0.5', y: '0', ancho: '0.5', alto: '1' });
    const resultado = await procesarImagenJuego(
      { buffer: combinada, originalname: 'dos-colores.png' },
      recorte,
    );

    const { channels } = await sharp(Buffer.from(resultado.contenido)).stats();
    // Al recortar la mitad derecha (azul), el canal azul domina claramente sobre el rojo.
    expect(channels[2].mean).toBeGreaterThan(200);
    expect(channels[0].mean).toBeLessThan(40);
  });

  it('rechaza GIF, contenido corrupto, vacío o mayor a 10 MB con mensajes en español', async () => {
    const gif = await crearImagen('gif', 100, 100);
    await expect(procesarImagenJuego({ buffer: gif, originalname: 'anim.gif' })).rejects.toThrow(
      MSJ_IMAGEN_FORMATO,
    );

    await expect(
      procesarImagenJuego({ buffer: Buffer.from('no-es-imagen'), originalname: 'roto.jpg' }),
    ).rejects.toThrow(MSJ_IMAGEN_INVALIDA);

    await expect(
      procesarImagenJuego({ buffer: Buffer.alloc(0), originalname: 'vacio.png' }),
    ).rejects.toThrow(MSJ_IMAGEN_INVALIDA);

    const enorme = Buffer.alloc(MAX_IMAGEN_JUEGO_BYTES + 1);
    await expect(
      procesarImagenJuego({ buffer: enorme, originalname: 'enorme.jpg' }),
    ).rejects.toThrow(MSJ_IMAGEN_MUY_GRANDE);
  });

  it('valida coordenadas opcionales de recorte y sanitiza nombres de archivo', () => {
    expect(parsearRecorteOpcional(undefined)).toBeUndefined();
    expect(parsearRecorteOpcional({})).toBeUndefined();
    expect(parsearRecorteOpcional({ x: 0.1, y: 0.2, ancho: 0.5, alto: 0.5 })).toEqual({
      x: 0.1,
      y: 0.2,
      ancho: 0.5,
      alto: 0.5,
    });
    expect(() => parsearRecorteOpcional({ x: 0.1, y: 0.2 })).toThrow(MSJ_RECORTE_INVALIDO);
    expect(() => parsearRecorteOpcional({ x: 0.8, y: 0, ancho: 0.5, alto: 0.5 })).toThrow(
      MSJ_RECORTE_INVALIDO,
    );
    expect(() => parsearRecorteOpcional({ x: -0.1, y: 0, ancho: 0.5, alto: 0.5 })).toThrow(
      MSJ_RECORTE_INVALIDO,
    );

    expect(sanitizarNombreArchivo('C:\\fakepath\\foto\u0000equipo.png')).toBe('fotoequipo.png');
    expect(sanitizarNombreArchivo('')).toBe('imagen.webp');
    // DEF-208: repara mojibake latin1 de Multer y conserva nombres UTF-8 nativos.
    const latin1Mojibake = Buffer.from('señalización eléctrica.jpg', 'utf8').toString('latin1');
    expect(sanitizarNombreArchivo(latin1Mojibake)).toBe('señalización eléctrica.jpg');
    expect(sanitizarNombreArchivo('señalización eléctrica.jpg')).toBe('señalización eléctrica.jpg');
  });

  it('DEF-204: acepta una foto de 48 megapíxeles (8000×6000) menor a 10 MB y la optimiza a WebP 960×720', async () => {
    const foto48mp = await sharp({
      create: { width: 8000, height: 6000, channels: 3, background: { r: 40, g: 120, b: 180 } },
    })
      .jpeg({ quality: 50 })
      .toBuffer();

    expect(foto48mp.length).toBeLessThan(MAX_IMAGEN_JUEGO_BYTES);
    const resultado = await procesarImagenJuego({
      buffer: foto48mp,
      originalname: '48mp.jpg',
    });
    expect(resultado.formato).toBe('webp');
    expect(resultado.ancho).toBe(IMAGEN_JUEGO_ANCHO);
    expect(resultado.alto).toBe(IMAGEN_JUEGO_ALTO);
    expect(resultado.bytes).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
    expect(resultado.bytesMovil).toBeLessThan(MAX_IMAGEN_JUEGO_VARIANTE_BYTES);
  });

  it('OBS-158: procesa en cola secuencial varias imágenes grandes en paralelo sin fallar ni corromper resultados', async () => {
    const fotos = await Promise.all(
      [
        { r: 220, g: 30, b: 30 },
        { r: 30, g: 220, b: 30 },
        { r: 30, g: 30, b: 220 },
      ].map((background) =>
        sharp({ create: { width: 4000, height: 3000, channels: 3, background } })
          .jpeg({ progressive: true, quality: 60 })
          .toBuffer(),
      ),
    );

    const resultados = await Promise.all(
      fotos.map((buffer, i) =>
        procesarImagenJuego(
          { buffer, originalname: `progresiva-${i}.jpg` },
          { x: 0.1, y: 0.1, ancho: 0.8, alto: 0.8 },
        ),
      ),
    );

    expect(resultados).toHaveLength(3);
    for (const r of resultados) {
      expect(r.formato).toBe('webp');
      expect(r.ancho).toBe(IMAGEN_JUEGO_ANCHO);
      expect(r.alto).toBe(IMAGEN_JUEGO_ALTO);
    }
    expect(new Set(resultados.map((r) => r.sha256)).size).toBe(3);
  });

  it('DEF-243: calcula la huella SHA-256 previa a HT-21 para fotos JPEG/PNG/WebP y recorte manual', async () => {
    const w = 1200;
    const h = 800;
    const raw = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 3;
        raw[i] = (x * 7 + y * 3) % 256;
        raw[i + 1] = (x * 5 + y * 11) % 256;
        raw[i + 2] = ((x ^ y) * 13) % 256;
      }
    }
    const jpg = await sharp(raw, { raw: { width: w, height: h, channels: 3 } })
      .jpeg({ quality: 90 })
      .toBuffer();

    const preHt21Webp = await sharp(jpg)
      .rotate()
      .resize(IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();
    const sha256PreHt21 = createHash('sha256').update(preHt21Webp).digest('hex');

    const actual = await procesarImagenJuego({ buffer: jpg, originalname: 'textura.jpg' });
    expect(actual.sha256).not.toBe(sha256PreHt21);
    expect(actual.sha256Anteriores).toContain(sha256PreHt21);

    // También cubre recorte manual previo a OBS-158 y HT-21 sobre JPEG.
    const recorte = { x: 0.1, y: 0.1, ancho: 0.7, alto: 0.7 };
    const orientada = await sharp(jpg).rotate().toBuffer({ resolveWithObject: true });
    const preObsWebp = await sharp(orientada.data)
      .extract({
        left: Math.round(recorte.x * orientada.info.width),
        top: Math.round(recorte.y * orientada.info.height),
        width: Math.round(recorte.ancho * orientada.info.width),
        height: Math.round(recorte.alto * orientada.info.height),
      })
      .resize(IMAGEN_JUEGO_ANCHO, IMAGEN_JUEGO_ALTO, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();
    const sha256PreObs = createHash('sha256').update(preObsWebp).digest('hex');

    const actualRecorte = await procesarImagenJuego(
      { buffer: jpg, originalname: 'textura.jpg' },
      recorte,
    );
    expect(actualRecorte.sha256Anteriores).toContain(sha256PreObs);
  });

  it.each([
    { width: 6000, height: 4000, formato: 'jpeg' as const, orientacion: 6 },
    { width: 8000, height: 6000, formato: 'webp' as const, orientacion: 1 },
  ])(
    'DEF-243: reconoce el recorte histórico de $width × $height en $formato',
    async ({ width, height, formato, orientacion }) => {
      const entrada = await sharp(
        Buffer.from(
          `<svg width="${width}" height="${height}"><defs><linearGradient id="g"><stop stop-color="#121840"/><stop offset="1" stop-color="#aef503"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="1600" cy="1900" r="817" fill="#f2a824"/></svg>`,
        ),
      )
        .withMetadata({ orientation: orientacion })
        .toFormat(formato)
        .toBuffer();
      const recorte = { x: 0.23, y: 0.17, ancho: 0.53, alto: 0.51 };
      const anterior = await sharp(entrada).rotate().toBuffer({ resolveWithObject: true });
      const webp = await sharp(anterior.data)
        .extract({
          left: Math.round(recorte.x * anterior.info.width),
          top: Math.round(recorte.y * anterior.info.height),
          width: Math.round(recorte.ancho * anterior.info.width),
          height: Math.round(recorte.alto * anterior.info.height),
        })
        .resize(960, 720, { fit: 'cover', position: 'centre' })
        .webp({ quality: 82 })
        .toBuffer();
      // Comprueba la huella, no la velocidad del equipo: aquí el plazo de DEF-279 no corre.
      const reloj = jest.spyOn(performance, 'now').mockReturnValue(0);
      const plazo = jest
        .spyOn(sharp.prototype as sharp.Sharp, 'timeout')
        .mockImplementation(function (this: sharp.Sharp) {
          return this;
        });
      try {
        const actual = await procesarImagenJuego(
          { buffer: entrada, originalname: `foto.${formato}` },
          recorte,
        );
        expect(actual.sha256Anteriores).toContain(createHash('sha256').update(webp).digest('hex'));
      } finally {
        reloj.mockRestore();
        plazo.mockRestore();
      }
    },
    60000,
  );

  it('traduce al español los errores 413 y 400 de Multer y conserva los BadRequest propios', () => {
    expect(traducirErrorSubidaImagen('Too many fields')).toBe(
      'Se enviaron demasiados campos en la solicitud.',
    );
    expect(traducirErrorSubidaImagen('Too many files')).toBe(
      'Solo puedes subir una imagen a la vez.',
    );
    expect(traducirErrorSubidaImagen('Unexpected field')).toBe(
      'El archivo enviado no corresponde al campo esperado.',
    );
    expect(traducirErrorSubidaImagen('Multipart: Unexpected end of form')).toBe(
      'El formulario enviado está incompleto o tiene un formato inválido.',
    );

    const filtro = new ImagenJuegoSubidaFilter();
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as never;

    filtro.catch(new PayloadTooLargeException('File too large'), host);
    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith({
      statusCode: 413,
      message: MSJ_IMAGEN_MUY_GRANDE,
      error: 'Payload Too Large',
    });

    status.mockClear();
    json.mockClear();
    filtro.catch(new BadRequestException('Too many fields'), host);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: 'Se enviaron demasiados campos en la solicitud.',
      }),
    );

    status.mockClear();
    json.mockClear();
    filtro.catch(new BadRequestException('Selecciona una imagen JPG, PNG o WebP.'), host);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Selecciona una imagen JPG, PNG o WebP.',
      }),
    );
  });
});
