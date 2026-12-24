import {
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  decodePDFRawStream,
  type PDFArray,
} from 'pdf-lib';
import sharp from 'sharp';
import {
  GEOMETRIA_FIRMA,
  documentoCertificado,
  fechaCertificado,
  lineas,
  notaCertificado,
  repartirFirma,
  repartirNombre,
  renderCertificadoPdf,
  textoImprimible,
  type DatosPlantilla,
} from './plantilla';

const base: DatosPlantilla = {
  codigo: '3fe3b588-9ca6-4b09-a379-876fc103eab8',
  urlVerificacion: 'https://apollo.test/certificados/3fe3b588-9ca6-4b09-a379-876fc103eab8',
  nombreCompleto: 'María José Núñez Peña',
  tipoDocumento: 'DNI',
  numeroDocumento: '45678912',
  capacitacionTitulo: 'Bloqueo y etiquetado',
  nota: 17.5,
  aprobadoEn: new Date('2026-12-11T23:30:00Z'),
  empresaRazonSocial: 'Minera Sur S.A.C.',
  firmas: [],
};

const png = (ancho: number, alto: number) =>
  sharp({ create: { width: ancho, height: alto, channels: 4, background: '#0f766e' } })
    .png()
    .toBuffer();

describe('HU-57 plantilla del certificado (APO-262)', () => {
  it('genera un PDF A4 horizontal de una página con los metadatos del certificado', async () => {
    const pdf = await PDFDocument.load(await renderCertificadoPdf(base));
    expect(pdf.getPageCount()).toBe(1);
    const { width, height } = pdf.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([842, 595]);
    expect(pdf.getTitle()).toBe(`Certificado ${base.codigo}`);
    expect(pdf.getAuthor()).toBe('Minera Sur S.A.C.');
    expect(pdf.getKeywords()).toBe(base.codigo);
    expect(pdf.getCreationDate()?.toISOString()).toBe('2026-12-11T23:30:00.000Z');
  });

  it('acepta logo, tres firmas (con y sin imagen) y vista previa', async () => {
    const bytes = await renderCertificadoPdf({
      ...base,
      logoPng: await png(400, 120),
      colorPrimario: '#0f766e',
      colorAcento: '#b45309',
      firmas: [
        {
          nombre: 'W'.repeat(150),
          cargo: 'Gerente de seguridad '.repeat(8).slice(0, 150),
          imagenPng: await png(300, 100),
        },
        { nombre: 'Lucía Fernández', cargo: null, imagenPng: null },
        { nombre: 'Pedro Quispe', cargo: 'Supervisor', imagenPng: await png(900, 300) },
        { nombre: 'Cuarta firma', cargo: 'Se ignora', imagenPng: null },
      ],
      vistaPrevia: true,
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
  });

  it('no falla con textos largos, sin documento, colores no válidos ni caracteres fuera de WinAnsi', async () => {
    await expect(
      renderCertificadoPdf({
        ...base,
        nombreCompleto: `Maximiliano Bartolomé de los Santos Villanueva-Huamaní Đorđević 李 ${'X'.repeat(80)}`,
        tipoDocumento: null,
        numeroDocumento: null,
        capacitacionTitulo: 'Trabajo seguro en altura, espacios confinados e izaje '.repeat(8),
        colorPrimario: 'rojo',
        colorAcento: '#12',
        empresaRazonSocial: 'Empresa “Comillas” — Guion ✓',
      }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it('formatea nota, fecha en hora de Lima y documento (D3)', () => {
    expect(notaCertificado(17.5)).toMatch(/^17[.,]5 \/ 20$/);
    expect(notaCertificado(20)).toBe('20 / 20');
    expect(notaCertificado(13.333)).toMatch(/^13[.,]33 \/ 20$/);
    // 03:00 UTC del 12 es aún el 11 en Lima (UTC-5).
    expect(fechaCertificado(new Date('2026-12-12T03:00:00Z'))).toBe('11 de diciembre de 2026');
    expect(documentoCertificado('DNI', '45678912')).toBe('DNI 45678912');
    expect(documentoCertificado('CE', '001234567')).toBe('Carné de extranjería 001234567');
    expect(documentoCertificado(null, null)).toBe('Documento: —');
  });

  it('conserva el español y reemplaza lo que la fuente no puede dibujar', async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    expect(textoImprimible(font, 'Ñandú pingüino ¿sí? ¡ya!')).toBe('Ñandú pingüino ¿sí? ¡ya!');
    expect(textoImprimible(font, 'Đorđević Łukasz')).toBe('Dordevic Lukasz');
    expect(textoImprimible(font, 'Wang 李')).toBe('Wang ?');
    expect(textoImprimible(font, 'dos\nlíneas')).toBe('dos líneas');
  });

  it('corta el título en dos líneas como máximo y marca lo que no cabe', async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.HelveticaBold);
    const resultado = lineas(font, 'palabra '.repeat(60), 18, 300, 2);
    expect(resultado).toHaveLength(2);
    expect(resultado[1].endsWith('…')).toBe(true);
    for (const linea of resultado)
      expect(font.widthOfTextAtSize(linea, 18)).toBeLessThanOrEqual(300);
    expect(lineas(font, 'Corto', 18, 300, 2)).toEqual(['Corto']);
  });
  it('DEF-95: un nombre muy largo se reparte completo, sin recortar ni salirse', async () => {
    const pdf = await PDFDocument.create();
    const serif = await pdf.embedFont(StandardFonts.TimesRoman);
    const anchoUtil = 841.89 - 2 * 28 - 120;
    // 240 caracteres: el maximo que admite Apollo.
    const largo = 'Maria Jose Nunez Pena de la Torre Villanueva '.repeat(6).trim().slice(0, 240);
    expect(largo).toHaveLength(240);

    const { size, filas } = repartirNombre(serif, largo, anchoUtil);
    // Nada recortado: el nombre completo esta en el certificado.
    expect(filas.join(' ')).toBe(largo.replace(/\s+/g, ' '));
    expect(filas.join('')).not.toContain('\u2026');
    expect(filas.length).toBeLessThanOrEqual(3);
    for (const fila of filas)
      expect(serif.widthOfTextAtSize(fila, size)).toBeLessThanOrEqual(anchoUtil);

    // Un nombre normal sigue en una sola linea y con letra grande.
    const corto = repartirNombre(serif, 'Maria Jose Nunez Pena', anchoUtil);
    expect(corto.filas).toHaveLength(1);
    expect(corto.size).toBeGreaterThanOrEqual(22);
  });
});

describe('DEF-215: el pie de la firma no invade el pie de página', () => {
  // El ancho de columna real: una sola firma (190) y tres firmas (la más estrecha).
  const ANCHOS = [190, (841.89 - 2 * 28 - 60 - 74 - 40) / 3 - 20];
  const texto = (largo: number, semilla: string) => `${semilla} `.repeat(40).slice(0, largo).trim();

  const fuentes = async () => {
    const pdf = await PDFDocument.create();
    return {
      negrita: await pdf.embedFont(StandardFonts.HelveticaBold),
      sans: await pdf.embedFont(StandardFonts.Helvetica),
    };
  };

  // El tercer valor es la letra más pequeña que se considera legible en ese caso.
  it.each([
    [48, 75, 8],
    [100, 100, 7],
    [110, 110, 7],
    [150, 150, 5],
  ])(
    'reparte un nombre de %i y un cargo de %i caracteres sin tocar el filete',
    async (largoNombre, largoCargo, sizeMinimo) => {
      const { negrita, sans } = await fuentes();
      const nombre = texto(largoNombre, 'Maria Jose Nunez Pena');
      const cargo = texto(largoCargo, 'Gerente de seguridad y salud ocupacional');

      for (const ancho of ANCHOS) {
        const bloque = repartirFirma(negrita, sans, nombre, cargo, ancho, GEOMETRIA_FIRMA.alto);

        // Nada se recorta: el texto completo está en el certificado.
        expect(bloque.filas.map((f) => f.texto).join('')).not.toContain('…');
        const sinEspacios = (valor: string) => valor.replace(/\s+/g, '');
        expect(sinEspacios(bloque.nombre.filas.join(''))).toBe(sinEspacios(nombre));
        expect(sinEspacios(bloque.cargo!.filas.join(''))).toBe(sinEspacios(cargo));

        // Cada línea cabe a lo ancho de su columna.
        for (const fila of bloque.filas) {
          const font = fila.esCargo ? sans : negrita;
          expect(font.widthOfTextAtSize(fila.texto, fila.size)).toBeLessThanOrEqual(ancho);
        }

        // Y la última línea queda por encima del filete del pie, con aire.
        const masBaja = Math.min(...bloque.filas.map((f) => f.y));
        expect(masBaja).toBeGreaterThanOrEqual(GEOMETRIA_FIRMA.filetePie + GEOMETRIA_FIRMA.airePie);
        expect(bloque.alto).toBeLessThanOrEqual(GEOMETRIA_FIRMA.alto);
        // La letra sigue siendo legible.
        expect(Math.min(...bloque.filas.map((f) => f.size))).toBeGreaterThanOrEqual(sizeMinimo);
      }
    },
  );

  it('respeta el alto aunque la columna sea absurdamente estrecha, recortando con «…»', async () => {
    const { negrita, sans } = await fuentes();
    const bloque = repartirFirma(negrita, sans, 'W'.repeat(150), 'M'.repeat(150), 40, 20);
    expect(bloque.alto).toBeLessThanOrEqual(20);
    expect(Math.min(...bloque.filas.map((f) => f.y))).toBeGreaterThanOrEqual(
      GEOMETRIA_FIRMA.filetePie + GEOMETRIA_FIRMA.airePie,
    );
  });

  it('sin cargo solo dibuja el nombre', async () => {
    const { negrita, sans } = await fuentes();
    const bloque = repartirFirma(negrita, sans, 'Lucía Fernández', null, 190, GEOMETRIA_FIRMA.alto);
    expect(bloque.cargo).toBeNull();
    expect(bloque.filas.every((f) => !f.esCargo)).toBe(true);
  });

  it('el PDF emitido no escribe nada bajo el filete salvo el código y la URL', async () => {
    const bytes = await renderCertificadoPdf({
      ...base,
      firmas: [
        {
          nombre: texto(110, 'Maria Jose Nunez Pena de la Torre'),
          cargo: texto(110, 'Gerente de seguridad y salud ocupacional'),
        },
        {
          nombre: texto(150, 'Juan Carlos Ramirez Soto del Castillo'),
          cargo: texto(150, 'Jefe de prevencion de riesgos laborales'),
        },
      ],
      vistaPrevia: true,
    });
    const pdf = await PDFDocument.load(bytes);
    const contenido = pdf.getPage(0).node.get(PDFName.of('Contents')) as PDFArray;
    const flujo = pdf.context.lookup(contenido.get(0)) as PDFRawStream;
    const ops = Buffer.from(decodePDFRawStream(flujo).decode()).toString('latin1');

    const textos = [...ops.matchAll(/1 0 0 1 [-\d.]+ ([-\d.]+) Tm\s+<([0-9A-Fa-f]*)> Tj/g)].map(
      (m) => ({
        y: Number(m[1]),
        texto: Buffer.from(m[2], 'hex').toString('latin1'),
      }),
    );
    expect(textos.length).toBeGreaterThan(10);

    const bajoElFilete = textos.filter((t) => t.y < GEOMETRIA_FIRMA.filetePie);
    expect(bajoElFilete.map((t) => t.texto).sort()).toEqual([
      `Código: ${base.codigo}`,
      base.urlVerificacion,
    ]);
  });
});
